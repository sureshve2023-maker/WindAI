from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.database.session import get_db
from app.models.db_models import ActivityLog, User
from app.schemas.auth import TokenResponse, UserLogin, UserRegister, UserResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower(),
        hashed_password=hash_password(payload.password),
        role="operator",
        is_active=True,
    )
    db.add(user)
    db.flush()
    db.add(
        ActivityLog(
            user_id=user.id,
            action="User Registered",
            details=f"New operator account registered: {user.email}",
            category="auth",
        )
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(subject=user.email, extra_claims={"role": user.role, "uid": user.id})
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated by an administrator.",
        )

    db.add(
        ActivityLog(
            user_id=user.id,
            action="User Login",
            details=f"User signed in: {user.email}",
            category="auth",
        )
    )
    db.commit()

    token = create_access_token(subject=user.email, extra_claims={"role": user.role, "uid": user.id})
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.add(
        ActivityLog(
            user_id=current_user.id,
            action="User Logout",
            details=f"User signed out: {current_user.email}",
            category="auth",
        )
    )
    db.commit()
    return {"message": "Logged out successfully."}
