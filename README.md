# WindAI — Intelligent Wind Energy Management

An academic full-stack software mini-project for predicting wind turbine power generation using **Scikit-learn (`RandomForestRegressor`)**, **FastAPI**, **SQLite**, **Open-Meteo**, and a **React + Tailwind CSS + Recharts** dashboard.

---

## System Architecture Block Diagram

```mermaid
flowchart TB
    subgraph Client["Frontend Layer (React + Vite + Tailwind CSS)"]
        UI_Auth["Auth Pages\n(Login / Register)"]
        UI_Dash["Overview Dashboard\n& KPI Cards"]
        UI_Weather["Weather Monitor\n(Live + Manual Fallback)"]
        UI_Calc["Wind Power Calculator\n& Recommendations"]
        UI_Forecast["Future Forecasting\n(24h / 7d / 30d)"]
        UI_Turbines["Turbine Management\n(CRUD + Status Rules)"]
        UI_Analytics["Energy Analytics\n& CSV Export"]
        UI_Admin["Admin Panel\n(Users, Dataset, Retrain)"]
    end

    subgraph API["Backend API Layer (Python FastAPI)"]
        AuthAPI["/api/auth\nJWT + bcrypt"]
        WeatherAPI["/api/weather\nLive & Manual"]
        PredAPI["/api/predictions\nPredict, Forecast, Metrics"]
        TurbAPI["/api/turbines\nCRUD & Status"]
        AnalyticsAPI["/api/analytics & /api/dashboard\nAggregations"]
        AdminAPI["/api/admin\nRBAC & Activity"]
    end

    subgraph Core["Intelligence & Service Layer"]
        ML["Scikit-learn ML Pipeline\nRandomForestRegressor + Linear Baseline"]
        RecEngine["Rule-Based\nRecommendation Engine"]
        ForecastSvc["Multi-Horizon\nForecast Service"]
        TurbineSvc["Turbine Operational\nStatus Evaluator"]
    end

    subgraph Storage["Data & External Services"]
        SQLite[("SQLite Database\nwindai.db")]
        Joblib[("Joblib Model Artifact\nwind_power_rf_model.joblib")]
        OpenMeteo["Open-Meteo Weather API\n(External HTTPS)"]
    end

    Client -->|"REST JSON + Bearer JWT"| API
    WeatherAPI --> OpenMeteo
    ForecastSvc --> OpenMeteo
    PredAPI --> ML
    PredAPI --> ForecastSvc
    PredAPI --> RecEngine
    TurbAPI --> TurbineSvc
    ML <--> Joblib
    API <--> SQLite
```

---

## Machine Learning Pipeline Block Diagram

```mermaid
flowchart LR
    A["Historical Dataset\n(wind_turbine_data.csv)"] --> B["Data Cleaning\nDrop NaNs & Out-of-Range Rows"]
    B --> C["Aerodynamic Feature Engineering\nwind_dir_sin, wind_dir_cos,\nair_density, wind_speed_cubed,\nwind_power_density_proxy"]
    C --> D["Train / Test Split\n(80% Train / 20% Test)"]
    D --> E1["Primary Model\nRandomForestRegressor\n(150 Trees)"]
    D --> E2["Baseline Model\nLinearRegression"]
    E1 --> F["Model Evaluation\nMAE, RMSE, R² on Test Split"]
    E2 --> F
    F --> G["Model Persistence\nJoblib Bundle (.joblib)"]
    F --> H[("SQLite\nmodel_metrics")]
    G --> I["Reusable Prediction Service\npredict_power() + Tree Variance"]
```

---

## End-to-End Prediction & Forecasting Flow

```mermaid
sequenceDiagram
    actor User
    participant FE as React Frontend
    participant API as FastAPI Backend
    participant OM as Open-Meteo API
    participant ML as Random Forest Model
    participant RE as Recommendation Engine
    participant DB as SQLite Database

    User->>FE: Enter weather inputs / Select 24h-7d-30d forecast
    FE->>API: POST /api/predictions/predict (or GET /forecast)
    opt Forecast Mode (24h / 7d)
        API->>OM: Fetch hourly meteorological forecast
        OM-->>API: Wind speed, direction, temp, pressure, humidity
    end
    API->>ML: Engineer features & run RandomForestRegressor
    ML-->>API: Predicted power (kW) & ensemble uncertainty
    API->>RE: Evaluate operating limits & model R²
    RE-->>API: Information / Warning / Critical advisories
    API->>DB: Store prediction & activity log
    API-->>FE: Return kW, kWh, capacity factor & recommendations
    FE-->>User: Render KPI cards, Recharts & history table
```

---

## Database Schema (ER Diagram)

```mermaid
erDiagram
    USERS ||--o{ PREDICTIONS : creates
    USERS ||--o{ ACTIVITY_LOGS : triggers
    TURBINES ||--o{ PREDICTIONS : targets

    USERS {
        int id PK
        string full_name
        string email UK
        string hashed_password
        string role
        boolean is_active
        datetime created_at
    }

    TURBINES {
        int id PK
        string name UK
        string location_name
        float latitude
        float longitude
        float rated_power_kw
        float cut_in_speed_ms
        float rated_speed_ms
        float cut_out_speed_ms
        string status_override
    }

    WEATHER_RECORDS {
        int id PK
        float latitude
        float longitude
        float wind_speed
        float wind_direction
        float temperature
        float atmospheric_pressure
        float relative_humidity
        string data_source
        datetime recorded_at
    }

    PREDICTIONS {
        int id PK
        int user_id FK
        int turbine_id FK
        float wind_speed
        float predicted_power_kw
        float duration_hours
        float estimated_energy_kwh
        string model_name
        string data_source
        datetime created_at
    }

    MODEL_METRICS {
        int id PK
        string model_name
        boolean is_primary
        float mae
        float rmse
        float r2_score
        int training_samples
        int test_samples
        string dataset_source
        datetime trained_at
    }

    ACTIVITY_LOGS {
        int id PK
        int user_id FK
        string action
        string details
        string category
        datetime created_at
    }
```

---

## Project Structure

```text
windai/
  frontend/
    src/
      components/   # KpiCard, StatusBadge
      hooks/        # AuthContext & session management
      layouts/      # Collapsible sidebar & top navigation bar
      pages/        # Dashboard, Weather, Calculator, Forecast, Turbines, Analytics, History, Admin
      services/     # API client & CSV export helpers
  backend/
    app/
      api/          # FastAPI routers (auth, weather, turbines, predictions, analytics, admin)
      core/         # Settings & bcrypt/JWT security
      database/     # SQLAlchemy engine & migration-safe seeding
      ml/           # Data cleaning, feature engineering, Random Forest + Linear baseline, Joblib persistence
      models/       # SQLite ORM models
      schemas/      # Pydantic request/response schemas
      services/     # Open-Meteo client, forecast service, turbine status rules, recommendation engine
    datasets/       # Synthetic educational dataset generator & CSV
    tests/          # Pytest ML, DB, validation, and API integration tests
    main.py         # FastAPI entry point
  requirements.txt
  README.md
```

---

## Demo Login Credentials (Academic Evaluation Only)

- **Demo Operator**: `demo@windai.edu` / `WindDemo2026!`
- **Demo Administrator**: `admin@windai.edu` / `AdminWind2026!`

---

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

### 3. Run Automated Tests

```powershell
cd backend
python -m pytest -v
```

---

## Machine Learning & Data Provenance

- **Primary Model**: `RandomForestRegressor` (150 trees) trained on cleaned meteorological records with engineered aerodynamic features (`wind_dir_sin`, `wind_dir_cos`, `air_density`, `wind_speed_cubed`, `wind_power_density_proxy`).
- **Baseline Comparison**: `LinearRegression` trained on the exact same 80/20 split, with MAE, RMSE, and R² computed honestly on the held-out test set.
- **Data Provenance**: The UI explicitly badges `Open-Meteo Live`, `Manual Input`, `Synthetic Demo`, and `Historical Scenario` (used for 30-day outlooks where deterministic weather forecasts are unavailable).
