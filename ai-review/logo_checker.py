"""Logo / brand-mark detection.

Two complementary signals, both offline:
  1. CLIP zero-shot: "does this image prominently feature a brand logo?"
  2. OCR text (already extracted upstream) matched against brand keywords.

Trademark-bearing images can't be sold as commercial stock, so a confident
logo hit is treated as a hard gate by the scoring engine.
"""
from __future__ import annotations

from typing import Any, Dict, List

import clip_engine
import config

NO_LOGO_PROMPTS = [
    "a plain photograph without any logos or branding",
    "a natural scene with no text or trademarks",
]

LOGO_PROMPTS = [
    "an image prominently featuring a company logo",
    "a product photo showing a visible brand trademark",
]

BRAND_KEYWORDS = [
    "nike", "adidas", "apple", "samsung", "coca-cola", "coca cola", "pepsi",
    "mcdonald", "starbucks", "google", "microsoft", "amazon", "facebook",
    "instagram", "toyota", "bmw", "mercedes", "disney", "netflix",
]


def check_logo(path: str, detected_text: List[str], use_clip: bool = True) -> Dict[str, Any]:
    # Signal 1: brand names in OCR text.
    lowered = " ".join(detected_text).lower()
    brand_hits = sorted({brand for brand in BRAND_KEYWORDS if brand in lowered})

    # Signal 2: CLIP zero-shot logo probability (skipped in the fast profile).
    probabilities = clip_engine.classify(path, NO_LOGO_PROMPTS + LOGO_PROMPTS) if use_clip else None
    clip_available = probabilities is not None
    logo_probability = None
    clip_flagged = False
    if clip_available:
        logo_probability = round(sum(probabilities.get(prompt, 0.0) for prompt in LOGO_PROMPTS), 4)
        clip_flagged = logo_probability >= config.LOGO_THRESHOLD

    flagged = bool(brand_hits) or clip_flagged

    return {
        "score": 0 if flagged else 100,
        "passed": not flagged,
        "available": clip_available or bool(detected_text),
        "flagged": flagged,
        "brand_text_hits": brand_hits,
        "logo_probability": logo_probability,
        "threshold": config.LOGO_THRESHOLD,
    }
