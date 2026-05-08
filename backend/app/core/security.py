from datetime import datetime, timedelta, timezone
from typing import Optional, Any
from jose import JWTError, jwt
import bcrypt
from cryptography.fernet import Fernet
from fastapi import HTTPException, status
from app.core.config import settings
import base64
import structlog

logger = structlog.get_logger()

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode(), hashed_password.encode())
    except Exception:
        return False


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire, "type": "access"})
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_refresh_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    to_encode.update({"exp": expire, "type": "refresh"})
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        return payload
    except JWTError as e:
        logger.warning("JWT decode failed", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_phi_cipher() -> Optional[Fernet]:
    if not settings.PHI_ENCRYPTION_KEY:
        return None
    try:
        key = settings.PHI_ENCRYPTION_KEY.encode()
        return Fernet(key)
    except Exception:
        return None


def encrypt_phi(value: str) -> str:
    cipher = get_phi_cipher()
    if not cipher:
        return value
    return cipher.encrypt(value.encode()).decode()


def decrypt_phi(encrypted_value: str) -> str:
    cipher = get_phi_cipher()
    if not cipher:
        return encrypted_value
    try:
        return cipher.decrypt(encrypted_value.encode()).decode()
    except Exception:
        logger.error("PHI decryption failed")
        return "[DECRYPTION_ERROR]"
