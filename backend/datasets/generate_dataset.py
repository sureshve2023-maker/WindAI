"""Generate a realistic, clearly labelled synthetic educational wind turbine dataset.

This script creates `wind_turbine_data.csv` with meteorological parameters and
active power generation (kW) following physical aerodynamic principles
(air density from temperature/pressure/humidity, cubic power curve with
cut-in/rated/cut-out regimes, and directional wake effects), plus a small
fraction of missing/invalid rows to test data-cleaning pipelines.
"""

from datetime import datetime, timedelta, timezone
from pathlib import Path
import numpy as np
import pandas as pd


def generate_wind_dataset(
    output_path: Path,
    num_samples: int = 2500,
    rated_power_kw: float = 2000.0,
    seed: int = 42,
) -> Path:
    rng = np.random.default_rng(seed)
    start_time = datetime(2025, 1, 1, 0, 0, tzinfo=timezone.utc)
    timestamps = [start_time + timedelta(hours=i) for i in range(num_samples)]

    hours = np.arange(num_samples)
    # Diurnal + synoptic wind speed pattern (Weibull-like positive distribution)
    base_wind = rng.weibull(2.1, size=num_samples) * 7.8
    seasonal_mod = 1.5 * np.sin(2 * np.pi * hours / (24 * 30)) + 0.8 * np.sin(2 * np.pi * hours / 24)
    wind_speed = np.clip(base_wind + seasonal_mod, 0.2, 28.0)

    # Prevailing westerly/south-westerly wind with smooth drift
    wind_direction = (220.0 + 55.0 * np.sin(2 * np.pi * hours / 168) + rng.normal(0, 28, num_samples)) % 360.0

    # Temperature (°C) with diurnal cycle
    temperature = 11.0 + 7.5 * np.sin(2 * np.pi * hours / 24 - 1.2) + rng.normal(0, 3.0, num_samples)
    temperature = np.clip(temperature, -12.0, 35.0)

    # Atmospheric pressure (hPa)
    atmospheric_pressure = 1013.25 + 10.0 * np.sin(2 * np.pi * hours / 120) + rng.normal(0, 4.5, num_samples)
    atmospheric_pressure = np.clip(atmospheric_pressure, 975.0, 1045.0)

    # Relative humidity (%) inversely correlated with temperature
    relative_humidity = 78.0 - 1.2 * (temperature - 10.0) + rng.normal(0, 8.0, num_samples)
    relative_humidity = np.clip(relative_humidity, 18.0, 99.0)

    # Air density correction (ideal gas approximation with humidity adjustment)
    temp_kelvin = temperature + 273.15
    pressure_pa = atmospheric_pressure * 100.0
    air_density = pressure_pa / (287.05 * temp_kelvin) * (1.0 - 0.0002 * relative_humidity)
    density_factor = air_density / 1.225

    # Directional efficiency factor (mild terrain/wake effect around 60 deg)
    dir_rad = np.deg2rad(wind_direction - 240.0)
    directional_factor = 0.96 + 0.04 * np.cos(dir_rad)

    # Physical turbine power curve: cut-in=3.0 m/s, rated=12.5 m/s, cut-out=25.0 m/s
    active_power = np.zeros(num_samples, dtype=float)
    for i, ws in enumerate(wind_speed):
        if ws < 3.0 or ws > 25.0:
            power = 0.0
        elif ws < 12.5:
            # Smooth S-curve / cubic transition between cut-in and rated speed
            norm = (ws - 3.0) / (12.5 - 3.0)
            power = rated_power_kw * (norm ** 2.65) * density_factor[i] * directional_factor[i]
        else:
            power = rated_power_kw * (0.98 + 0.02 * directional_factor[i])
        noise = rng.normal(0, 28.0 if power > 0 else 2.0)
        active_power[i] = float(np.clip(power + noise, 0.0, rated_power_kw * 1.03))

    df = pd.DataFrame(
        {
            "timestamp": [ts.isoformat() for ts in timestamps],
            "wind_speed": np.round(wind_speed, 3),
            "wind_direction": np.round(wind_direction, 2),
            "temperature": np.round(temperature, 2),
            "atmospheric_pressure": np.round(atmospheric_pressure, 2),
            "relative_humidity": np.round(relative_humidity, 2),
            "active_power_kw": np.round(active_power, 2),
            "dataset_source": "synthetic-educational-v1",
        }
    )

    # Inject a small number of missing/invalid rows to verify cleaning pipeline
    dirty_indices = rng.choice(num_samples, size=25, replace=False)
    df.loc[dirty_indices[:10], "wind_speed"] = np.nan
    df.loc[dirty_indices[10:18], "temperature"] = np.nan
    df.loc[dirty_indices[18:22], "active_power_kw"] = -50.0
    df.loc[dirty_indices[22:], "atmospheric_pressure"] = np.nan

    output_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(output_path, index=False)
    return output_path


if __name__ == "__main__":
    target = Path(__file__).resolve().parent / "wind_turbine_data.csv"
    path = generate_wind_dataset(target)
    print(f"Generated synthetic educational dataset at: {path}")
