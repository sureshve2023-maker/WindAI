from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    APP_NAME: str = "WindAI - Intelligent Wind Energy Management"
    ENVIRONMENT: str = "development"
    SECRET_KEY: str = "windai-dev-secret-key-change-in-production-8f4a2c9e1b7d"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720
    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'windai.db').as_posix()}"
    DATASET_PATH: str = str(BASE_DIR / "datasets" / "wind_turbine_data.csv")
    MODEL_PATH: str = str(BASE_DIR / "app" / "ml" / "artifacts" / "wind_power_rf_model.joblib")
    OPEN_METEO_BASE_URL: str = "https://api.open-meteo.com/v1/forecast"
    DEFAULT_LATITUDE: float = 55.6761
    DEFAULT_LONGITUDE: float = 12.5683
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


settings = Settings()
