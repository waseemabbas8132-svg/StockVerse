"""Multi-signal visual clarity assessment — replaces raw Laplacian-variance
sharpness as the primary "is this image clear enough" metric.

Sharpness-only scoring (a single Laplacian-variance number against
config.SHARPNESS_FLOOR/CEIL) rejects images a human reviewer would happily
approve: a perfectly recognizable, well-lit product or pet photo can score
near zero on that one metric alone — soft studio lighting, a plain
background, or the particular texture of fur/fabric all suppress
high-frequency variance without making the subject any less clear or
sellable. VisualClarityEngine blends FOUR independent signals so no single
noisy metric can sink the score on its own:

  * detection_confidence — how sure the object detector is there's a real,
    identifiable subject here at all. The strongest signal available: a
    confidently-detected dog IS visually clear, almost by definition,
    regardless of what a blur metric reports.
  * edge_definition       — Canny edge density within the subject region:
    are the subject's contours/boundaries well defined against everything
    around them?
  * local_contrast        — tonal spread within the subject region: are its
    features distinguishable from each other, not just from the background?
  * detail_density        — high-frequency energy within the subject region,
    scored on a deliberately forgiving curve. This IS Laplacian-based, like
    the old sharpness check, but is one of four inputs at 20% weight rather
    than a solo 0-100 gate. It stands in for "are fine features (fur,
    fabric weave, small details) visible" — an honest approximation, not
    literal facial/eye-landmark detection, which would require a dedicated
    model this pipeline doesn't carry.

None of these four signals is individually gating. Only the weighted blend
(config.VISUAL_CLARITY_WEIGHTS) is used, and only as a score component in
config.CONTENT_WEIGHTS — never as a hard-reject trigger by itself. Raw
sharpness/contrast/noise/etc. remain available in the report as advisory
warnings (see report_generator.py); they no longer decide anything alone.
"""
from __future__ import annotations

from typing import Any, Dict, Optional

import cv2
import numpy as np

import config
import utils


def _selected(gray: np.ndarray, mask: Optional[np.ndarray]) -> np.ndarray:
    return gray[mask] if mask is not None else gray


def _edge_definition(gray: np.ndarray, mask: Optional[np.ndarray]) -> int:
    edges = cv2.Canny(gray, 60, 160)
    region = _selected(edges, mask)
    density_pct = (float(np.count_nonzero(region)) / region.size * 100) if region.size else 0.0
    # ~2% edge pixels already reads as a well-defined subject; 12%+ is near-maximal.
    return utils.linear_score(density_pct, 2.0, 12.0)


def _local_contrast(gray: np.ndarray, mask: Optional[np.ndarray]) -> int:
    std = float(np.std(_selected(gray, mask)))
    return utils.linear_score(std, 12.0, 55.0)


def _detail_density(gray: np.ndarray, mask: Optional[np.ndarray]) -> int:
    laplacian = cv2.Laplacian(gray, cv2.CV_64F)
    energy = float(np.mean(np.abs(_selected(laplacian, mask))))
    # Deliberately forgiving vs. config.SHARPNESS_FLOOR/CEIL (50/300 on raw
    # variance) — this is one of four signals here, not a solo gate, so a
    # softly-lit or gently soft-focus (but still recognizable) subject
    # shouldn't bottom this component out to zero.
    return utils.linear_score(energy, 2.0, 18.0)


def assess(gray: np.ndarray, mask: Optional[np.ndarray], detection_confidence: float) -> Dict[str, Any]:
    """`detection_confidence` is 0-1 (whichever signal produced the object
    score — YOLO avg_confidence or the CLIP scene-recognition fallback);
    folded in directly since the detector's own certainty is the strongest
    "is this actually clear" signal available.
    """
    components = {
        "detection_confidence": utils.clamp_score(detection_confidence * 100),
        "edge_definition": _edge_definition(gray, mask),
        "local_contrast": _local_contrast(gray, mask),
        "detail_density": _detail_density(gray, mask),
    }
    weights = config.VISUAL_CLARITY_WEIGHTS
    total_weight = sum(weights.values()) or 1.0
    score = sum(components[key] * weight for key, weight in weights.items()) / total_weight

    return {
        "score": round(score),
        "components": components,
        "measured_on": "subject" if mask is not None else "full_frame",
    }
