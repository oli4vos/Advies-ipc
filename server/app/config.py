from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


SERVER_ROOT = Path(__file__).resolve().parents[1]

# Environments in which demo identities, mock payments and demo profiles are
# allowed. Everything else is treated as production-like.
DEMO_ENVS = frozenset({"local", "test", "demo"})
PRODUCTION_ENVS = frozenset({"staging", "production"})
KNOWN_ENVS = DEMO_ENVS | PRODUCTION_ENVS

KNOWN_ROLES = frozenset({"CUSTOMER", "ADVISOR", "ADMIN"})
MFA_ROLES = frozenset({"ADVISOR", "ADMIN"})
# Providers that exist behind services/ai_provider.py.
AI_PROVIDERS = frozenset({"mock-local"})


class Settings(BaseSettings):
    app_name: str = "Fiscale Lijn API"
    app_env: str = "local"
    app_version: str = "0.1.0"
    api_prefix: str = "/api/v1"
    database_url: str = f"sqlite:///{SERVER_ROOT / 'fiscale_lijn.db'}"
    cors_origins: str = "http://localhost:3000,http://localhost:3001,http://localhost:3002"
    allowed_hosts: str = "localhost,127.0.0.1,testserver"
    auth_mode: str = "demo"
    auth_jwks_url: str | None = None
    auth_issuer: str | None = None
    auth_audience: str | None = None
    auth_mfa_required_roles: str = "ADMIN,ADVISOR"
    ai_provider: str = "mock-local"
    ai_budget_cents: int = 0
    storage_mode: str = "local"
    storage_path: str = str(SERVER_ROOT / "private_uploads")
    malware_scanner: str = "mock-local"
    clamav_host: str = "127.0.0.1"
    clamav_port: int = 3310
    malware_scan_timeout_seconds: int = 10
    # Leave room for multipart headers around the 10 MB private file limit.
    max_request_bytes: int = 12 * 1024 * 1024
    # Central brand/domain configuration ("rode loper"). One switch: set
    # FISCALE_BRAND to a file name in config/brands/ (empty = defaultBrand in
    # config/platform.json). See config/README.md.
    config_dir: str = str(SERVER_ROOT.parent / "config")
    brand: str = ""

    model_config = SettingsConfigDict(
        env_file=SERVER_ROOT / ".env",
        env_prefix="FISCALE_",
        extra="ignore",
    )

    @property
    def environment(self) -> str:
        """Normalised environment name; use this instead of ``app_env``."""

        return self.app_env.strip().lower()

    @property
    def is_demo_env(self) -> bool:
        return self.environment in DEMO_ENVS

    @property
    def is_production_like(self) -> bool:
        # Unknown names are refused by validate_runtime; treating them as
        # production-like here keeps every other guard fail-closed as well.
        return not self.is_demo_env

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def allowed_host_list(self) -> list[str]:
        return [host.strip() for host in self.allowed_hosts.split(",") if host.strip()]

    @property
    def mfa_required_role_set(self) -> set[str]:
        return {
            role.strip().upper()
            for role in self.auth_mfa_required_roles.split(",")
            if role.strip()
        }

    def validate_runtime(self) -> None:
        """Fail closed when the service is configured as staging/production.

        The public GitHub Pages demo intentionally uses a separate static frontend.
        This guard prevents accidentally presenting the local demo auth and SQLite
        setup as a deployable production API.
        """
        environment = self.environment
        if environment not in KNOWN_ENVS:
            raise RuntimeError(
                "Invalid configuration: FISCALE_APP_ENV must be one of "
                + ", ".join(sorted(KNOWN_ENVS))
            )
        if environment not in PRODUCTION_ENVS:
            return

        errors: list[str] = []
        if not self.database_url.startswith(("postgresql://", "postgresql+")):
            errors.append("FISCALE_DATABASE_URL must point to PostgreSQL")
        if self.auth_mode.lower() != "oidc":
            errors.append("FISCALE_AUTH_MODE must be oidc")
        for name, value in (
            ("FISCALE_AUTH_JWKS_URL", self.auth_jwks_url),
            ("FISCALE_AUTH_ISSUER", self.auth_issuer),
            ("FISCALE_AUTH_AUDIENCE", self.auth_audience),
        ):
            if not value:
                errors.append(f"{name} is required")
        for name, value in (
            ("FISCALE_AUTH_JWKS_URL", self.auth_jwks_url),
            ("FISCALE_AUTH_ISSUER", self.auth_issuer),
        ):
            if value and not value.startswith("https://"):
                errors.append(f"{name} must start with https://")
        if missing := sorted(MFA_ROLES - self.mfa_required_role_set):
            errors.append("FISCALE_AUTH_MFA_REQUIRED_ROLES must contain " + ", ".join(missing))
        if unknown := sorted(self.mfa_required_role_set - KNOWN_ROLES):
            errors.append("FISCALE_AUTH_MFA_REQUIRED_ROLES contains unknown roles: " + ", ".join(unknown))
        if self.ai_provider not in AI_PROVIDERS:
            errors.append("FISCALE_AI_PROVIDER must be one of " + ", ".join(sorted(AI_PROVIDERS)))
        if not self.cors_origin_list or "*" in self.cors_origin_list:
            errors.append("FISCALE_CORS_ORIGINS must contain explicit origins")
        if any("localhost" in origin or "127.0.0.1" in origin for origin in self.cors_origin_list):
            errors.append("FISCALE_CORS_ORIGINS may not contain localhost")
        if not self.allowed_host_list or "*" in self.allowed_host_list:
            errors.append("FISCALE_ALLOWED_HOSTS must contain explicit hosts")
        if self.storage_mode.lower() != "private":
            errors.append("FISCALE_STORAGE_MODE must be private")
        if self.malware_scanner.lower() != "clamav":
            errors.append("FISCALE_MALWARE_SCANNER must be clamav in staging/production")
        if self.max_request_bytes < 16_384:
            errors.append("FISCALE_MAX_REQUEST_BYTES is too small")

        if errors:
            raise RuntimeError("Invalid production configuration: " + "; ".join(errors))


@lru_cache
def get_settings() -> Settings:
    return Settings()
