"""Deterministic scene-caption composer — one human-readable sentence
describing what the image contains, built entirely from real signals (YOLO
detections, subject-region color analysis, scene setting). No external LLM
call, matching this project's offline-only constraint (see
metadata_generator.py's docstring for the same rule). This is a template
filled from measured facts, not a generative captioning model — every word
in the caption corresponds to something the pipeline actually detected.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

import cv2
import numpy as np


# A mean color estimate needs at most a few hundred pixels per side, not a
# multi-megapixel region — subsampling the FULL-RESOLUTION arrays with a
# stride (cheap numpy view, no copy) before masking/converting keeps caption
# generation to single-digit milliseconds regardless of image resolution.
_COLOR_SAMPLE_SIDE = 200


def _dominant_color_name(image_bgr: np.ndarray, region_mask: Optional[np.ndarray]) -> Optional[str]:
    """Coarse color-name bucket (black/white/gray/red/orange/yellow/green/
    teal/blue/purple/pink) from the mean hue/sat/value of the given region —
    the same kind of heuristic stock sites use for auto color-tagging.
    """
    height, width = image_bgr.shape[:2]
    row_stride = max(1, height // _COLOR_SAMPLE_SIDE)
    col_stride = max(1, width // _COLOR_SAMPLE_SIDE)
    small_image = image_bgr[::row_stride, ::col_stride]
    small_mask = region_mask[::row_stride, ::col_stride] if region_mask is not None else None

    pixels = small_image[small_mask] if small_mask is not None else small_image.reshape(-1, 3)
    if pixels.size == 0:
        return None
    hsv = cv2.cvtColor(pixels.reshape(-1, 1, 3).astype(np.uint8), cv2.COLOR_BGR2HSV).reshape(-1, 3)
    hue, sat, val = float(hsv[:, 0].mean()), float(hsv[:, 1].mean()), float(hsv[:, 2].mean())

    if val < 50:
        return "black"
    if sat < 30 and val > 200:
        return "white"
    if sat < 35:
        return "gray"
    if hue < 10 or hue >= 170:
        return "red"
    if hue < 20:
        return "orange"
    if hue < 35:
        return "yellow"
    if hue < 85:
        return "green"
    if hue < 100:
        return "teal"
    if hue < 130:
        return "blue"
    if hue < 155:
        return "purple"
    return "pink"


def _article(word: str) -> str:
    return "An" if word[:1].lower() in "aeiou" else "A"


def _subject_phrase(detected_counts: Dict[str, int], color_name: Optional[str]) -> Optional[str]:
    if not detected_counts:
        return None
    primary = max(detected_counts, key=detected_counts.get)
    count = detected_counts[primary]
    color_prefix = f"{color_name} " if color_name else ""
    if count == 1:
        return f"{_article(color_name or primary)} {color_prefix}{primary}"
    return f"{count} {color_prefix}{primary}s"


def generate(
    image_bgr: np.ndarray,
    mask: Optional[np.ndarray],
    detected_counts: Dict[str, int],
    scene: Dict[str, Any],
) -> str:
    """One sentence: "<subject phrase> [on <background>|in an <setting> setting]."
    Degrades gracefully — with no detections it's a generic "Stock
    photograph[, background]."; with no mask/scene data it's just the
    subject phrase.
    """
    subject_color = _dominant_color_name(image_bgr, mask) if mask is not None else None
    subject = _subject_phrase(detected_counts, subject_color)

    background_phrase = None
    if mask is not None:
        bg_color = _dominant_color_name(image_bgr, ~mask)
        if bg_color in ("white", "gray", "black"):
            background_phrase = f"a clean {bg_color} studio background"
        elif bg_color:
            background_phrase = f"a {bg_color} background"

    setting = scene.get("setting")  # 'indoor' | 'outdoor' | None

    base = subject if subject else "Stock photograph"
    base = base[:1].upper() + base[1:]

    tail: List[str] = []
    if background_phrase:
        tail.append(f"on {background_phrase}")
    elif setting:
        tail.append(f"in an {setting} setting")

    caption = base + (" " + " ".join(tail) if tail else "")
    return caption.strip() + "."
