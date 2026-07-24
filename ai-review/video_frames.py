"""Frame sampling and thumbnail generation for the video review pipeline.

Performance design (the decode stage dominates a 4K review, so it gets the
most attention):

  * FFMPEG-PIPE DECODE (primary) — a single sequential decode pass per
    segment via video_pipe_decoder, frames arriving as in-memory numpy
    arrays straight off the pipe (no per-frame seeking, no disk writes).
    See video_pipe_decoder.py for why this replaces seeking: on real footage
    (sparse keyframes) repeated seeks each redecode from the last keyframe,
    which is what made frame extraction the dominant cost.
  * SCENE-BIASED SAMPLING — a cheap pre-pass finds real scene cuts so the
    fixed frame budget concentrates where the footage actually changes,
    instead of pure uniform spacing.
  * PARALLEL SEGMENTS — the timeline is split across config.VIDEO_WORKERS
    ffmpeg processes running concurrently (real multi-core parallelism, no
    GIL contention since each decode happens in its own OS process).
  * SEEK-BASED FALLBACK (opencv, then PyAV) — only used if FFmpeg piping is
    unavailable/disabled or returns nothing; see sample_frames().
  * DEDUP — consecutive frames more similar than the configured threshold
    (static scenes) are dropped before any analysis runs.
  * ZERO-COST THUMBNAILS — cover/preview candidates are picked from the
    already-decoded sampled frames instead of re-opening the file.
"""
from __future__ import annotations

import os
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

import config
import pyav_decoder
import utils
import video_pipe_decoder


@dataclass
class SampledFrames:
    """Everything the checkers need, decoded once."""

    frames: List[np.ndarray] = field(default_factory=list)   # BGR, downscaled for analysis
    timestamps: List[float] = field(default_factory=list)    # seconds
    corrupted_count: int = 0                                  # decode failures on planned frames
    planned_count: int = 0                                    # frames the sampler asked for
    deduped_count: int = 0                                    # skipped as near-identical
    decode_backend: str = "opencv"                            # ffmpeg_pipe | opencv | opencv+pyav | pyav

    def __len__(self) -> int:
        return len(self.frames)


# Analysis runs on a downscaled copy — quality metrics (sharpness, luma, noise)
# are resolution-independent enough at this size and 4K decode already dominates.
_ANALYSIS_MAX_SIDE = 1280


def _downscale(frame: np.ndarray, max_side: int) -> np.ndarray:
    height, width = frame.shape[:2]
    longest = max(height, width)
    if longest <= max_side:
        return frame
    scale = max_side / longest
    return cv2.resize(frame, (int(width * scale), int(height * scale)), interpolation=cv2.INTER_AREA)


def _open_capture(path: str) -> Optional[cv2.VideoCapture]:
    """Open a capture; hardware decode (NVDEC/QuickSync/AMF) only when opted
    in via AI_VIDEO_HW_DECODE — on hosts without working GPU decode FFmpeg's
    per-picture fallback is noisy and slower than plain CPU decode."""
    if config.VIDEO_HW_DECODE:
        try:
            cap = cv2.VideoCapture(
                path, cv2.CAP_FFMPEG,
                [cv2.CAP_PROP_HW_ACCELERATION, cv2.VIDEO_ACCELERATION_ANY],
            )
            if cap.isOpened():
                return cap
            cap.release()
        except Exception:  # noqa: BLE001 - older OpenCV without params API
            pass
    cap = cv2.VideoCapture(path)
    return cap if cap.isOpened() else None


def plan_timestamps(duration: Optional[float]) -> List[float]:
    """Adaptive sampling plan: interval by duration band, capped, evenly spread.

    <=30s → 1s | 30-60s → 2s | >60s → 4s, never more than
    config.VIDEO_MAX_SAMPLED_FRAMES frames, always spread across the full
    timeline (first frame slightly inside to skip fade-in black).
    """
    if not duration or duration <= 0:
        duration = config.VIDEO_MAX_DURATION_S

    interval = config.VIDEO_FRAME_INTERVAL_S
    for band_max, band_interval in config.VIDEO_SAMPLING_BANDS:
        if duration <= band_max:
            interval = band_interval
            break

    wanted = max(1, min(int(duration / interval) + 1, config.VIDEO_MAX_SAMPLED_FRAMES))
    if wanted == 1:
        return [duration / 2]

    # Even spread over (0, duration): offset half a step from both edges.
    step = duration / wanted
    return [round(step * (index + 0.5), 3) for index in range(wanted)]


def _similarity(a: np.ndarray, b: np.ndarray) -> float:
    """Cheap frame similarity in [0, 1] via mean absolute difference on tiny grays."""
    if a.shape != b.shape:
        return 0.0
    return 1.0 - float(np.mean(cv2.absdiff(a, b))) / 255.0


def _decode_at(cap: cv2.VideoCapture, frame_index: int) -> Optional[np.ndarray]:
    cap.set(cv2.CAP_PROP_POS_FRAMES, frame_index)
    ok, frame = cap.read()
    if not ok or frame is None or frame.size == 0:
        return None
    return frame


def _decode_seek_based(path: str, targets: List[Tuple[float, int]]) -> List[Tuple[float, Optional[np.ndarray]]]:
    """Legacy per-frame seek decode — FALLBACK ONLY (see sample_frames).

    Kept because it's the most format-tolerant path when FFmpeg's piping
    can't run at all (binary missing, permission issues): OpenCV opens the
    same file another way. On real footage with sparse keyframes this is
    dramatically slower than the pipe path, which is why it's no longer tried
    first — see the module docstring in video_pipe_decoder.py.
    """
    workers = max(1, min(config.VIDEO_WORKERS, len(targets)))
    chunks: List[List[Tuple[float, int]]] = [targets[i::workers] for i in range(workers)]

    def _decode_chunk(chunk: List[Tuple[float, int]]) -> List[Tuple[float, Optional[np.ndarray]]]:
        cap = _open_capture(path)
        if cap is None:
            return [(ts, None) for ts, _ in chunk]
        try:
            decoded = []
            for ts, index in chunk:
                frame = _decode_at(cap, index)
                decoded.append((ts, _downscale(frame, _ANALYSIS_MAX_SIDE) if frame is not None else None))
            return decoded
        finally:
            cap.release()

    if workers == 1:
        collected = _decode_chunk(chunks[0])
    else:
        collected = []
        with ThreadPoolExecutor(max_workers=workers, thread_name_prefix="vdecode") as executor:
            for chunk_result in executor.map(_decode_chunk, chunks):
                collected.extend(chunk_result)
    collected.sort(key=lambda item: item[0])
    return collected


def sample_frames(
    path: str,
    fps: Optional[float],
    frame_count: Optional[int],
    duration: Optional[float] = None,
    width: Optional[int] = None,
    height: Optional[int] = None,
) -> SampledFrames:
    """Decode the planned frames and dedup. Decode backend cascade:

      1. FFmpeg pipe (primary) — single sequential pass per segment, scene-
         biased sampling, frames land in memory straight from the pipe.
      2. OpenCV seek-based (fallback) — only if FFmpeg piping is disabled,
         unavailable, or returned nothing.
      3. PyAV (last resort) — only if OpenCV's decode mostly/fully failed
         (narrower bundled codec support — see PyAV module docstring).
    """
    effective_fps = fps or 30.0
    if duration is None and frame_count and effective_fps:
        duration = frame_count / effective_fps
    duration = duration or 0.0

    timestamps = plan_timestamps(duration)
    result = SampledFrames(planned_count=len(timestamps))
    if not timestamps:
        return result

    collected: List[Tuple[float, Optional[np.ndarray]]] = []

    pipe_result = None
    if width and height:
        pipe_result = video_pipe_decoder.extract_frames_pipe(
            path, width, height, effective_fps, duration, len(timestamps), _ANALYSIS_MAX_SIDE,
        )

    if pipe_result is not None:
        collected = list(pipe_result)
        result.decode_backend = "ffmpeg_pipe"
    else:
        # Fallback: reconstruct explicit (timestamp, frame_index) targets for
        # the seek-based path exactly as the pre-pipe engine did.
        max_index = max((frame_count or 0) - 1, 0)
        targets: List[Tuple[float, int]] = []
        seen_indices = set()
        for ts in timestamps:
            index = int(round(ts * effective_fps))
            index = min(index, max_index) if max_index else index
            if index not in seen_indices:
                seen_indices.add(index)
                targets.append((ts, index))
        collected = _decode_seek_based(path, targets)
        result.decode_backend = "opencv"

    # OpenCV's decode is bounded by whatever FFmpeg build opencv-python was
    # compiled against — commonly narrower than the system FFmpeg (missing
    # HEVC/H.265, some HDR pixel formats: a frequent real-world case for
    # phone-recorded footage). If most/all planned frames failed to decode,
    # retry the FAILED ones through PyAV (binds directly to libav*, uses
    # whatever full-featured FFmpeg build is on the host) before giving up.
    failed_count = sum(1 for _, frame in collected if frame is None)
    if (
        result.decode_backend == "opencv"
        and failed_count
        and failed_count >= max(1, len(collected) // 2)
        and pyav_decoder.available()
    ):
        failed_timestamps = [ts for ts, frame in collected if frame is None]
        utils.logger.info(
            "opencv decode failed on %s/%s planned frames; retrying via PyAV",
            failed_count, len(collected),
        )
        recovered = pyav_decoder.decode_at_timestamps(path, failed_timestamps)
        recovered_by_ts = {ts: frame for ts, frame in recovered if frame is not None}
        if recovered_by_ts:
            collected = [
                (ts, recovered_by_ts.get(ts, frame) if frame is None else frame)
                for ts, frame in collected
            ]
            collected = [
                (ts, _downscale(frame, _ANALYSIS_MAX_SIDE) if frame is not None and ts in recovered_by_ts else frame)
                for ts, frame in collected
            ]
            result.decode_backend = "pyav" if failed_count == len(collected) else "opencv+pyav"

    # Pipe-decoded frames are already the exact analysis size; only the
    # fallback paths' frames may still need the safety-net downscale (already
    # applied above for those). Nothing further to do here for the pipe path.

    # The pipe path can come back short (a segment's ffmpeg process failed
    # outright) without any explicit None placeholders — count that gap here;
    # the opencv/pyav paths always return exactly one entry per target, so
    # this is 0 for them and their per-entry None count (below) covers it.
    result.corrupted_count += max(0, result.planned_count - len(collected))

    # Dedup consecutive near-identical frames (static scenes) on tiny grays.
    previous_tiny: Optional[np.ndarray] = None
    skipped: List[Tuple[float, np.ndarray]] = []
    for ts, frame in collected:
        if frame is None:
            result.corrupted_count += 1
            continue
        tiny = cv2.cvtColor(cv2.resize(frame, (96, 54), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
        if previous_tiny is not None and _similarity(previous_tiny, tiny) >= config.VIDEO_FRAME_DEDUP_SIMILARITY:
            result.deduped_count += 1
            skipped.append((ts, frame))
            previous_tiny = tiny
            continue
        previous_tiny = tiny
        result.frames.append(frame)
        result.timestamps.append(round(ts, 2))

    # Floor: a nearly-static clip must still hand the temporal checks and the
    # model subset a few sample points. The skipped frames are already decoded,
    # so topping back up is free — take them evenly across the timeline.
    minimum = min(config.VIDEO_MIN_ANALYZED_FRAMES, result.planned_count)
    if len(result.frames) < minimum and skipped:
        needed = minimum - len(result.frames)
        step = max(1, len(skipped) // needed)
        for ts, frame in skipped[::step][:needed]:
            result.frames.append(frame)
            result.timestamps.append(round(ts, 2))
            result.deduped_count -= 1
        order = np.argsort(result.timestamps)
        result.frames = [result.frames[i] for i in order]
        result.timestamps = [result.timestamps[i] for i in order]

    utils.logger.info(
        "sampled %s/%s frames (backend=%s, deduped=%s, corrupted=%s, workers=%s) from %s",
        len(result.frames), result.planned_count, result.decode_backend, result.deduped_count,
        result.corrupted_count, config.VIDEO_WORKERS, os.path.basename(path),
    )
    return result


def _save_jpeg(frame: np.ndarray, path: str, max_side: int) -> bool:
    resized = _downscale(frame, max_side)
    return bool(cv2.imwrite(path, resized, [int(cv2.IMWRITE_JPEG_QUALITY), 88]))


def _sharpness(frame: np.ndarray) -> float:
    gray = cv2.cvtColor(_downscale(frame, 640), cv2.COLOR_BGR2GRAY)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def thumbnails_from_frames(
    frames: SampledFrames,
    duration: Optional[float],
    output_dir: str,
    base_name: str,
) -> Dict[str, Any]:
    """Cover + preview from the ALREADY-DECODED sampled frames — no extra
    decoding. Candidates = the sampled frames nearest to 20/50/80% of the
    timeline; the sharpest wins."""
    if len(frames) == 0:
        return {"thumbnail": None, "preview_image": None, "candidates": []}
    os.makedirs(output_dir, exist_ok=True)

    total = duration or (frames.timestamps[-1] if frames.timestamps else 1.0) or 1.0
    candidates: List[Tuple[float, float, np.ndarray]] = []  # (sharpness, position, frame)
    used = set()
    for position in config.VIDEO_THUMBNAIL_POSITIONS:
        target_ts = total * position
        index = min(range(len(frames)), key=lambda i: abs(frames.timestamps[i] - target_ts))
        if index in used:
            continue
        used.add(index)
        candidates.append((_sharpness(frames.frames[index]), position, frames.frames[index]))

    best_sharpness, best_position, best_frame = max(candidates, key=lambda item: item[0])

    thumbnail_path = os.path.join(output_dir, f"{base_name}_thumb.jpg")
    preview_path = os.path.join(output_dir, f"{base_name}_preview.jpg")
    thumb_ok = _save_jpeg(best_frame, thumbnail_path, config.VIDEO_THUMBNAIL_MAX_SIDE)
    preview_ok = _save_jpeg(best_frame, preview_path, config.VIDEO_PREVIEW_MAX_SIDE)

    return {
        "thumbnail": thumbnail_path if thumb_ok else None,
        "preview_image": preview_path if preview_ok else None,
        "cover_position": best_position,
        "cover_sharpness": round(best_sharpness, 2),
        "candidates": [
            {"position": position, "sharpness": round(sharpness, 2)}
            for sharpness, position, _ in candidates
        ],
    }


def generate_thumbnails(path: str, output_dir: str, base_name: str, duration: Optional[float] = None) -> Dict[str, Any]:
    """Standalone thumbnail generation (decodes up to 3 frames). Used when the
    analysis frames are not available — early rejections and cache hits.

    Falls back to PyAV when OpenCV can't open the file at all (same codec
    gap as sample_frames) — an early-rejected upload should still show the
    contributor a thumbnail whenever the codec allows it."""
    os.makedirs(output_dir, exist_ok=True)
    candidates: List[Tuple[float, float, np.ndarray]] = []

    cap = _open_capture(path)
    if cap is not None:
        try:
            total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
            for position in config.VIDEO_THUMBNAIL_POSITIONS:
                frame = _decode_at(cap, min(int(total * position), max(total - 1, 0)))
                if frame is not None:
                    candidates.append((_sharpness(frame), position, frame))
        finally:
            cap.release()

    if not candidates and duration and pyav_decoder.available():
        targets = [round(duration * position, 3) for position in config.VIDEO_THUMBNAIL_POSITIONS]
        for position, (_, frame) in zip(config.VIDEO_THUMBNAIL_POSITIONS, pyav_decoder.decode_at_timestamps(path, targets)):
            if frame is not None:
                candidates.append((_sharpness(frame), position, frame))

    if not candidates:
        return {"thumbnail": None, "preview_image": None, "candidates": []}

    best_sharpness, best_position, best_frame = max(candidates, key=lambda item: item[0])
    thumbnail_path = os.path.join(output_dir, f"{base_name}_thumb.jpg")
    preview_path = os.path.join(output_dir, f"{base_name}_preview.jpg")
    thumb_ok = _save_jpeg(best_frame, thumbnail_path, config.VIDEO_THUMBNAIL_MAX_SIDE)
    preview_ok = _save_jpeg(best_frame, preview_path, config.VIDEO_PREVIEW_MAX_SIDE)

    return {
        "thumbnail": thumbnail_path if thumb_ok else None,
        "preview_image": preview_path if preview_ok else None,
        "cover_position": best_position,
        "cover_sharpness": round(best_sharpness, 2),
        "candidates": [
            {"position": position, "sharpness": round(sharpness, 2)}
            for sharpness, position, _ in candidates
        ],
    }


def save_frame_jpeg(frame: np.ndarray, path: str) -> bool:
    """Persist an analysis frame for the path-based checkers (NSFW/logo/phash)."""
    return bool(cv2.imwrite(path, frame, [int(cv2.IMWRITE_JPEG_QUALITY), 90]))


def pick_model_check_indices(count: int, wanted: int) -> List[int]:
    """Evenly spaced frame indices for the slow model-backed checks."""
    if count <= 0:
        return []
    if count <= wanted:
        return list(range(count))
    positions = np.linspace(0, count - 1, wanted)
    return sorted({int(round(p)) for p in positions})
