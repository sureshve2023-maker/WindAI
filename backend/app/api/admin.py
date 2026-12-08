from pathlib import Path
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
import pandas as pd
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.core.config import settings
from app.database.session import get_db
from app.ml.pipeline import train_and_evaluate
from app.models.db_models import ActivityLog, ModelMetric, Prediction, Turbine, User
from app.schemas.admin import ActivityLogResponse, AdminOverviewResponse, DatasetConfigUpdate
from app.schemas.auth import UserResponse, UserUpdateAdmin
from app.services.weather_service import fetch_open_meteo_current_and_forecast

router = APIRouter(prefix="/admin", tags=["Administration"])


@router.get("/overview", response_model=AdminOverviewResponse)
async def get_admin_overview(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    dataset_file = Path(settings.DATASET_PATH)
    dataset_exists = dataset_file.exists()
    dataset_rows = None
    if dataset_exists:
        try:
            dataset_rows = int(len(pd.read_csv(dataset_file)))
        except Exception:
            dataset_rows = None

    latest_metric = (
        db.query(ModelMetric)
        .filter(ModelMetric.is_primary.is_(True))
        .order_by(ModelMetric.trained_at.desc())
        .first()
    )

    payload, _ = await fetch_open_meteo_current_and_forecast(
        latitude=settings.DEFAULT_LATITUDE,
        longitude=settings.DEFAULT_LONGITUDE,
        forecast_days=1,
    )
    api_status = "Connected (Open-Meteo)" if payload is not None else "Offline / Fallback"

    logs = db.query(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(15).all()
    users_map = {u.id: u.email for u in db.query(User).all()}

    return AdminOverviewResponse(
        total_users=db.query(User).count(),
        total_turbines=db.query(Turbine).count(),
        total_predictions=db.query(Prediction).count(),
        dataset_path=str(dataset_file),
        dataset_exists=dataset_exists,
        dataset_rows=dataset_rows,
        model_trained=Path(settings.MODEL_PATH).exists(),
        model_name=latest_metric.model_name if latest_metric else None,
        model_r2=latest_metric.r2_score if latest_metric else None,
        api_connection_status=api_status,
        recent_activity=[
            ActivityLogResponse(
                id=log.id,
                user_id=log.user_id,
                user_email=users_map.get(log.user_id),
                action=log.action,
                details=log.details,
                category=log.category,
                created_at=log.created_at,
            )
            for log in logs
        ],
    )


@router.get("/users", response_model=List[UserResponse])
def list_users(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    users = db.query(User).order_by(User.id.asc()).all()
    return [UserResponse.model_validate(u) for u in users]


@router.patch("/users/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    payload: UserUpdateAdmin,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if user.id == admin_user.id and payload.is_active is False:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot deactivate your own administrator account.",
        )

    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(user, k, v)

    db.add(
        ActivityLog(
            user_id=admin_user.id,
            action="User Updated by Admin",
            details=f"Updated user {user.email}: {updates}",
            category="admin",
        )
    )
    db.commit()
    db.refresh(user)
    return UserResponse.model_validate(user)


@router.post("/dataset")
def update_dataset_config(
    payload: DatasetConfigUpdate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    candidate = Path(payload.dataset_path)
    if not candidate.is_absolute():
        candidate = Path(__file__).resolve().parents[2] / candidate
    if not candidate.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dataset file not found at: {candidate}",
        )

    settings.DATASET_PATH = str(candidate)
    bundle = train_and_evaluate(db=db, dataset_path=str(candidate))
    db.add(
        ActivityLog(
            user_id=admin_user.id,
            action="Dataset Configured & Model Retrained",
            details=f"Switched dataset to {candidate.name} (R²={bundle['metrics']['r2_score']:.4f})",
            category="admin",
        )
    )
    db.commit()
    return {
        "message": "Dataset updated and model retrained successfully.",
        "dataset_path": str(candidate),
        "metrics": bundle["metrics"],
    }
