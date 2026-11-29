"""
main.py
~~~~~~~
FastAPI application entry point.

Run from the ``backend`` directory:

    uvicorn app.main:app --reload --port 8000
"""
from __future__ import annotations

import logging

from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware

from app.api.websocket import get_engine, websocket_endpoint
from app.core.config import settings
from app.models.schemas import HealthResponse

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

app = FastAPI(
    title=f"{settings.APP_NAME} API",
    version=settings.VERSION,
    description="Real-time sign-language detection over WebSocket.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()],
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/health", response_model=HealthResponse, tags=["system"])
def health() -> HealthResponse:
    """Service health and whether a real model (not the demo detector) is active."""
    engine = get_engine()
    status = engine.get_status()
    return HealthResponse(
        status="ok",
        version=settings.VERSION,
        model_loaded=bool(status.get("loaded")) and not engine.is_demo_mode,
        demo_mode=engine.is_demo_mode,
    )


@app.websocket("/ws/detect")
async def ws_detect(websocket: WebSocket) -> None:
    """Binary JPEG frames in -> JSON detection results out. Text commands: PAUSE, RESUME, STATUS."""
    await websocket_endpoint(websocket)
