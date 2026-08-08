"""Video review pipeline — staged for production speed.

Stage 0  CACHE      content hash → if these exact bytes were reviewed before,
                    reuse the stored analysis (recompute only what varies:
                    duplicate check, metadata validation, thumbnails).
Stage 1  VERY FAST  FFprobe metadata gates: duration, size, resolution, FPS,
                    audio, codec, zero-frames. Any failure rejects WITHOUT
                    decoding a single frame or touching an AI model.
Stage 2  FAST       smart-sampled frames (adaptive interval, ≤ cap, deduped,
                    decoded in parallel via seeks) + pure-OpenCV metrics
                    (blur/brightness/noise/…) + temporal checks. A hopeless
                    technical score rejects here and skips the models.
Stage 3  HEAVY AI   OCR in parallel threads, YOLO in ONE batched call,
                    NSFW/logo (full profile), duplicate phash. Models are
                    process-wide singletons loaded at FastAPI startup and run
                    on config.get_device() (CUDA → MPS → DirectML → CPU).

Decision bands: >= 90 approved | 70–89 manual_review | < 70 rejected.
Hard gates force an immediate reject regardless of the numeric score.

The report shape is identical to the previous engine version — Laravel and
the frontend consume it unchanged.
"""
from __future__ import annotations

import os
import tempfile
import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

import category_classifier
import config
import duplicate_checker
import logo_checker
import metadata_checker
import metadata_generator
import nsfw_checker
import ocr_detector
import object_detector
import quality_checker
import utils
import video_cache
import video_frames
import video_metadata
import video_progress
import video_quality_checker as vq

_NEUTRAL_SKIPPED = {
    "score": 100, "passed": True, "available": False,
    "flagged": False, "note": "Skipped in fast profile.",
}
_NEUTRAL_NOT_RUN = {
    "score": 100, "passed": True, "available": False,
    "flagged": False, "note": "Not run — earlier stage already rejected the video.",
}

ENGINE_VERSION = "2.0.0"

# Hard-gate reasons use the exact marketplace wording.
_GATE_MESSAGES = {
    "duration": ("Video exceeds maximum duration.",
                 f"Trim the clip to {int(config.VIDEO_MAX_DURATION_S)} seconds (2 minutes) or less."),
    "file_size": (f"Maximum file size is {int(config.VIDEO_MAX_FILE_SIZE_MB)} MB.",
                  "Export with a more efficient codec (H.264/H.265) to reduce the file size."),
    "resolution": ("Minimum required resolution is 4K. Video resolution below 4K.",
                   f"Upload footage at {config.VIDEO_MIN_WIDTH}x{config.VIDEO_MIN_HEIGHT} or higher."),
    "audio": ("Audio detected. Videos with sound are not accepted.",
              "Please upload a silent video — remove/mute all audio tracks before exporting."),
    "fps": (f"Frame rate below the minimum of {int(config.VIDEO_MIN_FPS)} FPS.",
            f"Record or export at {int(config.VIDEO_MIN_FPS)} FPS minimum ({int(config.VIDEO_PREFERRED_FPS)} FPS preferred)."),
    "codec": ("Unsupported video codec.",
              "Export with a standard codec such as H.264, H.265, VP9, AV1 or ProRes."),
    "zero_frames": ("Corrupted file — the video contains no decodable frames.",
                    "Re-export the clip; the stream could not be read."),
    "duplicate": ("Duplicate content detected.",
                  "This clip is visually identical to one of your previous uploads."),
    "watermark": ("Watermark detected.",
                  "Remove watermarks, copyright text or overlays from the footage."),
    "nsfw": ("NSFW content detected.",
             "Content flagged as unsafe cannot be accepted."),
    "logo": ("Brand logo detected.",
             "Remove or blur visible brand logos and trademarks."),
    "corrupted": ("Corrupted frames found.",
                  "Re-export the clip — parts of the stream could not be decoded."),
    "low_quality": ("Overall technical quality is far below marketplace standards.",
                    "Check focus, exposure and export settings, then upload again."),
}

_SOFT_MESSAGES = {
    "sharpness": ("Video too blurry. Low sharpness.", "Use proper focus and avoid heavy digital zoom."),
    "compression": ("Excessive compression.", "Increase the export bitrate to preserve detail."),
    "black_frames": ("Video contains too many dark frames.", "Trim black lead-in/lead-out sections and expose scenes properly."),
    "stability": ("Camera shake detected.", "Use a tripod, gimbal or software stabilization."),
    "frozen_frames": ("Frozen frames detected.", "Re-export the clip — the stream repeats identical frames."),
    "brightness": ("Poor average brightness.", "Balance the exposure so scenes are neither too dark nor blown out."),
    "noise": ("High noise level.", "Shoot at a lower ISO or apply mild denoising."),
    "text": ("Visible text detected in the footage.", "Stock footage should be free of burned-in text or captions."),
    "brightness_consistency": ("Inconsistent brightness between scenes.", "Match exposure across shots or grade the clip evenly."),
    "color_consistency": ("Inconsistent color between scenes.", "Match white balance across shots or grade the clip evenly."),
    "motion": ("Poor motion quality.", "Avoid fully static shots and abrupt strobing cuts."),
}

_ISSUE_LABELS = {
    "missing_title": "Title is missing.",
    "short_title": "Title is too short.",
    "missing_description": "Description is missing.",
    "short_description": "Description is too short.",
    "missing_category": "Category is missing.",
    "missing_keywords": "Keywords are missing.",
    "few_keywords": "Too few keywords (aim for at least 7).",
}


# --------------------------------------------------------------------------- helpers

def _mean_score(results: List[Dict[str, Any]]) -> int:
    return int(round(float(np.mean([r["score"] for r in results])))) if results else 0


def _quality_for_frame(frame: np.ndarray) -> Dict[str, Dict[str, Any]]:
    """All pure-OpenCV metrics for one frame. Module-level so it is picklable
    for the optional ProcessPoolExecutor mode."""
    gray = utils.to_gray(frame)
    return {
        "sharpness": quality_checker.check_sharpness(gray),
        "brightness": quality_checker.check_brightness(gray),
        "contrast": quality_checker.check_contrast(gray),
        "noise": quality_checker.check_noise(gray),
        "exposure": quality_checker.check_exposure(gray),
        "color_balance": quality_checker.check_color_balance(frame),
        "luma": float(np.mean(gray)),
        "channel_means": np.mean(frame.reshape(-1, 3), axis=0).tolist(),
    }


def _parallel_quality(frames: List[np.ndarray]) -> List[Dict[str, Any]]:
    workers = max(1, min(config.VIDEO_WORKERS, len(frames)))
    if workers == 1:
        return [_quality_for_frame(frame) for frame in frames]

    executor_cls = ProcessPoolExecutor if config.VIDEO_EXECUTOR == "process" else ThreadPoolExecutor
    try:
        with executor_cls(max_workers=workers) as executor:
            return list(executor.map(_quality_for_frame, frames))
    except Exception as exc:  # noqa: BLE001 - e.g. process pool unavailable
        utils.logger.warning("parallel quality metrics failed (%s); running inline", exc)
        return [_quality_for_frame(frame) for frame in frames]


def _decide(overall: int, hard_failures: List[str]) -> str:
    if hard_failures:
        return "rejected"
    if overall >= config.VIDEO_APPROVE_THRESHOLD:
        return "approved"
    if overall >= config.VIDEO_MANUAL_REVIEW_THRESHOLD:
        return "manual_review"
    return "rejected"


def _overall(technical: int, ocr_score: int, duplicate_score: int, metadata_score: int) -> int:
    weights = config.VIDEO_OVERALL_WEIGHTS
    return int(round(
        (technical * weights["technical"]
         + ocr_score * weights["ocr"]
         + duplicate_score * weights["duplicate"]
         + metadata_score * weights["metadata"])
        / sum(weights.values())
    ))


def _technical(component_scores: Dict[str, int]) -> int:
    weights = config.VIDEO_TECHNICAL_WEIGHTS
    return int(round(
        sum(component_scores.get(key, 100) * weight for key, weight in weights.items()) / sum(weights.values())
    ))


def _confidence(ml_available: List[bool], overall: int) -> float:
    availability = (sum(ml_available) / len(ml_available)) if ml_available else 0.0
    margin = min(abs(overall - config.VIDEO_APPROVE_THRESHOLD) / config.VIDEO_APPROVE_THRESHOLD * 2, 1.0)
    return round(50 + availability * 40 + margin * 10, 1)


def _dynamic_gate_message(gate: str, meta: Optional[Dict[str, Any]]) -> Tuple[str, str]:
    """Fill the static gate message with the ACTUAL detected values so a
    contributor sees "HEVC (Main10) is unsupported" instead of a generic
    "unsupported codec" — same idea for the resolution/fps/duration gates."""
    meta = meta or {}
    if gate == "codec" and meta.get("codec"):
        codec = str(meta["codec"]).upper()
        profile = f" ({meta['color_space']})" if meta.get("color_space") and "yuv" not in str(meta.get("color_space", "")).lower() else ""
        return (
            f"Video uses an unsupported codec ({codec}{profile}).",
            "Please re-export as H.264 or H.265 MP4.",
        )
    if gate == "resolution" and meta.get("width") and meta.get("height"):
        return (
            f"Video resolution is {meta['width']}x{meta['height']} — minimum required resolution is "
            f"{config.VIDEO_MIN_WIDTH}x{config.VIDEO_MIN_HEIGHT} (4K).",
            f"Upload footage at {config.VIDEO_MIN_WIDTH}x{config.VIDEO_MIN_HEIGHT} or higher.",
        )
    if gate == "fps" and meta.get("fps"):
        # One decimal place: common real-world rates (23.976, 29.97) round to
        # the same whole number as the threshold and would otherwise read as
        # a self-contradictory "frame rate is 30 — minimum is 30" message.
        return (
            f"Frame rate is {meta['fps']:.1f} FPS — minimum required is {int(config.VIDEO_MIN_FPS)} FPS.",
            f"Record or export at {int(config.VIDEO_MIN_FPS)} FPS minimum ({int(config.VIDEO_PREFERRED_FPS)} FPS preferred).",
        )
    if gate == "duration" and meta.get("duration"):
        return (
            f"Video is {meta['duration']:.0f}s long — maximum allowed is {int(config.VIDEO_MAX_DURATION_S)}s (2 minutes).",
            f"Trim the clip to {int(config.VIDEO_MAX_DURATION_S)} seconds or less.",
        )
    return _GATE_MESSAGES.get(gate, (gate, ""))


def _build_reasons(
    hard_failures: List[str],
    component_scores: Dict[str, int],
    motion_score: int,
    ocr_score: int,
    watermark_suspected: bool,
    metadata_validation: Dict[str, Any],
    status: str,
    meta: Optional[Dict[str, Any]] = None,
) -> Dict[str, List[str]]:
    reasons: List[str] = []
    suggestions: List[str] = []
    for gate in hard_failures:
        reason, suggestion = _dynamic_gate_message(gate, meta)
        reasons.append(reason)
        suggestions.append(suggestion)

    soft_candidates = [
        ("sharpness", component_scores.get("sharpness", 100)),
        ("compression", component_scores.get("compression", 100)),
        ("black_frames", component_scores.get("black_frames", 100)),
        ("stability", component_scores.get("stability", 100)),
        ("frozen_frames", component_scores.get("frozen_frames", 100)),
        ("brightness", component_scores.get("brightness", 100)),
        ("noise", component_scores.get("noise", 100)),
        ("brightness_consistency", component_scores.get("brightness_consistency", 100)),
        ("color_consistency", component_scores.get("color_consistency", 100)),
        ("motion", motion_score),
    ]
    for key, score in soft_candidates:
        if score < 70:
            reason, suggestion = _SOFT_MESSAGES[key]
            reasons.append(reason)
            suggestions.append(suggestion)
    if ocr_score < 70 and not watermark_suspected:
        reason, suggestion = _SOFT_MESSAGES["text"]
        reasons.append(reason)
        suggestions.append(suggestion)
    for issue in metadata_validation.get("issues", []) or []:
        reasons.append(_ISSUE_LABELS.get(issue, issue))
        suggestions.append("Complete the title, description and keywords before submitting.")

    if status == "manual_review" and not reasons:
        reasons.append("Overall quality is close to the approval threshold.")
        suggestions.append("A human reviewer will take the final decision — no action needed.")

    return {"reasons": reasons, "suggestions": suggestions}


def _thumbnail_paths(thumbnail_dir: Optional[str], thumbnail_base: Optional[str], video_path: str):
    directory = thumbnail_dir or tempfile.mkdtemp(prefix="video_thumbs_")
    base = thumbnail_base or os.path.splitext(os.path.basename(video_path))[0]
    return directory, base


# --------------------------------------------------------------------------- stage 1

def _gate_checks(meta: Dict[str, Any]) -> Dict[str, Any]:
    duration_check = vq.check_duration(meta["duration"])
    size_ok = meta["file_size_mb"] <= config.VIDEO_MAX_FILE_SIZE_MB
    resolution_check = vq.check_resolution(meta["width"], meta["height"])
    fps_check = vq.check_fps(meta["fps"])
    audio_check = vq.check_audio(meta["has_audio"])
    codec = (meta.get("codec") or "").lower()
    codec_ok = not codec or codec in config.VIDEO_ALLOWED_CODECS
    zero_frames = meta.get("frame_count") == 0

    hard_failures: List[str] = []
    if not duration_check["passed"]:
        hard_failures.append("duration")
    if not size_ok:
        hard_failures.append("file_size")
    if not resolution_check["passed"]:
        hard_failures.append("resolution")
    if not audio_check["passed"]:
        hard_failures.append("audio")
    if not fps_check["passed"]:
        hard_failures.append("fps")
    if not codec_ok:
        hard_failures.append("codec")
    if zero_frames:
        hard_failures.append("zero_frames")

    return {
        "hard_failures": hard_failures,
        "checks": {
            "duration": duration_check,
            "file_size": {
                "score": 100 if size_ok else 0, "passed": size_ok,
                "size_mb": meta["file_size_mb"], "max_mb": config.VIDEO_MAX_FILE_SIZE_MB,
            },
            "resolution": resolution_check,
            "fps": fps_check,
            "audio": audio_check,
            "codec": {"score": 100 if codec_ok else 0, "passed": codec_ok, "codec": meta.get("codec")},
            "aspect_ratio": vq.check_aspect_ratio(meta["width"], meta["height"]),
            "orientation": vq.check_orientation(meta["width"], meta["height"]),
            "compression": vq.check_compression(meta["bitrate"], meta["width"], meta["height"], meta["fps"]),
        },
    }


def _early_rejected_report(
    meta: Dict[str, Any],
    gates: Dict[str, Any],
    video_path: str,
    thumbnail_dir: Optional[str],
    thumbnail_base: Optional[str],
    submitted_metadata: Optional[Dict[str, Any]],
    timings: Dict[str, float],
    started: float,
) -> Dict[str, Any]:
    """Rejection without decoding frames or running any AI model."""
    directory, base = _thumbnail_paths(thumbnail_dir, thumbnail_base, video_path)
    thumb_started = time.time()
    try:
        thumbnails = video_frames.generate_thumbnails(video_path, directory, base, meta.get("duration"))
    except Exception:  # noqa: BLE001 - undecodable file still gets a report
        thumbnails = {"thumbnail": None, "preview_image": None, "candidates": []}
    timings["thumbnails"] = round(time.time() - thumb_started, 3)

    metadata_validation = metadata_checker.validate_metadata(submitted_metadata)
    messages = _build_reasons(
        gates["hard_failures"], {}, 100, 100, False, metadata_validation, "rejected", meta,
    )

    phash = ""
    if thumbnails.get("thumbnail"):
        try:
            phash = duplicate_checker.compute_phash(thumbnails["thumbnail"])
        except Exception:  # noqa: BLE001
            phash = ""

    elapsed = round(time.time() - started, 2)
    checks = dict(gates["checks"])
    checks.update({
        "ocr": dict(_NEUTRAL_NOT_RUN), "nsfw": dict(_NEUTRAL_NOT_RUN),
        "logo": dict(_NEUTRAL_NOT_RUN), "duplicate": dict(_NEUTRAL_NOT_RUN),
        "metadata_validation": metadata_validation,
    })

    utils.logger.info(
        "video review EARLY-REJECTED in %.2fs (gates=%s) timings=%s",
        elapsed, gates["hard_failures"], timings,
    )

    return {
        "media_type": "video",
        "status": "rejected",
        "overall_score": 0,
        "technical_score": 0,
        "confidence": 95.0,  # gate failures are deterministic facts, not model opinions
        "phash": phash,
        "hard_failures": gates["hard_failures"],
        "reasons": messages["reasons"],
        "suggestions": messages["suggestions"],
        "detected_objects": [],
        "scene_tags": [],
        "scene": {"available": False, "setting": None, "time_of_day": None, "weather": None, "primary_subject": None},
        "category": category_classifier.classify_fallback([], []),
        "ai_metadata": {},
        "video_metadata": meta,
        "thumbnails": thumbnails,
        "frames_analyzed": 0,
        "frames_model_checked": 0,
        "early_rejected": True,
        "checks": checks,
        "scores": {},
        "presentation_scores": {},
        "profile": config.PROFILE,
        "device": config.get_device(),
        "timings": timings,
        "processing_seconds": elapsed,
        "engine_version": ENGINE_VERSION,
    }


# --------------------------------------------------------------------------- stage 0 (cache)

def _from_cache(
    cached: Dict[str, Any],
    previous_hashes: List[str],
    submitted_metadata: Optional[Dict[str, Any]],
    video_path: str,
    thumbnail_dir: Optional[str],
    thumbnail_base: Optional[str],
    started: float,
) -> Dict[str, Any]:
    """Reuse a stored analysis; recompute only the request-dependent parts."""
    report = dict(cached)
    report.pop("cached_at", None)

    # Thumbnails must exist under THIS upload's name.
    directory, base = _thumbnail_paths(thumbnail_dir, thumbnail_base, video_path)
    try:
        cached_duration = (report.get("video_metadata") or {}).get("duration")
        report["thumbnails"] = video_frames.generate_thumbnails(video_path, directory, base, cached_duration)
    except Exception:  # noqa: BLE001
        report["thumbnails"] = {"thumbnail": None, "preview_image": None, "candidates": []}

    # Duplicate check depends on the contributor's history — recompute.
    duplicate = duplicate_checker.check_duplicate(report.get("phash") or "", previous_hashes) \
        if report.get("phash") else dict(_NEUTRAL_NOT_RUN)
    metadata_validation = metadata_checker.validate_metadata(submitted_metadata)

    hard_failures = [gate for gate in report.get("hard_failures", []) if gate != "duplicate"]
    if duplicate.get("is_duplicate"):
        hard_failures.append("duplicate")

    scores = dict(report.get("scores") or {})
    scores["duplicate"] = duplicate.get("score", 100)
    scores["metadata"] = metadata_validation["score"]
    technical = report.get("technical_score", 0)
    ocr_score = scores.get("ocr", 100)
    overall = _overall(technical, ocr_score, scores["duplicate"], scores["metadata"]) \
        if not report.get("early_rejected") else 0
    status = "rejected" if report.get("early_rejected") else _decide(overall, hard_failures)

    checks = dict(report.get("checks") or {})
    checks["duplicate"] = duplicate
    checks["metadata_validation"] = metadata_validation

    watermark = bool(checks.get("ocr", {}).get("watermark_suspected"))
    messages = _build_reasons(
        hard_failures, scores, scores.get("motion", 100), ocr_score, watermark, metadata_validation, status,
        report.get("video_metadata"),
    )

    report.update({
        "status": status,
        "overall_score": overall,
        "hard_failures": hard_failures,
        "reasons": messages["reasons"],
        "suggestions": messages["suggestions"],
        "checks": checks,
        "scores": scores,
        "from_cache": True,
        "processing_seconds": round(time.time() - started, 2),
    })
    utils.logger.info(
        "video review CACHE HIT in %.2fs (status=%s, overall=%s)",
        report["processing_seconds"], status, overall,
    )
    return report


# --------------------------------------------------------------------------- main entry

def review_video(
    video_path: str,
    previous_hashes: Optional[List[str]] = None,
    submitted_metadata: Optional[Dict[str, Any]] = None,
    thumbnail_dir: Optional[str] = None,
    thumbnail_base: Optional[str] = None,
    upload_id: Optional[int] = None,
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

    try:
        return _review_video(
            video_path, previous_hashes, submitted_metadata,
            thumbnail_dir, thumbnail_base, upload_id, fast, timings, started, timed,
        )
    except Exception:
        video_progress.set_stage(upload_id, "failed")
        raise


def _review_video(
    video_path: str,
    previous_hashes: List[str],
    submitted_metadata: Optional[Dict[str, Any]],
    thumbnail_dir: Optional[str],
    thumbnail_base: Optional[str],
    upload_id: Optional[int],
    fast: bool,
    timings: Dict[str, float],
    started: float,
    timed,
) -> Dict[str, Any]:
    # ---------------------------------------------------------------- Stage 1: metadata + gates
    video_progress.set_stage(upload_id, "metadata")
    meta = timed("metadata", lambda: video_metadata.extract_video_metadata(video_path))

    video_progress.set_stage(upload_id, "early_checks")
    gates = _gate_checks(meta)
    if gates["hard_failures"]:
        report = _early_rejected_report(
            meta, gates, video_path, thumbnail_dir, thumbnail_base,
            submitted_metadata, timings, started,
        )
        video_progress.set_stage(upload_id, "completed", detail="early_rejected")
        return report

    # ---------------------------------------------------------------- Stage 0: cache
    video_hash = timed("hash", lambda: video_cache.content_hash(video_path))
    cached = video_cache.get(video_hash)
    if cached is not None:
        report = _from_cache(
            cached, previous_hashes, submitted_metadata,
            video_path, thumbnail_dir, thumbnail_base, started,
        )
        video_progress.set_stage(upload_id, "completed", detail="cache_hit")
        return report

    # ---------------------------------------------------------------- Stage 2: frames + fast checks
    video_progress.set_stage(upload_id, "frame_sampling")
    frames = timed("frames", lambda: video_frames.sample_frames(
        video_path, meta["fps"], meta["frame_count"], meta["duration"],
        meta.get("width"), meta.get("height"),
    ))
    if len(frames) == 0:
        gates["hard_failures"].append("zero_frames")
        report = _early_rejected_report(
            meta, gates, video_path, thumbnail_dir, thumbnail_base,
            submitted_metadata, timings, started,
        )
        video_progress.set_stage(upload_id, "completed", detail="undecodable")
        return report

    directory, base = _thumbnail_paths(thumbnail_dir, thumbnail_base, video_path)
    thumbnails = timed("thumbnails", lambda: video_frames.thumbnails_from_frames(
        frames, meta["duration"], directory, base,
    ))

    video_progress.set_stage(upload_id, "fast_checks")
    per_frame = timed("frame_quality", lambda: _parallel_quality(frames.frames))
    lumas = [entry["luma"] for entry in per_frame]
    channel_means = [np.array(entry["channel_means"]) for entry in per_frame]

    temporal_started = time.time()
    black_check = vq.check_black_frames(lumas)
    frozen_check = vq.check_frozen_from_sampling(frames.deduped_count, frames.planned_count)
    corrupted_check = vq.check_corrupted_frames(frames)
    brightness_consistency = vq.check_brightness_consistency(lumas)
    color_consistency = vq.check_color_consistency(channel_means)
    stability_check = vq.check_stability(frames)
    motion_check = vq.check_motion_quality(frames)
    timings["temporal"] = round(time.time() - temporal_started, 3)

    component_scores = {
        "resolution": gates["checks"]["resolution"]["score"],
        "fps": gates["checks"]["fps"]["score"],
        "sharpness": _mean_score([entry["sharpness"] for entry in per_frame]),
        "brightness": _mean_score([entry["brightness"] for entry in per_frame]),
        "contrast": _mean_score([entry["contrast"] for entry in per_frame]),
        "noise": _mean_score([entry["noise"] for entry in per_frame]),
        "exposure": _mean_score([entry["exposure"] for entry in per_frame]),
        "color_balance": _mean_score([entry["color_balance"] for entry in per_frame]),
        "compression": gates["checks"]["compression"]["score"],
        "stability": stability_check["score"],
        "black_frames": black_check["score"],
        "frozen_frames": frozen_check["score"],
        "brightness_consistency": brightness_consistency["score"],
        "color_consistency": color_consistency["score"],
    }
    technical = _technical(component_scores)

    hard_failures: List[str] = []
    if not corrupted_check["passed"]:
        hard_failures.append("corrupted")

    # Stage-2 short-circuit: a hopeless technical score skips the heavy models.
    skip_heavy = technical < config.VIDEO_STAGE2_REJECT_SCORE
    if skip_heavy:
        hard_failures.append("low_quality")

    # ---------------------------------------------------------------- Stage 3: heavy AI
    detected_objects: List[str] = []
    scene_tags: List[str] = []
    object_counts: Dict[str, int] = {}
    detected_text: List[str] = []
    watermark_suspected = False
    nsfw_flagged = False
    logo_flagged = False
    ocr_score = 100
    ocr_available = False
    nsfw_available = False
    logo_available = False
    objects_available = False
    subset: List[int] = []
    ocr_frames_checked = 0

    # Safety (nsfw) runs on the cover frame whenever one exists, REGARDLESS
    # of skip_heavy or fast/full profile — a content-policy gate (see
    # Laravel's ReviewReportService::flagInappropriateContent), not a
    # performance-optional nicety. A technically disqualified video (bad
    # FPS/resolution/etc, hence skip_heavy) is still a real upload with real
    # content — the account-level consequence must not depend on whether it
    # ALSO happened to clear basic technical gates. This was a real gap:
    # skip_heavy previously skipped this entire block, so a video that
    # failed on (say) FPS alone got a quiet technical rejection with zero
    # content-safety check ever running, even if it contained flagged
    # content — no account restriction, nothing.
    cover = thumbnails.get("thumbnail")
    safety_started = time.time()
    nsfw = nsfw_checker.check_nsfw(cover) if cover else dict(_NEUTRAL_SKIPPED)
    timings["safety"] = round(time.time() - safety_started, 3)
    nsfw_available = nsfw.get("available", False)
    nsfw_flagged = bool(nsfw.get("flagged"))
    if nsfw_flagged:
        hard_failures.append("nsfw")

    if not skip_heavy:
        video_progress.set_stage(upload_id, "ai_review")
        model_started = time.time()
        subset = video_frames.pick_model_check_indices(len(frames), config.VIDEO_MODEL_CHECK_FRAMES)
        subset_frames = [frames.frames[index] for index in subset]

        # OCR (the slowest model) runs on its own smaller, evenly spread subset
        # — watermarks are persistent overlays, so 3 frames catch them as
        # reliably as 8 — in parallel with ONE batched YOLO call over the full
        # model subset (threads: torch releases the GIL).
        ocr_indices = video_frames.pick_model_check_indices(len(subset_frames), config.VIDEO_OCR_FRAMES)
        ocr_frames = [subset_frames[index] for index in ocr_indices]
        with ThreadPoolExecutor(max_workers=max(2, config.VIDEO_WORKERS), thread_name_prefix="vmodels") as executor:
            yolo_future = executor.submit(object_detector.check_objects_batch, subset_frames)
            ocr_results = list(executor.map(ocr_detector.check_ocr, ocr_frames))
            objects = yolo_future.result()
        timings["models"] = round(time.time() - model_started, 3)

        objects_available = objects.get("available", False)
        detected_objects = objects.get("detected", [])
        object_counts = objects.get("counts", {})
        ocr_frames_checked = len(ocr_frames)

        ocr_available = any(r.get("available", False) for r in ocr_results)
        watermark_suspected = any(r.get("watermark_suspected") for r in ocr_results)
        ocr_score = _mean_score(ocr_results) if ocr_results else 100
        detected_text = sorted({text for r in ocr_results for text in r.get("detected_text", [])})

        # CLIP logo zero-shot stays fast-mode-skipped (OCR's brand-name text
        # screen already covers every subset frame in both modes) — unlike
        # nsfw above, this genuinely is a performance-optional nicety.
        extras_started = time.time()
        if fast or not cover:
            logo = logo_checker.check_logo(cover or video_path, detected_text, use_clip=False)
        else:
            logo = logo_checker.check_logo(cover, detected_text)
        timings["logo"] = round(time.time() - extras_started, 3)
        logo_available = logo.get("available", False)
        logo_flagged = bool(logo.get("flagged"))

        if watermark_suspected:
            hard_failures.append("watermark")
        if logo_flagged:
            hard_failures.append("logo")

    # Duplicate detection: phash of the cover thumbnail vs. contributor history.
    phash = ""
    if thumbnails.get("thumbnail"):
        try:
            phash = timed("phash", lambda: duplicate_checker.compute_phash(thumbnails["thumbnail"]))
        except Exception:  # noqa: BLE001
            phash = ""
    duplicate = duplicate_checker.check_duplicate(phash, previous_hashes) if phash else dict(_NEUTRAL_NOT_RUN)
    if duplicate.get("is_duplicate"):
        hard_failures.append("duplicate")

    metadata_validation = metadata_checker.validate_metadata(submitted_metadata)

    # ---------------------------------------------------------------- Decision + report
    video_progress.set_stage(upload_id, "saving")
    overall = _overall(technical, ocr_score, duplicate.get("score", 100), metadata_validation["score"])
    status = _decide(overall, hard_failures)
    messages = _build_reasons(
        hard_failures, component_scores, motion_check["score"], ocr_score,
        watermark_suspected, metadata_validation, status, meta,
    )

    scene = {
        "available": False, "setting": None, "time_of_day": None, "weather": None,
        "primary_subject": max(object_counts, key=object_counts.get) if object_counts else None,
    }
    category = category_classifier.classify_fallback(detected_objects, scene_tags)
    ai_metadata = metadata_generator.generate(detected_objects, scene_tags, scene, category)
    confidence = _confidence(
        [ocr_available, objects_available, nsfw_available, logo_available] if not skip_heavy else [],
        overall,
    )

    elapsed = round(time.time() - started, 2)
    utils.logger.info(
        "video review done in %.2fs (status=%s, overall=%s, frames=%s/%s, deduped=%s, "
        "subset=%s, skip_heavy=%s, device=%s, workers=%s) timings=%s",
        elapsed, status, overall, len(frames), frames.planned_count, frames.deduped_count,
        len(subset), skip_heavy, config.get_device(), config.VIDEO_WORKERS, timings,
    )

    checks = dict(gates["checks"])
    checks.update({
        "black_frames": black_check,
        "frozen_frames": frozen_check,
        "corrupted_frames": corrupted_check,
        "brightness_consistency": brightness_consistency,
        "color_consistency": color_consistency,
        "stability": stability_check,
        "motion": motion_check,
        "sharpness": {"score": component_scores["sharpness"], "passed": component_scores["sharpness"] >= 60},
        "brightness": {"score": component_scores["brightness"], "passed": component_scores["brightness"] >= 50},
        "contrast": {"score": component_scores["contrast"], "passed": component_scores["contrast"] >= 50},
        "noise": {"score": component_scores["noise"], "passed": component_scores["noise"] >= 50},
        "exposure": {"score": component_scores["exposure"], "passed": component_scores["exposure"] >= 50},
        "color_balance": {"score": component_scores["color_balance"], "passed": component_scores["color_balance"] >= 50},
        "ocr": {
            "score": ocr_score, "passed": not watermark_suspected,
            "available": ocr_available, "watermark_suspected": watermark_suspected,
            "detected_text": detected_text, "frames_checked": ocr_frames_checked,
        },
        "nsfw": {
            "score": 0 if nsfw_flagged else 100, "passed": not nsfw_flagged,
            "flagged": nsfw_flagged, "available": nsfw_available,
        },
        "logo": {
            "score": 0 if logo_flagged else 100, "passed": not logo_flagged,
            "flagged": logo_flagged, "available": logo_available,
        },
        "duplicate": duplicate,
        "metadata_validation": metadata_validation,
    })

    report = {
        "media_type": "video",
        "status": status,
        "overall_score": overall,
        "technical_score": technical,
        "confidence": confidence,
        "phash": phash,
        "hard_failures": hard_failures,
        "reasons": messages["reasons"],
        "suggestions": messages["suggestions"],
        "detected_objects": detected_objects,
        "scene_tags": scene_tags,
        "scene": scene,
        "category": category,
        "ai_metadata": ai_metadata,
        "video_metadata": meta,
        "thumbnails": thumbnails,
        "frames_analyzed": len(frames),
        "frames_planned": frames.planned_count,
        "frames_deduped": frames.deduped_count,
        "frames_model_checked": len(subset),
        "checks": checks,
        "scores": {**component_scores, "ocr": ocr_score, "duplicate": duplicate.get("score", 100),
                   "metadata": metadata_validation["score"], "motion": motion_check["score"],
                   "aspect_ratio": gates["checks"]["aspect_ratio"]["score"],
                   "orientation": gates["checks"]["orientation"]["score"]},
        "presentation_scores": {
            "sharpness": component_scores["sharpness"],
            "stability": stability_check["score"],
            "lighting": component_scores["brightness"],
            "exposure": component_scores["exposure"],
            "noise": component_scores["noise"],
            "color": component_scores["color_balance"],
            "motion": motion_check["score"],
            "commercial_value": int(round(technical * 0.4 + ocr_score * 0.3 + duplicate.get("score", 100) * 0.3)),
        },
        "profile": config.PROFILE,
        "device": config.get_device(),
        "timings": timings,
        "processing_seconds": elapsed,
        "engine_version": ENGINE_VERSION,
    }

    video_cache.put(video_hash, report)
    video_progress.set_stage(upload_id, "completed")
    return report
