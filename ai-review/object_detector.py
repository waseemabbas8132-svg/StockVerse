"""Object detection with YOLOv8 (Ultralytics) plus CLIP scene tags.

YOLO loads lazily and caches as a singleton; CLIP comes from the shared
clip_engine. When a model is absent the detector returns a neutral,
non-blocking result so the review still completes.

Detected objects now DO drive the score (see `_object_score`) — this is the
single biggest input into the approve/reject decision (config.CONTENT_WEIGHTS
weights it 40%). A clear, confidently-detected subject scores high even if
the shot is technically imperfect; a subject with no YOLO box AND no CLIP
scene match at all scores low enough to be a genuine hard-reject candidate
(config.OBJECT_HARD_REJECT_SCORE). Content with no COCO-class object but a
recognizable CLIP scene (nature, abstract, backgrounds, textures — none of
which YOLO's 80 everyday-object classes cover) is NOT punished for that;
CLIP's scene read carries it to a solid score on its own.
"""
from __future__ import annotations

from typing import Any, Dict

import clip_engine
import config
import utils

_yolo = None
_yolo_failed = False

# Coarse scene prompts for optional CLIP tagging.
CLIP_SCENE_LABELS = [
    "nature", "landscape", "city", "building", "people", "portrait",
    "food", "animal", "technology", "business", "travel", "abstract",
]


def _get_yolo():
    global _yolo, _yolo_failed
    if _yolo is not None:
        return _yolo
    if _yolo_failed or not utils.module_available("ultralytics"):
        return None
    try:
        from ultralytics import YOLO  # noqa: WPS433
        import time

        started = time.time()
        _yolo = YOLO(config.YOLO_MODEL)
        utils.logger.info("YOLOv8 loaded in %.1fs", time.time() - started)
        return _yolo
    except Exception as exc:  # noqa: BLE001
        utils.logger.warning("YOLOv8 unavailable, skipping object detection: %s", exc)
        _yolo_failed = True
        return None


def warmup() -> bool:
    """Force-load the model (called from the FastAPI startup hook)."""
    return _get_yolo() is not None


def _detect_objects(source) -> Dict[str, Any]:
    """`source` may be a path or an already-loaded BGR ndarray (no file re-read)."""
    model = _get_yolo()
    if model is None:
        return {
            "available": False, "detected": [], "counts": {}, "avg_confidence": 0.0,
            "objects": [], "largest_area_ratio": 0.0, "note": "YOLOv8 not installed.",
        }

    try:
        results = model.predict(source, conf=config.YOLO_CONFIDENCE, imgsz=640, device="cpu", verbose=False)
    except Exception as exc:  # noqa: BLE001
        utils.logger.warning("YOLO predict failed: %s", exc)
        return {
            "available": False, "detected": [], "counts": {}, "avg_confidence": 0.0,
            "objects": [], "largest_area_ratio": 0.0, "note": "YOLO predict failed.",
        }

    counts: Dict[str, int] = {}
    confidences: list = []
    objects: list = []
    largest_area_ratio = 0.0
    for result in results:
        names = result.names
        # orig_shape is (height, width) of the array actually handed to YOLO —
        # using it (rather than metadata's EXIF-aware width/height) guarantees
        # the area ratio below is computed in the SAME coordinate space as
        # box.xyxy, with no risk of an EXIF-rotation width/height mismatch.
        frame_h, frame_w = result.orig_shape
        frame_area = max(frame_h * frame_w, 1)
        for box in result.boxes:
            label = names[int(box.cls)]
            conf = float(box.conf[0])
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            area_ratio = max(0.0, (x2 - x1) * (y2 - y1)) / frame_area
            largest_area_ratio = max(largest_area_ratio, area_ratio)
            counts[label] = counts.get(label, 0) + 1
            confidences.append(conf)
            objects.append({
                "name": label,
                "confidence": round(conf * 100, 1),
                "bbox": [round(v, 1) for v in (x1, y1, x2, y2)],  # [x1, y1, x2, y2] in pixels
                "area_ratio": round(area_ratio, 4),  # fraction of the frame this box covers
            })
    objects.sort(key=lambda item: item["confidence"], reverse=True)

    return {
        "available": True,
        "detected": sorted(counts.keys()),
        "counts": counts,
        "avg_confidence": round(sum(confidences) / len(confidences), 4) if confidences else 0.0,
        "objects": objects,
        "largest_area_ratio": round(largest_area_ratio, 4),
    }


def check_objects_batch(frames) -> Dict[str, Any]:
    """Batched detection for the video pipeline: ONE model call for a list of
    BGR frames instead of a call per frame. Returns the union of detections
    plus per-frame availability. Runs on config.get_device() (CUDA when
    available, CPU otherwise) — the single-image path above is unchanged.
    """
    model = _get_yolo()
    if model is None or not frames:
        return {"available": False, "detected": [], "counts": {}, "frames": len(frames or [])}

    device = config.get_device()
    try:
        results = model.predict(
            list(frames), conf=config.YOLO_CONFIDENCE, imgsz=640,
            device=device if device in {"cuda", "mps"} else "cpu", verbose=False,
        )
    except Exception as exc:  # noqa: BLE001
        utils.logger.warning("YOLO batch predict failed: %s", exc)
        return {"available": False, "detected": [], "counts": {}, "frames": len(frames)}

    # Union across frames; counts keep the per-frame maximum (a clip showing
    # "3 people" in one shot should report 3, not 3 × frames).
    counts: Dict[str, int] = {}
    for result in results:
        frame_counts: Dict[str, int] = {}
        names = result.names
        for box in result.boxes:
            label = names[int(box.cls)]
            frame_counts[label] = frame_counts.get(label, 0) + 1
        for label, count in frame_counts.items():
            counts[label] = max(counts.get(label, 0), count)

    return {
        "available": True,
        "detected": sorted(counts.keys()),
        "counts": counts,
        "frames": len(frames),
    }


def _object_score(detection: Dict[str, Any], scene_confidence: float, scene_checked: bool) -> int:
    """0-100: how confidently the AI can say "there is a clear, useful
    subject here" — combines YOLO's concrete object detections with CLIP's
    broader scene understanding so content YOLO's 80 COCO classes don't
    cover (nature, abstract, backgrounds, textures) isn't penalised for
    lacking a bounding box.

    `scene_checked` distinguishes "we asked CLIP and it found nothing
    coherent" from "we never asked" (fast profile, no CLIP) — the former is
    real evidence the frame is empty; the latter is simply missing
    information and must NOT be treated as a rejection signal, or every
    fast-profile nature/abstract/background photo with no COCO object would
    wrongly hard-reject.
    """
    counts = detection.get("counts", {})
    object_count = sum(counts.values())
    avg_confidence = detection.get("avg_confidence", 0.0)

    if object_count > 0:
        base = avg_confidence * 100
        count_bonus = min(object_count, 5) * 2  # a few distinct/repeated detections nudge score up
        return round(min(100, base + count_bonus))

    if scene_checked and scene_confidence >= 0.22:
        # No COCO-class object, but CLIP recognizes a coherent scene —
        # legitimate nature/abstract/background/texture stock content.
        return round(min(95, 55 + scene_confidence * 150))

    if not detection.get("available", False):
        # YOLO itself couldn't run (model missing) — stay neutral rather
        # than punish the contributor for an infra gap.
        return 70

    if not scene_checked:
        # Fast profile: YOLO found nothing and there's no CLIP read to
        # confirm the frame is genuinely empty — stay cautious-neutral
        # rather than reject; this pulls the score down enough to matter
        # but never below the hard-reject floor on its own.
        return 60

    # Full profile: YOLO found nothing AND CLIP found no coherent scene either.
    return 20


def check_objects(path: str, image_bgr=None, with_scene_tags: bool = True) -> Dict[str, Any]:
    detection = _detect_objects(image_bgr if image_bgr is not None else path)

    scene_tags: list = []
    scene_confidence = 0.0
    if with_scene_tags:
        probs = clip_engine.classify(path, [f"a photo of {label}" for label in CLIP_SCENE_LABELS])
        if probs:
            ordered = sorted(zip(CLIP_SCENE_LABELS, probs.values()), key=lambda pair: pair[1], reverse=True)
            scene_tags = [label for label, _ in ordered[:3]]
            scene_confidence = ordered[0][1] if ordered else 0.0

    score = _object_score(detection, scene_confidence, with_scene_tags)

    return {
        "score": score,
        "passed": score >= config.OBJECT_HARD_REJECT_SCORE,
        "available": detection["available"],
        "detected": detection["detected"],
        "counts": detection.get("counts", {}),
        "avg_confidence": detection.get("avg_confidence", 0.0),
        "objects": detection.get("objects", []),  # [{name, confidence (0-100), bbox [x1,y1,x2,y2], area_ratio}], most-confident first
        "largest_area_ratio": detection.get("largest_area_ratio", 0.0),  # fraction of frame the biggest detected box covers
        "scene_tags": scene_tags,
        "scene_confidence": round(scene_confidence, 4),
    }
