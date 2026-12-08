from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class PredictionRequest(BaseModel):
    wind_speed: float = Field(..., ge=0.0, le=60.0, description="Wind speed in m/s")
    wind_direction: float = Field(..., ge=0.0, le=360.0, description="Wind direction in degrees (0-360)")
    temperature: float = Field(..., ge=-50.0, le=60.0, description="Ambient temperature in °C")
    atmospheric_pressure: float = Field(..., ge=850.0, le=1100.0, description="Atmospheric pressure in hPa")
    relative_humidity: float = Field(..., ge=0.0, le=100.0, description="Relative humidity in %")
    duration_hours: float = Field(default=1.0, gt=0.0, le=720.0, description="Duration in hours for energy estimation")
    turbine_id: Optional[int] = Field(default=None, description="Optional target turbine ID")
    data_source: str = Field(default="manual-input", max_length=64)


class RecommendationItem(BaseModel):
    severity: str  # "Information" | "Warning" | "Critical"
    title: str
    message: str
    rule_code: str


class PredictionResponse(BaseModel):
    id: int
    turbine_id: Optional[int]
    turbine_name: Optional[str] = None
    wind_speed: float
    wind_direction: float
    temperature: float
    atmospheric_pressure: float
    relative_humidity: float
    predicted_power_kw: float
    duration_hours: float
    estimated_energy_kwh: float
    capacity_factor_pct: Optional[float] = None
    model_name: str
    data_source: str
    status: str
    created_at: datetime
    recommendations: List[RecommendationItem] = []


class ForecastPoint(BaseModel):
    timestamp: str
    label: str
    wind_speed: float
    wind_direction: float
    temperature: float
    atmospheric_pressure: float
    relative_humidity: float
    predicted_power_kw: float
    estimated_energy_kwh: float
    min_expected_kw: float
    max_expected_kw: float
    source_type: str


class ForecastResponse(BaseModel):
    horizon: str  # "24h" | "7d" | "30d"
    latitude: float
    longitude: float
    turbine_id: Optional[int]
    turbine_name: Optional[str]
    data_source: str
    uncertainty_note: str
    total_estimated_energy_kwh: float
    average_power_kw: float
    max_expected_kw: float
    min_expected_kw: float
    points: List[ForecastPoint]


class ModelMetricResponse(BaseModel):
    id: int
    model_name: str
    is_primary: bool
    mae: float
    rmse: float
    r2_score: float
    training_samples: int
    test_samples: int
    dataset_source: str
    feature_importances: Dict[str, float] = {}
    trained_at: datetime
