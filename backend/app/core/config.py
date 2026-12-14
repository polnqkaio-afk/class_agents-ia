from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str
    DATABASE_URL: str
    SECRET_KEY: str
    MAX_RUNNING_AGENTS: int

    class Config:
        env_file = ".env"


settings = Settings()