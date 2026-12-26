"""
Config file for the backend

    - Giữ các biến cấu hình hệ thống tại đây
    - Đọc giá trị từ .env file
    - Gom lại thành một Object settings
"""

import base64
import ipaddress
import logging
import string
from urllib.parse import urlparse
from pydantic_settings import BaseSettings
from typing import List

logger = logging.getLogger(__name__)


class ConfigError(RuntimeError):
    """Raised (fail-fast) when a v2 secret is missing or malformed. Never contains secret values."""


PRODUCTION_ENVS = {"prod", "production", "staging"}


def decode_key32(value: str, name: str) -> bytes:
    """Decode a 32-byte key from 64 hex chars or base64/base64url. Fail-fast, no defaults."""
    v = (value or "").strip()
    if not v:
        raise ConfigError(f"{name} is required (32 bytes: base64 or 64 hex chars)")
    if len(v) == 64 and all(c in string.hexdigits for c in v):
        raw = bytes.fromhex(v)
    else:
        try:
            padded = v + "=" * (-len(v) % 4)
            alt = b"-_" if ("-" in padded or "_" in padded) else None
            raw = base64.b64decode(padded, altchars=alt, validate=True)
        except Exception as exc:
            raise ConfigError(f"{name} is not valid base64/hex") from exc
    if len(raw) != 32:
        raise ConfigError(f"{name} must decode to exactly 32 bytes (got {len(raw)})")
    if len(set(raw)) < 4:
        raise ConfigError(f"{name} looks like a placeholder key (repeated bytes)")
    return raw


def _generate_vapid_keys():
    """
    Auto-generate VAPID key pair (EC P-256) nếu chưa có trong .env.
    Trả về raw public key bytes dạng base64url (không có PEM wrapper).
    pywebpush cần raw bytes cho applicationServerKey.
    """
    try:
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.hazmat.backends import default_backend
    except ImportError:
        return None, None

    try:
        # Tạo EC key pair P-256 (VAPID standard)
        private_key = ec.generate_private_key(ec.SECP256R1(), default_backend())
        public_key = private_key.public_key()

        # Lấy raw bytes (không phải PEM)
        private_bytes = private_key.private_numbers().private_value.to_bytes(32, "big")
        # X9.62 uncompressed public key format: 04 + x + y
        public_numbers = public_key.public_numbers()
        x_bytes = public_numbers.x.to_bytes(32, "big")
        y_bytes = public_numbers.y.to_bytes(32, "big")
        public_bytes = b"\x04" + x_bytes + y_bytes  # uncompressed point

        def _b64url(data: bytes) -> str:
            return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

        return _b64url(public_bytes), _b64url(private_bytes)
    except Exception as e:
        logger.warning("VAPID key generation failed: %s", type(e).__name__)
        return None, None


def _validate_tts_url(url: str, *, require_https: bool, allowed_hosts: set[str]) -> str | None:
    try:
        parsed = urlparse(url.strip())
    except ValueError:
        return "TTS_URL is not a valid URL"
    expected_schemes = {"https"} if require_https else {"http", "https"}
    if parsed.scheme.lower() not in expected_schemes:
        return "TTS_URL must use https:// in production" if require_https else "TTS_URL must use http:// or https://"
    if parsed.username is not None or parsed.password is not None or not parsed.hostname:
        return "TTS_URL must have a valid hostname and no embedded credentials"
    host = parsed.hostname.lower().rstrip(".")
    if allowed_hosts and host not in allowed_hosts:
        return "TTS_URL host is not in TTS_ALLOWED_HOSTS"
    if host not in allowed_hosts:
        if host == "localhost" or host.endswith((".local", ".internal", ".localhost")):
            return "TTS_URL must not target loopback or internal hostnames unless allowlisted in TTS_ALLOWED_HOSTS"
        try:
            addr = ipaddress.ip_address(host)
            if not addr.is_global:
                return "TTS_URL must not target non-public IP addresses unless allowlisted in TTS_ALLOWED_HOSTS"
        except ValueError:
            pass
    return None


class Settings(BaseSettings):
    DATABASE_URL: str = ""
    MIGRATOR_DATABASE_URL: str = ""
    SECRET_KEY: str = ""
    ALGORITHM: str = ""
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"
    APP_ENV: str = ""
    APP_VERSION: str = "2.3.1"
    DEVICE_LOGS_ENABLED: bool = True

    GEMINI_API_KEY: str = ""
    PERPLEXITY_API_KEY: str = ""
    GROQ_API_KEY: str = ""
    TAVILY_API_KEY: str = ""
    LUMO_ENABLE_WEB_SEARCH: bool = False

    # Fast TTS & Audio Cache (DSOFT-AudioTTS integration)
    TTS_PROVIDER: str = "auto"
    TTS_URL: str = ""
    TTS_ALLOWED_HOSTS: str = ""
    TTS_API_KEY: str = ""
    ELEVENLABS_API_KEY: str = ""
    ELEVENLABS_VOICE_ID: str = "21m00Tcm4TlvDq8ikWAM"
    TTS_VOICE: str = "Kore"
    TTS_MODEL: str = "eleven_flash_v2_5"
    TTS_RESPONSE_FORMAT: str = "pcm"
    TTS_AUTH_HEADER: str = "Authorization"
    TTS_AUTH_PREFIX: str = "Bearer"
    TTS_CACHE_DIR: str = "data/tts_cache"

    # Web Push (VAPID keys)
    # Dev generates ephemeral keys when unset; production requires fixed values in .env.
    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_SUBJECT: str = "mailto:ops@luminostech.pro.vn"

    # ── v2 security (Phase 1.2). No defaults for secrets: missing => fail-fast at use. ──
    MASTER_VOICE_ENC_KEY: str = ""        # AES-256-GCM for voice_messages only
    MASTER_DEVICE_SECRET_KEY: str = ""    # AES-256-GCM for lumo_hubs.device_secret_enc only
    INTERNAL_PROXY_TOKEN: str = ""        # BFF -> API shared token (>= 32 chars)
    VOICE_STORAGE_DIR: str = "data/voices"
    V2_STRICT_SECRETS: bool = True        # fail-closed startup validation by default
    ENABLE_LEGACY_V1: bool = False        # opt-in only in non-strict dev; forbidden in production
    DEV_CREATE_ALL: bool = False          # explicit dev-only opt-in, refused when strict/prod

    # ── Mobile Push (Phase 2: FCM HTTP v1 / APNs Time-Sensitive / Expo) ──
    FCM_PROJECT_ID: str = ""
    FCM_ACCESS_TOKEN: str = ""
    FCM_API_URL: str = ""
    APNS_BUNDLE_ID: str = "vn.pro.luminostech.family"
    APNS_AUTH_TOKEN: str = ""
    APNS_USE_SANDBOX: bool = True
    APNS_CRITICAL_ALERTS_ENABLED: bool = False
    APNS_CRITICAL_ALERTS_VOLUME: float = 1.0
    APNS_CRITICAL_ALERTS_SOUND: str = "default"
    EXPO_PUSH_URL: str = "https://exp.host/--/api/v2/push/send"
    EXPO_ACCESS_TOKEN: str = ""

    # ── Multi-Worker Redis Scale (Phase 3.2) ──
    REDIS_URL: str = ""
    REDIS_KEY_PREFIX: str = "lumo:v2"
    UVICORN_WORKERS: int = 1
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 15
    DB_POOL_RECYCLE_SECONDS: int = 1800
    SCHEDULER_LOCK_TTL_SECONDS: int = 90

    # ── Audit remediation ──
    REFRESH_GRACE_SECONDS: int = 5
    OTA_ALLOWED_HOSTS: str = "ota.luminostech.pro.vn"
    WEB_PUSH_ALLOWED_HOSTS: str = ""

    @property
    def ota_allowed_hosts_set(self) -> set[str]:
        return {h.strip().lower() for h in self.OTA_ALLOWED_HOSTS.split(",") if h.strip()}

    @property
    def web_push_extra_hosts(self) -> set[str]:
        return {h.strip().lower() for h in self.WEB_PUSH_ALLOWED_HOSTS.split(",") if h.strip()}

    @property
    def tts_allowed_hosts_set(self) -> set[str]:
        return {h.strip().lower().rstrip(".") for h in self.TTS_ALLOWED_HOSTS.split(",") if h.strip()}

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.strip().lower() in PRODUCTION_ENVS

    @property
    def v2_strict(self) -> bool:
        return self.is_production or self.V2_STRICT_SECRETS

    def voice_key_bytes(self) -> bytes:
        return decode_key32(self.MASTER_VOICE_ENC_KEY, "MASTER_VOICE_ENC_KEY")

    def device_key_bytes(self) -> bytes:
        return decode_key32(self.MASTER_DEVICE_SECRET_KEY, "MASTER_DEVICE_SECRET_KEY")

    def proxy_token_value(self) -> str:
        token = (self.INTERNAL_PROXY_TOKEN or "").strip()
        if len(token) < 32 or len(set(token)) < 8:
            raise ConfigError("INTERNAL_PROXY_TOKEN must be at least 32 chars of random data")
        return token

    def validate_v2_secrets(self) -> None:
        """Collect every v2 config problem and raise one ConfigError (no secret values leaked)."""
        problems: list[str] = []
        voice = device = None
        for label, fn in (("voice", self.voice_key_bytes), ("device", self.device_key_bytes),
                          ("proxy", self.proxy_token_value)):
            try:
                value = fn()
                voice = value if label == "voice" else voice
                device = value if label == "device" else device
            except ConfigError as exc:
                problems.append(str(exc))
        if voice is not None and voice == device:
            problems.append("MASTER_VOICE_ENC_KEY and MASTER_DEVICE_SECRET_KEY must be different (key separation)")
        jwt_secret = (self.SECRET_KEY or "").strip()
        if len(jwt_secret) < 32 or len(set(jwt_secret)) < 8:
            problems.append("SECRET_KEY must be at least 32 chars of random data")
        if (self.ALGORITHM or "").strip() != "HS256":
            problems.append("ALGORITHM must be HS256")
        if not self.DATABASE_URL:
            problems.append("DATABASE_URL (runtime role lumo_app) is required")
        runtime_user = urlparse(self.DATABASE_URL).username if self.DATABASE_URL else None
        if self.DATABASE_URL and self.DATABASE_URL == self.MIGRATOR_DATABASE_URL:
            problems.append("DATABASE_URL must differ from MIGRATOR_DATABASE_URL (runtime must not own DDL)")
        elif runtime_user and self.MIGRATOR_DATABASE_URL and runtime_user == urlparse(self.MIGRATOR_DATABASE_URL).username:
            problems.append("DATABASE_URL and MIGRATOR_DATABASE_URL must use different DB roles")
        if self.v2_strict and self.DEV_CREATE_ALL:
            problems.append("DEV_CREATE_ALL is forbidden when v2 strict/production mode is on")
        if self.is_production and self.ENABLE_LEGACY_V1:
            problems.append("ENABLE_LEGACY_V1 is forbidden in production")
        if (self.TTS_URL or "").strip():
            tts_err = _validate_tts_url(
                self.TTS_URL,
                require_https=self.is_production,
                allowed_hosts=self.tts_allowed_hosts_set,
            )
            if tts_err:
                problems.append(tts_err)
        origins = self.cors_origins_list
        if any(o == "*" or not o for o in origins):
            problems.append("CORS_ORIGINS must list explicit origins (no '*' or empty entries; credentials are enabled)")
        elif self.is_production and any(not o.lower().startswith("https://") or o.endswith(":5000") for o in origins):
            problems.append("CORS_ORIGINS must be https:// origins in production")
        if self.UVICORN_WORKERS < 1:
            problems.append("UVICORN_WORKERS must be >= 1")
        elif self.UVICORN_WORKERS > 1 and not self.REDIS_URL.strip():
            problems.append("REDIS_URL is required when UVICORN_WORKERS > 1 (multi-worker mode)")
        if problems:
            raise ConfigError("Invalid v2 configuration: " + "; ".join(problems))

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",")]

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        # Auto-generate ephemeral VAPID keys in dev only; never generate secrets in production.
        if self.is_production:
            if not self.VAPID_PUBLIC_KEY or not self.VAPID_PRIVATE_KEY:
                logger.warning("VAPID keys missing in production; Web Push is disabled.")
        elif not self.VAPID_PUBLIC_KEY or not self.VAPID_PRIVATE_KEY:
            pub, priv = _generate_vapid_keys()
            if pub and priv:
                self.VAPID_PUBLIC_KEY = pub
                self.VAPID_PRIVATE_KEY = priv
                logger.info("VAPID keys auto-generated for dev (set fixed values in .env for production).")
            else:
                logger.warning("VAPID keys unavailable; push notifications will be disabled.")

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
