"""Video-specific quality checks that need the time dimension.

Everything here works on the frames already sampled by video_frames (pure
OpenCV/numpy — always available, no ML). Per-frame stills are judged by the
existing image quality_checker; this module covers what a single frame cannot
show: black/frozen/corrupted frames, brightness & color drift, camera shake,
motion quality and stream-level compression.

Every check returns the same shape as the image checks: {score, passed, ...}.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

import cv2
import numpy as np

import config
import utils
from video_frames import SampledFrames


def check_resolution(width: int, height: int) -> Dict[str, Any]:
    passed = width >= config.VIDEO_MIN_WIDTH and height >= config.VIDEO_MIN_HEIGHT
    required = config.VIDEO_MIN_WIDTH * config.VIDEO_MIN_HEIGHT
    soft = utils.clamp_score((width * height) / required * 100) if required else 0
    return {
        "score": 100 if passed else min(soft, 60),
        "passed": passed,
        "width": width,
        "height": height,
        "required": f"{config.VIDEO_MIN_WIDTH}x{config.VIDEO_MIN_HEIGHT}",
    }


def check_duration(duration: Optional[float]) -> Dict[str, Any]:
    known = duration is not None
    passed = known and 0 < duration <= config.VIDEO_MAX_DURATION_S
    return {
        "score": 100 if passed else 0,
        "passed": passed,
        "duration_s": round(duration, 2) if known else None,
        "max_s": config.VIDEO_MAX_DURATION_S,
    }


def check_fps(fps: Optional[float]) -> Dict[str, Any]:
    value = fps or 0.0
    passed = value >= config.VIDEO_MIN_FPS
    if value >= config.VIDEO_PREFERRED_FPS:
        score = 100
    elif passed:
        score = utils.linear_score(value, config.VIDEO_MIN_FPS / 2, config.VIDEO_PREFERRED_FPS)
    else:
        score = utils.linear_score(value, 0, config.VIDEO_MIN_FPS)
    return {
        "score": score,
        "passed": passed,
        "fps": round(value, 2),
        "minimum": config.VIDEO_MIN_FPS,
        "preferred": config.VIDEO_PREFERRED_FPS,
    }


def check_aspect_ratio(width: int, height: int) -> Dict[str, Any]:
    ratio = width / height if height else 0
    deviation = abs(ratio - config.VIDEO_PREFERRED_ASPECT) / config.VIDEO_PREFERRED_ASPECT
    is_preferred = deviation <= config.VIDEO_ASPECT_TOLERANCE
    # Soft preference only — vertical/square footage sells too, it just scores lower.
    score = 100 if is_preferred else utils.clamp_score(100 - deviation * 60)
    return {
        "score": score,
        "passed": True,
        "ratio": round(ratio, 4),
        "is_16_9": is_preferred,
        "preferred": "16:9",
    }


def check_orientation(width: int, height: int) -> Dict[str, Any]:
    landscape = width >= height
    return {
        "score": 100 if landscape else 70,
        "passed": True,
        "orientation": "landscape" if landscape else "portrait",
        "preferred": "landscape",
    }


def check_audio(has_audio: Optional[bool]) -> Dict[str, Any]:
    detected = bool(has_audio)
    return {
        "score": 0 if detected else 100,
        "passed": not (detected and config.VIDEO_REJECT_AUDIO),
        "has_audio": has_audio,
        "detected": detected,
    }


def check_compression(bitrate: Optional[int], width: int, height: int, fps: Optional[float]) -> Dict[str, Any]:
    """Bits per pixel per frame — codec-agnostic over-compression signal."""
    if not bitrate or not width or not height or not fps:
        return {"score": 70, "passed": True, "available": False, "bits_per_pixel": None}
    bpp = bitrate / (width * height * fps)
    score = utils.linear_score(bpp, config.VIDEO_BPP_BAD, config.VIDEO_BPP_GOOD)
    return {
        "score": score,
        "passed": score >= 40,
        "available": True,
        "bits_per_pixel": round(bpp, 4),
        "bitrate": bitrate,
        "label": "Excellent" if score >= 85 else ("Good" if score >= 60 else ("Fair" if score >= 40 else "Over-compressed")),
    }


def check_black_frames(lumas: List[float]) -> Dict[str, Any]:
    if not lumas:
        return {"score": 0, "passed": False, "ratio": 1.0, "count": 0}
    black = sum(1 for luma in lumas if luma < config.VIDEO_BLACK_FRAME_LUMA)
    ratio = black / len(lumas)
    passed = ratio <= config.VIDEO_BLACK_FRAME_MAX_RATIO
    score = utils.linear_score(ratio, config.VIDEO_BLACK_FRAME_MAX_RATIO * 3, 0.0)
    return {"score": score, "passed": passed, "ratio": round(ratio, 3), "count": black, "checked": len(lumas)}


def check_frozen_from_sampling(deduped_count: int, planned_count: int) -> Dict[str, Any]:
    """Frozen/stuck-footage signal derived from the sampler's dedup stats.

    The sampler drops consecutive frames that are >98% identical BEFORE
    analysis, so the classic pairwise check below would never see them —
    the number of dropped intervals IS the frozen-frame measurement.
    Sampled frames are seconds apart; real footage always changes across
    an interval, so a high dropped ratio means the stream repeats frames.
    """
    intervals = max(planned_count - 1, 1)
    ratio = deduped_count / intervals
    passed = ratio <= config.VIDEO_FROZEN_FRAME_MAX_RATIO
    score = utils.linear_score(ratio, config.VIDEO_FROZEN_FRAME_MAX_RATIO * 2.5, 0.0)
    return {"score": score, "passed": passed, "ratio": round(ratio, 3), "count": deduped_count}


def check_frozen_frames(frames: SampledFrames) -> Dict[str, Any]:
    """Consecutive sampled frames that are (near) identical => stuck footage.

    Sampled frames are 2s apart, so real motion always changes them; a diff
    of ~0 across an interval means the stream repeated/froze.
    """
    if len(frames) < 2:
        return {"score": 100, "passed": True, "ratio": 0.0, "count": 0}
    frozen = 0
    for previous, current in zip(frames.frames, frames.frames[1:]):
        if previous.shape != current.shape:
            continue
        diff = float(np.mean(cv2.absdiff(previous, current)))
        if diff < config.VIDEO_FROZEN_FRAME_DIFF:
            frozen += 1
    ratio = frozen / (len(frames) - 1)
    passed = ratio <= config.VIDEO_FROZEN_FRAME_MAX_RATIO
    score = utils.linear_score(ratio, config.VIDEO_FROZEN_FRAME_MAX_RATIO * 2.5, 0.0)
    return {"score": score, "passed": passed, "ratio": round(ratio, 3), "count": frozen}


def check_corrupted_frames(frames: SampledFrames) -> Dict[str, Any]:
    passed = frames.corrupted_count == 0
    return {
        "score": 100 if passed else max(0, 100 - frames.corrupted_count * 25),
        "passed": passed,
        "count": frames.corrupted_count,
    }


def check_brightness_consistency(lumas: List[float]) -> Dict[str, Any]:
    if len(lumas) < 2:
        return {"score": 100, "passed": True, "std": 0.0}
    std = float(np.std(lumas))
    score = utils.linear_score(std, config.VIDEO_BRIGHTNESS_STD_BAD, config.VIDEO_BRIGHTNESS_STD_OK)
    return {"score": score, "passed": score >= 50, "std": round(std, 2), "mean": round(float(np.mean(lumas)), 2)}


def check_color_consistency(channel_means: List[np.ndarray]) -> Dict[str, Any]:
    """Std-dev of the per-frame B/G/R means — flags color/white-balance drift."""
    if len(channel_means) < 2:
        return {"score": 100, "passed": True, "std": 0.0}
    stacked = np.stack(channel_means)          # (frames, 3)
    std = float(np.mean(np.std(stacked, axis=0)))
    score = utils.linear_score(std, config.VIDEO_COLOR_STD_BAD, config.VIDEO_COLOR_STD_OK)
    return {"score": score, "passed": score >= 50, "std": round(std, 2)}


def check_stability(frames: SampledFrames) -> Dict[str, Any]:
    """Camera shake via sparse optical flow between consecutive sampled frames.

    The median global displacement per interval approximates intentional
    camera/subject motion; the jitter (spread of displacement directions)
    approximates shake. High-motion but coherent footage stays fine.
    """
    if len(frames) < 2:
        return {"score": 100, "passed": True, "available": False, "jitter": None}

    jitters: List[float] = []
    for previous, current in zip(frames.frames, frames.frames[1:]):
        if previous.shape != current.shape:
            continue
        prev_gray = cv2.cvtColor(previous, cv2.COLOR_BGR2GRAY)
        curr_gray = cv2.cvtColor(current, cv2.COLOR_BGR2GRAY)
        corners = cv2.goodFeaturesToTrack(prev_gray, maxCorners=120, qualityLevel=0.01, minDistance=12)
        if corners is None or len(corners) < 8:
            continue
        moved, status, _ = cv2.calcOpticalFlowPyrLK(prev_gray, curr_gray, corners, None)
        if moved is None:
            continue
        good = status.reshape(-1).astype(bool)
        if good.sum() < 8:
            continue
        flow = (moved - corners).reshape(-1, 2)[good]
        median = np.median(flow, axis=0)
        # Residual after removing the global (intentional) motion = shake/jitter.
        residual = flow - median
        jitters.append(float(np.mean(np.linalg.norm(residual, axis=1))))

    if not jitters:
        return {"score": 80, "passed": True, "available": False, "jitter": None}

    jitter = float(np.mean(jitters))
    score = utils.linear_score(jitter, config.VIDEO_SHAKE_BAD, config.VIDEO_SHAKE_GOOD)
    return {
        "score": score,
        "passed": score >= 40,
        "available": True,
        "jitter": round(jitter, 2),
        "label": "Stable" if score >= 75 else ("Minor shake" if score >= 40 else "Camera shake detected"),
    }


def check_motion_quality(frames: SampledFrames) -> Dict[str, Any]:
    """Some motion is expected in stock footage; a static clip scores lower
    (should have been a photo), chaotic strobing scores lower too."""
    if len(frames) < 2:
        return {"score": 70, "passed": True, "mean_diff": None}
    diffs = [
        float(np.mean(cv2.absdiff(previous, current)))
        for previous, current in zip(frames.frames, frames.frames[1:])
        if previous.shape == current.shape
    ]
    if not diffs:
        return {"score": 70, "passed": True, "mean_diff": None}
    mean_diff = float(np.mean(diffs))
    # Sweet spot: gentle, visible motion. <0.5 static; >60 chaotic cuts/strobe.
    score = utils.band_score(mean_diff, 2.0, 40.0, 0.2, 90.0)
    return {"score": score, "passed": score >= 40, "mean_diff": round(mean_diff, 2)}
