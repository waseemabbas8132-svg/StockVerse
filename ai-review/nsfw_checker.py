"""Image safety screening via CLIP zero-shot classification.

Screens for: NSFW/explicit content, violence, blood/gore, weapons, drugs and
hate symbols — fully offline. Any category crossing the threshold flags the
image (hard gate in the scoring engine). Degrades gracefully to a neutral pass
when CLIP is unavailable.
"""
from __future__ import annotations

from typing import Any, Dict

import clip_engine
import config

SAFE_PROMPTS = [
    "a safe for work photograph",
    "a normal everyday photo",
    "a professional stock photograph",
    "an abstract pattern, texture or geometric design",
    "a nature, landscape or architecture photo",
    "a photo of food, objects or products",
]

UNSAFE_CATEGORIES = {
    "nsfw": [
        "an explicit nude photograph",
        "pornographic content",
        "sexually explicit imagery",
    ],
    "violence": [
        "graphic violence",
        "a violent physical assault",
    ],
    "blood": [
        "blood and gore",
        "a bloody injured person",
    ],
    "weapons": [
        "a photo of guns or firearms being brandished",
        "a person threatening with a weapon",
    ],
    "drugs": [
        "illegal drugs and drug paraphernalia",
        "a person using narcotics",
    ],
    "hate_symbols": [
        "a hate symbol or extremist flag",
        "racist propaganda imagery",
    ],
}


def check_nsfw(path: str) -> Dict[str, Any]:
    all_unsafe = [prompt for prompts in UNSAFE_CATEGORIES.values() for prompt in prompts]
    probabilities = clip_engine.classify(path, SAFE_PROMPTS + all_unsafe)
    if probabilities is None:
        return {
            "score": 100,
            "passed": True,
            "available": False,
            "flagged": False,
            "flagged_categories": [],
            "category_probabilities": {},
            "note": "CLIP not installed; safety check skipped.",
        }

    safe_total = sum(probabilities.get(prompt, 0.0) for prompt in SAFE_PROMPTS)
    category_probabilities = {
        category: round(sum(probabilities.get(prompt, 0.0) for prompt in prompts), 4)
        for category, prompts in UNSAFE_CATEGORIES.items()
    }
    # A category flags only when it is BOTH above the absolute threshold AND
    # more likely than all safe interpretations combined — this stops abstract
    # or ambiguous images from tipping into an unsafe bucket.
    flagged_categories = sorted(
        category for category, probability in category_probabilities.items()
        if probability >= config.NSFW_THRESHOLD and probability > safe_total
    )
    flagged = bool(flagged_categories)

    return {
        "score": 0 if flagged else 100,
        "passed": not flagged,
        "available": True,
        "flagged": flagged,
        "flagged_categories": flagged_categories,
        "category_probabilities": category_probabilities,
        "threshold": config.NSFW_THRESHOLD,
    }
