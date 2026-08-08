"""Pipeline orchestrator: runs every checker, scores, decides and reports.

Performance design:
  * The image file is read from disk ONCE and the decoded array is shared by
    the OpenCV checks, OCR (downscaled) and YOLO.
  * OCR and object detection — the two slowest model calls — run in PARALLEL
    (torch/easyocr release the GIL during inference).
  * CLIP work (profile "full" only) reuses one cached image embedding for
    safety, logo, scene and category checks. Profile "fast" (the default)
    skips CLIP entirely — object detection's own score (config.CONTENT_WEIGHTS'
    biggest input) still works CLIP-free via object_detector's YOLO-only path,
    it just can't rescue a YOLO-empty frame with a scene-tag read, so it
    degrades to a neutral score instead of a confident one in that case
    rather than ever wrongly rejecting.
  * Per-stage timings are returned in the report for observability.
"""
from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional

import category_classifier
import caption_generator
import clip_engine
import config
import duplicate_checker
import logo_checker
import metadata_checker
import metadata_generator
import nsfw_checker
import object_detector
import ocr_detector
import quality_checker
import report_generator
import scene_analyzer
import scoring_engine
import utils
import visual_clarity_engine

_NEUTRAL_SKIPPED = {
    "score": 100, "passed": True, "available": False,
    "flagged": False, "note": "Skipped in fast profile.",
}


def review_image(
    image_path: str,
    previous_hashes: Optional[List[str]] = None,
    submitted_metadata: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    started = time.time()
    timings: Dict[str, float] = {}
    previous_hashes = previous_hashes or []
    fast = config.FAST_MODE

    def timed(name: str, fn):
        stage_started = time.time()
        result = fn()
        timings[name] = round(time.time() - stage_started, 3)
        return result

    # 1. File metadata (dimensions, size) — feeds the resolution/size gates.
    metadata = timed("metadata", lambda: metadata_checker.extract_metadata(image_path))
    width, height = metadata["width"], metadata["height"]

    # 2. Read + decode ONCE; every check below reuses this array.
    image_bgr = timed("decode", lambda: utils.load_cv2(image_path))

    # 3. Fast, CPU-cheap checks.
    quality = timed("quality", lambda: quality_checker.run_quality_checks(
        image_bgr, width, height, metadata["file_size_mb"]
    ))
    # Shared subject region — reused by VisualClarityEngine and the scene
    # caption below so neither has to re-derive it.
    gray = utils.to_gray(image_bgr)
    subject_mask = quality_checker.content_mask(gray)
    current_phash = timed("phash", lambda: duplicate_checker.compute_phash(image_path))
    duplicate = duplicate_checker.check_duplicate(current_phash, previous_hashes)
    metadata_validation = metadata_checker.validate_metadata(submitted_metadata)

    # 4. Model-backed checks — OCR and YOLO run in parallel.
    def _timed_call(name: str, fn, *args):
        stage_started = time.time()
        result = fn(*args)
        timings[name] = round(time.time() - stage_started, 3)
        return result

    parallel_started = time.time()
    with ThreadPoolExecutor(max_workers=2) as executor:
        ocr_future = executor.submit(_timed_call, "ocr", ocr_detector.check_ocr, image_bgr)
        objects_future = executor.submit(
            _timed_call, "objects", object_detector.check_objects, image_path, image_bgr, not fast
        )
        ocr = ocr_future.result()
        objects = objects_future.result()
    timings["ocr_and_objects"] = round(time.time() - parallel_started, 3)

    # 5. CLIP-backed extras. Safety (nsfw) runs unconditionally, fast profile
    #    or not — it's a content-policy gate (see
    #    ReviewReportService::flagInappropriateContent on the Laravel side),
    #    not a performance-optional nicety like scene/category tagging, so it
    #    can't be silently skipped just because AI_PROFILE=fast. Scene/
    #    category classification stay fast-mode-skipped: object detection's
    #    own YOLO-plus-CLIP-scene-tags score, computed above, already
    #    degrades gracefully with no CLIP (see object_detector's
    #    "scene_checked" fallback). The logo check still screens OCR text for
    #    brand names in fast mode.
    nsfw = timed("safety", lambda: nsfw_checker.check_nsfw(image_path))
    if fast:
        logo = timed("logo", lambda: logo_checker.check_logo(
            image_path, ocr.get("detected_text", []), use_clip=False
        ))
        scene = {
            "available": False, "setting": None, "time_of_day": None, "weather": None,
            "primary_subject": max(objects["counts"], key=objects["counts"].get) if objects.get("counts") else None,
        }
        category = category_classifier.classify_fallback(objects["detected"], objects.get("scene_tags", []))
    else:
        logo = timed("logo", lambda: logo_checker.check_logo(image_path, ocr.get("detected_text", [])))
        scene = timed("scene", lambda: scene_analyzer.analyze_scene(
            image_path, objects.get("counts", {}), objects.get("scene_tags", [])
        ))
        category = timed("category", lambda: category_classifier.classify(
            image_path, objects["detected"], objects.get("scene_tags", [])
        ))

    ai_metadata = metadata_generator.generate(
        objects["detected"], objects.get("scene_tags", []), scene, category
    )

    # 5b. Visual clarity — the multi-signal replacement for raw sharpness
    #     (see visual_clarity_engine.py). Uses whichever confidence signal
    #     actually produced the object score: YOLO's avg_confidence when a
    #     real object was detected, else the CLIP scene-recognition
    #     confidence that rescued a no-COCO-object frame (nature/abstract).
    detection_confidence = objects["avg_confidence"] if objects.get("counts") else objects.get("scene_confidence", 0.0)
    visual_clarity = timed("visual_clarity", lambda: visual_clarity_engine.assess(
        gray, subject_mask, detection_confidence
    ))

    caption = timed("caption", lambda: caption_generator.generate(
        image_bgr, subject_mask, objects.get("counts", {}), scene
    ))

    checks = {
        "quality": quality,
        "duplicate": duplicate,
        "ocr": ocr,
        "objects": objects,
        "nsfw": nsfw,
        "logo": logo,
        "metadata_validation": metadata_validation,
    }

    # 6. Score + decide. `technical` stays the holistic dashboard reading;
    #    `content` is the new decision-driving score (object detection and
    #    subject clarity first, technical polish advisory-only — see
    #    scoring_engine's module docstring for the full priority order).
    technical = scoring_engine.technical_score(quality)
    content = scoring_engine.content_score(checks, quality, category, scene, visual_clarity)
    overall = content["overall"]
    decision = scoring_engine.decide(checks, overall)
    presentation = scoring_engine.presentation_scores(quality, checks, technical)
    confidence = scoring_engine.confidence(checks, overall)

    main_object = objects["objects"][0]["name"] if objects.get("objects") else (objects["detected"][0] if objects["detected"] else None)
    commercial_label = scoring_engine.commercial_value_label(content["commercial_usefulness"])

    # 7. Human-readable report: reasons/warnings (report_generator.build)
    #    plus the narrative "why" a human reviewer would write down.
    report = report_generator.build(checks, decision, visual_clarity)
    reasoning = report_generator.reasoning(decision, content, checks, visual_clarity, main_object, commercial_label, report)

    # Free the per-image CLIP embedding (temp paths are one-shot).
    clip_engine.clear_image_cache()

    elapsed = round(time.time() - started, 2)
    utils.logger.info(
        "review done in %.2fs (profile=%s, status=%s, overall=%s) timings=%s",
        elapsed, config.PROFILE, decision["status"], overall, timings,
    )

    return {
        "status": decision["status"],
        "overall_score": overall,
        "technical_score": technical,
        "content_scores": content,
        "confidence": confidence,
        "phash": current_phash,
        "hard_failures": decision["hard_failures"],
        "reasons": report["reasons"],
        "suggestions": report["suggestions"],
        "warnings": report["warnings"],
        "warning_suggestions": report["warning_suggestions"],
        "reasoning": reasoning,
        "detected_objects": objects["detected"],
        "scene_tags": objects.get("scene_tags", []),
        "scene": scene,
        "caption": caption,
        "category": category,
        "ai_metadata": ai_metadata,
        # --- "Professional stock reviewer" report shape ---
        "main_object": main_object,
        "objects": objects.get("objects", []),  # [{name, confidence 0-100, bbox [x1,y1,x2,y2], area_ratio}]
        "subject_clarity": content["subject_clarity"],
        "visual_clarity": visual_clarity["score"],
        "visual_clarity_components": visual_clarity["components"],
        "commercial_value": commercial_label,  # Low | Medium | High | Very High
        "technical_quality": {
            "sharpness": quality["sharpness"]["score"],
            "contrast": quality["contrast"]["score"],
            "noise": quality["noise"]["score"],
            "brightness": quality["brightness"]["score"],
        },
        "presentation_scores": presentation,
        "metadata": metadata,
        "checks": {
            "resolution": quality["resolution"],
            "file_size": quality["file_size"],
            "sharpness": quality["sharpness"],
            "brightness": quality["brightness"],
            "contrast": quality["contrast"],
            "noise": quality["noise"],
            "exposure": quality["exposure"],
            "color_balance": quality["color_balance"],
            "composition": quality["composition"],
            "ocr": ocr,
            "duplicate": duplicate,
            "objects": objects,
            "nsfw": nsfw,
            "logo": logo,
            "metadata_validation": metadata_validation,
        },
        "scores": {
            "resolution": quality["resolution"]["score"],
            "sharpness": quality["sharpness"]["score"],
            "brightness": quality["brightness"]["score"],
            "contrast": quality["contrast"]["score"],
            "noise": quality["noise"]["score"],
            "exposure": quality["exposure"]["score"],
            "color_balance": quality["color_balance"]["score"],
            "composition": quality["composition"]["score"],
            "file_size": quality["file_size"]["score"],
            "ocr": ocr["score"],
            "duplicate": duplicate["score"],
            "objects": objects["score"],
            "nsfw": nsfw["score"],
            "logo": logo["score"],
            "metadata": metadata_validation["score"],
        },
        "profile": config.PROFILE,
        "timings": timings,
        "processing_seconds": elapsed,
        "engine_version": "2.0.0",
    }


def suggest_metadata(image_path: str) -> Dict[str, Any]:
    """Fast, non-judgmental pass for the "AI Suggested Keywords/Title/
    Description" UI on drafts that haven't been reviewed yet (AI review only
    runs on Submit — see backend's UploadObserver). Object detection +
    category/scene understanding + composed title/description/keywords —
    NO OCR, NO quality scoring, NO approve/reject decision. OCR alone is
    ~4.5s of review_image's cost (see the AI_PROFILE speed investigation);
    skipping it here is what makes this fast enough to run before/while the
    contributor is still filling in the form.

    Always requests CLIP (category confidence, scene tags) regardless of
    AI_PROFILE: this path already skips the OCR bottleneck fast mode exists
    to avoid, so it can afford the richer signal for better suggestions.
    """
    started = time.time()

    metadata = metadata_checker.extract_metadata(image_path)
    image_bgr = utils.load_cv2(image_path)

    objects = object_detector.check_objects(image_path, image_bgr, with_scene_tags=True)
    scene = scene_analyzer.analyze_scene(image_path, objects.get("counts", {}), objects.get("scene_tags", []))
    category = category_classifier.classify(image_path, objects["detected"], objects.get("scene_tags", []))

    ai_metadata = metadata_generator.generate(
        objects["detected"], objects.get("scene_tags", []), scene, category
    )

    clip_engine.clear_image_cache()

    return {
        "title": ai_metadata["title"],
        "description": ai_metadata["description"],
        "keywords": ai_metadata["keywords"],
        "detected_objects": objects["detected"],
        "scene_tags": objects.get("scene_tags", []),
        "category": category,
        "metadata": metadata,
        "processing_seconds": round(time.time() - started, 2),
    }
