"""
detection_engine.py
~~~~~~~~~~~~~~~~~~~
Unified detection interface that selects the appropriate backend at startup:

* Real inference  → YOLODetector (requires ultralytics + a trained .pt file)
* Demo / fallback → MockDetector  (always available, no extra dependencies)

Selection logic
---------------
1. If DEMO_MODE=True  → always use MockDetector.
2. If DEMO_MODE=False → try to load YOLODetector.
   - If the model loads successfully → use YOLODetector.
   - If loading fails (file missing, ultralytics not installed, …) → fall back
     to MockDetector and log a warning.
"""
from __future__ import annotations

import logging
from typing import Any, Dict, Union

from app.core.config import settings
from app.models.schemas import DetectionResult
from app.services.mock_detector import MockDetector
from app.services.yolo_detector import ModelNotLoadedError, YOLODetector

logger = logging.getLogger(__name__)


class DetectionEngine:
    """
    High-level detection facade used by the WebSocket handler.

    Attributes
    ----------
    _detector : MockDetector | YOLODetector
        The active backend detector.
    _using_mock : bool
        ``True`` when the mock detector is in use.
    """

    def __init__(self) -> None:
        self._detector: Union[MockDetector, YOLODetector]
        self._using_mock: bool

        if settings.DEMO_MODE:
            logger.info("DEMO_MODE=True → using MockDetector.")
            self._detector = MockDetector()
            self._using_mock = True
        else:
            logger.info(
                "DEMO_MODE=False → attempting to load YOLODetector from '%s' …",
                settings.MODEL_PATH,
            )
            yolo = YOLODetector(settings.MODEL_PATH)
            if yolo.loaded:
                self._detector = yolo
                self._using_mock = False
                logger.info("YOLODetector loaded successfully.")
            else:
                logger.warning(
                    "YOLODetector failed to load – falling back to MockDetector. "
                    "Set DEMO_MODE=true to suppress this warning."
                )
                self._detector = MockDetector()
                self._using_mock = True

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def detect(self, frame_bytes: bytes) -> DetectionResult:
        """
        Run detection on a single JPEG frame.

        Parameters
        ----------
        frame_bytes:
            Raw JPEG bytes received over the WebSocket.

        Returns
        -------
        DetectionResult
        """
        try:
            return await self._detector.detect(frame_bytes)
        except ModelNotLoadedError:
            # This should not happen (we fall back during __init__), but guard
            # just in case the model is unloaded at runtime.
            logger.error("YOLODetector raised ModelNotLoadedError at runtime; switching to mock.")
            self._detector = MockDetector()
            self._using_mock = True
            return await self._detector.detect(frame_bytes)

    @property
    def is_demo_mode(self) -> bool:
        """``True`` when results come from the mock detector."""
        return self._using_mock

    def request_demo_sign(self) -> bool:
        """Ask the mock detector for one simulated sign. Returns False when a real model is active."""
        if isinstance(self._detector, MockDetector):
            self._detector.request_sign()
            return True
        return False

    def get_status(self) -> Dict[str, Any]:
        """Return a serialisable dict describing the engine's current state."""
        base: Dict[str, Any] = {
            "demo_mode": self._using_mock,
            "detector_type": "mock" if self._using_mock else "yolo",
        }

        if isinstance(self._detector, YOLODetector):
            base.update(self._detector.get_status())
        else:
            base.update(
                {
                    "loaded": True,          # Mock is always "loaded"
                    "model_path": None,
                    "classes": [],
                }
            )

        return base
