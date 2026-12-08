from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class TurbineBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    location_name: str = Field(..., min_length=2, max_length=160)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    rated_power_kw: float = Field(..., gt=0.0, le=25000.0)
    cut_in_speed_ms: float = Field(default=3.0, ge=0.5, le=10.0)
    rated_speed_ms: float = Field(default=12.5, ge=5.0, le=25.0)
    cut_out_speed_ms: float = Field(default=25.0, ge=15.0, le=40.0)
    status_override: Optional[str] = Field(default=None, pattern="^(Maintenance)?$")
    notes: Optional[str] = Field(default=None, max_length=1000)


class TurbineCreate(TurbineBase):
    pass


class TurbineUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    location_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    rated_power_kw: Optional[float] = Field(default=None, gt=0.0, le=25000.0)
    cut_in_speed_ms: Optional[float] = Field(default=None, ge=0.5, le=10.0)
    rated_speed_ms: Optional[float] = Field(default=None, ge=5.0, le=25.0)
    cut_out_speed_ms: Optional[float] = Field(default=None, ge=15.0, le=40.0)
    status_override: Optional[str] = Field(default=None, pattern="^(Maintenance)?$")
    notes: Optional[str] = Field(default=None, max_length=1000)


class TurbineResponse(TurbineBase):
    id: int
    operational_status: str
    status_reason: str
    predicted_power_kw: Optional[float] = None
    latest_wind_speed: Optional[float] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
