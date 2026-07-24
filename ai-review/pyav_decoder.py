"""PyAV-based frame decoder — fallback when OpenCV's VideoCapture can't open
or read a file.

OpenCV's video decode is backed by whatever FFmpeg build the `opencv-python`
wheel was compiled against, which is frequently older/narrower than the
system FFmpeg (missing HEVC/H.265, VP9 profiles, some HDR pixel formats —
a very common real-world case for iPhone/Android footage). PyAV binds
directly to libav* and, on a host with a full FFmpeg build available,
decodes what OpenCV silently refuses.

This module is entirely optional: if `av` isn't installed, every function
here returns None/empty and the caller's existing OpenCV-only behaviour is
unchanged — same lazy-optional-dependency pattern as easyocr/ultralytics.
"""
from __future__ import annotations

from functools import lru_cache
from typing import List, Optional, Tuple

import numpy as np

import utils


@lru_cache(maxsize=1)
def available() -> bool:
    return utils.module_available("av")


def can_open(path: str) -> bool:
    """Cheap probe: can PyAV even open a decoding context for this file?"""
    if not available():
        return False
    try:
        import av  # noqa: WPS433

        with av.open(path) as container:
            return len(container.streams.video) > 0
    except Exception:  # noqa: BLE001
        return False


def decode_at_timestamps(path: str, timestamps: List[float]) -> List[Tuple[float, Optional[np.ndarray]]]:
    """Decode the frame nearest each requested timestamp (seconds), in one
    forward pass over the stream — PyAV seeking is keyframe-only, so exact
    seeks can land far from the target on long-GOP footage; a single
    sequential decode with a running cursor is both simpler and more accurate
    for the sparse timestamp lists this pipeline uses (≤ 30 points)."""
    if not available() or not timestamps:
        return [(ts, None) for ts in timestamps]

    import av  # noqa: WPS433

    results: List[Tuple[float, Optional[np.ndarray]]] = []
    targets = sorted(timestamps)
    target_index = 0

    try:
        with av.open(path) as container:
            video_streams = list(container.streams.video)
            if not video_streams:
                return [(ts, None) for ts in timestamps]
            # PyAV (13.x) doesn't expose stream disposition flags to Python,
            # so cover-art/thumbnail streams can't be excluded by that
            # signal here — largest resolution is the same effective guard
            # used as the secondary check in the ffprobe/ffmpeg paths, and
            # attached-pic tracks are virtually always far smaller than the
            # real footage.
            stream = max(video_streams, key=lambda s: (s.codec_context.width or 0) * (s.codec_context.height or 0))
            stream.thread_type = "AUTO"

            for frame in container.decode(stream):
                if target_index >= len(targets):
                    break
                frame_ts = float(frame.pts * stream.time_base) if frame.pts is not None else None
                if frame_ts is None:
                    continue
                if frame_ts + 1e-6 >= targets[target_index]:
                    array = frame.to_ndarray(format="bgr24")
                    results.append((targets[target_index], array))
                    target_index += 1

            while target_index < len(targets):  # tail timestamps past the last decodable frame
                results.append((targets[target_index], None))
                target_index += 1
    except Exception as exc:  # noqa: BLE001
        utils.logger.warning("PyAV decode failed for %s: %s", path, exc)
        return [(ts, None) for ts in timestamps]

    # Restore the caller's original (possibly unsorted) timestamp order.
    by_ts = {round(ts, 6): frame for ts, frame in results}
    return [(ts, by_ts.get(round(ts, 6))) for ts in timestamps]
