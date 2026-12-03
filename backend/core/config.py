from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    SUPABASE_URL: str
    SUPABASE_SERVICE_KEY: str
    SUPABASE_JWT_SECRET: str
    ALLOWED_ORIGINS: str = "http://localhost:3000"
    ENVIRONMENT: str = "development"
    SENTRY_DSN: str = ""
    REVALIDATION_SECRET: str = ""
    RESEND_API_KEY: str = ""
    ANTHROPIC_API_KEY: str = ""
    # Domain frontend produksi resmi (2026-11-30): domain Vercel lama
    # (reka-cipta-webplatform.vercel.app) sudah dihapus; frontend live di
    # https://www.rekaciptaindonesia.com. Override via env var Railway —
    # tidak perlu ubah kode.
    FRONTEND_URL: str = "https://www.rekaciptaindonesia.com"

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
