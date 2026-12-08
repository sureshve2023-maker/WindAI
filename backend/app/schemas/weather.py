from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class WeatherInput(BaseModel):
    latitude: float = Field(default=55.6761, ge=-90.0, le=90.0)
    longitude: float = Field(default=12.5683, ge=-180.0, le=180.0)
    location_label: Optional[str] = Field(default="Manual Entry", max_length=160)
    wind_speed: float = Field(..., ge=0.0, le=60.0)
    wind_direction: float = Field(..., ge=0.0, le=360.0)
    temperature: float = Field(..., ge=-50.0, le=60.0)
    atmospheric_pressure: float = Field(..., ge=850.0, le=1100.0)
    relative_humidity: float = Field(..., ge=0.0, le=100.0)


class WeatherRecordResponse(BaseModel):
    id: int
    latitude: float
    longitude: float
    location_label: Optional[str]
    wind_speed: float
    wind_direction: float
    temperature: float
    atmospheric_pressure: float
    relative_humidity: float
    data_source: str
    recorded_at: datetime

    model_config = {"from_attributes": True}


class LiveWeatherResponse(BaseModel):
    record: WeatherRecordResponse
    api_available: bool
    message: str
    hourly_preview: List[dict] = []
