import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.database.session import get_db
from app.ml.pipeline import get_validation_sample, load_model_bundle, predict_power, train_and_evaluate
from app.models.db_models import ActivityLog, ModelMetric, Prediction, Turbine, User
from app.schemas.prediction import (
    ForecastResponse,
    ModelMetricResponse,
    PredictionRequest,
    PredictionResponse,
)
from app.services.forecast_service import generate_forecast
from app.services.recommendation_service import generate_recommendations

router = APIRouter(prefix="/predictions", tags=["ML Predictions & Forecasting"])


@router.post("/predict", response_model=PredictionResponse, status_code=status.HTTP_201_CREATED)
def run_prediction(
    payload: PredictionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    turbine = None
    if payload.turbine_id is not None:
        turbine = db.query(Turbine).filter(Turbine.id == payload.turbine_id).first()
        if not turbine:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected turbine not found.")

    rated_kw = turbine.rated_power_kw if turbine else 2000.0
    cut_in = turbine.cut_in_speed_ms if turbine else 3.0
    cut_out = turbine.cut_out_speed_ms if turbine else 25.0
    status_override = turbine.status_override if turbine else None

    result = predict_power(
        wind_speed=payload.wind_speed,
        wind_direction=payload.wind_direction,
        temperature=payload.temperature,
        atmospheric_pressure=payload.atmospheric_pressure,
        relative_humidity=payload.relative_humidity,
        rated_power_kw=rated_kw,
        cut_in_speed_ms=cut_in,
        cut_out_speed_ms=cut_out,
        status_override=status_override,
        db=db,
    )

    predicted_kw = result["predicted_power_kw"]
    estimated_kwh = round(predicted_kw * payload.duration_hours, 2)
    capacity_factor = round((predicted_kw / rated_kw) * 100.0, 2) if rated_kw > 0 else 0.0

    record = Prediction(
        user_id=current_user.id,
        turbine_id=turbine.id if turbine else None,
        wind_speed=payload.wind_speed,
        wind_direction=payload.wind_direction,
        temperature=payload.temperature,
        atmospheric_pressure=payload.atmospheric_pressure,
        relative_humidity=payload.relative_humidity,
        predicted_power_kw=predicted_kw,
        duration_hours=payload.duration_hours,
        estimated_energy_kwh=estimated_kwh,
        model_name=result["model_name"],
        data_source=payload.data_source,
        status="completed",
    )
    db.add(record)
    db.flush()
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action="Power Prediction Run",
            details=(
                f"Predicted {predicted_kw:.1f} kW ({estimated_kwh:.1f} kWh / {payload.duration_hours}h) "
                f"at {payload.wind_speed:.1f} m/s"
            ),
            category="prediction",
        )
    )
    db.commit()
    db.refresh(record)

    recs = generate_recommendations(
        wind_speed=payload.wind_speed,
        predicted_power_kw=predicted_kw,
        rated_power_kw=rated_kw,
        cut_in_speed_ms=cut_in,
        cut_out_speed_ms=cut_out,
        model_r2=result.get("model_r2"),
    )

    return PredictionResponse(
        id=record.id,
        turbine_id=record.turbine_id,
        turbine_name=turbine.name if turbine else "Reference 2.0 MW Turbine",
        wind_speed=record.wind_speed,
        wind_direction=record.wind_direction,
        temperature=record.temperature,
        atmospheric_pressure=record.atmospheric_pressure,
        relative_humidity=record.relative_humidity,
        predicted_power_kw=record.predicted_power_kw,
        duration_hours=record.duration_hours,
        estimated_energy_kwh=record.estimated_energy_kwh,
        capacity_factor_pct=capacity_factor,
        model_name=record.model_name,
        data_source=record.data_source,
        status=record.status,
        created_at=record.created_at,
        recommendations=recs,
    )


@router.get("/history", response_model=List[PredictionResponse])
def get_prediction_history(
    turbine_id: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Prediction)
    if turbine_id is not None:
        query = query.filter(Prediction.turbine_id == turbine_id)
    records = query.order_by(Prediction.created_at.desc()).limit(limit).all()

    turbines_map = {t.id: t for t in db.query(Turbine).all()}
    items: List[PredictionResponse] = []
    for r in records:
        t = turbines_map.get(r.turbine_id) if r.turbine_id else None
        t_name = t.name if t else "Reference 2.0 MW Turbine"
        rated_kw = t.rated_power_kw if t else 2000.0
        if search:
            q = search.lower()
            if q not in t_name.lower() and q not in r.data_source.lower() and q not in r.status.lower():
                continue
        items.append(
            PredictionResponse(
                id=r.id,
                turbine_id=r.turbine_id,
                turbine_name=t_name,
                wind_speed=r.wind_speed,
                wind_direction=r.wind_direction,
                temperature=r.temperature,
                atmospheric_pressure=r.atmospheric_pressure,
                relative_humidity=r.relative_humidity,
                predicted_power_kw=r.predicted_power_kw,
                duration_hours=r.duration_hours,
                estimated_energy_kwh=r.estimated_energy_kwh,
                capacity_factor_pct=round((r.predicted_power_kw / rated_kw) * 100.0, 2) if rated_kw > 0 else 0.0,
                model_name=r.model_name,
                data_source=r.data_source,
                status=r.status,
                created_at=r.created_at,
                recommendations=[],
            )
        )
    return items


@router.get("/forecast", response_model=ForecastResponse)
async def get_power_forecast(
    horizon: str = Query(default="24h", pattern="^(24h|7d|30d)$"),
    latitude: float = Query(default=settings.DEFAULT_LATITUDE, ge=-90.0, le=90.0),
    longitude: float = Query(default=settings.DEFAULT_LONGITUDE, ge=-180.0, le=180.0),
    turbine_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return await generate_forecast(
        db=db,
        horizon=horizon,
        latitude=latitude,
        longitude=longitude,
        turbine_id=turbine_id,
    )


@router.post("/model/train")
def train_model_endpoint(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bundle = train_and_evaluate(db=db)
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action="ML Model Retrained",
            details=(
                f"Trained RandomForestRegressor (R²={bundle['metrics']['r2_score']:.4f}, "
                f"MAE={bundle['metrics']['mae']:.2f} kW)"
            ),
            category="ml",
        )
    )
    db.commit()
    return {
        "message": "Model trained and evaluated successfully.",
        "trained_at": bundle["trained_at"],
        "dataset_source": bundle["dataset_source"],
        "removed_invalid_rows": bundle["removed_invalid_rows"],
        "metrics": bundle["metrics"],
        "baseline_metrics": bundle["baseline_metrics"],
    }


@router.get("/model/metrics", response_model=List[ModelMetricResponse])
def get_model_metrics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    load_model_bundle(db=db)
    latest_primary = (
        db.query(ModelMetric)
        .filter(ModelMetric.is_primary.is_(True))
        .order_by(ModelMetric.trained_at.desc())
        .first()
    )
    latest_baseline = (
        db.query(ModelMetric)
        .filter(ModelMetric.is_primary.is_(False))
        .order_by(ModelMetric.trained_at.desc())
        .first()
    )
    results = []
    for m in [latest_primary, latest_baseline]:
        if m is not None:
            results.append(
                ModelMetricResponse(
                    id=m.id,
                    model_name=m.model_name,
                    is_primary=m.is_primary,
                    mae=m.mae,
                    rmse=m.rmse,
                    r2_score=m.r2_score,
                    training_samples=m.training_samples,
                    test_samples=m.test_samples,
                    dataset_source=m.dataset_source,
                    feature_importances=json.loads(m.feature_importances_json or "{}"),
                    trained_at=m.trained_at,
                )
            )
    return results


@router.get("/model/validation-sample")
def get_model_validation_sample(
    limit: int = Query(default=24, ge=5, le=100),
    current_user: User = Depends(get_current_user),
):
    return get_validation_sample(limit=limit)
