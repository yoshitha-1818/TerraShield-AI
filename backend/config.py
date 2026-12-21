"""Configuration constants for the TerraShield AI backend."""
from pathlib import Path
import os
import secrets

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
ENV_FILE_PATH = BACKEND_DIR / ".env"
load_dotenv(ENV_FILE_PATH, override=False)
CHECKPOINTS_DIR = BACKEND_DIR / "checkpoints"
DATA_DIR = BACKEND_DIR / "data"
STORAGE_DIR = Path(os.getenv("TERRASHIELD_STORAGE_DIR", str(BACKEND_DIR / "storage")))
ASSESSMENTS_DIR = STORAGE_DIR / "assessments"
DB_PATH = STORAGE_DIR / "terrashield.db"

CHECKPOINTS_DIR.mkdir(parents=True, exist_ok=True)
ASSESSMENTS_DIR.mkdir(parents=True, exist_ok=True)

RESNET34_CHECKPOINT_PATH = CHECKPOINTS_DIR / "dual_head_siamese_best.pth"
EFFNET_B2_CHECKPOINT_PATH = CHECKPOINTS_DIR / "dual_head_efficientnet_b2_best.pth"

# Notebook 07 exact inference settings
IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)
MAX_INFERENCE_DIM = 1024
MIN_IMAGE_DIM = 32
DEFAULT_LOC_THRESHOLD = 0.35
MIN_LOC_THRESHOLD = 0.05
MAX_LOC_THRESHOLD = 0.95
MIN_POLYGON_AREA_PIXELS = 15

ENSEMBLE_WEIGHTS = {
    "resnet34": 0.45,
    "efficientnet_b2": 0.55,
}

DAMAGE_LABELS = {
    1: "no-damage",
    2: "minor-damage",
    3: "major-damage",
    4: "destroyed",
}

DAMAGE_COLORS_RGB = {
    0: (0, 0, 0),
    1: (46, 204, 113),    # #2ecc71 No Damage
    2: (241, 196, 15),    # #f1c40f Minor Damage
    3: (230, 126, 34),    # #e67e22 Major Damage
    4: (231, 76, 60),     # #e74c60 / #e74c3c Destroyed
}

MAX_UPLOAD_BYTES = int(os.getenv("TERRASHIELD_MAX_UPLOAD_BYTES", str(50 * 1024 * 1024)))
ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".webp"}
ALLOWED_CONTENT_TYPES = {
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/tiff",
    "image/x-tiff",
    "image/webp",
    "application/octet-stream",  # Some browsers send this for .tif/.tiff
}

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "TERRASHIELD_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://192.168.1.9:5173,http://localhost:4173,http://127.0.0.1:4173",
    ).split(",")
    if origin.strip()
]

CORS_ORIGIN_REGEX = os.getenv(
    "TERRASHIELD_CORS_ORIGIN_REGEX",
    r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$",
)


def _resolve_jwt_secret() -> str:
    """Resolve JWT signing key from env, falling back to a generated runtime key in storage."""
    env_secret = os.getenv("TERRASHIELD_JWT_SECRET", "").strip()
    if env_secret:
        if len(env_secret) < 32:
            raise ValueError("TERRASHIELD_JWT_SECRET must be at least 32 characters long.")
        return env_secret

    secret_file = STORAGE_DIR / ".jwt_secret"
    if secret_file.exists():
        stored = secret_file.read_text(encoding="utf-8").strip()
        if len(stored) >= 32:
            return stored

    generated = secrets.token_urlsafe(64)
    secret_file.write_text(generated, encoding="utf-8")
    return generated


JWT_SECRET_KEY = _resolve_jwt_secret()
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("TERRASHIELD_ACCESS_TOKEN_EXPIRE_MINUTES", "30"))
AUTH_COOKIE_NAME = "terrashield_access_token"
CSRF_COOKIE_NAME = "terrashield_csrf_token"
CSRF_HEADER_NAME = "X-CSRF-Token"
COOKIE_SECURE = os.getenv("TERRASHIELD_COOKIE_SECURE", "false").strip().lower() in {
    "1",
    "true",
    "yes",
}
COOKIE_SAMESITE = os.getenv("TERRASHIELD_COOKIE_SAMESITE", "lax").strip().lower()
LOGIN_RATE_LIMIT_MAX_ATTEMPTS = int(os.getenv("TERRASHIELD_LOGIN_MAX_ATTEMPTS", "5"))
LOGIN_RATE_LIMIT_WINDOW_SECONDS = int(os.getenv("TERRASHIELD_LOGIN_WINDOW_SECONDS", "900"))

# Python Email OTP configuration
OTP_COOKIE_NAME = "terrashield_otp_session"
OTP_LENGTH = 6
OTP_EXPIRE_SECONDS = int(os.getenv("TERRASHIELD_OTP_EXPIRE_SECONDS", "300"))
OTP_RESEND_COOLDOWN_SECONDS = int(os.getenv("TERRASHIELD_OTP_RESEND_COOLDOWN_SECONDS", "60"))
OTP_MAX_ATTEMPTS = int(os.getenv("TERRASHIELD_OTP_MAX_ATTEMPTS", "5"))
OTP_SESSION_MAX_AGE_SECONDS = int(os.getenv("TERRASHIELD_OTP_SESSION_MAX_AGE_SECONDS", "900"))

# Gmail SMTP configuration (read exclusively from environment / backend/.env)
SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USERNAME = os.getenv("SMTP_USERNAME", "").strip()
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM_EMAIL = os.getenv("SMTP_FROM_EMAIL", "").strip()
SMTP_FROM_NAME = os.getenv("SMTP_FROM_NAME", "TerraShield AI").strip() or "TerraShield AI"
SMTP_USE_TLS = os.getenv("SMTP_USE_TLS", "true").strip().lower() in {"1", "true", "yes"}
SMTP_USE_SSL = os.getenv("SMTP_USE_SSL", "false").strip().lower() in {"1", "true", "yes"}
SMTP_TIMEOUT_SECONDS = int(os.getenv("SMTP_TIMEOUT_SECONDS", "15"))
