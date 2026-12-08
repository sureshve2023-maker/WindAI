from typing import List, Optional
from app.schemas.prediction import RecommendationItem


def generate_recommendations(
    wind_speed: float,
    predicted_power_kw: float,
    rated_power_kw: float = 2000.0,
    cut_in_speed_ms: float = 3.0,
    cut_out_speed_ms: float = 25.0,
    model_r2: Optional[float] = None,
    weather_api_available: bool = True,
) -> List[RecommendationItem]:
    """Rule-based energy management recommendations using actual inputs and model outputs."""
    items: List[RecommendationItem] = []

    if wind_speed < cut_in_speed_ms:
        items.append(
            RecommendationItem(
                severity="Information",
                title="Below Cut-In Wind Speed",
                message=(
                    f"Current wind speed ({wind_speed:.1f} m/s) is below the turbine cut-in threshold "
                    f"({cut_in_speed_ms:.1f} m/s). Expected energy generation is zero or negligible."
                ),
                rule_code="LOW_WIND_CUT_IN",
            )
        )
    elif wind_speed < 6.0:
        items.append(
            RecommendationItem(
                severity="Information",
                title="Low Wind Generation Regime",
                message=(
                    f"Wind speed ({wind_speed:.1f} m/s) is modest. Expected energy generation is low "
                    f"({predicted_power_kw:.1f} kW); schedule non-urgent auxiliary loads during higher-wind windows."
                ),
                rule_code="LOW_WIND_GENERATION",
            )
        )
    elif wind_speed <= 15.0:
        load_pct = (predicted_power_kw / rated_power_kw * 100.0) if rated_power_kw > 0 else 0.0
        items.append(
            RecommendationItem(
                severity="Information",
                title="Favorable Operating Conditions",
                message=(
                    f"Moderate wind speed ({wind_speed:.1f} m/s) supports normal generation at ~{load_pct:.1f}% "
                    f"of rated capacity ({predicted_power_kw:.1f} kW)."
                ),
                rule_code="MODERATE_WIND_NORMAL",
            )
        )
    elif wind_speed <= cut_out_speed_ms:
        items.append(
            RecommendationItem(
                severity="Warning",
                title="High Wind Speed Advisory",
                message=(
                    f"Wind speed ({wind_speed:.1f} m/s) is elevated. Review turbine operating limits "
                    f"and manufacturer pitch/overspeed specifications."
                ),
                rule_code="HIGH_WIND_LIMITS",
            )
        )
    else:
        items.append(
            RecommendationItem(
                severity="Critical",
                title="Cut-Out Wind Speed Exceeded",
                message=(
                    f"Wind speed ({wind_speed:.1f} m/s) exceeds the configured cut-out threshold "
                    f"({cut_out_speed_ms:.1f} m/s). Turbine should remain in protective idle/cut-out state per manufacturer limits."
                ),
                rule_code="CUT_OUT_EXCEEDED",
            )
        )

    if model_r2 is not None and model_r2 < 0.75:
        items.append(
            RecommendationItem(
                severity="Warning",
                title="Model Accuracy Below Target",
                message=(
                    f"Current model R² ({model_r2:.3f}) is below 0.75. Recommend adding more historical "
                    "training data and retraining the Random Forest model."
                ),
                rule_code="POOR_MODEL_R2",
            )
        )

    if not weather_api_available:
        items.append(
            RecommendationItem(
                severity="Warning",
                title="Live Weather API Unavailable",
                message=(
                    "Open-Meteo weather API is currently unreachable. Recommend using manual weather inputs "
                    "or recent historical dataset records."
                ),
                rule_code="WEATHER_API_OFFLINE",
            )
        )

    return items
