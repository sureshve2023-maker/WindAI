from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.db_models import WeatherRecord


async def fetch_open_meteo_current_and_forecast(
    latitude: float,
    longitude: float,
    forecast_days: int = 7,
) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """Fetch live current weather and hourly forecast from Open-Meteo."""
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m",
        "hourly": "temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m",
        "wind_speed_unit": "ms",
        "forecast_days": forecast_days,
        "timezone": "UTC",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(settings.OPEN_METEO_BASE_URL, params=params)
            resp.raise_for_status()
            return resp.json(), None
    except Exception as exc:
        return None, f"Open-Meteo API unreachable: {exc}"


def parse_current_weather(payload: Dict[str, Any]) -> Dict[str, Any]:
    current = payload.get("current", {})
    time_str = current.get("time")
    recorded_at = (
        datetime.fromisoformat(time_str.replace("Z", "+00:00")).replace(tzinfo=timezone.utc)
        if time_str
        else datetime.now(timezone.utc)
    )
    return {
        "wind_speed": float(current.get("wind_speed_10m", 0.0)),
        "wind_direction": float(current.get("wind_direction_10m", 0.0)) % 360.0,
        "temperature": float(current.get("temperature_2m", 15.0)),
        "atmospheric_pressure": float(current.get("surface_pressure", 1013.25)),
        "relative_humidity": float(current.get("relative_humidity_2m", 70.0)),
        "recorded_at": recorded_at,
    }


def parse_hourly_forecast(payload: Dict[str, Any], limit_hours: int = 24) -> List[Dict[str, Any]]:
    hourly = payload.get("hourly", {})
    times = hourly.get("time", [])[:limit_hours]
    ws_list = hourly.get("wind_speed_10m", [])
    wd_list = hourly.get("wind_direction_10m", [])
    temp_list = hourly.get("temperature_2m", [])
    press_list = hourly.get("surface_pressure", [])
    hum_list = hourly.get("relative_humidity_2m", [])

    points: List[Dict[str, Any]] = []
    for i, t in enumerate(times):
        points.append(
            {
                "timestamp": t,
                "wind_speed": float(ws_list[i]) if i < len(ws_list) and ws_list[i] is not None else 0.0,
                "wind_direction": (
                    float(wd_list[i]) % 360.0 if i < len(wd_list) and wd_list[i] is not None else 0.0
                ),
                "temperature": float(temp_list[i]) if i < len(temp_list) and temp_list[i] is not None else 12.0,
                "atmospheric_pressure": (
                    float(press_list[i]) if i < len(press_list) and press_list[i] is not None else 1013.25
                ),
                "relative_humidity": float(hum_list[i]) if i < len(hum_list) and hum_list[i] is not None else 70.0,
            }
        )
    return points


def save_weather_record(
    db: Session,
    latitude: float,
    longitude: float,
    location_label: Optional[str],
    wind_speed: float,
    wind_direction: float,
    temperature: float,
    atmospheric_pressure: float,
    relative_humidity: float,
    data_source: str,
    recorded_at: Optional[datetime] = None,
) -> WeatherRecord:
    record = WeatherRecord(
        latitude=latitude,
        longitude=longitude,
        location_label=location_label,
        wind_speed=wind_speed,
        wind_direction=wind_direction,
        temperature=temperature,
        atmospheric_pressure=atmospheric_pressure,
        relative_humidity=relative_humidity,
        data_source=data_source,
        recorded_at=recorded_at or datetime.now(timezone.utc),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record
