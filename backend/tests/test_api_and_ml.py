import os
import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

# Ensure backend root is on sys.path
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Use an isolated test database so we don't mutate the dev database
TEST_DB_PATH = BACKEND_DIR / "test_windai.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"

from app.database.init_db import init_database
from app.database.session import SessionLocal
from app.ml.pipeline import clean_dataset, engineer_features, load_model_bundle, predict_power, train_and_evaluate
from main import app
import pandas as pd


@pytest.fixture(scope="module", autouse=True)
def setup_test_db():
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()
    db = SessionLocal()
    try:
        init_database(db)
        train_and_evaluate(db=db)
    finally:
        db.close()
    yield
    if TEST_DB_PATH.exists():
        try:
            TEST_DB_PATH.unlink()
        except PermissionError:
            pass


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _get_auth_headers(client: TestClient, email: str = "demo@windai.edu", password: str = "WindDemo2026!"):
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_ml_cleaning_and_training():
    df = pd.DataFrame(
        {
            "wind_speed": [5.0, -1.0, None, 10.0],
            "wind_direction": [180.0, 90.0, 270.0, 200.0],
            "temperature": [12.0, 15.0, 10.0, 11.0],
            "atmospheric_pressure": [1013.0, 1012.0, 1010.0, 1014.0],
            "relative_humidity": [70.0, 65.0, 80.0, 72.0],
            "active_power_kw": [250.0, 100.0, 300.0, 1100.0],
        }
    )
    cleaned, removed = clean_dataset(df)
    assert len(cleaned) == 2
    assert removed == 2

    features = engineer_features(cleaned)
    assert "air_density" in features.columns
    assert "wind_speed_cubed" in features.columns

    bundle = load_model_bundle()
    assert bundle["metrics"]["r2_score"] > 0.85
    assert bundle["metrics"]["mae"] >= 0.0
    assert bundle["metrics"]["rmse"] >= bundle["metrics"]["mae"]


def test_ml_prediction_bounds():
    low = predict_power(1.5, 180.0, 12.0, 1013.0, 70.0, rated_power_kw=2000.0, cut_in_speed_ms=3.0)
    assert low["predicted_power_kw"] == 0.0

    mid = predict_power(9.5, 220.0, 12.0, 1013.0, 70.0, rated_power_kw=2000.0, cut_in_speed_ms=3.0)
    assert 0.0 < mid["predicted_power_kw"] <= 2000.0

    high = predict_power(28.0, 220.0, 12.0, 1013.0, 70.0, rated_power_kw=2000.0, cut_out_speed_ms=25.0)
    assert high["predicted_power_kw"] == 0.0


def test_auth_and_validation(client: TestClient):
    # Protected route rejects unauthenticated requests
    assert client.get("/api/turbines").status_code == 401

    # Weak password rejected
    bad_reg = client.post(
        "/api/auth/register",
        json={"full_name": "Test User", "email": "bad@windai.edu", "password": "onlyletters"},
    )
    assert bad_reg.status_code == 422

    # Valid registration succeeds
    good_reg = client.post(
        "/api/auth/register",
        json={"full_name": "Test Operator", "email": "operator_test@windai.edu", "password": "ValidPass123"},
    )
    assert good_reg.status_code == 201
    assert "access_token" in good_reg.json()


def test_turbine_crud_and_prediction_flow(client: TestClient):
    headers = _get_auth_headers(client)

    # Create turbine
    create_resp = client.post(
        "/api/turbines",
        headers=headers,
        json={
            "name": "Test Turbine T-99",
            "location_name": "Test Offshore",
            "latitude": 56.0,
            "longitude": 11.0,
            "rated_power_kw": 2500.0,
            "cut_in_speed_ms": 3.0,
            "rated_speed_ms": 12.5,
            "cut_out_speed_ms": 25.0,
        },
    )
    assert create_resp.status_code == 201
    turbine_id = create_resp.json()["id"]

    # Invalid wind speed validation
    bad_pred = client.post(
        "/api/predictions/predict",
        headers=headers,
        json={
            "wind_speed": -5.0,
            "wind_direction": 180.0,
            "temperature": 12.0,
            "atmospheric_pressure": 1013.0,
            "relative_humidity": 70.0,
        },
    )
    assert bad_pred.status_code == 422

    # Valid prediction stored in SQLite
    pred_resp = client.post(
        "/api/predictions/predict",
        headers=headers,
        json={
            "wind_speed": 10.2,
            "wind_direction": 235.0,
            "temperature": 11.5,
            "atmospheric_pressure": 1012.0,
            "relative_humidity": 74.0,
            "duration_hours": 4.0,
            "turbine_id": turbine_id,
        },
    )
    assert pred_resp.status_code == 201
    data = pred_resp.json()
    assert data["predicted_power_kw"] > 0.0
    assert data["estimated_energy_kwh"] == pytest.approx(data["predicted_power_kw"] * 4.0, rel=1e-2)
    assert len(data["recommendations"]) >= 1

    # History contains the prediction
    hist_resp = client.get("/api/predictions/history", headers=headers)
    assert hist_resp.status_code == 200
    assert len(hist_resp.json()) >= 1

    # Analytics summary reflects stored prediction
    analytics_resp = client.get("/api/analytics/summary", headers=headers)
    assert analytics_resp.status_code == 200
    assert analytics_resp.json()["total_predictions"] >= 1

    # Delete turbine
    del_resp = client.delete(f"/api/turbines/{turbine_id}", headers=headers)
    assert del_resp.status_code == 200


def test_admin_rbac_and_forecast_30d(client: TestClient):
    op_headers = _get_auth_headers(client, "demo@windai.edu", "WindDemo2026!")
    assert client.get("/api/admin/overview", headers=op_headers).status_code == 403

    admin_headers = _get_auth_headers(client, "admin@windai.edu", "AdminWind2026!")
    admin_resp = client.get("/api/admin/overview", headers=admin_headers)
    assert admin_resp.status_code == 200
    assert admin_resp.json()["total_users"] >= 2

    forecast_30d = client.get("/api/predictions/forecast?horizon=30d", headers=op_headers)
    assert forecast_30d.status_code == 200
    assert forecast_30d.json()["data_source"] == "historical-pattern-scenario"
    assert len(forecast_30d.json()["points"]) == 30
