"""Technical quality checks: resolution, file size, sharpness, brightness,
contrast and noise. Pure OpenCV/numpy — no ML, always available.

Each function returns a dict: {score, passed, ...metrics}. `passed` marks a
hard gate; `score` is a soft 0-100 quality measure.
"""
from __future__ import annotations

from typing import Any, Dict

import cv2
import numpy as np

import config
import utils


def check_resolution(width: int, height: int) -> Dict[str, Any]:
    passed = width >= config.MIN_WIDTH and height >= config.MIN_HEIGHT
    # Soft score: ratio of provided pixels to the required minimum, capped at 100.
    required = config.MIN_WIDTH * config.MIN_HEIGHT
    score = utils.clamp_score((width * height) / required * 100) if required else 0
    return {
        "score": 100 if passed else min(score, 60),
        "passed": passed,
        "width": width,
        "height": height,
        "required": f"{config.MIN_WIDTH}x{config.MIN_HEIGHT}",
    }


def check_file_size(size_mb: float) -> Dict[str, Any]:
    passed = config.MIN_FILE_SIZE_MB <= size_mb <= config.MAX_FILE_SIZE_MB
    if passed:
        score = 100
    elif size_mb < config.MIN_FILE_SIZE_MB:
        score = utils.linear_score(size_mb, 0, config.MIN_FILE_SIZE_MB)
    else:
        score = utils.linear_score(size_mb, config.MAX_FILE_SIZE_MB * 2, config.MAX_FILE_SIZE_MB)
    return {
        "score": score,
        "passed": passed,
        "size_mb": round(size_mb, 2),
        "min_mb": config.MIN_FILE_SIZE_MB,
        "max_mb": config.MAX_FILE_SIZE_MB,
    }


def _subject_region(gray: np.ndarray) -> tuple[np.ndarray, float]:
    """Morphological-gradient activity map + its raw coverage ratio, before
    content_mask()'s None-if-degenerate decision. Shared by content_mask()
    and subject_coverage() so the (identical) computation happens once
    conceptually even though each caller gets its own array.
    """
    kernel = np.ones((5, 5), np.uint8)
    gradient = cv2.morphologyEx(gray, cv2.MORPH_GRADIENT, kernel)
    active = (gradient > 4).astype(np.uint8)
    # Pull the smooth interior of the subject (cheeks, fur mid-tones…) into
    # the mask so we measure the whole subject, not just its outlines.
    active = cv2.dilate(active, np.ones((31, 31), np.uint8))
    coverage = float(np.count_nonzero(active)) / active.size
    return active.astype(bool), coverage


def content_mask(gray: np.ndarray) -> np.ndarray | None:
    """Pixels belonging to actual CONTENT rather than a uniform studio
    backdrop (plain white/gray/black sweep). Stock photography routinely
    isolates the subject on a seamless background — judging sharpness,
    brightness or exposure on those empty pixels punishes exactly the
    images a marketplace wants (crisp subject, clean white background).

    Detection: morphological gradient ≈ local activity. The seamless
    backdrop has near-zero gradient; the subject and its surroundings
    don't. Returns None when content covers (almost) the whole frame —
    callers then simply measure the full image as before.
    """
    active, coverage = _subject_region(gray)
    if coverage >= 0.90 or coverage < 0.02:
        return None  # no meaningful backdrop, or nothing but backdrop
    return active


def subject_coverage(gray: np.ndarray) -> float:
    """Fraction (0-1) of the frame occupied by non-backdrop content —
    independent of content_mask()'s None-if-degenerate behavior (that
    threshold is about whether subject-relative scoring is meaningful, not
    about whether the subject itself is too small). Used by the "subject
    occupies too little of the frame" hard gate and by VisualClarityEngine.
    """
    _, coverage = _subject_region(gray)
    return coverage


def _selected(gray: np.ndarray, mask: np.ndarray | None) -> np.ndarray:
    return gray[mask] if mask is not None else gray


def check_sharpness(gray: np.ndarray, mask: np.ndarray | None = None) -> Dict[str, Any]:
    laplacian = cv2.Laplacian(gray, cv2.CV_64F)
    variance = float(_selected(laplacian, mask).var())
    score = utils.linear_score(variance, config.SHARPNESS_FLOOR, config.SHARPNESS_CEIL)
    return {
        "score": score,
        "passed": score >= 60,
        "laplacian_variance": round(variance, 2),
        "measured_on": "subject" if mask is not None else "full_frame",
    }


def check_brightness(gray: np.ndarray, mask: np.ndarray | None = None) -> Dict[str, Any]:
    mean = float(np.mean(_selected(gray, mask)))
    score = utils.band_score(
        mean,
        config.BRIGHTNESS_OK_LOW, config.BRIGHTNESS_OK_HIGH,
        config.BRIGHTNESS_HARD_LOW, config.BRIGHTNESS_HARD_HIGH,
    )
    return {
        "score": score,
        "passed": score >= 60,
        "mean_brightness": round(mean, 2),
        "measured_on": "subject" if mask is not None else "full_frame",
    }


def check_contrast(gray: np.ndarray, mask: np.ndarray | None = None) -> Dict[str, Any]:
    std = float(np.std(_selected(gray, mask)))
    score = utils.linear_score(std, config.CONTRAST_FLOOR, config.CONTRAST_CEIL)
    return {
        "score": score,
        "passed": score >= 60,
        "std_dev": round(std, 2),
        "measured_on": "subject" if mask is not None else "full_frame",
    }


def check_noise(gray: np.ndarray) -> Dict[str, Any]:
    """Estimate noise sigma via the residual after a median blur."""
    denoised = cv2.medianBlur(gray, 3)
    residual = gray.astype(np.float64) - denoised.astype(np.float64)
    sigma = float(np.std(residual))
    # Lower sigma is better: NOISE_BEST -> 100, NOISE_WORST -> 0.
    score = utils.linear_score(sigma, config.NOISE_WORST, config.NOISE_BEST)
    return {
        "score": score,
        "passed": score >= 60,
        "estimated_sigma": round(sigma, 2),
    }


def check_exposure(gray: np.ndarray, mask: np.ndarray | None = None) -> Dict[str, Any]:
    """Fraction of pixels clipped to pure shadow/highlight — blown or crushed.
    Measured on the subject when one is detected: a seamless white/black
    studio backdrop is SUPPOSED to clip (that's what "clean white background"
    means), so counting it would fail every studio-style product/portrait shot."""
    region = _selected(gray, mask)
    total = region.size or 1
    crushed = float(np.count_nonzero(region <= 5)) / total
    blown = float(np.count_nonzero(region >= 250)) / total
    clipped = crushed + blown
    score = utils.linear_score(clipped, config.EXPOSURE_CLIP_BAD, config.EXPOSURE_CLIP_OK)
    return {
        "score": score,
        "passed": score >= 60,
        "crushed_shadows_pct": round(crushed * 100, 2),
        "blown_highlights_pct": round(blown * 100, 2),
        "measured_on": "subject" if mask is not None else "full_frame",
    }


def check_color_balance(image_bgr: np.ndarray) -> Dict[str, Any]:
    """Gray-world deviation: strong channel dominance implies a color cast."""
    means = image_bgr.reshape(-1, 3).mean(axis=0)  # B, G, R
    deviation = float(means.max() - means.min())
    score = utils.linear_score(deviation, config.COLOR_DEV_BAD, config.COLOR_DEV_OK)
    return {
        "score": score,
        "passed": score >= 60,
        "channel_means_bgr": [round(float(mean), 1) for mean in means],
        "deviation": round(deviation, 1),
    }


def check_composition(gray: np.ndarray, mask: np.ndarray | None = None) -> Dict[str, Any]:
    """Heuristic composition score: edge-mass centroid proximity to the nearest
    rule-of-thirds intersection, plus penalising empty/uniform frames.

    When `content_mask` already found a real subject (clean studio shot on a
    seamless backdrop), edge density is naturally low — that's the backdrop
    doing its job, not an empty photo. In that case composition is judged by
    the SUBJECT's position instead of edge density, so minimal/clean product
    and portrait photography isn't structurally penalised for lacking clutter."""
    height, width = gray.shape[:2]
    edges = cv2.Canny(gray, 80, 180)
    edge_density = float(np.count_nonzero(edges)) / edges.size

    if mask is not None:
        ys, xs = np.nonzero(mask)
        cx, cy = float(xs.mean()) / width, float(ys.mean()) / height
        thirds = [(x, y) for x in (1 / 3, 2 / 3) for y in (1 / 3, 2 / 3)]
        nearest = min(((cx - x) ** 2 + (cy - y) ** 2) ** 0.5 for x, y in thirds)
        placement = utils.linear_score(nearest, 0.35, 0.0)
        score = utils.clamp_score(placement)
        return {
            "score": score,
            "passed": score >= 60,
            "edge_density": round(edge_density, 4),
            "subject_centroid": [round(cx, 3), round(cy, 3)],
            "measured_on": "subject",
        }

    if edge_density < 0.001:
        return {"score": 30, "passed": False, "edge_density": round(edge_density, 4), "note": "Nearly uniform frame."}

    ys, xs = np.nonzero(edges)
    cx, cy = float(xs.mean()) / width, float(ys.mean()) / height
    thirds = [(x, y) for x in (1 / 3, 2 / 3) for y in (1 / 3, 2 / 3)]
    nearest = min(((cx - x) ** 2 + (cy - y) ** 2) ** 0.5 for x, y in thirds)
    # nearest ranges 0 (on a thirds point) to ~0.47 (extreme corner).
    placement = utils.linear_score(nearest, 0.35, 0.0)
    density_bonus = utils.clamp_score(edge_density * 100 * 20)  # some detail present
    score = utils.clamp_score(placement * 0.8 + min(density_bonus, 100) * 0.2)
    return {
        "score": score,
        "passed": score >= 60,
        "edge_density": round(edge_density, 4),
        "subject_centroid": [round(cx, 3), round(cy, 3)],
        "measured_on": "full_frame",
    }


def run_quality_checks(image_bgr: np.ndarray, width: int, height: int, size_mb: float) -> Dict[str, Any]:
    gray = utils.to_gray(image_bgr)
    mask = content_mask(gray)
    return {
        "resolution": check_resolution(width, height),
        "file_size": check_file_size(size_mb),
        "sharpness": check_sharpness(gray, mask),
        "brightness": check_brightness(gray, mask),
        "contrast": check_contrast(gray, mask),
        "noise": check_noise(gray),
        "exposure": check_exposure(gray, mask),
        "color_balance": check_color_balance(image_bgr),
        "composition": check_composition(gray, mask),
    }
