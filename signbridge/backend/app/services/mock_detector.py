"""
mock_detector.py
~~~~~~~~~~~~~~~~
DEMO MODE detector. It never invents a sign on its own.

Every frame returns ``recognized=False`` unless the client explicitly asks for
a simulated sign with the SIMULATE command. That keeps the demo honest: a sign
only appears when someone presses "Simulate sign" in the UI, and every result
carries ``demo_mode=True``.
"""
from __future__ import annotations

import asyncio
import random
from datetime import datetime, timezone

from app.models.schemas import DetectionResult

_ASL_SIGNS = [
    "HELLO", "MY", "NAME", "WATER", "HELP",
    "THANK", "YOU", "PLEASE", "YES", "NO",
    "GOOD", "MORNING", "I", "LOVE", "STOP",
]

_LATENCY_MIN = 0.02
_LATENCY_MAX = 0.06


class MockDetector:
    """Returns a simulated sign only after an explicit request."""

    def __init__(self) -> None:
        self._pending_requests: int = 0
        self._next_index: int = 0

    def request_sign(self) -> None:
        """Queue one simulated sign; it is returned by the next processed frame."""
        self._pending_requests += 1

    async def detect(self, frame_bytes: bytes) -> DetectionResult:
        await asyncio.sleep(random.uniform(_LATENCY_MIN, _LATENCY_MAX))
        timestamp = datetime.now(timezone.utc).isoformat()

        if self._pending_requests == 0:
            return DetectionResult(
                gesture="",
                confidence=0.0,
                timestamp=timestamp,
                recognized=False,
                bbox=None,
                demo_mode=True,
            )

        self._pending_requests -= 1
        gesture = _ASL_SIGNS[self._next_index]
        self._next_index = (self._next_index + 1) % len(_ASL_SIGNS)

        return DetectionResult(
            gesture=gesture,
            confidence=round(random.uniform(0.85, 0.97), 4),
            timestamp=timestamp,
            recognized=True,
            bbox=[160.0, 120.0, 460.0, 380.0],
            demo_mode=True,
        )
