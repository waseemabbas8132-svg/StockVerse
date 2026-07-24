# AI Image Review Service

Offline, open-source image quality & content review for the stock marketplace.
Communicates with the Laravel backend over HTTP (JSON in, JSON out).

## Stack

- **FastAPI** + Uvicorn (automatic OpenAPI docs at `/docs`)
- **OpenCV** — resolution, sharpness (Laplacian variance), brightness, contrast, noise
- **Pillow** — metadata / dimensions
- **ImageHash** — perceptual-hash duplicate detection
- **EasyOCR** — watermark / visible-text detection
- **Ultralytics YOLOv8** — object detection
- **CLIP (open-clip)** — optional scene tags

Every heavy model (EasyOCR, YOLO, CLIP) loads **lazily** and **degrades
gracefully** — the service starts and returns valid reports even before the
weights are downloaded; those specific checks report `available: false`.

## Setup (Python 3.12)

```bash
cd ai-review
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
```

First run downloads YOLOv8/EasyOCR/CLIP weights automatically (one-time, then
fully offline).

## Run

```bash
uvicorn main:app --host 127.0.0.1 --port 8001
```

- Health: `GET http://127.0.0.1:8001/health`
- Review: `POST http://127.0.0.1:8001/review`
- Docs:   `http://127.0.0.1:8001/docs`

### Request

```json
{
  "image_path": "C:/.../backend/public/uploads/172xxxx_ab12cd.jpg",
  "previous_hashes": ["f0e1d2c3...", "..."],
  "upload_id": 63
}
```

### Response (abridged)

```json
{
  "upload_id": 63,
  "status": "rejected",
  "overall_score": 72,
  "technical_score": 68,
  "phash": "c3d2e1f0...",
  "reasons": ["Low resolution (1920x1080).", "Image is blurry (sharpness 40/100)."],
  "suggestions": ["Upload at least 3000x2000 pixels.", "Use a tripod or better focus to increase sharpness."],
  "detected_objects": ["person", "dog"],
  "report": { "...full breakdown..." }
}
```

## Tuning

All thresholds (min resolution, file-size bounds, approval cutoff, scoring
weights) live in `config.py`. Adjust there without touching checker logic.
