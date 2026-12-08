from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(32), default="operator", nullable=False)  # "admin" | "operator"
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    predictions = relationship("Prediction", back_populates="user")
    activity_logs = relationship("ActivityLog", back_populates="user")


class Turbine(Base):
    __tablename__ = "turbines"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), unique=True, nullable=False)
    location_name = Column(String(160), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    rated_power_kw = Column(Float, nullable=False, default=2000.0)
    cut_in_speed_ms = Column(Float, nullable=False, default=3.0)
    rated_speed_ms = Column(Float, nullable=False, default=12.5)
    cut_out_speed_ms = Column(Float, nullable=False, default=25.0)
    status_override = Column(String(32), nullable=True)  # None or "Maintenance"
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    predictions = relationship("Prediction", back_populates="turbine")


class WeatherRecord(Base):
    __tablename__ = "weather_records"

    id = Column(Integer, primary_key=True, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    location_label = Column(String(160), nullable=True)
    wind_speed = Column(Float, nullable=False)
    wind_direction = Column(Float, nullable=False)
    temperature = Column(Float, nullable=False)
    atmospheric_pressure = Column(Float, nullable=False)
    relative_humidity = Column(Float, nullable=False)
    data_source = Column(String(64), nullable=False, default="open-meteo-live")
    recorded_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class Prediction(Base):
    __tablename__ = "predictions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    turbine_id = Column(Integer, ForeignKey("turbines.id"), nullable=True)
    wind_speed = Column(Float, nullable=False)
    wind_direction = Column(Float, nullable=False)
    temperature = Column(Float, nullable=False)
    atmospheric_pressure = Column(Float, nullable=False)
    relative_humidity = Column(Float, nullable=False)
    predicted_power_kw = Column(Float, nullable=False)
    duration_hours = Column(Float, nullable=False, default=1.0)
    estimated_energy_kwh = Column(Float, nullable=False)
    model_name = Column(String(80), nullable=False, default="RandomForestRegressor")
    data_source = Column(String(64), nullable=False, default="manual-input")
    status = Column(String(32), nullable=False, default="completed")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="predictions")
    turbine = relationship("Turbine", back_populates="predictions")


class ModelMetric(Base):
    __tablename__ = "model_metrics"

    id = Column(Integer, primary_key=True, index=True)
    model_name = Column(String(80), nullable=False)
    is_primary = Column(Boolean, default=False, nullable=False)
    mae = Column(Float, nullable=False)
    rmse = Column(Float, nullable=False)
    r2_score = Column(Float, nullable=False)
    training_samples = Column(Integer, nullable=False)
    test_samples = Column(Integer, nullable=False)
    dataset_source = Column(String(255), nullable=False)
    feature_importances_json = Column(Text, nullable=True)
    trained_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    action = Column(String(120), nullable=False)
    details = Column(Text, nullable=False)
    category = Column(String(64), nullable=False, default="system")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="activity_logs")
