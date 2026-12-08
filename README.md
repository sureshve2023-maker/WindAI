# WindAI — Intelligent Wind Energy Management

An academic full-stack software mini-project for predicting wind turbine power generation using Scikit-learn (`RandomForestRegressor`), FastAPI, SQLite, Open-Meteo weather data, and a React + Tailwind CSS + Recharts dashboard.

## Architecture & Project Structure

```text
windai/
  frontend/
    src/
      components/   # Reusable KPI cards & status badges
      hooks/        # AuthContext & session state
      layouts/      # Collapsible sidebar & top navigation bar
      pages/        # Dashboard, Weather, Calculator, Forecast, Turbines, Analytics, History, Admin
      services/     # API client & CSV export helpers
  backend/
    app/
      api/          # FastAPI routers (auth, weather, turbines, predictions, analytics, admin)
      core/         # Settings & bcrypt/JWT security
      database/     # SQLAlchemy engine & migration-safe seeding
      ml/           # Data cleaning, feature engineering, Random Forest + Linear baseline, Joblib persistence
      models/       # SQLite ORM models (users, turbines, weather_records, predictions, model_metrics, activity_logs)
      schemas/      # Pydantic request/response schemas
      services/     # Open-Meteo client, forecast service, turbine status rules, recommendation engine
    datasets/       # Dataset generator & wind_turbine_data.csv
    tests/          # Pytest ML, DB, validation, and API integration tests
    main.py         # FastAPI entry point
  requirements.txt
  README.md
```

## Demo Login Credentials (Academic Evaluation Only)

- **Demo Operator**: `demo@windai.edu` / `WindDemo2026!`
- **Demo Administrator**: `admin@windai.edu` / `AdminWind2026!`

## Windows Installation & Execution

### 1. Backend Setup

```powershell
cd backend
copy .env.example .env
python -m pip install -r ..\requirements.txt
python datasets\generate_dataset.py
python -m uvicorn main:app --reload --port 8000
```

FastAPI Swagger UI is available at `http://127.0.0.1:8000/docs`.

### 2. Frontend Setup

Open a second PowerShell terminal (use `npm.cmd` if PowerShell execution policy restricts `npm.ps1`):

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:5173` in your browser.

## Running Automated Tests

```powershell
cd backend
python -m pytest -v
```

## Machine Learning & Data Provenance

- **Primary Model**: `RandomForestRegressor` (150 trees) trained on cleaned meteorological records with engineered aerodynamic features (`wind_dir_sin`, `wind_dir_cos`, `air_density`, `wind_speed_cubed`, `wind_power_density_proxy`).
- **Baseline Comparison**: `LinearRegression` trained on the exact same 80/20 split, with MAE, RMSE, and R² computed honestly on the held-out test set.
- **Data Provenance**: The UI explicitly badges `Open-Meteo Live`, `Manual Input`, `Synthetic Demo`, and `Historical Scenario` (used for 30-day outlooks where deterministic weather forecasts are unavailable).
