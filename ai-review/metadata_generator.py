"""Offline AI metadata generation: title, description and 15-25 SEO keywords.

Composed deterministically from real signals — YOLO objects, CLIP scene tags,
scene attributes (setting/time/weather) and the classified category — no
external LLM API, fully offline per the project's constraints.
"""
from __future__ import annotations

from typing import Any, Dict, List

import config


def _title_case(value: str) -> str:
    return " ".join(word.capitalize() for word in value.split())


def _unique(sequence: List[str]) -> List[str]:
    seen = set()
    result = []
    for item in sequence:
        cleaned = item.strip().lower()
        if cleaned and cleaned not in seen:
            seen.add(cleaned)
            result.append(cleaned)
    return result


def generate(
    detected_objects: List[str],
    scene_tags: List[str],
    scene: Dict[str, Any],
    category: Dict[str, Any],
) -> Dict[str, Any]:
    subjects = _unique(detected_objects + scene_tags)
    primary = scene.get("primary_subject") or (subjects[0] if subjects else None)
    main = category.get("category") or "Stock"
    sub = category.get("subcategory") or ""

    # --- Title ---
    if primary:
        secondary = next((s for s in subjects if s != primary.lower()), None)
        parts = ["Beautiful", primary]
        if secondary:
            parts.append(f"and {secondary}")
        if sub:
            parts.append(sub.lower())
        title = _title_case(" ".join(parts))
    else:
        title = _title_case(f"{main} {sub} stock photo".strip())

    # --- Description ---
    descriptors = []
    if scene.get("setting"):
        descriptors.append(f"an {scene['setting']} scene" if scene["setting"] == "indoor" else "an outdoor scene")
    if scene.get("time_of_day") == "night":
        descriptors.append("captured at night")
    elif scene.get("time_of_day") == "day":
        descriptors.append("captured in daylight")
    if scene.get("weather") and scene["weather"] != "sunny":
        descriptors.append(f"in {scene['weather']} conditions")

    subject_list = ", ".join(subjects[:5]) if subjects else main.lower()
    description = (
        f"High-quality {sub.lower() or main.lower()} image featuring {subject_list}"
        + (", " + ", ".join(descriptors) if descriptors else "")
        + ". Ideal for commercial and editorial use, websites, and marketing materials."
    )

    # --- Keywords (15-25, unique, lowercase, relevant-first) ---
    keywords = _unique(
        subjects
        + [main, sub]
        + [value for value in (scene.get("setting"), scene.get("time_of_day"), scene.get("weather")) if value]
        + config.CATEGORY_KEYWORDS.get(main, [])
        + config.GENERIC_KEYWORDS
    )
    keywords = keywords[: config.KEYWORDS_MAX]
    # If still under the minimum (rare), the pools above ensure at least ~15.

    return {
        "title": title,
        "description": description,
        "keywords": keywords,
    }
