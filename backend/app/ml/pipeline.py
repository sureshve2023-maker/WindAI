import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.db_models import ModelMetric
from datasets.generate_dataset import generate_wind_dataset

RAW_FEATURE_COLUMNS = [
    "wind_speed",
    "wind_direction",
    "temperature",
    "atmospheric_pressure",
    "relative_humidity",
]

ENGINEERED_FEATURE_COLUMNS = [
    "wind_speed",
    "wind_direction",
    "temperature",
    "atmospheric_pressure",
    "relative_humidity",
    "wind_dir_sin",
    "wind_dir_cos",
    "air_density",
    "wind_speed_cubed",
    "wind_power_density_proxy",
]

TARGET_COLUMN = "active_power_kw"

_cached_bundle: Optional[Dict[str, Any]] = None


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """Create physical aerodynamic features from raw meteorological inputs."""
    data = df.copy()
    dir_rad = np.deg2rad(data["wind_direction"].astype(float))
    temp_k = data["temperature"].astype(float) + 273.15
    pressure_pa = data["atmospheric_pressure"].astype(float) * 100.0
    wind_speed = data["wind_speed"].astype(float)

    data["wind_dir_sin"] = np.sin(dir_rad)
    data["wind_dir_cos"] = np.cos(dir_rad)
    data["air_density"] = pressure_pa / (287.05 * temp_k)
    data["wind_speed_cubed"] = wind_speed ** 3
    data["wind_power_density_proxy"] = 0.5 * data["air_density"] * data["wind_speed_cubed"]
    return data[ENGINEERED_FEATURE_COLUMNS]


def clean_dataset(df: pd.DataFrame) -> Tuple[pd.DataFrame, int]:
    """Drop missing values and filter physically invalid records."""
    initial_count = len(df)
    required = RAW_FEATURE_COLUMNS + [TARGET_COLUMN]
    cleaned = df.dropna(subset=required).copy()
    for col in required:
        cleaned[col] = pd.to_numeric(cleaned[col], errors="coerce")
    cleaned = cleaned.dropna(subset=required)
    cleaned = cleaned[
        (cleaned["wind_speed"] >= 0.0)
        & (cleaned["wind_speed"] <= 60.0)
        & (cleaned["wind_direction"] >= 0.0)
        & (cleaned["wind_direction"] <= 360.0)
        & (cleaned["temperature"] >= -50.0)
        & (cleaned["temperature"] <= 60.0)
        & (cleaned["atmospheric_pressure"] >= 850.0)
        & (cleaned["atmospheric_pressure"] <= 1100.0)
        & (cleaned["relative_humidity"] >= 0.0)
        & (cleaned["relative_humidity"] <= 100.0)
        & (cleaned[TARGET_COLUMN] >= 0.0)
    ]
    removed_count = initial_count - len(cleaned)
    return cleaned.reset_index(drop=True), removed_count


def ensure_dataset_exists(dataset_path: Optional[Path] = None) -> Path:
    """Ensure a dataset CSV exists; generate the synthetic educational dataset if missing."""
    path = Path(dataset_path or settings.DATASET_PATH)
    if not path.exists():
        generate_wind_dataset(path)
    return path


def train_and_evaluate(
    db: Optional[Session] = None,
    dataset_path: Optional[str] = None,
    model_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Train Random Forest & Linear Regression baseline, evaluate on test split, and persist via Joblib."""
    global _cached_bundle

    resolved_dataset = ensure_dataset_exists(Path(dataset_path) if dataset_path else None)
    resolved_model_path = Path(model_path or settings.MODEL_PATH)
    resolved_model_path.parent.mkdir(parents=True, exist_ok=True)

    raw_df = pd.read_csv(resolved_dataset)
    dataset_source = (
        str(raw_df["dataset_source"].iloc[0])
        if "dataset_source" in raw_df.columns and len(raw_df) > 0
        else resolved_dataset.name
    )

    cleaned_df, removed_rows = clean_dataset(raw_df)
    if len(cleaned_df) < 50:
        raise ValueError(f"Insufficient valid rows ({len(cleaned_df)}) to train the regression model.")

    X = engineer_features(cleaned_df)
    y = cleaned_df[TARGET_COLUMN].astype(float)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    rf_model = RandomForestRegressor(
        n_estimators=150,
        max_depth=16,
        min_samples_leaf=2,
        random_state=42,
        n_jobs=-1,
    )
    rf_model.fit(X_train, y_train)
    rf_preds = rf_model.predict(X_test)

    rf_mae = float(mean_absolute_error(y_test, rf_preds))
    rf_rmse = float(np.sqrt(mean_squared_error(y_test, rf_preds)))
    rf_r2 = float(r2_score(y_test, rf_preds))

    baseline_model = LinearRegression()
    baseline_model.fit(X_train, y_train)
    base_preds = baseline_model.predict(X_test)

    base_mae = float(mean_absolute_error(y_test, base_preds))
    base_rmse = float(np.sqrt(mean_squared_error(y_test, base_preds)))
    base_r2 = float(r2_score(y_test, base_preds))

    feature_importances = {
        col: round(float(imp), 4)
        for col, imp in zip(ENGINEERED_FEATURE_COLUMNS, rf_model.feature_importances_)
    }
    trained_at = datetime.now(timezone.utc)

    bundle = {
        "model": rf_model,
        "baseline_model": baseline_model,
        "model_name": "RandomForestRegressor",
        "feature_columns": ENGINEERED_FEATURE_COLUMNS,
        "reference_rated_kw": 2000.0,
        "trained_at": trained_at.isoformat(),
        "dataset_source": dataset_source,
        "removed_invalid_rows": removed_rows,
        "metrics": {
            "mae": round(rf_mae, 4),
            "rmse": round(rf_rmse, 4),
            "r2_score": round(rf_r2, 4),
            "training_samples": int(len(X_train)),
            "test_samples": int(len(X_test)),
            "feature_importances": feature_importances,
        },
        "baseline_metrics": {
            "model_name": "LinearRegressionBaseline",
            "mae": round(base_mae, 4),
            "rmse": round(base_rmse, 4),
            "r2_score": round(base_r2, 4),
            "training_samples": int(len(X_train)),
            "test_samples": int(len(X_test)),
        },
    }

    joblib.dump(bundle, resolved_model_path)
    _cached_bundle = bundle

    if db is not None:
        db.add(
            ModelMetric(
                model_name="RandomForestRegressor",
                is_primary=True,
                mae=bundle["metrics"]["mae"],
                rmse=bundle["metrics"]["rmse"],
                r2_score=bundle["metrics"]["r2_score"],
                training_samples=len(X_train),
                test_samples=len(X_test),
                dataset_source=dataset_source,
                feature_importances_json=json.dumps(feature_importances),
                trained_at=trained_at,
            )
        )
        db.add(
            ModelMetric(
                model_name="LinearRegressionBaseline",
                is_primary=False,
                mae=bundle["baseline_metrics"]["mae"],
                rmse=bundle["baseline_metrics"]["rmse"],
                r2_score=bundle["baseline_metrics"]["r2_score"],
                training_samples=len(X_train),
                test_samples=len(X_test),
                dataset_source=dataset_source,
                feature_importances_json=json.dumps({}),
                trained_at=trained_at,
            )
        )
        db.commit()

    return bundle


def load_model_bundle(model_path: Optional[str] = None, db: Optional[Session] = None) -> Dict[str, Any]:
    """Load the persisted Joblib model bundle, training if not yet present."""
    global _cached_bundle
    if _cached_bundle is not None:
        return _cached_bundle

    resolved_path = Path(model_path or settings.MODEL_PATH)
    if not resolved_path.exists():
        return train_and_evaluate(db=db, model_path=str(resolved_path))

    _cached_bundle = joblib.load(resolved_path)
    return _cached_bundle


def predict_power(
    wind_speed: float,
    wind_direction: float,
    temperature: float,
    atmospheric_pressure: float,
    relative_humidity: float,
    rated_power_kw: float = 2000.0,
    cut_in_speed_ms: float = 3.0,
    cut_out_speed_ms: float = 25.0,
    status_override: Optional[str] = None,
    db: Optional[Session] = None,
) -> Dict[str, Any]:
    """Run ML prediction using the trained Random Forest model and apply turbine envelope."""
    bundle = load_model_bundle(db=db)
    rf_model: RandomForestRegressor = bundle["model"]
    reference_rated = float(bundle.get("reference_rated_kw", 2000.0))

    input_df = pd.DataFrame(
        [
            {
                "wind_speed": wind_speed,
                "wind_direction": wind_direction,
                "temperature": temperature,
                "atmospheric_pressure": atmospheric_pressure,
                "relative_humidity": relative_humidity,
            }
        ]
    )
    X_input = engineer_features(input_df)
    raw_pred_kw = float(rf_model.predict(X_input)[0])

    # Estimate uncertainty from individual trees in the Random Forest
    tree_preds = np.array([float(est.predict(X_input.to_numpy())[0]) for est in rf_model.estimators_])
    tree_std_kw = float(np.std(tree_preds))

    scale_factor = rated_power_kw / reference_rated if reference_rated > 0 else 1.0
    scaled_pred_kw = max(0.0, raw_pred_kw * scale_factor)
    scaled_std_kw = max(0.0, tree_std_kw * scale_factor)

    if status_override == "Maintenance":
        final_power_kw = 0.0
    elif wind_speed < cut_in_speed_ms or wind_speed > cut_out_speed_ms:
        final_power_kw = 0.0
    else:
        final_power_kw = min(scaled_pred_kw, rated_power_kw)

    return {
        "predicted_power_kw": round(final_power_kw, 2),
        "raw_model_power_kw": round(max(0.0, raw_pred_kw), 2),
        "uncertainty_std_kw": round(scaled_std_kw, 2),
        "model_name": bundle.get("model_name", "RandomForestRegressor"),
        "model_r2": bundle.get("metrics", {}).get("r2_score"),
    }


def get_validation_sample(dataset_path: Optional[str] = None, limit: int = 24) -> List[Dict[str, Any]]:
    """Return actual vs predicted power on a slice of the cleaned test dataset."""
    bundle = load_model_bundle()
    rf_model: RandomForestRegressor = bundle["model"]
    resolved_dataset = ensure_dataset_exists(Path(dataset_path) if dataset_path else None)
    raw_df = pd.read_csv(resolved_dataset)
    cleaned_df, _ = clean_dataset(raw_df)
    if len(cleaned_df) == 0:
        return []

    sample_df = cleaned_df.tail(limit).copy()
    X_sample = engineer_features(sample_df)
    preds = rf_model.predict(X_sample)

    results: List[Dict[str, Any]] = []
    for idx, (_, row) in enumerate(sample_df.iterrows()):
        ts = str(row.get("timestamp", f"Sample {idx + 1}"))
        results.append(
            {
                "label": ts[:16].replace("T", " "),
                "wind_speed": round(float(row["wind_speed"]), 2),
                "actual_power_kw": round(float(row[TARGET_COLUMN]), 2),
                "predicted_power_kw": round(max(0.0, float(preds[idx])), 2),
            }
        )
    return results
