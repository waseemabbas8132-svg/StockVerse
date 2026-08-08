"""FastAPI transport layer for the AI review service.

Thin by design: it validates the request, delegates to reviewer.review_image,
and returns the JSON report. All business logic lives in the checker modules.

Run:  uvicorn main:app --host 127.0.0.1 --port 8001
Docs: http://127.0.0.1:8001/docs  (automatic OpenAPI documentation)
"""
from __future__ import annotations

import os

# Must run before numpy/opencv/torch are imported anywhere (directly or via
# clip_engine/object_detector/ocr_detector below) — this process now loads
# THREE PyTorch models (YOLO, EasyOCR, CLIP) plus OpenCV's own BLAS-backed
# ops, and each library defaults to spawning one thread per CPU core for its
# own work. With safety (CLIP) no longer skippable in the fast profile (see
# reviewer.py), all four were oversubscribing this machine's cores
# simultaneously — measured as unrelated stages (quality_checker's plain
# OpenCV math, nowhere near CLIP) getting ~2x slower the moment CLIP loaded
# into the process. Capping every backend to a shared, bounded thread count
# removes the contention; the review still runs in well under 2s.
_THREADS = str(max(1, min(4, os.cpu_count() or 4)))
os.environ.setdefault("OMP_NUM_THREADS", _THREADS)
os.environ.setdefault("MKL_NUM_THREADS", _THREADS)
os.environ.setdefault("OPENBLAS_NUM_THREADS", _THREADS)
os.environ.setdefault("NUMEXPR_NUM_THREADS", _THREADS)
os.environ.setdefault("VECLIB_MAXIMUM_THREADS", _THREADS)

import logging
import shutil
import subprocess
import tempfile
import threading
import time
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, Field

import clip_engine
import config
import nsfw_checker
import object_detector
import ocr_detector
import response_formatter
import reviewer
import video_metadata
import video_progress
import video_reviewer

logging.basicConfig(level=logging.INFO)

app = FastAPI(
    title="AI Image Review Service",
    version="1.3.0",
    description="Offline, open-source image quality & content review for the stock marketplace.",
)

# Review reports carry sizeable JSON payloads (per-frame detections, OCR text,
# scoring breakdowns) — compress responses over 1KB transparently. Laravel's
# HTTP client and browsers both negotiate this automatically via
# Accept-Encoding; nothing changes for a caller that doesn't send it.
app.add_middleware(GZipMiddleware, minimum_size=1000)


@app.on_event("startup")
def log_media_backends() -> None:
    """Structured, un-missable log line for the video decode/probe backends
    this process resolved — the #1 support question ("why did video review
    fail") is answered by this one line instead of a guess."""
    import pyav_decoder
    import video_metadata

    diagnostics = video_metadata.startup_diagnostics()
    logging.info(
        "Video media backends — ffprobe=%s ffmpeg=%s pyav=%s ready=%s",
        diagnostics["ffprobe"] or "NOT FOUND", diagnostics["ffmpeg"] or "NOT FOUND",
        pyav_decoder.available(), diagnostics["ready"],
    )
    if not diagnostics["ready"]:
        logging.warning(
            "No FFmpeg/FFprobe backend found — video review will fail for every upload. "
            "Set AI_FFMPEG_PATH/AI_FFPROBE_PATH, install FFmpeg, or `pip install imageio-ffmpeg`."
        )


@app.on_event("startup")
def warm_models() -> None:
    """Load every model ONCE at startup (in a background thread so the port
    binds immediately). Requests arriving before warmup completes still work —
    they just pay the remaining load cost once; nothing ever reloads per request."""
    def _warm() -> None:
        started = time.time()
        ocr_ready = ocr_detector.warmup()
        yolo_ready = object_detector.warmup()
        # CLIP used to be skippable in "fast" profile (it was ONLY used by
        # the profile-gated safety/logo/scene/category checks). It's no
        # longer skippable: object_detector's scene-tag rescue and the
        # /suggest endpoint both need it regardless of profile now — always
        # warm it so the first real request doesn't pay the ~4s cold-load
        # cost instead of a background thread at boot.
        clip_ready = clip_engine.warmup()
        logging.info(
            "Model warmup done in %.1fs (profile=%s, ocr=%s, yolo=%s, clip=%s)",
            time.time() - started, config.PROFILE, ocr_ready, yolo_ready, clip_ready,
        )

    threading.Thread(target=_warm, daemon=True, name="model-warmup").start()


class ReviewRequest(BaseModel):
    image_path: str = Field(..., description="Absolute path to the image on the shared filesystem.")
    previous_hashes: List[str] = Field(default_factory=list, description="Contributor's prior phashes for duplicate detection.")
    upload_id: Optional[int] = Field(default=None, description="Laravel upload id (echoed back for correlation).")
    metadata: Optional[Dict[str, Any]] = Field(default=None, description="Contributor-submitted metadata (title, description, keywords, category) for validation.")


class SuggestRequest(BaseModel):
    image_path: str = Field(..., description="Absolute path to the image on the shared filesystem.")
    upload_id: Optional[int] = Field(default=None, description="Laravel upload id (echoed back for correlation).")


class SuggestResponse(BaseModel):
    upload_id: Optional[int] = None
    title: str
    description: str
    keywords: List[str]
    detected_objects: List[str]
    scene_tags: List[str]
    category: Dict[str, Any]
    processing_seconds: float


class ReviewResponse(BaseModel):
    upload_id: Optional[int] = None
    status: str
    overall_score: int
    technical_score: int
    phash: str
    reasons: List[str]
    suggestions: List[str]
    detected_objects: List[str]
    report: Dict[str, Any]


class SafetyCheckRequest(BaseModel):
    image_path: str = Field(..., description="Absolute path to the image on the shared filesystem.")
    upload_id: Optional[int] = Field(default=None, description="Laravel upload id (echoed back for correlation).")


class VideoSafetyCheckRequest(BaseModel):
    video_path: str = Field(..., description="Absolute path to the video on the shared filesystem.")
    upload_id: Optional[int] = Field(default=None, description="Laravel upload id (echoed back for correlation).")


class SafetyCheckResponse(BaseModel):
    upload_id: Optional[int] = None
    flagged: bool
    flagged_categories: List[str]
    available: bool


def _extract_single_frame(video_path: str, timeout_s: int = 8) -> Optional[str]:
    """Grab ONE representative frame near the start of the video via a
    direct ffmpeg call — deliberately NOT video_frames.py's full sampling
    pipeline (parallel segments, scene detection, dedup — built for
    thorough multi-frame review, not a sub-2s upload-time check). Returns
    the temp JPEG path, or None on any failure (ffmpeg missing, corrupt
    file, timeout) — the caller then reports the check as merely
    "unavailable", never blocking a legitimate upload over an extraction
    hiccup.
    """
    ffmpeg = video_metadata.find_ffmpeg()
    if not ffmpeg:
        return None

    fd, out_path = tempfile.mkstemp(suffix=".jpg", prefix="safety_frame_")
    os.close(fd)

    def _try_extract(offset_s: str) -> bool:
        try:
            result = subprocess.run(
                [ffmpeg, "-y", "-ss", offset_s, "-i", video_path, "-frames:v", "1", "-q:v", "3", out_path],
                capture_output=True, timeout=timeout_s,
            )
        except Exception:  # noqa: BLE001
            return False
        return result.returncode == 0 and os.path.isfile(out_path) and os.path.getsize(out_path) > 0

    # 1s in avoids a black/blank intro frame on most footage; very short
    # clips (<1s) fail there, so retry at the very first frame.
    if _try_extract("1") or _try_extract("0"):
        return out_path

    if os.path.isfile(out_path):
        os.unlink(out_path)
    return None


class EmbedRequest(BaseModel):
    image_path: str = Field(..., description="Absolute path to the image on the shared filesystem.")


class EmbedResponse(BaseModel):
    available: bool
    embedding: Optional[List[float]] = None


class VideoReviewRequest(BaseModel):
    video_path: str = Field(..., description="Absolute path to the video on the shared filesystem.")
    previous_hashes: List[str] = Field(default_factory=list, description="Contributor's prior phashes for duplicate detection.")
    upload_id: Optional[int] = Field(default=None, description="Laravel upload id (echoed back for correlation).")
    metadata: Optional[Dict[str, Any]] = Field(default=None, description="Contributor-submitted metadata (title, description, keywords, category) for validation.")
    thumbnail_dir: Optional[str] = Field(default=None, description="Directory where generated thumbnails/previews should be written (shared filesystem).")
    thumbnail_base: Optional[str] = Field(default=None, description="Base filename (without extension) for the generated thumbnails.")


class VideoReviewResponse(BaseModel):
    upload_id: Optional[int] = None
    status: str
    overall_score: int
    technical_score: int
    phash: Optional[str] = None  # empty for early rejections of undecodable files
    reasons: List[str]
    suggestions: List[str]
    detected_objects: List[str]
    report: Dict[str, Any]


@app.get("/health")
def health() -> Dict[str, Any]:
    """Liveness + media-backend visibility: ops can verify at a glance that
    FFmpeg/FFprobe/PyAV are resolvable — the video pipeline depends on them,
    and discovery is resolved ONCE per process (see
    video_metadata.refresh_binary_cache() below if a binary was installed
    after this process started)."""
    import pyav_decoder
    import video_metadata

    return {
        "status": "ok",
        "service": "ai-review",
        "version": "2.0.0",
        "video_backends": {
            **video_metadata.startup_diagnostics(),
            "pyav_decode_fallback": pyav_decoder.available(),
        },
    }


@app.post("/admin/refresh-media-backends")
def refresh_media_backends() -> Dict[str, Any]:
    """Re-run FFmpeg/FFprobe discovery without restarting the service —
    useful right after installing FFmpeg on a machine where this process was
    already running (PATH changes never reach an already-running process)."""
    import pyav_decoder
    import video_metadata

    video_metadata.refresh_binary_cache()
    return {
        "video_backends": {
            **video_metadata.startup_diagnostics(),
            "pyav_decode_fallback": pyav_decoder.available(),
        },
    }
@app.get("/test123")
def test123():
    return {
        "message": "THIS IS THE CORRECT MAIN.PY",
        "cwd": __file__,
    }

@app.post("/review", response_model=ReviewResponse)
def review(request: ReviewRequest) -> ReviewResponse:
    try:
        result = reviewer.review_image(request.image_path, request.previous_hashes, request.metadata)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001 - surface a clean 500 to Laravel
        logging.exception("Review failed for %s", request.image_path)
        raise HTTPException(status_code=500, detail=f"Review failed: {exc}") from exc

    return ReviewResponse(
        upload_id=request.upload_id,
        status=result["status"],
        overall_score=result["overall_score"],
        technical_score=result["technical_score"],
        phash=result["phash"],
        reasons=result["reasons"],
        suggestions=result["suggestions"],
        detected_objects=result["detected_objects"],
        report=result,
    )


@app.post("/safety-check", response_model=SafetyCheckResponse)
def safety_check(request: SafetyCheckRequest) -> SafetyCheckResponse:
    """Standalone, minimal-latency safety screen — just the CLIP nsfw check
    (~0.4s), not the full /review pipeline (quality/OCR/objects/etc, several
    seconds). Exists so Laravel can screen a file synchronously at UPLOAD
    time, before it's even saved as a normal draft — see
    AuthController::uploadAsset(). The full /review's "safety" stage still
    runs again at Submit as a second gate; this is deliberately cheap enough
    to sit in the upload request's critical path without a noticeable delay.
    """
    if not os.path.isfile(request.image_path):
        raise HTTPException(status_code=404, detail=f"File not found: {request.image_path}")
    try:
        result = nsfw_checker.check_nsfw(request.image_path)
    except Exception as exc:  # noqa: BLE001 - surface a clean 500 to Laravel
        logging.exception("Safety check failed for %s", request.image_path)
        raise HTTPException(status_code=500, detail=f"Safety check failed: {exc}") from exc

    return SafetyCheckResponse(
        upload_id=request.upload_id,
        flagged=bool(result.get("flagged", False)),
        flagged_categories=result.get("flagged_categories", []),
        available=bool(result.get("available", False)),
    )


@app.post("/safety-check-video", response_model=SafetyCheckResponse)
def safety_check_video(request: VideoSafetyCheckRequest) -> SafetyCheckResponse:
    """Upload-time safety screen for video — extracts ONE frame near the
    start (see _extract_single_frame) and runs the same CLIP nsfw check
    images use, instead of the full multi-frame /review/video pipeline.
    Fast enough to sit in the upload request's critical path. The full
    /review/video still re-checks safety on the proper cover frame at
    Submit as a second, mandatory gate (ReviewReportService::store()).
    """
    if not os.path.isfile(request.video_path):
        raise HTTPException(status_code=404, detail=f"File not found: {request.video_path}")

    frame_path = _extract_single_frame(request.video_path)
    if frame_path is None:
        return SafetyCheckResponse(upload_id=request.upload_id, flagged=False, flagged_categories=[], available=False)

    try:
        result = nsfw_checker.check_nsfw(frame_path)
    except Exception as exc:  # noqa: BLE001 - surface a clean 500 to Laravel
        logging.exception("Video safety check failed for %s", request.video_path)
        raise HTTPException(status_code=500, detail=f"Safety check failed: {exc}") from exc
    finally:
        try:
            os.unlink(frame_path)
        except OSError:
            pass

    return SafetyCheckResponse(
        upload_id=request.upload_id,
        flagged=bool(result.get("flagged", False)),
        flagged_categories=result.get("flagged_categories", []),
        available=bool(result.get("available", False)),
    )


@app.post("/suggest", response_model=SuggestResponse)
def suggest(request: SuggestRequest) -> SuggestResponse:
    """Fast, non-judgmental metadata suggestions (title/description/keywords)
    for drafts that haven't been reviewed yet — AI review only runs on
    Submit now, so this is the ONLY source of AI-suggested keywords before
    that. No OCR, no quality scoring, no approve/reject decision; see
    reviewer.suggest_metadata's docstring for why that makes it fast."""
    if not os.path.isfile(request.image_path):
        raise HTTPException(status_code=404, detail=f"File not found: {request.image_path}")
    try:
        result = reviewer.suggest_metadata(request.image_path)
    except Exception as exc:  # noqa: BLE001 - surface a clean 500 to Laravel
        logging.exception("Suggest failed for %s", request.image_path)
        raise HTTPException(status_code=500, detail=f"Suggest failed: {exc}") from exc

    return SuggestResponse(
        upload_id=request.upload_id,
        title=result["title"],
        description=result["description"],
        keywords=result["keywords"],
        detected_objects=result["detected_objects"],
        scene_tags=result["scene_tags"],
        category=result["category"],
        processing_seconds=result["processing_seconds"],
    )


@app.post("/embed", response_model=EmbedResponse)
def embed(request: EmbedRequest) -> EmbedResponse:
    """Semantic image embedding for the "Similar Images" feature — separate
    from /review so it works regardless of AI_PROFILE (the "fast" review
    profile intentionally skips CLIP for review latency; this endpoint still
    loads it lazily on first call, then reuses the shared warm model)."""
    if not os.path.isfile(request.image_path):
        raise HTTPException(status_code=404, detail=f"File not found: {request.image_path}")
    try:
        vector = clip_engine.embedding(request.image_path)
    except Exception as exc:  # noqa: BLE001 - surface a clean 500 to Laravel
        logging.exception("Embedding failed for %s", request.image_path)
        raise HTTPException(status_code=500, detail=f"Embedding failed: {exc}") from exc
    finally:
        clip_engine.clear_image_cache()

    return EmbedResponse(available=vector is not None, embedding=vector)


@app.post("/review/video", response_model=VideoReviewResponse)
def review_video(request: VideoReviewRequest) -> VideoReviewResponse:
    """Full video review: metadata gates, frame sampling, per-frame image AI,
    temporal quality checks, thumbnails and the approve/manual/reject decision.

    Same path-based contract as POST /review — Laravel queues a job that calls
    this endpoint and persists the returned report.
    """
    try:
        result = video_reviewer.review_video(
            request.video_path,
            request.previous_hashes,
            request.metadata,
            request.thumbnail_dir,
            request.thumbnail_base,
            request.upload_id,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:  # corrupted / undecodable stream
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001 - surface a clean 500 to Laravel
        logging.exception("Video review failed for %s", request.video_path)
        raise HTTPException(status_code=500, detail=f"Video review failed: {exc}") from exc

    return VideoReviewResponse(
        upload_id=request.upload_id,
        status=result["status"],
        overall_score=result["overall_score"],
        technical_score=result["technical_score"],
        phash=result["phash"],
        reasons=result["reasons"],
        suggestions=result["suggestions"],
        detected_objects=result["detected_objects"],
        report=result,
    )


@app.get("/review/video/progress/{upload_id}")
def review_video_progress(upload_id: int) -> Dict[str, Any]:
    """Live pipeline stage for a running video review (progressive UX):
    queued → metadata → early_checks → frame_sampling → fast_checks →
    ai_review → saving → completed | failed. 404 when unknown/expired."""
    entry = video_progress.get_stage(upload_id)
    if entry is None:
        raise HTTPException(status_code=404, detail="No progress recorded for this upload.")
    return entry


@app.post("/review/video/upload", response_model=VideoReviewResponse)
async def review_video_upload(video: UploadFile = File(...)) -> VideoReviewResponse:
    """Direct multipart video review: upload a clip via /docs ("Choose File"),
    get the full review JSON back.

    The path-based POST /review/video above stays unchanged — it is the
    contract the Laravel backend depends on (Laravel passes a shared-filesystem
    path so a 500 MB file is never copied over HTTP twice). This endpoint
    exists for manual testing and direct integrations. Thumbnails are written
    to a temporary directory and deleted after the response is built — the
    paths in the report are informational only on this endpoint.
    """
    suffix = os.path.splitext(video.filename or "")[1] or ".mp4"
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    thumb_dir = tempfile.mkdtemp(prefix="video_upload_thumbs_")
    try:
        shutil.copyfileobj(video.file, tmp)
        tmp.flush()
        os.fsync(tmp.fileno())
        tmp.close()

        received = os.path.getsize(tmp.name)
        logging.info("video upload received: %s -> %s (%s bytes)", video.filename, tmp.name, received)
        if received < 1024:
            raise HTTPException(
                status_code=422,
                detail=f"Upload arrived empty/truncated ({received} bytes) — the file did not transfer correctly.",
            )

        result = video_reviewer.review_video(tmp.name, thumbnail_dir=thumb_dir)
        return VideoReviewResponse(
            upload_id=None,
            status=result["status"],
            overall_score=result["overall_score"],
            technical_score=result["technical_score"],
            phash=result["phash"],
            reasons=result["reasons"],
            suggestions=result["suggestions"],
            detected_objects=result["detected_objects"],
            report=result,
        )
    except HTTPException:
        raise
    except ValueError as exc:  # corrupted / undecodable stream
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        logging.exception("Video upload review failed for %s", video.filename)
        raise HTTPException(status_code=500, detail=f"Video review failed: {exc}") from exc
    finally:
        if not tmp.closed:
            tmp.close()
        for cleanup in (lambda: os.unlink(tmp.name), lambda: shutil.rmtree(thumb_dir, ignore_errors=True)):
            try:
                cleanup()
            except OSError:
                pass


@app.post("/review/upload")
async def review_upload(image: UploadFile = File(...)) -> Dict[str, Any]:
    """Direct multipart review: upload an image, get the marketplace JSON.

    The path-based POST /review above stays unchanged — it is the contract the
    Laravel backend depends on. This endpoint serves direct/manual integration
    and testing (e.g. via the /docs UI).
    """
    suffix = os.path.splitext(image.filename or "")[1] or ".jpg"
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    try:
        shutil.copyfileobj(image.file, tmp)
        tmp.close()
        result = reviewer.review_image(tmp.name)
        return response_formatter.marketplace_json(result)
    except Exception as exc:  # noqa: BLE001
        logging.exception("Upload review failed for %s", image.filename)
        raise HTTPException(status_code=500, detail=f"Review failed: {exc}") from exc
    finally:
        if not tmp.closed:
            tmp.close()
        try:
            os.unlink(tmp.name)
        except OSError:
            pass
