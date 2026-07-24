"""In-memory progress registry for running video reviews.

The reviewer reports stage transitions here; GET /review/video/progress/{id}
exposes them so a client (or the Laravel backend) can show live pipeline
progress instead of a bare "Processing…". Entries expire automatically —
this is telemetry, not state of record (that lives in MySQL).
"""
from __future__ import annotations

import threading
import time
from typing import Any, Dict, Optional

# Ordered stages with a coarse percent for progress bars.
STAGES = {
    "queued": 0,
    "metadata": 10,
    "early_checks": 20,
    "frame_sampling": 35,
    "fast_checks": 55,
    "ai_review": 75,
    "saving": 95,
    "completed": 100,
    "failed": 100,
}

_TTL_S = 30 * 60
_lock = threading.Lock()
_progress: Dict[int, Dict[str, Any]] = {}


def set_stage(upload_id: Optional[int], stage: str, detail: Optional[str] = None) -> None:
    if upload_id is None:
        return
    with _lock:
        _progress[upload_id] = {
            "upload_id": upload_id,
            "stage": stage,
            "percent": STAGES.get(stage, 50),
            "detail": detail,
            "updated_at": time.time(),
        }
        _sweep()


def get_stage(upload_id: int) -> Optional[Dict[str, Any]]:
    with _lock:
        entry = _progress.get(upload_id)
        return dict(entry) if entry else None


def _sweep() -> None:
    cutoff = time.time() - _TTL_S
    for key in [key for key, entry in _progress.items() if entry["updated_at"] < cutoff]:
        del _progress[key]
