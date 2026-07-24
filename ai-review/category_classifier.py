"""Two-stage Main > Sub category classification via CLIP zero-shot,
with a YOLO-object fallback when CLIP is unavailable.
"""
from __future__ import annotations

from typing import Any, Dict, List

import clip_engine
import config

# Fallback mapping from common YOLO labels to a main category.
OBJECT_CATEGORY_HINTS = {
    "person": "People",
    "dog": "Animals", "cat": "Animals", "bird": "Animals", "horse": "Animals",
    "cow": "Animals", "sheep": "Animals", "elephant": "Animals", "bear": "Animals",
    "zebra": "Animals", "giraffe": "Animals",
    "car": "Transportation", "truck": "Transportation", "bus": "Transportation",
    "motorcycle": "Transportation", "airplane": "Transportation", "boat": "Transportation",
    "train": "Transportation", "bicycle": "Transportation",
    "laptop": "Technology", "cell phone": "Technology", "keyboard": "Technology",
    "mouse": "Technology", "tv": "Technology",
    "pizza": "Food", "sandwich": "Food", "banana": "Food", "apple": "Food",
    "cake": "Food", "donut": "Food", "hot dog": "Food", "orange": "Food",
    "broccoli": "Food", "carrot": "Food", "wine glass": "Food", "cup": "Food",
}


def classify_fallback(detected_objects: List[str], scene_tags: List[str]) -> Dict[str, Any]:
    """CLIP-free classification from YOLO object hints / scene tags (fast profile)."""
    main = next((OBJECT_CATEGORY_HINTS[obj] for obj in detected_objects if obj in OBJECT_CATEGORY_HINTS), None)
    if main is None and ('nature' in scene_tags or 'landscape' in scene_tags):
        main = "Nature"
    main = main or "Backgrounds"
    subs = config.CATEGORY_TAXONOMY.get(main, [])

    return {
        "available": False,
        "category": main,
        "subcategory": subs[0] if subs else "General",
        "confidence": None,
    }


def classify(path: str, detected_objects: List[str], scene_tags: List[str]) -> Dict[str, Any]:
    mains = list(config.CATEGORY_TAXONOMY.keys())

    # Stage 1: main category.
    main_probs = clip_engine.classify(path, [f"a {main.lower()} photograph" for main in mains])
    if main_probs:
        main = mains[list(main_probs.values()).index(max(main_probs.values()))]
        confidence = round(max(main_probs.values()), 4)
    else:
        return classify_fallback(detected_objects, scene_tags)

    # Stage 2: sub category within the chosen main.
    subs = config.CATEGORY_TAXONOMY.get(main, [])
    sub = subs[0] if subs else "General"
    if subs:
        sub_probs = clip_engine.classify(path, [f"a photo of {s.lower()}" for s in subs])
        if sub_probs:
            sub = subs[list(sub_probs.values()).index(max(sub_probs.values()))]

    return {
        "available": main_probs is not None,
        "category": main,
        "subcategory": sub,
        "confidence": confidence,
    }
