"""Perceptual-hash duplicate detection using ImageHash.

Laravel passes the contributor's previously stored phashes; we compute the new
image's phash and compare via Hamming distance. Stateless by design — the DB of
record stays in Laravel/MySQL.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

import imagehash
from PIL import Image

import config
import utils


def compute_phash(path: str) -> str:
    pil: Image.Image = utils.load_pil(path).convert("RGB")
    return str(imagehash.phash(pil))


def _hamming(a: str, b: str) -> Optional[int]:
    try:
        return imagehash.hex_to_hash(a) - imagehash.hex_to_hash(b)
    except Exception:  # noqa: BLE001 - ignore malformed stored hashes
        return None


def check_duplicate(current_phash: str, previous_hashes: List[str]) -> Dict[str, Any]:
    nearest: Optional[int] = None
    for previous in previous_hashes or []:
        distance = _hamming(current_phash, previous)
        if distance is None:
            continue
        if nearest is None or distance < nearest:
            nearest = distance

    is_duplicate = nearest is not None and nearest <= config.DUPLICATE_HAMMING_THRESHOLD
    return {
        "score": 0 if is_duplicate else 100,
        "passed": not is_duplicate,
        "is_duplicate": is_duplicate,
        "phash": current_phash,
        "nearest_distance": nearest,
        "threshold": config.DUPLICATE_HAMMING_THRESHOLD,
        "compared_against": len(previous_hashes or []),
    }
