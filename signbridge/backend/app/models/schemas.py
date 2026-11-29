from __future__ import annotations

from typing import List, Optional
from pydantic import BaseModel, Field


class DetectionResult(BaseModel):
    """Result of a single sign-language detection pass on one video frame."""

    gesture: str = Field(..., description="Name of the detected ASL sign (e.g. 'HELLO')")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Model confidence score")
    timestamp: str = Field(..., description="ISO-8601 UTC timestamp of detection")
    recognized: bool = Field(..., description="True when a sign was actually detected in the frame")
    bbox: Optional[List[float]] = Field(
        default=None,
        description="Bounding box [x_min, y_min, x_max, y_max] in pixel coords (None if no detection)",
    )
    demo_mode: bool = Field(default=False, description="True when results come from the mock detector")


class SessionStats(BaseModel):
    """Aggregated statistics for the current WebSocket session."""

    total_signs: int = Field(..., ge=0, description="Number of signs successfully recognised in this session")
    session_duration: float = Field(..., ge=0.0, description="Total elapsed session time in seconds")
    avg_confidence: float = Field(..., ge=0.0, le=1.0, description="Average confidence across all detections")


class HealthResponse(BaseModel):
    """Payload returned by the GET /health endpoint."""

    status: str = Field(..., description="'ok' when the service is healthy")
    version: str = Field(..., description="Application version string")
    model_loaded: bool = Field(..., description="True when a real YOLO model is loaded and ready")
    demo_mode: bool = Field(..., description="True when the service is running in mock/demo mode")
