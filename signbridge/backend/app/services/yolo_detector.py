"""
yolo_detector.py
~~~~~~~~~~~~~~~~
Real YOLO-based sign-language detector.

HOW TO PLUG IN YOUR OWN MODEL
-------------------------------
1. Train a YOLO model (e.g. YOLOv8n) on your sign-language dataset.
   Each class name should be the sign label (e.g. "HELLO", "THANK", …).
2. Export the trained weights to a .pt file.
3. Set MODEL_PATH in .env to the path of that file.
4. Set DEMO_MODE=false in .env.
5. Restart the server – YOLODetector will load the weights automatically.

The class-name list (self.classes) is read directly from the model metadata,
so no code changes are needed after swapping the weights file.
"""
from __future__ import annotations

import asyncio
import io
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Custom exceptions
# ---------------------------------------------------------------------------

class ModelNotLoadedError(RuntimeError):
    """Raised when detect() is called but no model has been loaded."""


# ---------------------------------------------------------------------------
# Optional ultralytics import
# ---------------------------------------------------------------------------
# ultralytics is optional – if not installed the class degrades gracefully.
try:
    from ultralytics import YOLO as _YOLO          # type: ignore
    _ULTRALYTICS_AVAILABLE = True
except ImportError:
    _ULTRALYTICS_AVAILABLE = False
    logger.warning(
        "ultralytics is not installed.  YOLODetector will be unavailable. "
        "Install it with:  pip install ultralytics"
    )

# PIL is used to decode raw JPEG bytes into a numpy array for YOLO
try:
    from PIL import Image as _PILImage              # type: ignore
    import numpy as _np                             # type: ignore
    _PIL_AVAILABLE = True
except ImportError:
    _PIL_AVAILABLE = False
    logger.warning("Pillow / numpy not found – image decoding will fail.")


class YOLODetector:
    """
    Wraps an ultralytics YOLO model for real-time sign-language detection.

    If the model file is missing, ultralytics is not installed, or any other
    error occurs during loading, ``self.loaded`` is set to ``False`` and all
    ``detect()`` calls will raise :class:`ModelNotLoadedError`.
    """

    def __init__(self, model_path: str) -> None:
        self.model_path = model_path
        self.loaded: bool = False
        self._model: Optional[Any] = None
        self.classes: List[str] = []

        self._load_model()

    # ------------------------------------------------------------------
    # Initialisation
    # ------------------------------------------------------------------

    def _load_model(self) -> None:
        """Attempt to load the YOLO model from *model_path*."""
        if not _ULTRALYTICS_AVAILABLE:
            logger.error("Cannot load YOLO model: ultralytics is not installed.")
            return

        if not _PIL_AVAILABLE:
            logger.error("Cannot load YOLO model: Pillow/numpy are not installed.")
            return

        try:
            import os
            if not os.path.exists(self.model_path):
                logger.warning(
                    "Model file not found at '%s'.  "
                    "YOLODetector will remain unloaded.",
                    self.model_path,
                )
                return

            logger.info("Loading YOLO model from '%s' …", self.model_path)
            self._model = _YOLO(self.model_path)

            # Read class names from model metadata
            # ultralytics stores them in model.names (dict[int, str])
            if hasattr(self._model, "names") and self._model.names:
                self.classes = list(self._model.names.values())
            else:
                self.classes = []

            self.loaded = True
            logger.info(
                "YOLO model loaded successfully.  Classes (%d): %s",
                len(self.classes),
                self.classes,
            )

        except Exception as exc:  # noqa: BLE001
            logger.exception("Failed to load YOLO model: %s", exc)
            self.loaded = False

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def detect(self, frame_bytes: bytes) -> "DetectionResult":  # noqa: F821
        """
        Run YOLO inference on a JPEG frame.

        Parameters
        ----------
        frame_bytes:
            Raw JPEG bytes from the WebSocket client.

        Returns
        -------
        DetectionResult
            The highest-confidence detection in the frame, or a
            ``recognized=False`` result when the model finds nothing above
            the confidence threshold.

        Raises
        ------
        ModelNotLoadedError
            When called before a model has been successfully loaded.
        """
        # Import here to avoid circular dependency at module level
        from app.models.schemas import DetectionResult
        from app.core.config import settings

        if not self.loaded or self._model is None:
            raise ModelNotLoadedError(
                "YOLO model is not loaded.  "
                "Check MODEL_PATH and ensure ultralytics is installed."
            )

        timestamp = datetime.now(timezone.utc).isoformat()

        # Decode JPEG bytes → PIL Image → numpy array (runs in thread to avoid
        # blocking the event loop during CPU-bound image decoding)
        loop = asyncio.get_event_loop()
        image_array = await loop.run_in_executor(None, self._decode_frame, frame_bytes)

        # Run inference in a thread pool so the event loop stays responsive
        results = await loop.run_in_executor(None, self._run_inference, image_array)

        # Parse results -------------------------------------------------------
        best_gesture: str = ""
        best_confidence: float = 0.0
        best_bbox: Optional[List[float]] = None

        for result in results:
            if result.boxes is None:
                continue
            for box in result.boxes:
                conf = float(box.conf[0])
                if conf < settings.CONFIDENCE_THRESHOLD:
                    continue
                if conf > best_confidence:
                    best_confidence = conf
                    cls_id = int(box.cls[0])
                    best_gesture = (
                        self._model.names.get(cls_id, str(cls_id))
                        if hasattr(self._model, "names")
                        else str(cls_id)
                    )
                    # xyxy format: [x_min, y_min, x_max, y_max]
                    xyxy = box.xyxy[0].tolist()
                    best_bbox = [round(v, 2) for v in xyxy]

        recognized = best_confidence >= settings.CONFIDENCE_THRESHOLD and bool(best_gesture)

        return DetectionResult(
            gesture=best_gesture,
            confidence=round(best_confidence, 4),
            timestamp=timestamp,
            recognized=recognized,
            bbox=best_bbox,
            demo_mode=False,
        )

    def get_status(self) -> Dict[str, Any]:
        """Return a dict summarising the detector's current state."""
        return {
            "loaded": self.loaded,
            "model_path": self.model_path,
            "classes": self.classes,
            "num_classes": len(self.classes),
        }

    # ------------------------------------------------------------------
    # Private helpers (run in thread pool)
    # ------------------------------------------------------------------

    @staticmethod
    def _decode_frame(frame_bytes: bytes) -> "_np.ndarray":
        """Decode raw JPEG bytes to a numpy RGB array."""
        image = _PILImage.open(io.BytesIO(frame_bytes)).convert("RGB")
        return _np.array(image)

    def _run_inference(self, image_array: "_np.ndarray") -> list:
        """Execute synchronous YOLO inference (called in a thread pool)."""
        # verbose=False suppresses per-frame stdout from ultralytics
        return self._model(image_array, verbose=False)
