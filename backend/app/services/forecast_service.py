from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional
import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import settings
from app.ml.pipeline import clean_dataset, ensure_dataset_exists, predict_power
from app.models.db_models import Turbine
from app.schemas.prediction import ForecastPoint, ForecastResponse
from app.services.weather_service import (
    fetch_open_meteo_current_and_forecast,
    parse_hourly_forecast,
)


async def generate_forecast(
    db: Session,
    horizon: str,
    latitude: float,
    longitude: float,
    turbine_id: Optional[int] = None,
) -> ForecastResponse:
    """Generate 24h, 7d, or 30d power forecast using live weather forecasts or labelled historical patterns."""
    turbine = db.query(Turbine).filter(Turbine.id == turbine_id).first() if turbine_id else None
    rated_kw = turbine.rated_power_kw if turbine else 2000.0
    cut_in = turbine.cut_in_speed_ms if turbine else 3.0
    cut_out = turbine.cut_out_speed_ms if turbine else 25.0
    status_override = turbine.status_override if turbine else None
    turbine_name = turbine.name if turbine else "Reference 2.0 MW Turbine"

    points: List[ForecastPoint] = []
    data_source = "open-meteo-forecast"
    uncertainty_note = ""

    if horizon in ("24h", "7d"):
        days = 1 if horizon == "24h" else 7
        payload, err = await fetch_open_meteo_current_and_forecast(
            latitude=latitude, longitude=longitude, forecast_days=days
        )
        if payload is not None:
            hourly = parse_hourly_forecast(payload, limit_hours=24 if horizon == "24h" else 168)
            if horizon == "24h":
                step_hours = 1.0
                selected = hourly
                uncertainty_note = (
                    "24-hour forecast uses live Open-Meteo hourly meteorological predictions "
                    "combined with Random Forest tree-ensemble variance (±1.96σ)."
                )
            else:
                # Aggregate 6-hour blocks for 7-day chart clarity (28 points)
                step_hours = 6.0
                selected = []
                for i in range(0, len(hourly), 6):
                    chunk = hourly[i : i + 6]
                    if not chunk:
                        continue
                    selected.append(
                        {
                            "timestamp": chunk[0]["timestamp"],
                            "wind_speed": float(np.mean([c["wind_speed"] for c in chunk])),
                            "wind_direction": float(np.mean([c["wind_direction"] for c in chunk])),
                            "temperature": float(np.mean([c["temperature"] for c in chunk])),
                            "atmospheric_pressure": float(np.mean([c["atmospheric_pressure"] for c in chunk])),
                            "relative_humidity": float(np.mean([c["relative_humidity"] for c in chunk])),
                        }
                    )
                uncertainty_note = (
                    "7-day forecast uses Open-Meteo 7-day numerical weather predictions aggregated "
                    "in 6-hour intervals. Meteorological uncertainty increases beyond 72 hours."
                )

            for item in selected:
                pred = predict_power(
                    wind_speed=item["wind_speed"],
                    wind_direction=item["wind_direction"],
                    temperature=item["temperature"],
                    atmospheric_pressure=item["atmospheric_pressure"],
                    relative_humidity=item["relative_humidity"],
                    rated_power_kw=rated_kw,
                    cut_in_speed_ms=cut_in,
                    cut_out_speed_ms=cut_out,
                    status_override=status_override,
                    db=db,
                )
                p_kw = pred["predicted_power_kw"]
                margin = max(15.0, 1.96 * pred["uncertainty_std_kw"])
                min_kw = round(max(0.0, p_kw - margin), 2)
                max_kw = round(min(rated_kw, p_kw + margin), 2)
                ts_label = item["timestamp"][5:16].replace("T", " ")
                points.append(
                    ForecastPoint(
                        timestamp=item["timestamp"],
                        label=ts_label,
                        wind_speed=round(item["wind_speed"], 2),
                        wind_direction=round(item["wind_direction"], 1),
                        temperature=round(item["temperature"], 1),
                        atmospheric_pressure=round(item["atmospheric_pressure"], 1),
                        relative_humidity=round(item["relative_humidity"], 1),
                        predicted_power_kw=p_kw,
                        estimated_energy_kwh=round(p_kw * step_hours, 2),
                        min_expected_kw=min_kw,
                        max_expected_kw=max_kw,
                        source_type="open-meteo-forecast",
                    )
                )
        else:
            # Fallback to historical pattern when Open-Meteo is unreachable
            data_source = "historical-pattern-fallback"
            uncertainty_note = (
                f"Live weather API unavailable ({err}). Showing historical-pattern baseline estimate "
                "derived from the cleaned training dataset."
            )
            points = _build_historical_pattern_points(
                db=db,
                count=24 if horizon == "24h" else 28,
                step_hours=1.0 if horizon == "24h" else 6.0,
                rated_kw=rated_kw,
                cut_in=cut_in,
                cut_out=cut_out,
                status_override=status_override,
                source_type="historical-pattern-fallback",
            )
    else:
        # 30-day horizon: Open-Meteo does not provide 30-day deterministic forecasts
        data_source = "historical-pattern-scenario"
        uncertainty_note = (
            "30-day numerical weather forecasts are not available from Open-Meteo. "
            "This outlook is a labelled historical-pattern scenario estimate computed from "
            "daily historical meteorological distributions and the trained Random Forest model."
        )
        points = _build_historical_pattern_points(
            db=db,
            count=30,
            step_hours=24.0,
            rated_kw=rated_kw,
            cut_in=cut_in,
            cut_out=cut_out,
            status_override=status_override,
            source_type="historical-pattern-scenario",
        )

    powers = [p.predicted_power_kw for p in points] or [0.0]
    total_energy = round(sum(p.estimated_energy_kwh for p in points), 2)
    avg_power = round(float(np.mean(powers)), 2)
    max_exp = round(max(p.max_expected_kw for p in points), 2) if points else 0.0
    min_exp = round(min(p.min_expected_kw for p in points), 2) if points else 0.0

    return ForecastResponse(
        horizon=horizon,
        latitude=latitude,
        longitude=longitude,
        turbine_id=turbine.id if turbine else None,
        turbine_name=turbine_name,
        data_source=data_source,
        uncertainty_note=uncertainty_note,
        total_estimated_energy_kwh=total_energy,
        average_power_kw=avg_power,
        max_expected_kw=max_exp,
        min_expected_kw=min_exp,
        points=points,
    )


def _build_historical_pattern_points(
    db: Session,
    count: int,
    step_hours: float,
    rated_kw: float,
    cut_in: float,
    cut_out: float,
    status_override: Optional[str],
    source_type: str,
) -> List[ForecastPoint]:
    dataset_path = ensure_dataset_exists(Path(settings.DATASET_PATH))
    raw_df = pd.read_csv(dataset_path)
    cleaned_df, _ = clean_dataset(raw_df)

    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    points: List[ForecastPoint] = []
    block_size = max(1, len(cleaned_df) // count)

    for i in range(count):
        start_idx = (i * block_size) % len(cleaned_df)
        end_idx = min(len(cleaned_df), start_idx + max(6, int(step_hours)))
        slice_df = cleaned_df.iloc[start_idx:end_idx]

        ws = float(slice_df["wind_speed"].mean())
        wd = float(slice_df["wind_direction"].mean())
        temp = float(slice_df["temperature"].mean())
        press = float(slice_df["atmospheric_pressure"].mean())
        hum = float(slice_df["relative_humidity"].mean())

        pred = predict_power(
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
        p_kw = pred["predicted_power_kw"]
        # Wider uncertainty band for historical scenario estimates
        margin = max(45.0, 2.5 * pred["uncertainty_std_kw"] + 0.12 * p_kw)
        ts = now + timedelta(hours=step_hours * (i + 1))
        label = ts.strftime("%m-%d") if step_hours >= 24 else ts.strftime("%m-%d %H:%M")

        points.append(
            ForecastPoint(
                timestamp=ts.isoformat(),
                label=label,
                wind_speed=round(ws, 2),
                wind_direction=round(wd, 1),
                temperature=round(temp, 1),
                atmospheric_pressure=round(press, 1),
                relative_humidity=round(hum, 1),
                predicted_power_kw=p_kw,
                estimated_energy_kwh=round(p_kw * step_hours, 2),
                min_expected_kw=round(max(0.0, p_kw - margin), 2),
                max_expected_kw=round(min(rated_kw, p_kw + margin), 2),
                source_type=source_type,
            )
        )
    return points
