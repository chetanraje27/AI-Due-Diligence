"""
AI DD Platform — Core Configuration
All secrets via environment variables. Zero hardcoded keys.
"""
from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    APP_NAME: str = "AI DD Platform"
    DEBUG: bool = True

    # Database (Supabase PostgreSQL)
    DATABASE_URL: str = "postgresql+asyncpg://postgres:pass@localhost:5432/postgres"
    DATABASE_URL_SYNC: str = "postgresql://postgres:pass@localhost:5432/postgres"

    # Supabase Storage
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_KEY: str = ""  # service_role key for storage operations
    SUPABASE_BUCKET: str = "documents"

    # Redis / Upstash
    REDIS_URL: str = ""
    UPSTASH_REDIS_REST_URL: str = ""
    UPSTASH_REDIS_REST_TOKEN: str = ""

    # Email (Brevo)
    BREVO_API_KEY: str = ""
    BREVO_FROM_EMAIL: str = "sameerdhurvey7@gmail.com"
    FRONTEND_URL: str = "https://abyss-ai-dd.vercel.app"

    # Financial Modeling Prep
    FMP_API_KEY: str = ""

    # Google OAuth
    GOOGLE_CLIENT_ID: str = ""

    # JWT
    JWT_SECRET: str = "change-me-in-production-please"
    JWT_ALGO: str = "HS256"
    JWT_EXPIRE_MIN: int = 480  # 8 hours

    # Groq (free tier — Llama 3.3 70B)
    GROQ_API_KEY: str = ""
    GROQ_API_KEYS: str = ""  # comma-separated fallback keys: "key1,key2,key3"
    LLM_MODEL: str = "llama-3.3-70b-versatile"

    # Pinecone
    PINECONE_API_KEY: str = ""
    PINECONE_INDEX: str = "aidd-docs"
    PINECONE_CLOUD: str = "aws"
    PINECONE_REGION: str = "eu-west-1"

    # Embedding (use free sentence-transformers locally)
    EMBEDDING_MODEL: str = "all-MiniLM-L6-v2"
    EMBEDDING_DIM: int = 384

    # Upload (UPLOAD_DIR used as local temp cache; primary storage is Supabase)
    UPLOAD_DIR: str = "./uploads"
    MAX_FILE_MB: int = 100

    class Config:
        env_file = ".env"
        extra = "ignore"


@lru_cache()
def get_settings() -> Settings:
    return Settings()
