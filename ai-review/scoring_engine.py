"""Turns individual check results into technical + content scores and a
final approve/reject decision — modeled on how a professional stock-photo
reviewer actually works, not a raw image-quality checker.

Decision philosophy (content-first — see config.CONTENT_WEIGHTS): the score
is dominated by whether the AI can identify a clear, recognizable subject
(object_detection 35%) and whether that subject is visually legible
(subject_clarity 25%, from VisualClarityEngine — this REPLACES sharpness as
the thing that measures "is this clear"), then commercial sellability (20%)
and scene understanding (10%), with framing/resolution as small tie-breakers
(5% each). Raw sharpness/contrast/noise/brightness/exposure/color carry ZERO
weight in this score — they're surfaced purely as advisory warnings
(report_generator.py). A confidently-detected, clearly-legible subject is
never sunk by a low Laplacian-variance number elsewhere in the pipeline.

Hard gates (resolution floor, file size, duplicate, watermark, NSFW, logo,
"nothing recognizable at all", and "subject too small to matter") force a
reject regardless of the numeric score — those are the Level-1 checks a
human reviewer would also reject on sight, independent of how polished the
rest of the shot is.
"""
from __future__ import annotations

from typing import Any, Dict

import config


def _weighted(scores: Dict[str, float], weights: Dict[str, float]) -> int:
    total_weight = sum(weights.values())
    if total_weight == 0:
        return 0
    acc = sum(scores.get(key, 0) * weight for key, weight in weights.items())
    return int(round(acc / total_weight))


def technical_score(quality: Dict[str, Any]) -> int:
    """Holistic technical-quality reading shown on the dashboard. No longer
    the primary driver of approve/reject — see `content_score` for that."""
    scores = {key: quality[key]["score"] for key in config.TECHNICAL_WEIGHTS}
    return _weighted(scores, config.TECHNICAL_WEIGHTS)


def subject_clarity_score(object_score: int, visual_clarity_score: int) -> int:
    """Blend of "is there clearly a subject" (object_score) and "is that
    subject legible" (visual_clarity_score, from VisualClarityEngine) — the
    two read close-but-distinct, matching a human reviewer's two-part
    judgement ("yes obviously a dog, AND yes I can make out its features").
    This is what replaces sharpness as the primary clarity signal."""
    return _weighted(
        {"object_detection": object_score, "visual_clarity": visual_clarity_score},
        config.SUBJECT_CLARITY_WEIGHTS,
    )


def commercial_value_label(score: int) -> str:
    """0-100 commercial_usefulness_score -> the Low/Medium/High/Very High
    label a human reviewer would actually write down."""
    for floor, label in config.COMMERCIAL_VALUE_BANDS:
        if score >= floor:
            return label
    return "Low"


def commercial_usefulness_score(
    category: Dict[str, Any],
    metadata_validation: Dict[str, Any],
    ocr: Dict[str, Any],
) -> int:
    """Is this image ready to sell: does the AI recognize a sellable
    category, is the contributor's metadata filled in, is the frame free of
    watermark/heavy overlaid text? Missing metadata (pre-review, before the
    contributor has filled the form) scores neutral, not zero."""
    category_confidence = category.get("confidence")
    category_component = round(category_confidence * 100) if category_confidence is not None else 75
    scores = {
        "category_confidence": category_component,
        "metadata": metadata_validation["score"],
        "cleanliness": ocr["score"],
    }
    return _weighted(scores, config.COMMERCIAL_WEIGHTS)


def scene_understanding_score(category: Dict[str, Any], scene: Dict[str, Any]) -> int:
    """How well the AI understands the setting/content — driven by the
    category classifier's confidence, with a small bonus when the finer
    scene-attribute read (indoor/outdoor, time of day) also succeeded.
    Neutral (not punishing) when CLIP is unavailable."""
    confidence = category.get("confidence")
    if confidence is None:
        return 75
    score = confidence * 100
    if scene.get("available"):
        score = min(100, score + 5)
    return round(score)


def content_score(
    checks: Dict[str, Any],
    quality: Dict[str, Any],
    category: Dict[str, Any],
    scene: Dict[str, Any],
    visual_clarity: Dict[str, Any],
) -> Dict[str, int]:
    """The components behind config.CONTENT_WEIGHTS, plus the resulting
    weighted overall score. `visual_clarity` is VisualClarityEngine's
    output (visual_clarity_engine.assess())."""
    object_score = checks["objects"]["score"]
    components = {
        "object_detection": object_score,
        "subject_clarity": subject_clarity_score(object_score, visual_clarity["score"]),
        "commercial_usefulness": commercial_usefulness_score(category, checks["metadata_validation"], checks["ocr"]),
        "scene_understanding": scene_understanding_score(category, scene),
        "composition": quality["composition"]["score"],
        "resolution": quality["resolution"]["score"],
    }
    components["overall"] = _weighted(components, config.CONTENT_WEIGHTS)
    return components


def decide(checks: Dict[str, Any], overall: int) -> Dict[str, Any]:
    """Return {status, hard_failures[]}."""
    hard_failures = []

    if not checks["quality"]["resolution"]["passed"]:
        hard_failures.append("resolution")
    if not checks["quality"]["file_size"]["passed"]:
        hard_failures.append("file_size")
    if checks["duplicate"]["is_duplicate"]:
        hard_failures.append("duplicate")
    if checks["ocr"].get("watermark_suspected"):
        hard_failures.append("watermark")
    if checks["nsfw"].get("flagged"):
        hard_failures.append("nsfw")
    if checks["logo"].get("flagged"):
        hard_failures.append("logo")
    if not checks["objects"]["passed"]:
        hard_failures.append("no_recognizable_content")
    # Only fires when a real object WAS confidently detected but its box is
    # tiny relative to the frame (e.g. a person lost in a huge empty studio
    # sweep) — bounding-box-based, not a gradient/edge heuristic, so a
    # legitimately soft/low-contrast full-frame photo (the exact case this
    # whole scoring redesign protects) can never trip it by accident.
    if checks["objects"].get("objects") and checks["objects"].get("largest_area_ratio", 1.0) < config.SUBJECT_MIN_COVERAGE:
        hard_failures.append("subject_too_small")

    if hard_failures:
        status = "rejected"
    elif overall >= config.APPROVE_THRESHOLD:
        status = "approved"
    elif overall >= config.MANUAL_REVIEW_THRESHOLD:
        status = "manual_review"
    else:
        status = "rejected"

    return {
        "status": status,
        "hard_failures": hard_failures,
    }


def presentation_scores(quality: Dict[str, Any], checks: Dict[str, Any], technical: int) -> Dict[str, int]:
    """Marketplace-facing component scores derived from the raw checks."""
    ocr = checks["ocr"]["score"]
    duplicate = checks["duplicate"]["score"]
    return {
        "sharpness": quality["sharpness"]["score"],
        "composition": quality["composition"]["score"],
        "lighting": quality["brightness"]["score"],
        "exposure": quality["exposure"]["score"],
        "noise": quality["noise"]["score"],
        "color": quality["color_balance"]["score"],
        # Licensing-readiness: clean of text/watermarks, original, safe.
        "commercial_value": int(round(technical * 0.4 + ocr * 0.3 + duplicate * 0.3)),
    }


def confidence(checks: Dict[str, Any], overall: int) -> float:
    """How confident the engine is in its decision (0-100).

    Availability of the ML-backed checks contributes 40 points (skipped models
    mean a partially-informed decision); the margin between the overall score
    and the approval threshold contributes the rest.
    """
    ml_checks = [
        checks["ocr"].get("available", False),
        checks["objects"].get("available", False),
        checks["nsfw"].get("available", False),
        checks["logo"].get("available", False),
    ]
    availability = sum(ml_checks) / len(ml_checks)

    margin = abs(overall - config.APPROVE_THRESHOLD) / max(config.APPROVE_THRESHOLD, 1)
    margin = min(margin * 2, 1.0)  # a 50% relative margin (or more) is maximal certainty

    return round(50 + availability * 40 + margin * 10, 1)
