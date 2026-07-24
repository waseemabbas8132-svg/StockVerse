"""Scene attribute analysis via CLIP zero-shot: indoor/outdoor, day/night,
visible weather and the primary subject. Degrades to unknowns without CLIP.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

import clip_engine

SETTING_PROMPTS = {
    "indoor": "an indoor scene photographed inside a building",
    "outdoor": "an outdoor scene photographed outside",
}

TIME_PROMPTS = {
    "day": "a photo taken during the day in daylight",
    "night": "a photo taken at night in the dark",
}

WEATHER_PROMPTS = {
    "sunny": "a sunny clear-sky outdoor photo",
    "cloudy": "an overcast cloudy-sky photo",
    "rainy": "a rainy wet-weather photo",
    "snowy": "a snowy winter photo",
    "foggy": "a foggy misty photo",
}


def _best(path: str, prompts: Dict[str, str]) -> Optional[str]:
    result = clip_engine.classify(path, list(prompts.values()))
    if not result:
        return None
    by_label = {label: result.get(prompt, 0.0) for label, prompt in prompts.items()}
    return max(by_label, key=by_label.get)


def analyze_scene(path: str, detected_counts: Dict[str, int], scene_tags: List[str]) -> Dict[str, Any]:
    setting = _best(path, SETTING_PROMPTS)
    time_of_day = _best(path, TIME_PROMPTS)
    weather = _best(path, WEATHER_PROMPTS) if setting == "outdoor" else None

    # Primary subject: most frequent YOLO object, else the strongest scene tag.
    primary_subject = None
    if detected_counts:
        primary_subject = max(detected_counts, key=detected_counts.get)
    elif scene_tags:
        primary_subject = scene_tags[0]

    return {
        "available": setting is not None,
        "setting": setting,               # indoor | outdoor | None
        "time_of_day": time_of_day,       # day | night | None
        "weather": weather,               # sunny/cloudy/rainy/snowy/foggy | None
        "primary_subject": primary_subject,
    }
