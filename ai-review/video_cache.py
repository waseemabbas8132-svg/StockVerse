"""Content-addressed cache for video review results.

If the exact same video bytes were already reviewed, the expensive pipeline
(decode + AI) is skipped and the stored analysis is reused. Only the parts
that legitimately vary between requests are recomputed by the caller:
duplicate detection (depends on the contributor's phash history), metadata
validation (depends on the submitted title/keywords) and thumbnails (written
under the new upload's name).

The content hash is intentionally NOT a full-file digest — hashing 500 MB
costs seconds. Size + head/middle/tail chunks is collision-safe enough for
"did this exact file come through before" and computes in milliseconds.
"""
from __future__ import annotations

import hashlib
import json
import os
import time
from typing import Any, Dict, Optional

import config
import utils

_CHUNK = 4 * 1024 * 1024  # 4 MB per probe point


def content_hash(path: str) -> Optional[str]:
    try:
        size = os.path.getsize(path)
        digest = hashlib.sha1(f"v1:{size}".encode())
        with open(path, "rb") as handle:
            digest.update(handle.read(_CHUNK))
            if size > _CHUNK * 3:
                handle.seek(size // 2)
                digest.update(handle.read(_CHUNK))
            if size > _CHUNK:
                handle.seek(max(size - _CHUNK, 0))
                digest.update(handle.read(_CHUNK))
        return digest.hexdigest()
    except OSError as exc:
        utils.logger.warning("video cache hash failed for %s: %s", path, exc)
        return None


def _cache_path(video_hash: str) -> str:
    return os.path.join(config.VIDEO_REVIEW_CACHE_DIR, f"{video_hash}.json")


def get(video_hash: Optional[str]) -> Optional[Dict[str, Any]]:
    if not video_hash or not config.VIDEO_REVIEW_CACHE_ENABLED:
        return None
    path = _cache_path(video_hash)
    try:
        with open(path, "r", encoding="utf-8") as handle:
            report = json.load(handle)
        os.utime(path, None)  # LRU touch
        return report
    except (OSError, json.JSONDecodeError):
        return None


def put(video_hash: Optional[str], report: Dict[str, Any]) -> None:
    if not video_hash or not config.VIDEO_REVIEW_CACHE_ENABLED:
        return
    try:
        os.makedirs(config.VIDEO_REVIEW_CACHE_DIR, exist_ok=True)
        stored = dict(report)
        stored["cached_at"] = time.time()
        with open(_cache_path(video_hash), "w", encoding="utf-8") as handle:
            json.dump(stored, handle)
        _evict()
    except OSError as exc:
        utils.logger.warning("video cache write failed: %s", exc)


def _evict() -> None:
    """Keep the cache bounded: drop the least-recently-touched entries."""
    try:
        entries = [
            os.path.join(config.VIDEO_REVIEW_CACHE_DIR, name)
            for name in os.listdir(config.VIDEO_REVIEW_CACHE_DIR)
            if name.endswith(".json")
        ]
        overflow = len(entries) - config.VIDEO_REVIEW_CACHE_MAX
        if overflow <= 0:
            return
        entries.sort(key=lambda entry: os.path.getmtime(entry))
        for stale in entries[:overflow]:
            os.unlink(stale)
    except OSError:
        pass
