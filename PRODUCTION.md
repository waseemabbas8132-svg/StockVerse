# Production Notes — Video Upload & AI Video Review

Deployment checklist for the video pipeline. Status reflects the current dev
machine (XAMPP on Windows); re-verify each item on the production host.

## 1. PHP upload limits — ✅ configured

Videos up to 500 MB require these `php.ini` settings (Laravel validation
cannot bypass PHP-level limits):

```ini
upload_max_filesize = 512M   ; ≥ 500M required
post_max_size      = 520M
memory_limit       = 1024M
max_execution_time = 600
max_input_time     = 600
```

Applied to `C:\xampp\php\php.ini` (backup: `php.ini.bak-video-upload`).
**Restart Apache / `php artisan serve` after changing** — the values are read
at process start.

## 2. Client-side vs. server-side validation

- **MP4 / MOV / WEBM**: the browser reads duration + resolution before upload
  (`frontend/src/utils/videoValidation.js`) and rejects instantly.
- **AVI / MKV**: browsers usually cannot decode these — metadata reads resolve
  to `null` and the file is **uploaded normally**, never rejected client-side.
- The backend is the source of truth: Laravel validates auth/MIME/size, then
  the AI service validates duration, resolution, codec, FPS, bitrate, audio
  stream, corruption, frame count and integrity via FFprobe + frame analysis.

## 3. FFmpeg / FFprobe — ✅ installed

The AI service (`ai-review/video_metadata.py`) resolves binaries in order:

1. `ffprobe` / `ffmpeg` on PATH ← **production requirement** (installed here
   via `winget install Gyan.FFmpeg`)
2. bundled `imageio-ffmpeg` binary (pip package, ffmpeg only) — fallback
3. OpenCV-only probe (no audio detection) — last resort

Verify on any host with `GET /health` on the AI service — the response
includes `video_backends.ffprobe` / `video_backends.ffmpeg` paths. All video
review metadata comes from FFprobe/FFmpeg, never from browser metadata.

## 4. Background processing

No video is ever processed inside the HTTP request (regardless of size):

```
Upload → store file → UploadObserver → ProcessUploadedVideoJob (queue)
      → FFprobe metadata → thumbnails (20/50/80%, sharpest = cover)
      → frame sampling (1 per 2 s) → AI frame review → temporal checks
      → score + decision → results saved → contributor notified (polling toast)
```

Production settings (`backend/.env`):

```ini
AI_REVIEW_DISPATCH=queue        # default "after_response" needs no worker (dev);
                                # "queue" is the production mode
AI_REVIEW_QUEUE_CONNECTION=database
AI_REVIEW_VIDEO_TIMEOUT=900     # seconds Laravel waits for the AI service
```

With `queue` mode, run a worker: `php artisan queue:work database`.
The video job (`ProcessUploadedVideoJob`) has `timeout = 960`, 2 tries; a
permanently failed review parks the upload as `pending_ai` (retryable from the
contributor preview modal or the admin panel), never stranded in "processing".

## Performance (engine 2.0 — staged pipeline)

Measured on this dev machine (4 CPU workers, no GPU), 120 s 4K H.264 clip,
warm models:

| Path                          | Time      |
|-------------------------------|-----------|
| Full review (worst case)      | ~24 s     |
| Cache hit (same bytes again)  | ~2 s      |
| Early rejection (gate fails)  | < 0.5 s   |

Stage order: metadata gates (no decode) → content-hash cache → smart frame
sampling (≤ 30 seek-decoded, deduped frames; adaptive 1 s/2 s/4 s interval by
duration) → parallel OpenCV metrics → heavy AI only if still viable (OCR on
3 spread frames, ONE batched YOLO call, NSFW/logo on the cover frame).

Tuning knobs (env, AI service):

```ini
AI_VIDEO_MAX_FRAMES=30        # sampling cap
AI_VIDEO_MIN_FRAMES=5         # floor after static-scene dedup
AI_VIDEO_MODEL_FRAMES=8       # YOLO batch size (frames)
AI_VIDEO_OCR_FRAMES=3         # OCR frames (slowest CPU model)
AI_VIDEO_WORKERS=4            # decode/metric parallelism
AI_VIDEO_EXECUTOR=thread      # or "process" for stage-2 metrics
AI_VIDEO_DEDUP_SIMILARITY=0.98
AI_VIDEO_STAGE2_REJECT=40     # skip heavy AI below this technical score
AI_VIDEO_CACHE=1              # content-hash review cache (AI_VIDEO_CACHE_DIR, AI_VIDEO_CACHE_MAX)
AI_DEVICE=auto                # auto|cuda|mps|dml|cpu — CUDA used automatically when present
AI_VIDEO_HW_DECODE=0          # opt-in NVDEC/QuickSync/AMF decode (enable only if the host supports it)
```

Live progress: `GET /review/video/progress/{upload_id}` on the AI service
reports the running stage (metadata → frame_sampling → fast_checks →
ai_review → completed).

## 5. Validation priority (implemented order)

1. Client-side (where the browser can decode) — instant feedback only
2. Laravel: auth, role, MIME/extension whitelist, size, rate limit (20/min)
3. FFprobe metadata gates: duration ≤ 120 s, ≥ 3840×2160, ≥ 30 FPS, no audio
4. AI frame analysis: quality metrics on every sampled frame; OCR/NSFW/logo/
   YOLO on an evenly spaced subset; temporal checks (black/frozen/corrupted
   frames, shake, consistency); duplicate phash
5. Auto decision: ≥ 90 approve · 70–89 manual review (admin panel) · < 70 reject

Backend verdicts always override client-side checks.
