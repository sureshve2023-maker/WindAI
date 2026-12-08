from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.ml.pipeline import predict_power
from app.models.db_models import ActivityLog, Turbine, User, WeatherRecord
from app.schemas.turbine import TurbineCreate, TurbineResponse, TurbineUpdate
from app.services.turbine_service import evaluate_turbine_status

router = APIRouter(prefix="/turbines", tags=["Wind Turbines"])


def _enrich_turbine(turbine: Turbine, latest_weather: Optional[WeatherRecord], db: Session) -> TurbineResponse:
    wind_speed = latest_weather.wind_speed if latest_weather else None
    op_status, reason = evaluate_turbine_status(turbine, wind_speed)

    predicted_kw = None
    if latest_weather is not None:
        pred = predict_power(
            wind_speed=latest_weather.wind_speed,
            wind_direction=latest_weather.wind_direction,
            temperature=latest_weather.temperature,
            atmospheric_pressure=latest_weather.atmospheric_pressure,
            relative_humidity=latest_weather.relative_humidity,
            rated_power_kw=turbine.rated_power_kw,
            cut_in_speed_ms=turbine.cut_in_speed_ms,
            cut_out_speed_ms=turbine.cut_out_speed_ms,
            status_override=turbine.status_override,
            db=db,
        )
        predicted_kw = pred["predicted_power_kw"]

    return TurbineResponse(
        id=turbine.id,
        name=turbine.name,
        location_name=turbine.location_name,
        latitude=turbine.latitude,
        longitude=turbine.longitude,
        rated_power_kw=turbine.rated_power_kw,
        cut_in_speed_ms=turbine.cut_in_speed_ms,
        rated_speed_ms=turbine.rated_speed_ms,
        cut_out_speed_ms=turbine.cut_out_speed_ms,
        status_override=turbine.status_override,
        notes=turbine.notes,
        operational_status=op_status,
        status_reason=reason,
        predicted_power_kw=predicted_kw,
        latest_wind_speed=wind_speed,
        created_at=turbine.created_at,
        updated_at=turbine.updated_at,
    )


@router.get("", response_model=List[TurbineResponse])
def list_turbines(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    turbines = db.query(Turbine).order_by(Turbine.id.asc()).all()
    latest_weather = db.query(WeatherRecord).order_by(WeatherRecord.recorded_at.desc()).first()
    return [_enrich_turbine(t, latest_weather, db) for t in turbines]


@router.post("", response_model=TurbineResponse, status_code=status.HTTP_201_CREATED)
def create_turbine(
    payload: TurbineCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.cut_in_speed_ms >= payload.rated_speed_ms or payload.rated_speed_ms >= payload.cut_out_speed_ms:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Speeds must satisfy: cut_in_speed < rated_speed < cut_out_speed.",
        )

    existing = db.query(Turbine).filter(Turbine.name == payload.name.strip()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A turbine with this name already exists.",
        )

    turbine = Turbine(**payload.model_dump())
    turbine.name = turbine.name.strip()
    db.add(turbine)
    db.flush()
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action="Turbine Created",
            details=f"Added turbine '{turbine.name}' ({turbine.rated_power_kw} kW) at {turbine.location_name}",
            category="turbine",
        )
    )
    db.commit()
    db.refresh(turbine)

    latest_weather = db.query(WeatherRecord).order_by(WeatherRecord.recorded_at.desc()).first()
    return _enrich_turbine(turbine, latest_weather, db)


@router.get("/{turbine_id}", response_model=TurbineResponse)
def get_turbine(
    turbine_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    turbine = db.query(Turbine).filter(Turbine.id == turbine_id).first()
    if not turbine:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Turbine not found.")
    latest_weather = db.query(WeatherRecord).order_by(WeatherRecord.recorded_at.desc()).first()
    return _enrich_turbine(turbine, latest_weather, db)


@router.put("/{turbine_id}", response_model=TurbineResponse)
def update_turbine(
    turbine_id: int,
    payload: TurbineUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    turbine = db.query(Turbine).filter(Turbine.id == turbine_id).first()
    if not turbine:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Turbine not found.")

    updates = payload.model_dump(exclude_unset=True)
    for key, value in updates.items():
        setattr(turbine, key, value)

    if turbine.cut_in_speed_ms >= turbine.rated_speed_ms or turbine.rated_speed_ms >= turbine.cut_out_speed_ms:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Speeds must satisfy: cut_in_speed < rated_speed < cut_out_speed.",
        )

    db.add(
        ActivityLog(
            user_id=current_user.id,
            action="Turbine Updated",
            details=f"Updated turbine '{turbine.name}' configuration.",
            category="turbine",
        )
    )
    db.commit()
    db.refresh(turbine)

    latest_weather = db.query(WeatherRecord).order_by(WeatherRecord.recorded_at.desc()).first()
    return _enrich_turbine(turbine, latest_weather, db)


@router.delete("/{turbine_id}", status_code=status.HTTP_200_OK)
def delete_turbine(
    turbine_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    turbine = db.query(Turbine).filter(Turbine.id == turbine_id).first()
    if not turbine:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Turbine not found.")

    name = turbine.name
    db.delete(turbine)
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action="Turbine Deleted",
            details=f"Deleted turbine '{name}' (ID {turbine_id}).",
            category="turbine",
        )
    )
    db.commit()
    return {"message": f"Turbine '{name}' deleted."}
