"""FFmpeg-pipe frame extraction — the primary decode path for video review.

Why this replaces seek-based OpenCV decoding: `cv2.VideoCapture.set(POS_FRAMES)`
looks cheap but isn't — on real-world footage (sparse keyframes, e.g. one
every ~250 frames / ~8s, which is libx264's DEFAULT and what actual cameras
and phones produce) every seek must decode forward from the nearest preceding
keyframe to the target. Sampling N frames means paying that cost N TIMES,
even though most of the decoded frames are thrown away. On real footage this
routinely turned a 13-second 4K clip into 60+ seconds of "frame extraction".

The fix: decode the stream ONCE, sequentially, start to finish, and pick out
only the wanted frames via an exact `select='eq(n,i1)+eq(n,i2)+...'` filter —
exactly what a video decoder is fast at, with zero redundant work.

IMPORTANT — do not "parallelize" this by splitting into N segments run as N
separate ffmpeg processes: measured on this machine, that made a 2-minute 4K
clip SLOWER (57s baseline -> 102s with 4 segment processes), for two
compounding reasons: (1) each segment still needs `-ss` seeking on
sparse-keyframe content, which is exactly the "redecode from last keyframe"
tax we're trying to eliminate, now paid once per segment instead of once per
frame; (2) FFmpeg's H.264/H.265 software decoder already uses INTERNAL
frame-level multithreading for a single stream — spawning multiple OS
processes fights that scheduler for the same cores instead of adding
capacity. A single whole-file pass lets FFmpeg's own decoder threading use
all available cores correctly.

Frames materialize directly as numpy arrays from the pipe's raw stdout bytes
— never touch disk. A chained `showinfo` filter gives the real per-frame
timestamp (frame numbering starts at the file's true frame 0 since there is
no `-ss`, so exact-index selection is unambiguous).

Every function degrades to "no frames" (never raises) so the caller
(video_frames.sample_frames) can always fall back to the OpenCV/PyAV path —
this module is an optimization, not a new point of failure.
"""
from __future__ import annotations

import re
import subprocess
from typing import List, Optional, Tuple

import numpy as np

import config
import utils
import video_metadata

_PTS_RE = re.compile(r"pts_time:(-?\d+\.?\d*)")


def scaled_dims(width: int, height: int, max_side: int) -> Tuple[int, int]:
    """Deterministic even output dimensions (bgr24 reshape needs an exact,
    known frame size) capping the longer side while preserving aspect ratio —
    same visual result as the OpenCV-path's `_downscale`, computed up front
    so FFmpeg can do the scaling during decode instead of Python afterward."""
    if width <= 0 or height <= 0:
        return max_side, max_side
    longest = max(width, height)
    if longest <= max_side:
        out_w, out_h = width, height
    else:
        scale = max_side / longest
        out_w, out_h = int(width * scale), int(height * scale)
    return max(2, out_w - out_w % 2), max(2, out_h - out_h % 2)


def detect_scene_timestamps(path: str, duration: float) -> List[float]:
    """Cheap scene-change probe: decode ONLY keyframes (`-skip_frame nokey`)
    so the cost stays low regardless of video length, with a short hard
    timeout as a backstop. Never raises — an empty list just means "no bias
    available", the caller falls back to pure uniform sampling, which is
    always correct, just less targeted."""
    if not config.VIDEO_SCENE_DETECTION_ENABLED or duration <= 0:
        return []
    ffmpeg = video_metadata.find_ffmpeg()
    if not ffmpeg:
        return []

    cmd = [
        ffmpeg, "-nostdin", "-hide_banner", "-loglevel", "info",
        "-skip_frame", "nokey", "-i", path,
        "-vf", f"scale={config.VIDEO_SCENE_DETECT_MAX_SIDE}:-2,"
               f"select='gt(scene\\,{config.VIDEO_SCENE_THRESHOLD})',showinfo",
        "-an", "-sn", "-f", "null", "-",
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, timeout=config.VIDEO_SCENE_DETECT_TIMEOUT_S)
    except (subprocess.TimeoutExpired, OSError) as exc:
        utils.logger.info("scene detection skipped for %s (%s) — using uniform sampling", path, exc)
        return []

    stderr = result.stderr.decode("utf-8", errors="replace")
    timestamps = sorted({round(float(m), 2) for m in _PTS_RE.findall(stderr)})
    return [ts for ts in timestamps if 0 <= ts <= duration]


def _biased_indices(
    duration: float,
    fps: float,
    total_planned_frames: int,
    scene_timestamps: List[float],
) -> List[int]:
    """Frame indices for a uniform grid, then optionally redistributed to sit
    closer to detected scene cuts — same total budget, spent where the
    footage actually changes instead of purely evenly."""
    if total_planned_frames <= 0 or duration <= 0:
        return []
    step = duration / total_planned_frames
    grid = [step * (i + 0.5) for i in range(total_planned_frames)]

    if scene_timestamps:
        # Snap each grid point toward the nearest scene cut within half a
        # step's distance — keeps overall spread while concentrating density
        # near real transitions.
        biased = []
        for ts in grid:
            nearest = min(scene_timestamps, key=lambda cut: abs(cut - ts))
            biased.append(nearest if abs(nearest - ts) <= step else ts)
        grid = biased

    indices = sorted({min(int(round(ts * fps)), int(round(duration * fps)) - 1) for ts in grid})
    return [max(0, i) for i in indices]


def extract_frames_pipe(
    path: str,
    width: int,
    height: int,
    fps: float,
    duration: float,
    total_planned_frames: int,
    analysis_max_side: int,
) -> Optional[List[Tuple[float, np.ndarray]]]:
    """Single sequential whole-file decode, selecting exactly the planned
    (scene-biased) frame indices. Returns None (never an empty list on
    failure) when FFmpeg is unavailable or nothing came back — the caller
    falls back to the OpenCV/PyAV path in that case.
    """
    if not config.VIDEO_PIPE_DECODE_ENABLED or duration <= 0 or total_planned_frames <= 0:
        return None
    ffmpeg = video_metadata.find_ffmpeg()
    if not ffmpeg:
        return None

    effective_fps = fps or 30.0
    out_w, out_h = scaled_dims(width, height, analysis_max_side)
    scene_timestamps = detect_scene_timestamps(path, duration)
    indices = _biased_indices(duration, effective_fps, total_planned_frames, scene_timestamps)
    if not indices:
        return None

    select_expr = "+".join(f"eq(n\\,{index})" for index in indices)
    frame_bytes = out_w * out_h * 3
    cmd = [
        ffmpeg, "-nostdin", "-hide_banner", "-loglevel", "info", "-i", path,
        "-vf", f"select='{select_expr}',scale={out_w}:{out_h},showinfo",
        "-vsync", "0", "-an", "-sn",
        "-f", "rawvideo", "-pix_fmt", "bgr24", "pipe:1",
    ]

    try:
        result = subprocess.run(cmd, capture_output=True, timeout=config.VIDEO_PIPE_SEGMENT_TIMEOUT_S)
    except (subprocess.TimeoutExpired, OSError) as exc:
        utils.logger.warning("ffmpeg pipe decode failed for %s: %s", path, exc)
        return None

    raw = result.stdout
    n_frames = len(raw) // frame_bytes if frame_bytes else 0
    if n_frames == 0:
        return None

    stderr = result.stderr.decode("utf-8", errors="replace")
    pts_times = [float(m) for m in _PTS_RE.findall(stderr)]

    frames: List[Tuple[float, np.ndarray]] = []
    for i in range(n_frames):
        ts = pts_times[i] if i < len(pts_times) else (indices[i] / effective_fps if i < len(indices) else i / effective_fps)
        chunk = raw[i * frame_bytes:(i + 1) * frame_bytes]
        array = np.frombuffer(chunk, dtype=np.uint8).reshape(out_h, out_w, 3).copy()
        frames.append((round(ts, 3), array))

    utils.logger.info(
        "pipe-decoded %s/%s frames in one pass (scene_cuts=%s) from %s",
        len(frames), len(indices), len(scene_timestamps), path,
    )
    return frames
