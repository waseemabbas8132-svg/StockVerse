"""Watermark / visible-text detection with EasyOCR.

Performance:
  * The reader is a lazy singleton (or eagerly created by warmup() at startup)
    — never re-initialised per request.
  * OCR runs on a DOWNSCALED copy (max side config.OCR_MAX_SIDE) of the
    already-loaded image array instead of re-reading the full-resolution file:
    watermarks/overlay text remain perfectly detectable at 1280px while
    inference time drops by an order of magnitude on 6-megapixel uploads.

If EasyOCR isn't installed the check degrades gracefully to a neutral result.
"""
from __future__ import annotations

import threading
import time
from typing import Any, Dict, List

import cv2
import numpy as np

import config
import utils

_reader = None
_reader_failed = False
_reader_lock = threading.Lock()


def _get_reader():
    """Lazy singleton EasyOCR reader. Returns None if unavailable.

    Lock-guarded: the video pipeline calls OCR from parallel worker threads,
    and without the lock every thread that arrives before the first load
    finishes builds its OWN reader (~13s and hundreds of MB each).
    """
    global _reader, _reader_failed
    if _reader is not None:
        return _reader
    if _reader_failed or not utils.module_available("easyocr"):
        return None
    with _reader_lock:
        if _reader is not None or _reader_failed:  # settled while we waited
            return _reader
        try:
            import easyocr  # noqa: WPS433 - intentional lazy import

            started = time.time()
            # EasyOCR only supports CUDA for GPU; every other device stays CPU.
            use_gpu = config.get_device() == "cuda"
            reader = easyocr.Reader(["en"], gpu=use_gpu, verbose=False)
            utils.logger.info("EasyOCR loaded in %.1fs (gpu=%s)", time.time() - started, use_gpu)
            _reader = reader
            return _reader
        except Exception as exc:  # noqa: BLE001
            utils.logger.warning("EasyOCR unavailable, skipping OCR: %s", exc)
            _reader_failed = True
            return None


def warmup() -> bool:
    """Force-load the reader (called from the FastAPI startup hook)."""
    return _get_reader() is not None


def _looks_like_watermark(text: str) -> bool:
    lowered = text.lower().strip()
    return any(keyword in lowered for keyword in config.WATERMARK_KEYWORDS)


def _polygon_area(box: List[List[float]]) -> float:
    pts = np.array(box, dtype=np.float64)
    x = pts[:, 0]
    y = pts[:, 1]
    return 0.5 * abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1)))


def _downscale(image_bgr: np.ndarray) -> np.ndarray:
    height, width = image_bgr.shape[:2]
    longest = max(height, width)
    if longest <= config.OCR_MAX_SIDE:
        return image_bgr
    scale = config.OCR_MAX_SIDE / longest
    return cv2.resize(image_bgr, (int(width * scale), int(height * scale)), interpolation=cv2.INTER_AREA)


def check_ocr(image_bgr: np.ndarray) -> Dict[str, Any]:
    reader = _get_reader()
    if reader is None:
        return {
            "score": 100,
            "passed": True,
            "available": False,
            "detected_text": [],
            "watermark_suspected": False,
            "text_area_ratio": 0.0,
            "note": "OCR model not installed; check skipped.",
        }

    small = _downscale(image_bgr)
    small_area = small.shape[0] * small.shape[1] or 1

    try:
        # greedy decoder ≈ same watermark-detection quality, noticeably faster
        # recognition than the default beam search on CPU.
        results = reader.readtext(small, decoder="greedy", batch_size=4)
    except Exception as exc:  # noqa: BLE001
        utils.logger.warning("OCR read failed: %s", exc)
        return {
            "score": 100, "passed": True, "available": False,
            "detected_text": [], "watermark_suspected": False,
            "text_area_ratio": 0.0, "note": "OCR read failed; check skipped.",
        }

    detected: List[str] = []
    watermark_suspected = False
    text_area = 0.0

    for box, text, confidence in results:
        if confidence < 0.3 or not text.strip():
            continue
        detected.append(text.strip())
        text_area += _polygon_area(box)
        if _looks_like_watermark(text):
            watermark_suspected = True

    # Ratio is scale-invariant: text area and image area shrink together.
    area_ratio = text_area / small_area
    large_text = area_ratio >= config.OCR_TEXT_AREA_REJECT_RATIO

    if watermark_suspected:
        score = 0
    elif large_text:
        score = 40
    elif detected:
        score = 85  # incidental small text is tolerated but not perfect
    else:
        score = 100

    return {
        "score": score,
        "passed": not (watermark_suspected or large_text),
        "available": True,
        "detected_text": detected[:20],
        "watermark_suspected": watermark_suspected,
        "large_text": large_text,
        "text_area_ratio": round(area_ratio, 4),
    }
