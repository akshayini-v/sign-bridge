from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration. Values can be overridden via environment variables or backend/.env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    APP_NAME: str = "SignBridge"
    VERSION: str = "1.0.0"

    # True  -> MockDetector (clearly labelled DEMO MODE in the UI)
    # False -> load the trained YOLO weights at MODEL_PATH
    DEMO_MODE: bool = True

    # Path to the trained sign-language YOLO weights (.pt)
    MODEL_PATH: str = "models/sign_model.pt"

    # Maximum WebSocket frame size (bytes)
    WS_MAX_SIZE: int = 10 * 1024 * 1024

    # Minimum confidence (0.0 - 1.0) for a detection to count as recognised
    CONFIDENCE_THRESHOLD: float = 0.7

    # Process every Nth incoming frame (reduces CPU load)
    FRAME_SKIP: int = 2

    # Comma-separated list of origins allowed to call the HTTP API
    CORS_ORIGINS: str = "http://localhost:3000"


settings = Settings()
