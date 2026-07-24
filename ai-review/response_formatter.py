"""Formats a full pipeline report into the compact marketplace JSON shape
returned by POST /review/upload.
"""
from __future__ import annotations

from typing import Any, Dict


def _level(score: int) -> str:
    if score >= 80:
        return "Good"
    if score >= 50:
        return "Fair"
    return "Poor"


def _noise_level(score: int) -> str:
    if score >= 80:
        return "Low"
    if score >= 50:
        return "Medium"
    return "High"


def marketplace_json(report: Dict[str, Any]) -> Dict[str, Any]:
    checks = report["checks"]
    metadata = report["metadata"]
    ai_metadata = report.get("ai_metadata", {})
    category = report.get("category", {})
    presentation = report.get("presentation_scores", {})

    return {
        "status": report["status"],
        "quality_score": report["overall_score"],
        "confidence": report.get("confidence"),
        "category": category.get("category"),
        "subcategory": category.get("subcategory"),
        "title": ai_metadata.get("title"),
        "description": ai_metadata.get("description"),
        "objects": report.get("detected_objects", []),
        "keywords": ai_metadata.get("keywords", []),
        "scene": report.get("scene", {}),
        "technical": {
            "resolution": f"{metadata['width']}x{metadata['height']}",
            "blur": not checks["sharpness"]["passed"],
            "noise": _noise_level(checks["noise"]["score"]),
            "brightness": _level(checks["brightness"]["score"]),
            "contrast": _level(checks["contrast"]["score"]),
            "exposure": _level(checks["exposure"]["score"]),
            "color_balance": _level(checks["color_balance"]["score"]),
            "watermark": bool(checks["ocr"].get("watermark_suspected")),
            "logo": bool(checks["logo"].get("flagged")),
            "text": bool(checks["ocr"].get("large_text")),
            "duplicate": bool(checks["duplicate"].get("is_duplicate")),
        },
        "scores": {
            "sharpness": presentation.get("sharpness"),
            "composition": presentation.get("composition"),
            "lighting": presentation.get("lighting"),
            "exposure": presentation.get("exposure"),
            "noise": presentation.get("noise"),
            "color": presentation.get("color"),
            "commercial_value": presentation.get("commercial_value"),
        },
        "reasons": [] if report["status"] == "approved" else report.get("reasons", []),
        "suggestions": [] if report["status"] == "approved" else report.get("suggestions", []),
    }
