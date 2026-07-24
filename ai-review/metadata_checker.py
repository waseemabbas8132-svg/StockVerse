"""Image metadata extraction (dimensions, format, EXIF) and validation of the
contributor-submitted metadata (title/description/keywords/category).

Uses Pillow only — cheap and dependency-light. The dimensions produced here
feed the resolution gate in quality_checker.
"""
from __future__ import annotations

from typing import Any, Dict, Optional

from PIL import Image, ExifTags

import utils


def extract_metadata(path: str) -> Dict[str, Any]:
    pil = utils.load_pil(path)
    width, height = pil.size

    has_exif = False
    camera = None
    try:
        exif = pil.getexif()
        if exif and len(exif) > 0:
            has_exif = True
            tag_map = {ExifTags.TAGS.get(k, k): v for k, v in exif.items()}
            camera = tag_map.get("Model")
    except Exception:  # noqa: BLE001 - EXIF parsing is best-effort
        has_exif = False

    return {
        "width": int(width),
        "height": int(height),
        "megapixels": round((width * height) / 1_000_000, 2),
        "format": pil.format,
        "mode": pil.mode,
        "file_size_mb": round(utils.file_size_mb(path), 2),
        "has_exif": has_exif,
        "camera": camera,
    }


def validate_metadata(metadata: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Score the contributor-submitted metadata for completeness/quality.

    When no metadata is provided (legacy callers), the check is neutral so old
    integrations are never penalised.
    """
    if not metadata:
        return {
            "score": 100,
            "passed": True,
            "available": False,
            "issues": [],
            "note": "No metadata provided; validation skipped.",
        }

    title = str(metadata.get("title") or "").strip()
    description = str(metadata.get("description") or "").strip()
    keywords_raw = str(metadata.get("keywords") or "").strip()
    category = str(metadata.get("category") or "").strip()
    keywords = [keyword.strip() for keyword in keywords_raw.split(",") if keyword.strip()]

    issues = []
    score = 100

    if not title:
        issues.append("missing_title")
        score -= 30
    elif len(title) < 10:
        issues.append("short_title")
        score -= 10

    if not description:
        issues.append("missing_description")
        score -= 25
    elif len(description.split()) < 5:
        issues.append("short_description")
        score -= 10

    if not category:
        issues.append("missing_category")
        score -= 15

    if len(keywords) == 0:
        issues.append("missing_keywords")
        score -= 30
    elif len(keywords) < 7:
        issues.append("few_keywords")
        score -= 15

    score = max(0, score)
    return {
        "score": score,
        "passed": score >= 70,
        "available": True,
        "issues": issues,
        "title_length": len(title),
        "description_words": len(description.split()) if description else 0,
        "keyword_count": len(keywords),
    }
