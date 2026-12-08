from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.database.session import get_db
from app.models.db_models import ActivityLog, User, WeatherRecord
from app.schemas.weather import LiveWeatherResponse, WeatherInput, WeatherRecordResponse
from app.services.weather_service import (
    fetch_open_meteo_current_and_forecast,
    parse_current_weather,
    parse_hourly_forecast,
    save_weather_record,
)

router = APIRouter(prefix="/weather", tags=["Weather Monitoring"])


@router.get("/live", response_model=LiveWeatherResponse)
async def get_live_weather(
    latitude: float = Query(default=settings.DEFAULT_LATITUDE, ge=-90.0, le=90.0),
    longitude: float = Query(default=settings.DEFAULT_LONGITUDE, ge=-180.0, le=180.0),
    location_label: Optional[str] = Query(default=None, max_length=160),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    payload, error_msg = await fetch_open_meteo_current_and_forecast(latitude=latitude, longitude=longitude, forecast_days=1)
    if payload is not None:
        parsed = parse_current_weather(payload)
        hourly = parse_hourly_forecast(payload, limit_hours=12)
        record = save_weather_record(
            db=db,
            latitude=latitude,
            longitude=longitude,
            location_label=location_label or f"Lat {latitude:.2f}, Lon {longitude:.2f}",
            wind_speed=parsed["wind_speed"],
            wind_direction=parsed["wind_direction"],
            temperature=parsed["temperature"],
            atmospheric_pressure=parsed["atmospheric_pressure"],
            relative_humidity=parsed["relative_humidity"],
            data_source="open-meteo-live",
            recorded_at=parsed["recorded_at"],
        )
        return LiveWeatherResponse(
            record=WeatherRecordResponse.model_validate(record),
            api_available=True,
            message="Live meteorological data retrieved from Open-Meteo.",
            hourly_preview=hourly,
        )

    # Fallback to latest stored record if Open-Meteo is unreachable
    fallback = (
        db.query(WeatherRecord)
        .order_by(WeatherRecord.recorded_at.desc())
        .first()
    )
    if fallback is None:
        fallback = save_weather_record(
            db=db,
            latitude=latitude,
            longitude=longitude,
            location_label=location_label or "Fallback Baseline",
            wind_speed=7.5,
            wind_direction=230.0,
            temperature=12.0,
            atmospheric_pressure=1013.25,
            relative_humidity=72.0,
            data_source="synthetic-demo",
        )
    return LiveWeatherResponse(
        record=WeatherRecordResponse.model_validate(fallback),
        api_available=False,
        message=error_msg or "Open-Meteo unavailable; displaying latest stored weather record.",
        hourly_preview=[],
    )


@router.post("/manual", response_model=WeatherRecordResponse)
def submit_manual_weather(
    payload: WeatherInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    record = save_weather_record(
        db=db,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_label=payload.location_label or "Manual Weather Entry",
        wind_speed=payload.wind_speed,
        wind_direction=payload.wind_direction,
        temperature=payload.temperature,
        atmospheric_pressure=payload.atmospheric_pressure,
        relative_humidity=payload.relative_humidity,
        data_source="manual-input",
    )
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action="Manual Weather Recorded",
            details=f"Recorded manual weather ({payload.wind_speed} m/s) at {record.location_label}",
            category="weather",
        )
    )
    db.commit()
    return WeatherRecordResponse.model_validate(record)


@router.get("/history", response_model=List[WeatherRecordResponse])
def get_weather_history(
    limit: int = Query(default=24, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    records = (
        db.query(WeatherRecord)
        .order_by(WeatherRecord.recorded_at.desc())
        .limit(limit)
        .all()
    )
    return [WeatherRecordResponse.model_validate(r) for r in reversed(records)]
