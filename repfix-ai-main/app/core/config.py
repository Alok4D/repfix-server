import logging
import sys
from ast import literal_eval
from functools import lru_cache
from typing import Any, List, Union, Literal
from pydantic import Field, SecretStr, field_validator, ValidationInfo
from pydantic_settings import BaseSettings, SettingsConfigDict

def get_numeric_log_level(level: str) -> int:
    """
    Convert string log level to numeric value.
    Defaults to INFO if the level is invalid.
    """
    numeric_level = logging._nameToLevel.get(level.upper())
    if numeric_level is None:
        numeric_level = logging.INFO
    return numeric_level


class Settings(BaseSettings):
    """
    Application Settings configured via environment variables.
    """
    APP_NAME: str = Field(default="niazibeaters", description="Name of the application")
    ENVIRONMENT: Literal["development", "production", "testing"] = Field(default="development", description="Application environment (development, production, testing)")
    LOG_LEVEL: Literal["CRITICAL", "INFO", "ERROR", "WARNING", "DEBUG", "NOTSET"] = Field(default="INFO", description='Logging Level ("CRITICAL", "INFO", "ERROR", "WARNING", "DEBUG", "NOTSET")')
    CORS_ORIGINS: Union[List[str], str] = Field(default=['*'], description="List of CORS origin or '*' for all")
    TRUSTED_HOSTS: Union[List[str], str] = Field(default=["*"], description="List of trusted hosts or '*' for all")
    PERPLEXITY_API_KEY: SecretStr = Field(default=SecretStr(""), description="API key for Perplexcity")
    OPENAI_API_KEY: SecretStr = Field(default=SecretStr(""), description="API key for OpenAI")
    EXPOSE_DOCS: bool = Field(default=True, description="Whether to expose OpenAPI documentation.")
    REDIS_URL: str | None = Field(default=None, description="Full Redis connection URL.")
    REDIS_HOST: str = Field(default="redis", description="Redis host name")
    REDIS_PORT: int = Field(default=6379, description="Redis port number")
    REDIS_DB: int = Field(default=0, description="Redis database index")
    REDIS_USERNAME: str | None = Field(default=None, description="Optional Redis username")
    REDIS_PASSWORD: SecretStr = Field(default=SecretStr(""), description="Redis password")
    REDIS_SSL: bool = Field(default=False, description="Whether Redis should use TLS")
    REDIS_KEY_PREFIX: str = Field(default="niazibeaters", description="Redis key prefix")
    REDIS_SESSION_TTL_SECONDS: int = Field(default=86400, description="Workflow session TTL in seconds")

    @field_validator("CORS_ORIGINS", "TRUSTED_HOSTS", mode="before")
    @classmethod
    def assemble_list(cls, v: Union[str, List[str]], info: ValidationInfo) -> Union[List[str], str]:
        """Parse comma-separated string into a list of strings."""
        if isinstance(v, str):
            if v.startswith("["):  # Handling list-like string format like '["host1", "host2"]'
                return literal_eval(v)
            return [i.strip() for i in v.split(",") if i.strip()]
        return v
    
    @property
    def is_development(self) -> bool:
        return self.ENVIRONMENT.lower() == 'development'
    
    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == 'production'
    
    PERPLEXITY_BASE_URL: str = Field(default="https://api.perplexity.ai", description="Base URL for Perplexity API")
    PERPLEXITY_AGENT_PRESET: str = Field(default="pro-search", description="Default Perplexity preset for reputation research")

    @property
    def api_key(self) -> str:
        """Helper to get the actual API key string securely when needed."""
        return self.PERPLEXITY_API_KEY.get_secret_value()
    
    @property
    def redis_url(self) -> str:
        if self.REDIS_URL:
            return self.REDIS_URL

        scheme = "rediss" if self.REDIS_SSL else "redis"
        password = self.REDIS_PASSWORD.get_secret_value()

        auth = ""
        if self.REDIS_USERNAME and password:
            auth = f"{self.REDIS_USERNAME}:{password}@"
        elif password:
            auth = f":{password}@"
        elif self.REDIS_USERNAME:
            auth = f"{self.REDIS_USERNAME}@"

        return f"{scheme}://{auth}{self.REDIS_HOST}:{self.REDIS_PORT}/{self.REDIS_DB}"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True
    )

@lru_cache
def get_settings() -> Settings:
    """
    Get application settings. This function is cached to prevent
    repeatedly reading the .env file and re-validating settings on every function call.
    Uses lru_cache for high-performance dependency injection in FastAPI.
    """
    return Settings()

settings = get_settings()
