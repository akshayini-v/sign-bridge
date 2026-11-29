"""
websocket.py
~~~~~~~~~~~~
WebSocket endpoint for real-time sign-language detection.

Protocol
--------
Client → Server
  * Binary message : JPEG frame bytes → runs detection, returns JSON result
  * Text  "PAUSE"  : stop processing frames, reply {"type":"paused"}
  * Text  "RESUME" : resume processing frames, reply {"type":"resumed"}
  * Text  "STATUS" : reply with current engine status

Server → Client (every binary frame)
  DetectionResult JSON (see app.models.schemas)

Server → Client (periodic keepalive)
  {"type": "ping", "timestamp": "<ISO-8601>"}

Frame-skip
----------
The server processes every Nth frame (N = settings.FRAME_SKIP).  Skipped
frames receive an immediate {"type":"skipped"} acknowledgement so the client
connection stays alive.
"""
from __future__ import annotations

import asyncio
import json
import logging
import time
from datetime import datetime, timezone

from fastapi import WebSocket, WebSocketDisconnect

from app.core.config import settings
from app.services.detection_engine import DetectionEngine

logger = logging.getLogger(__name__)

# Shared engine instance – created once at import time so it is reused across
# all WebSocket connections (avoids reloading the model per connection).
_engine = DetectionEngine()

# How often (seconds) to send a keepalive ping to the client
_PING_INTERVAL = 5.0


async def websocket_endpoint(websocket: WebSocket) -> None:
    """
    Main WebSocket handler mounted at ``/ws/detect``.

    Accepts binary (JPEG frame) and text (control command) messages from the
    client and streams back JSON detection results.
    """
    await websocket.accept()
    client_id = id(websocket)
    logger.info("WebSocket client connected: %s", client_id)

    frame_counter: int = 0
    paused: bool = False
    last_ping: float = time.monotonic()

    try:
        while True:
            # -----------------------------------------------------------------
            # Send a keepalive ping if the interval has elapsed
            # -----------------------------------------------------------------
            now = time.monotonic()
            if now - last_ping >= _PING_INTERVAL:
                await websocket.send_text(
                    json.dumps(
                        {
                            "type": "ping",
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                        }
                    )
                )
                last_ping = now

            # -----------------------------------------------------------------
            # Receive the next message with a short timeout so the ping check
            # above fires even when the client sends nothing.
            # -----------------------------------------------------------------
            try:
                # receive_bytes / receive_text share the same underlying receive()
                raw = await asyncio.wait_for(
                    websocket.receive(),
                    timeout=_PING_INTERVAL,
                )
            except asyncio.TimeoutError:
                # No message arrived within the timeout – loop back to ping check
                continue

            message_type: str = raw.get("type", "")

            # -----------------------------------------------------------------
            # Binary message → JPEG frame
            # -----------------------------------------------------------------
            if message_type == "websocket.receive" and raw.get("bytes") is not None:
                frame_bytes: bytes = raw["bytes"]

                if paused:
                    # Acknowledge without processing
                    await websocket.send_text(json.dumps({"type": "paused"}))
                    continue

                frame_counter += 1

                # Frame-skip: drop frames that are not multiples of FRAME_SKIP
                if frame_counter % settings.FRAME_SKIP != 0:
                    await websocket.send_text(json.dumps({"type": "skipped"}))
                    continue

                # Validate frame size
                if len(frame_bytes) > settings.WS_MAX_SIZE:
                    await websocket.send_text(
                        json.dumps(
                            {
                                "type": "error",
                                "message": f"Frame exceeds maximum size ({settings.WS_MAX_SIZE} bytes).",
                            }
                        )
                    )
                    continue

                try:
                    result = await _engine.detect(frame_bytes)
                    await websocket.send_text(json.dumps({"type": "detection", **result.model_dump()}))
                except Exception as exc:  # noqa: BLE001
                    logger.exception("Detection error for client %s: %s", client_id, exc)
                    await websocket.send_text(
                        json.dumps({"type": "error", "message": str(exc)})
                    )

            # -----------------------------------------------------------------
            # Text message → control command
            # -----------------------------------------------------------------
            elif message_type == "websocket.receive" and raw.get("text") is not None:
                command: str = raw["text"].strip().upper()

                if command == "PAUSE":
                    paused = True
                    logger.info("Client %s paused detection.", client_id)
                    await websocket.send_text(
                        json.dumps(
                            {
                                "type": "paused",
                                "timestamp": datetime.now(timezone.utc).isoformat(),
                            }
                        )
                    )

                elif command == "RESUME":
                    paused = False
                    frame_counter = 0  # Reset skip counter on resume
                    logger.info("Client %s resumed detection.", client_id)
                    await websocket.send_text(
                        json.dumps(
                            {
                                "type": "resumed",
                                "timestamp": datetime.now(timezone.utc).isoformat(),
                            }
                        )
                    )

                elif command == "SIMULATE":
                    accepted = _engine.request_demo_sign()
                    await websocket.send_text(
                        json.dumps(
                            {
                                "type": "ack",
                                "command": "SIMULATE",
                                "accepted": accepted,
                            }
                        )
                    )

                elif command == "STATUS":
                    status = _engine.get_status()
                    status.update(
                        {
                            "type": "status",
                            "paused": paused,
                            "frame_counter": frame_counter,
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                        }
                    )
                    await websocket.send_text(json.dumps(status))

                else:
                    await websocket.send_text(
                        json.dumps(
                            {
                                "type": "error",
                                "message": f"Unknown command: '{command}'. "
                                           "Supported: PAUSE, RESUME, STATUS",
                            }
                        )
                    )

            # -----------------------------------------------------------------
            # Disconnect signal from FastAPI
            # -----------------------------------------------------------------
            elif message_type == "websocket.disconnect":
                logger.info("WebSocket client disconnected: %s", client_id)
                break

    except WebSocketDisconnect:
        logger.info("WebSocket client %s disconnected (WebSocketDisconnect).", client_id)
    except Exception as exc:  # noqa: BLE001
        logger.exception("Unhandled WebSocket error for client %s: %s", client_id, exc)
        try:
            await websocket.send_text(
                json.dumps({"type": "error", "message": "Internal server error."})
            )
        except Exception:
            pass
    finally:
        logger.info("WebSocket session ended for client %s.", client_id)


def get_engine() -> DetectionEngine:
    """Return the shared DetectionEngine (useful for status endpoints)."""
    return _engine
