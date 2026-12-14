from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str
    DATABASE_URL: str
    SECRET_KEY: str
    MAX_RUNNING_AGENTS: int
    OLLAMA_BASE_URL: str = "http://127.0.0.1:11434"
    OLLAMA_MODEL: str = "qwen3:latest"
    OLLAMA_TIMEOUT_SECONDS: int = 120
    AI_TICK_INTERVAL_SECONDS: float = 10.0

    class Config:
        env_file = ".env"


settings = Settings()