"""Shared helpers for the AI review service.

Keep this module dependency-light so every checker can import it without
pulling heavy ML libraries. Heavy imports (torch, easyocr, ultralytics) live
inside the individual checker modules and are loaded lazily.
"""
from __future__ import annotations

import logging
import os
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image

logger = logging.getLogger("ai-review")


def clamp_score(value: float) -> int:
    """Clamp any raw score to an integer in the 0-100 range."""
    return int(max(0, min(100, round(value))))


def linear_score(value: float, floor: float, ceil: float) -> int:
    """Map a value onto 0-100 linearly between floor (0) and ceil (100)."""
    if ceil == floor:
        return 100 if value >= ceil else 0
    ratio = (value - floor) / (ceil - floor)
    return clamp_score(ratio * 100)


def band_score(value: float, low_ok: float, high_ok: float, low_hard: float, high_hard: float) -> int:
    """Score a value that is best inside [low_ok, high_ok].

    Full marks inside the ideal band, decaying linearly to 0 at the hard
    limits. Useful for brightness where both too-dark and too-bright are bad.
    """
    if low_ok <= value <= high_ok:
        return 100
    if value < low_ok:
        return linear_score(value, low_hard, low_ok)
    return linear_score(value, high_hard, high_ok)


def file_size_mb(path: str) -> float:
    return os.path.getsize(path) / (1024 * 1024)


def load_cv2(path: str) -> np.ndarray:
    """Load an image as a BGR numpy array. Raises FileNotFoundError/ValueError."""
    if not os.path.exists(path):
        raise FileNotFoundError(f"Image not found: {path}")
    image = cv2.imread(path)
    if image is None:
        # cv2 can fail silently on some formats (e.g. certain EPS/CMYK); fall back to PIL.
        pil = Image.open(path).convert("RGB")
        image = cv2.cvtColor(np.array(pil), cv2.COLOR_RGB2BGR)
    return image


def load_pil(path: str) -> Image.Image:
    if not os.path.exists(path):
        raise FileNotFoundError(f"Image not found: {path}")
    return Image.open(path)


def to_gray(image_bgr: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)


@lru_cache(maxsize=1)
def module_available(module_name: str) -> bool:
    """Cheap check whether an optional heavy dependency can be imported."""
    import importlib.util

    return importlib.util.find_spec(module_name) is not None
