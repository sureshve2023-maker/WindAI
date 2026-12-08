from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class ActivityLogResponse(BaseModel):
    id: int
    user_id: Optional[int]
    user_email: Optional[str] = None
    action: str
    details: str
    category: str
    created_at: datetime


class DatasetConfigUpdate(BaseModel):
    dataset_path: str = Field(..., min_length=3, max_length=500)


class AdminOverviewResponse(BaseModel):
    total_users: int
    total_turbines: int
    total_predictions: int
    dataset_path: str
    dataset_exists: bool
    dataset_rows: Optional[int]
    model_trained: bool
    model_name: Optional[str]
    model_r2: Optional[float]
    api_connection_status: str
    recent_activity: List[ActivityLogResponse]
