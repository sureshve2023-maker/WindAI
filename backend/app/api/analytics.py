from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.ml.pipeline import get_validation_sample, load_model_bundle
from app.models.db_models import ModelMetric, Prediction, Turbine, User, WeatherRecord
from app.services.recommendation_service import generate_recommendations
from app.services.turbine_service import evaluate_turbine_status

router = APIRouter(tags=["Dashboard & Analytics"])


@router.get("/dashboard/overview")
def get_dashboard_overview(
    turbine_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bundle = load_model_bundle(db=db)
    latest_weather = db.query(WeatherRecord).order_by(WeatherRecord.recorded_at.desc()).first()
    weather_history = (
        db.query(WeatherRecord).order_by(WeatherRecord.recorded_at.desc()).limit(16).all()
    )
    weather_history = list(reversed(weather_history))

    turbine = (
        db.query(Turbine).filter(Turbine.id == turbine_id).first()
        if turbine_id
        else db.query(Turbine).order_by(Turbine.id.asc()).first()
    )

    from app.ml.pipeline import predict_power

    ws = latest_weather.wind_speed if latest_weather else 0.0
    wd = latest_weather.wind_direction if latest_weather else 0.0
    temp = latest_weather.temperature if latest_weather else 0.0
    press = latest_weather.atmospheric_pressure if latest_weather else 1013.25
    hum = latest_weather.relative_humidity if latest_weather else 70.0

    rated_kw = turbine.rated_power_kw if turbine else 2000.0
    cut_in = turbine.cut_in_speed_ms if turbine else 3.0
    cut_out = turbine.cut_out_speed_ms if turbine else 25.0
    status_override = turbine.status_override if turbine else None

    pred_result = predict_power(
        wind_speed=ws,
        wind_direction=wd,
        temperature=temp,
        atmospheric_pressure=press,
        relative_humidity=hum,
        rated_power_kw=rated_kw,
        cut_in_speed_ms=cut_in,
        cut_out_speed_ms=cut_out,
        status_override=status_override,
        db=db,
    )
    predicted_kw = pred_result["predicted_power_kw"]
    estimated_24h_kwh = round(predicted_kw * 24.0, 2)

    op_status, status_reason = (
        evaluate_turbine_status(turbine, ws)
        if turbine
        else ("Running" if cut_in <= ws <= cut_out else "Low wind", "Reference turbine rule check.")
    )

    primary_metric = (
        db.query(ModelMetric)
        .filter(ModelMetric.is_primary.is_(True))
        .order_by(ModelMetric.trained_at.desc())
        .first()
    )

    recent_predictions = (
        db.query(Prediction).order_by(Prediction.created_at.desc()).limit(6).all()
    )
    turbines_map = {t.id: t.name for t in db.query(Turbine).all()}

    # Daily energy aggregation from stored predictions
    daily_map = defaultdict(float)
    all_preds = db.query(Prediction).order_by(Prediction.created_at.asc()).all()
    for p in all_preds:
        day_key = p.created_at.strftime("%Y-%m-%d")
        daily_map[day_key] += p.estimated_energy_kwh

    daily_production = [
        {"date": k, "energy_kwh": round(v, 2)} for k, v in sorted(daily_map.items())[-14:]
    ]

    recs = generate_recommendations(
        wind_speed=ws,
        predicted_power_kw=predicted_kw,
        rated_power_kw=rated_kw,
        cut_in_speed_ms=cut_in,
        cut_out_speed_ms=cut_out,
        model_r2=bundle.get("metrics", {}).get("r2_score"),
        weather_api_available=(latest_weather.data_source == "open-meteo-live") if latest_weather else False,
    )

    return {
        "current_weather": {
            "wind_speed": round(ws, 2),
            "wind_direction": round(wd, 1),
            "temperature": round(temp, 1),
            "atmospheric_pressure": round(press, 1),
            "relative_humidity": round(hum, 1),
            "data_source": latest_weather.data_source if latest_weather else "none",
            "location_label": latest_weather.location_label if latest_weather else "Not set",
            "recorded_at": latest_weather.recorded_at.isoformat() if latest_weather else None,
        },
        "power_summary": {
            "predicted_power_kw": predicted_kw,
            "estimated_energy_kwh": estimated_24h_kwh,
            "turbine_name": turbine.name if turbine else "Reference 2.0 MW Turbine",
            "rated_power_kw": rated_kw,
            "operational_status": op_status,
            "status_reason": status_reason,
        },
        "model_metrics": {
            "model_name": primary_metric.model_name if primary_metric else "RandomForestRegressor",
            "mae": primary_metric.mae if primary_metric else bundle["metrics"]["mae"],
            "rmse": primary_metric.rmse if primary_metric else bundle["metrics"]["rmse"],
            "r2_score": primary_metric.r2_score if primary_metric else bundle["metrics"]["r2_score"],
            "dataset_source": primary_metric.dataset_source if primary_metric else bundle["dataset_source"],
        },
        "wind_speed_history": [
            {
                "time": w.recorded_at.strftime("%m-%d %H:%M"),
                "wind_speed": round(w.wind_speed, 2),
                "temperature": round(w.temperature, 1),
                "source": w.data_source,
            }
            for w in weather_history
        ],
        "actual_vs_predicted": get_validation_sample(limit=20),
        "daily_production": daily_production,
        "recent_predictions": [
            {
                "id": p.id,
                "turbine_name": turbines_map.get(p.turbine_id, "Reference 2.0 MW Turbine"),
                "wind_speed": p.wind_speed,
                "predicted_power_kw": p.predicted_power_kw,
                "estimated_energy_kwh": p.estimated_energy_kwh,
                "data_source": p.data_source,
                "created_at": p.created_at.isoformat(),
            }
            for p in recent_predictions
        ],
        "recommendations": [r.model_dump() for r in recs],
    }


@router.get("/analytics/summary")
def get_analytics_summary(
    turbine_id: Optional[int] = Query(default=None),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Prediction)
    if turbine_id is not None:
        query = query.filter(Prediction.turbine_id == turbine_id)
    if start_date:
        try:
            dt_start = datetime.fromisoformat(start_date).replace(tzinfo=timezone.utc)
            query = query.filter(Prediction.created_at >= dt_start)
        except ValueError:
            pass
    if end_date:
        try:
            dt_end = (datetime.fromisoformat(end_date) + timedelta(days=1)).replace(tzinfo=timezone.utc)
            query = query.filter(Prediction.created_at < dt_end)
        except ValueError:
            pass

    preds = query.order_by(Prediction.created_at.asc()).all()
    total_energy = round(sum(p.estimated_energy_kwh for p in preds), 2)
    avg_power = round(sum(p.predicted_power_kw for p in preds) / len(preds), 2) if preds else 0.0
    max_power = round(max((p.predicted_power_kw for p in preds), default=0.0), 2)

    daily = defaultdict(lambda: {"energy_kwh": 0.0, "power_sum": 0.0, "count": 0})
    weekly = defaultdict(lambda: {"energy_kwh": 0.0, "power_sum": 0.0, "count": 0})
    monthly = defaultdict(lambda: {"energy_kwh": 0.0, "power_sum": 0.0, "count": 0})

    for p in preds:
        d_key = p.created_at.strftime("%Y-%m-%d")
        w_key = p.created_at.strftime("%Y-W%W")
        m_key = p.created_at.strftime("%Y-%m")
        for bucket, key in [(daily, d_key), (weekly, w_key), (monthly, m_key)]:
            bucket[key]["energy_kwh"] += p.estimated_energy_kwh
            bucket[key]["power_sum"] += p.predicted_power_kw
            bucket[key]["count"] += 1

    def format_series(bucket):
        return [
            {
                "period": k,
                "energy_kwh": round(v["energy_kwh"], 2),
                "avg_power_kw": round(v["power_sum"] / v["count"], 2),
                "predictions_count": v["count"],
            }
            for k, v in sorted(bucket.items())
        ]

    metrics = db.query(ModelMetric).order_by(ModelMetric.trained_at.desc()).limit(2).all()

    return {
        "total_predictions": len(preds),
        "total_predicted_energy_kwh": total_energy,
        "average_power_kw": avg_power,
        "highest_power_kw": max_power,
        "daily_production": format_series(daily),
        "weekly_production": format_series(weekly),
        "monthly_production": format_series(monthly),
        "model_performance": [
            {
                "model_name": m.model_name,
                "is_primary": m.is_primary,
                "mae": m.mae,
                "rmse": m.rmse,
                "r2_score": m.r2_score,
            }
            for m in metrics
        ],
    }
