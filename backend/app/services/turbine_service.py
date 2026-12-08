from typing import Optional, Tuple
from app.models.db_models import Turbine


def evaluate_turbine_status(
    turbine: Turbine,
    wind_speed: Optional[float],
) -> Tuple[str, str]:
    """Compute simulated operational status from configured rules and weather data."""
    if turbine.status_override == "Maintenance":
        return "Maintenance", "Configured in Maintenance mode by operator."

    if wind_speed is None:
        return "Idle", "No recent weather wind-speed measurement available for this site."

    if wind_speed < turbine.cut_in_speed_ms:
        return (
            "Low wind",
            f"Wind speed ({wind_speed:.1f} m/s) is below cut-in threshold ({turbine.cut_in_speed_ms:.1f} m/s).",
        )

    if wind_speed > turbine.cut_out_speed_ms:
        return (
            "Idle",
            f"Wind speed ({wind_speed:.1f} m/s) exceeds cut-out safety threshold ({turbine.cut_out_speed_ms:.1f} m/s).",
        )

    return (
        "Running",
        f"Wind speed ({wind_speed:.1f} m/s) is within operating envelope ({turbine.cut_in_speed_ms:.1f}–{turbine.cut_out_speed_ms:.1f} m/s).",
    )
