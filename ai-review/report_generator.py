"""Builds human-readable rejection reasons + actionable suggestions, and a
separate list of non-blocking quality warnings.

Every reason is paired with a concrete solution — the pipeline never returns a
generic "image rejected" message.

Reasons vs. warnings: `reasons` are Level-1/2 issues (resolution, duplicate,
watermark, NSFW, logo, no recognizable subject, metadata) — these are what
actually gate the status, and are only surfaced to contributors when the
image is rejected. `warnings` are Level-3 technical softness (blur, noise,
low contrast, exposure, color cast) — informational on every image
regardless of status, per the "approve with warnings" philosophy: a clear,
useful, well-composed subject can still be approved with soft focus, it just
comes with a tip to shoot sharper next time.
"""
from __future__ import annotations

from typing import Any, Dict, List, Tuple

import config

# Threshold below which a soft check contributes a reason.
SOFT_REASON_THRESHOLD = 70


def _resolution(check: Dict[str, Any]) -> Tuple[str, str]:
    return (
        f"Low resolution ({check['width']}x{check['height']}).",
        f"Upload at least {config.MIN_WIDTH}x{config.MIN_HEIGHT} pixels.",
    )


def _format_size(mb: float) -> str:
    return f"{int(mb * 1024)} KB" if mb < 1 else f"{mb:g} MB"


def _file_size(check: Dict[str, Any]) -> Tuple[str, str]:
    min_mb = check.get("min_mb", config.MIN_FILE_SIZE_MB)
    max_mb = check.get("max_mb", config.MAX_FILE_SIZE_MB)
    if check["size_mb"] < min_mb:
        return (
            f"File size too small ({_format_size(check['size_mb'])}).",
            f"Export at higher quality so the file is at least {_format_size(min_mb)}.",
        )
    return (
        f"File size too large ({_format_size(check['size_mb'])}).",
        f"Keep the file under {_format_size(max_mb)}.",
    )


def build(checks: Dict[str, Any], decision: Dict[str, Any], visual_clarity: Dict[str, Any] | None = None) -> Dict[str, List[str]]:
    """`visual_clarity` (visual_clarity_engine.assess() output) lets the
    sharpness warning tell the difference between "actually soft" and "the
    Laplacian-variance number is low but the subject is visibly clear" —
    the exact case this whole redesign exists to stop mis-flagging."""
    quality = checks["quality"]
    reasons: List[str] = []
    suggestions: List[str] = []

    def add(reason: str, suggestion: str) -> None:
        reasons.append(reason)
        suggestions.append(suggestion)

    # --- Hard gates first ---
    if not quality["resolution"]["passed"]:
        add(*_resolution(quality["resolution"]))
    if not quality["file_size"]["passed"]:
        add(*_file_size(quality["file_size"]))
    if checks["duplicate"]["is_duplicate"]:
        add(
            "Duplicate of a previous upload.",
            "Submit original content that you have not uploaded before.",
        )
    if checks["ocr"].get("watermark_suspected"):
        add(
            "Visible watermark or copyright text detected.",
            "Remove all watermarks, logos and copyright text before submitting.",
        )
    elif checks["ocr"].get("large_text"):
        add(
            "Large visible text covers too much of the image.",
            "Reduce or remove overlaid text so the photo is the main subject.",
        )
    if checks.get("nsfw", {}).get("flagged"):
        categories = checks["nsfw"].get("flagged_categories") or []
        detail = f" ({', '.join(categories).replace('_', ' ')})" if categories else ""
        add(
            f"Unsafe content detected{detail}.",
            "Only safe-for-work content is accepted on the marketplace.",
        )
    if checks.get("logo", {}).get("flagged"):
        hits = checks["logo"].get("brand_text_hits") or []
        detail = f" ({', '.join(hits)})" if hits else ""
        add(
            f"Brand logo or trademark detected{detail}.",
            "Remove or avoid visible brand logos and trademarks — they cannot be licensed as stock content.",
        )
    if not checks.get("objects", {}).get("passed", True):
        add(
            "No clear, recognizable subject found in the frame.",
            "Make sure the main subject is clearly visible and fills a meaningful part of the frame.",
        )
    if "subject_too_small" in decision.get("hard_failures", []):
        add(
            "The main subject occupies too little of the frame to be usable.",
            "Move closer, zoom in, or crop so the subject fills a meaningful part of the frame.",
        )

    metadata_validation = checks.get("metadata_validation", {})
    if metadata_validation.get("available") and not metadata_validation.get("passed", True):
        issue_map = {
            "missing_title": ("Title is missing.", "Add a descriptive title (at least 10 characters)."),
            "short_title": ("Title is too short.", "Use a longer, more descriptive title."),
            "missing_description": ("Description is missing.", "Add a description of at least 5 words."),
            "short_description": ("Description is too short.", "Describe the subject, setting and mood in at least 5 words."),
            "missing_category": ("No category selected.", "Choose the category that best matches the image."),
            "missing_keywords": ("No keywords provided.", "Add at least 7 relevant keywords."),
            "few_keywords": ("Too few keywords.", "Add at least 7 unique, relevant keywords for better discoverability."),
        }
        for issue in metadata_validation.get("issues", []):
            if issue in issue_map:
                add(*issue_map[issue])

    # --- Level-3 technical softness: warnings, never a rejection reason ---
    # These populate `warnings`/`warning_suggestions` regardless of the final
    # status — a technically-soft image can still be approved on the
    # strength of its subject; this is the improvement tip that comes with it.
    warnings: List[str] = []
    warning_suggestions: List[str] = []

    def warn(message: str, suggestion: str) -> None:
        warnings.append(message)
        warning_suggestions.append(suggestion)

    if quality["sharpness"]["score"] < SOFT_REASON_THRESHOLD:
        if visual_clarity and visual_clarity["score"] >= 70:
            # The Laplacian-variance sharpness number disagrees sharply with
            # the multi-signal clarity read (detection confidence, edge
            # definition, local contrast, detail density) — trust the
            # broader read and say so plainly, rather than silently
            # overriding sharpness without explanation.
            warn(
                f"Sharpness score appears inconsistent with visual quality (sharpness {quality['sharpness']['score']}/100, "
                f"visual clarity {visual_clarity['score']}/100).",
                "No action needed — the subject reads clearly despite the low sharpness number.",
            )
        else:
            warn(
                f"Slightly soft focus (sharpness {quality['sharpness']['score']}/100).",
                "Use a faster shutter speed, a tripod, or better focus for sharper results next time.",
            )
    if quality["brightness"]["score"] < SOFT_REASON_THRESHOLD:
        mean = quality["brightness"]["mean_brightness"]
        if mean < config.BRIGHTNESS_OK_LOW:
            warn("Image is a little dark.", "Increase exposure or lighting so the subject reads more clearly.")
        else:
            warn("Image is a little over-exposed.", "Reduce exposure slightly to recover highlight detail.")
    if quality["contrast"]["score"] < SOFT_REASON_THRESHOLD:
        warn("Contrast is a bit flat.", "Increase contrast so tones are better separated.")
    if quality["noise"]["score"] < SOFT_REASON_THRESHOLD:
        warn(
            "Medium image noise / grain.",
            "Shoot at a lower ISO or apply noise reduction before exporting for a cleaner result.",
        )
    if quality.get("exposure", {}).get("score", 100) < SOFT_REASON_THRESHOLD:
        exposure = quality["exposure"]
        if exposure.get("blown_highlights_pct", 0) >= exposure.get("crushed_shadows_pct", 0):
            warn("Some blown highlights.", "Reduce exposure slightly to recover detail in the brightest areas.")
        else:
            warn("Some crushed shadows.", "Lift shadows slightly to recover dark-area detail.")
    if quality.get("color_balance", {}).get("score", 100) < SOFT_REASON_THRESHOLD:
        warn("Slight color cast detected.", "Correct the white balance so colors look more natural.")

    if decision["status"] == "approved" and not reasons:
        reasons.append(
            "Object is clearly visible and useful."
            if warnings else "Meets all technical and content requirements."
        )

    return {
        "reasons": reasons,
        "suggestions": suggestions,
        "warnings": warnings,
        "warning_suggestions": warning_suggestions,
    }


def reasoning(
    decision: Dict[str, Any],
    content: Dict[str, Any],
    checks: Dict[str, Any],
    visual_clarity: Dict[str, Any],
    main_object: str | None,
    commercial_label: str,
    report: Dict[str, List[str]],
) -> List[str]:
    """Human-readable narrative sentences explaining WHY the decision came
    out the way it did — never just scores. Built deterministically from the
    actual computed signals (nothing here is fabricated/guessed), same
    "offline, template-from-real-facts" approach as caption_generator.py.
    """
    lines: List[str] = []

    if decision["status"] == "rejected":
        for reason in report["reasons"]:
            lines.append(reason)
        if not lines:
            lines.append("The image did not meet the minimum requirements for approval.")
        return lines

    # approved / manual_review — lead with what's good, per the "explain
    # like a human stock reviewer" brief.
    if main_object:
        lines.append(f"The {main_object} is clearly recognizable and identifiable as the primary subject.")
    elif checks["objects"]["score"] >= 55:
        lines.append("A coherent, recognizable subject or scene is present.")

    if content["subject_clarity"] >= 80:
        lines.append("Object boundaries and features are well defined.")
    elif content["subject_clarity"] >= 60:
        lines.append("The subject is reasonably clear, with most features distinguishable.")

    if commercial_label in ("High", "Very High"):
        lines.append(f"Commercial value is {commercial_label.lower()} — this image is useful for marketing, web and stock licensing.")
    elif commercial_label == "Medium":
        lines.append("Commercial value is moderate but sufficient for general stock use.")

    sharpness = checks["quality"]["sharpness"]["score"]
    if sharpness < SOFT_REASON_THRESHOLD and visual_clarity["score"] >= 70:
        lines.append(
            f"Although the reported sharpness score is low ({sharpness}/100), visual inspection "
            f"(edge definition, local contrast and detail analysis) confirms the subject remains "
            f"clear and recognizable — technical imperfections do not significantly reduce usability."
        )
    elif report["warnings"]:
        lines.append("Minor technical softness was noted but does not affect commercial usability.")

    if decision["status"] == "manual_review":
        lines.append("The overall score is close to the approval threshold, so a human reviewer will make the final call.")

    if not lines:
        lines.append("Meets all technical and content requirements.")

    return lines
