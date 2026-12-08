from datetime import datetime, timedelta, timezone
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.database.session import Base, engine
from app.models.db_models import ActivityLog, Turbine, User, WeatherRecord


def init_database(db: Session) -> None:
    """Create all tables safely and seed initial demo users and reference turbines."""
    Base.metadata.create_all(bind=engine)
    # Verify lightweight SQLite pragma for foreign keys
    db.execute(text("PRAGMA foreign_keys=ON"))
    db.commit()

    # Seed clearly labelled demo accounts if no users exist
    if db.query(User).count() == 0:
        demo_operator = User(
            full_name="Demo Operator",
            email="demo@windai.edu",
            hashed_password=hash_password("WindDemo2026!"),
            role="operator",
            is_active=True,
        )
        demo_admin = User(
            full_name="System Administrator",
            email="admin@windai.edu",
            hashed_password=hash_password("AdminWind2026!"),
            role="admin",
            is_active=True,
        )
        db.add_all([demo_operator, demo_admin])
        db.flush()
        db.add(
            ActivityLog(
                user_id=demo_admin.id,
                action="Database Initialized",
                details="Created initial demo operator and admin accounts.",
                category="system",
            )
        )

    # Seed reference turbines if empty
    if db.query(Turbine).count() == 0:
        turbines = [
            Turbine(
                name="Nordic Ridge T-01",
                location_name="Copenhagen Offshore Sector",
                latitude=55.6761,
                longitude=12.5683,
                rated_power_kw=2000.0,
                cut_in_speed_ms=3.0,
                rated_speed_ms=12.5,
                cut_out_speed_ms=25.0,
                notes="Primary 2.0 MW reference turbine configuration.",
            ),
            Turbine(
                name="Coastal Horizon T-02",
                location_name="North Sea Array West",
                latitude=55.4700,
                longitude=8.4500,
                rated_power_kw=3000.0,
                cut_in_speed_ms=3.2,
                rated_speed_ms=13.0,
                cut_out_speed_ms=25.0,
                notes="High-capacity coastal turbine configuration.",
            ),
            Turbine(
                name="Highland Crest T-03",
                location_name="Aberdeen Upland Site",
                latitude=57.1497,
                longitude=-2.0943,
                rated_power_kw=1500.0,
                cut_in_speed_ms=2.8,
                rated_speed_ms=11.8,
                cut_out_speed_ms=24.0,
                notes="Upland medium-capacity turbine configuration.",
            ),
        ]
        db.add_all(turbines)
        db.flush()

    # Seed baseline historical weather records if empty (clearly labelled)
    if db.query(WeatherRecord).count() == 0:
        now = datetime.now(timezone.utc)
        sample_weather = [
            (7.4, 235.0, 11.2, 1014.5, 74.0),
            (8.9, 242.0, 10.8, 1012.8, 76.0),
            (10.6, 250.0, 10.1, 1010.2, 79.0),
            (6.2, 215.0, 12.0, 1016.0, 70.0),
            (4.1, 195.0, 13.4, 1018.4, 65.0),
            (11.8, 255.0, 9.5, 1008.7, 81.0),
        ]
        for idx, (ws, wd, temp, press, hum) in enumerate(sample_weather):
            db.add(
                WeatherRecord(
                    latitude=55.6761,
                    longitude=12.5683,
                    location_label="Copenhagen Offshore Sector",
                    wind_speed=ws,
                    wind_direction=wd,
                    temperature=temp,
                    atmospheric_pressure=press,
                    relative_humidity=hum,
                    data_source="synthetic-demo",
                    recorded_at=now - timedelta(hours=(len(sample_weather) - idx) * 2),
                )
            )

    db.commit()
