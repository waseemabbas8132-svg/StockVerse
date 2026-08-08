"""Central thresholds and weights for the review pipeline.

Everything the decision engine depends on lives here so tuning the reviewer
never requires touching the checker logic (Open/Closed principle).
"""
from __future__ import annotations

import os

# --- Performance profile ---
# "fast": essential checks only (resolution/quality, blur, duplicate, OCR,
#         objects, metadata validation). Skips ALL CLIP work (safety, logo
#         zero-shot, scene, category, scene-tags) — logo still screens via OCR
#         brand text. Target: 2-5s per image on warm CPU models.
# "full": everything, including CLIP safety/scene/category (one shared image
#         embedding makes the extra checks cheap, ~1-2s more).
PROFILE = os.getenv("AI_PROFILE", "fast").strip().lower()
FAST_MODE = PROFILE != "full"

# OCR runs on a downscaled copy (longest side, px) — watermarks stay readable
# while inference cost drops ~10x on 6-megapixel uploads. EasyOCR's CRAFT
# detector was the dominant cost in the whole review (measured ~2.7s of a
# ~3.7s total at 960px on warm CPU models) — 384px keeps large/bold watermark
# stamps (the actual anti-theft target) comfortably detectable while cutting
# OCR to ~0.5s, landing total review time reliably under 2s. Small incidental
# background text (signage, book covers) may go undetected at this size, but
# that was never what OCR_TEXT_AREA_REJECT_RATIO/WATERMARK_KEYWORDS were
# built to catch — deliberately large theft-deterrent stamps are.
OCR_MAX_SIDE = int(os.getenv("AI_OCR_MAX_SIDE", "384"))

# --- Hard gates (an image failing any of these is rejected regardless of score) ---
# 2400x1600 (~4MP) matches real stock-marketplace minimums (Shutterstock's own
# floor is 4MP) — the previous 3000x2000 (6MP) was stricter than the industry
# standard and rejected legitimate, publishable photography on resolution
# alone, before quality was ever scored.
MIN_WIDTH = 2400
MIN_HEIGHT = 1600
MIN_FILE_SIZE_MB = 0.25   # images: 250 KB
MAX_FILE_SIZE_MB = 20.0   # images: 20 MB
VIDEO_MIN_FILE_SIZE_MB = 2.0     # videos: 2 MB (enforced at upload; pipeline is image-only for now)
VIDEO_MAX_FILE_SIZE_MB = 500.0   # videos: 500 MB
DUPLICATE_HAMMING_THRESHOLD = 5  # phash distance below/equal => duplicate

# --- Decision bands ---
# Lenient-by-design: hard_failures (duplicate/watermark/NSFW/logo/no-subject —
# see decide_status() below) already catch anything actually disqualifying,
# so the score bands only need to filter out genuinely poor technical quality,
# not merely-average photos. A normal, passable photo should clear
# APPROVE_THRESHOLD on its own; manual_review is a narrow safety net for
# real borderline cases, and only a clearly bad photo scores low enough to
# auto-reject outright.
APPROVE_THRESHOLD = 55        # overall_score >= 55 => approved
MANUAL_REVIEW_THRESHOLD = 30  # 30-54 => manual_review, < 30 => rejected

# --- Sharpness (Laplacian variance) ---
SHARPNESS_FLOOR = 50.0    # <= this => 0
SHARPNESS_CEIL = 300.0    # >= this => 100

# --- Brightness (mean of grayscale 0-255) ---
BRIGHTNESS_OK_LOW = 90
BRIGHTNESS_OK_HIGH = 185
BRIGHTNESS_HARD_LOW = 20
BRIGHTNESS_HARD_HIGH = 245

# --- Contrast (std dev of grayscale) ---
CONTRAST_FLOOR = 20.0
CONTRAST_CEIL = 70.0

# --- Noise (estimated sigma; lower is better) ---
NOISE_BEST = 2.0     # <= this => 100
NOISE_WORST = 25.0   # >= this => 0

# --- OCR (visible text / watermark) ---
WATERMARK_KEYWORDS = [
    "copyright", "©", "(c)", "all rights reserved", "watermark",
    "shutterstock", "getty", "istock", "adobe stock", "dreamstime",
    "sample", "preview", "do not copy", "www.", ".com",
]
OCR_TEXT_AREA_REJECT_RATIO = 0.08  # visible text covering >8% of frame is a problem

# --- Safety / logo screening (CLIP zero-shot probabilities, 0-1) ---
# Lowered from 0.70 — the marketplace wants to catch suggestive/intimate
# content (not just blatant explicit nudity) at the cost of being more
# trigger-happy; SAFE_PROMPTS' explicit "fully clothed couple"/wedding/
# lifestyle counterbalance (nsfw_checker.py) is what keeps ordinary
# affectionate photography from tripping this at a lower bar. Revisit based
# on real flagged/appealed cases once live — this wasn't tuned against a
# labeled dataset, just picked as a reasonable stricter default.
NSFW_THRESHOLD = 0.55
LOGO_THRESHOLD = 0.75

# --- Exposure (fraction of pixels clipped at histogram extremes) ---
EXPOSURE_CLIP_OK = 0.02      # <=2% clipped pixels => perfect
EXPOSURE_CLIP_BAD = 0.20     # >=20% clipped => 0

# --- Color balance (gray-world channel deviation, 0-255 scale) ---
COLOR_DEV_OK = 10.0
COLOR_DEV_BAD = 60.0

# --- Category taxonomy (Main > Sub), used by CLIP zero-shot classification ---
CATEGORY_TAXONOMY = {
    "Nature": ["Landscape", "Forest", "Mountains", "Water", "Sky"],
    "Animals": ["Wildlife", "Pets", "Birds", "Marine Life"],
    "People": ["Portrait", "Lifestyle", "Family", "Crowd"],
    "Business": ["Office", "Meeting", "Finance", "Startup"],
    "Food": ["Healthy Food", "Fast Food", "Drinks", "Desserts"],
    "Technology": ["Computer", "Mobile", "AI & Robotics", "Gadgets"],
    "Travel": ["City", "Beach", "Landmarks", "Adventure"],
    "Architecture": ["Buildings", "Interior", "Urban"],
    "Transportation": ["Cars", "Aviation", "Boats", "Trains"],
    "Backgrounds": ["Abstract", "Textures", "Patterns"],
}

# --- SEO keyword pools per main category (pad generated keywords to 15-25) ---
CATEGORY_KEYWORDS = {
    "Nature": ["nature", "outdoor", "scenic", "environment", "natural beauty", "wilderness", "eco", "green"],
    "Animals": ["animal", "wildlife", "fauna", "cute", "mammal", "species", "habitat"],
    "People": ["people", "person", "lifestyle", "human", "expression", "real people"],
    "Business": ["business", "professional", "corporate", "work", "success", "teamwork"],
    "Food": ["food", "delicious", "fresh", "cuisine", "meal", "tasty", "gourmet"],
    "Technology": ["technology", "digital", "innovation", "modern", "electronic", "futuristic"],
    "Travel": ["travel", "tourism", "destination", "vacation", "journey", "explore"],
    "Architecture": ["architecture", "building", "design", "structure", "urban"],
    "Transportation": ["transport", "vehicle", "journey", "speed", "commute"],
    "Backgrounds": ["background", "texture", "pattern", "design", "wallpaper", "copy space"],
}
GENERIC_KEYWORDS = [
    "photography", "stock photo", "high quality", "professional", "closeup",
    "beautiful", "modern", "creative", "detail", "vibrant", "color",
]
KEYWORDS_MIN = 15
KEYWORDS_MAX = 25

# --- Scoring weights ---
# Kept for the "Technical" score shown on the dashboard (a holistic technical
# quality reading contributors can act on) — it no longer drives the
# approve/reject decision on its own, see CONTENT_WEIGHTS below.
TECHNICAL_WEIGHTS = {
    "resolution": 0.22,
    "sharpness": 0.22,
    "file_size": 0.08,
    "brightness": 0.12,
    "contrast": 0.12,
    "noise": 0.08,
    "exposure": 0.08,
    "color_balance": 0.04,
    "composition": 0.04,
}

# --- Content-first decision weights (v2 — "professional stock reviewer") ---
# Priority order, matching how a human reviewer actually works:
#   1. Is there a clear, recognizable subject?      -> object_detection
#   2. Is the subject itself visually clear/legible? -> subject_clarity
#   3. Is this commercially sellable?                -> commercial_usefulness
#   4. Does the AI understand the scene/setting?     -> scene_understanding
#   5. Framing and resolution floor                  -> composition, resolution
# Raw sharpness/contrast/noise/brightness/exposure/color are DELIBERATELY
# ABSENT from this table — they no longer move the score at all. They stay
# fully advisory: surfaced as warnings (report_generator.py) so a
# contributor knows what to improve next time, never as a rejection
# criterion. subject_clarity (VisualClarityEngine) is what replaces
# sharpness as the thing that actually measures "is this clear."
CONTENT_WEIGHTS = {
    "object_detection": 0.35,       # is a clear, recognizable subject present?
    "subject_clarity": 0.25,        # VisualClarityEngine — replaces sharpness as the clarity signal
    "commercial_usefulness": 0.20,  # category confidence + clean + tagged
    "scene_understanding": 0.10,    # does the AI understand what/where this is?
    "composition": 0.05,            # subject placement / framing
    "resolution": 0.05,             # meets/exceeds the marketplace floor
}

# Sub-weights for VisualClarityEngine's blended score (visual_clarity_engine.py) —
# object-detection confidence is the strongest single signal; edge/contrast/
# detail are independent secondary reads so no one noisy metric can sink it.
VISUAL_CLARITY_WEIGHTS = {
    "detection_confidence": 0.40,
    "edge_definition": 0.25,
    "local_contrast": 0.20,
    "detail_density": 0.15,
}

# subject_clarity = blend of the object-detection score (is there clearly a
# subject) and the visual_clarity score (is that subject legible) — the two
# read close-but-distinct, matching a human reviewer's "yes obviously a dog,
# and yes I can make out its features" two-part judgement.
SUBJECT_CLARITY_WEIGHTS = {
    "object_detection": 0.5,
    "visual_clarity": 0.5,
}

# Sub-weights that roll up into "commercial_usefulness" — how ready/useful
# this image is for licensing: does the AI recognize a sellable category,
# is the contributor's metadata filled in, is the frame free of watermark
# / heavy overlaid text (OCR score doubles as a cleanliness signal here).
COMMERCIAL_WEIGHTS = {
    "category_confidence": 0.45,
    "metadata": 0.30,
    "cleanliness": 0.25,
}

# commercial_usefulness_score (0-100) -> the Low/Medium/High/Very High label
# a human reviewer would actually write down.
COMMERCIAL_VALUE_BANDS = (
    (85, "Very High"),
    (65, "High"),
    (40, "Medium"),
    (0, "Low"),
)

# object_detection score at/below this means "nothing recognizable" — a
# genuine hard-reject alongside resolution/duplicate/watermark/nsfw/logo.
# Deliberately low: a clean photo with no COCO-class object (nature,
# abstract, backgrounds, textures) is rescued by CLIP scene recognition
# and won't hit this floor — only a blank, corrupt or truly unrecognizable
# frame (no object AND no coherent scene) does.
OBJECT_HARD_REJECT_SCORE = 25

# Subject-occupies-too-little-of-the-frame hard gate: only applies when
# quality_checker found a genuine isolated subject (mask not None, i.e. NOT
# a full-frame landscape/texture/background shot with no discrete subject
# at all) AND that subject covers less than this fraction of the frame —
# e.g. a tiny, hard-to-make-out product lost in a huge empty studio sweep.
SUBJECT_MIN_COVERAGE = 0.015

# --- Object detection ---
YOLO_MODEL = "yolov8n.pt"       # nano weights, auto-downloaded on first run
YOLO_CONFIDENCE = 0.35

# =============================================================================
# Video review (POST /review/video) — same decision philosophy as images:
# hard gates force a reject, soft scores aggregate into overall_score.
# =============================================================================

# --- Hard gates ---
VIDEO_MAX_DURATION_S = 120.0          # > 2 minutes => reject
VIDEO_MIN_WIDTH = 3840                # below 4K => reject
VIDEO_MIN_HEIGHT = 2160
VIDEO_REJECT_AUDIO = True             # any audio stream => reject (silent footage only)

# --- FPS ---
VIDEO_MIN_FPS = 30.0                  # below => hard reject
VIDEO_PREFERRED_FPS = 60.0            # at/above => full fps score

# --- Aspect / orientation (soft preferences, not gates) ---
VIDEO_PREFERRED_ASPECT = 16 / 9
VIDEO_ASPECT_TOLERANCE = 0.05         # relative deviation still counted as 16:9

# --- FFmpeg-pipe frame extraction (primary decode path) ---
# ONE sequential whole-file decode pass (no per-frame seeking, no multi-
# process segment splitting — see video_pipe_decoder.py's module docstring
# for why segmenting was tried and reverted). Frames arrive as raw bytes on
# stdout and become numpy arrays directly in memory, no intermediate JPEGs.
VIDEO_PIPE_DECODE_ENABLED = os.getenv("AI_VIDEO_PIPE_DECODE", "1").strip() not in {"0", "false", "no"}
VIDEO_PIPE_SEGMENT_TIMEOUT_S = int(os.getenv("AI_VIDEO_PIPE_TIMEOUT", "90"))

# Scene-change detection biases WHICH frames are sampled: timestamps near a
# detected cut are preferred over the pure uniform grid, same total frame
# budget, spent where the footage actually changes. `-skip_frame nokey`
# keeps the probe cheap regardless of video length; the short timeout below
# is the hard backstop — a miss here just means "no bias", never a failure.
VIDEO_SCENE_DETECTION_ENABLED = os.getenv("AI_VIDEO_SCENE_DETECTION", "1").strip() not in {"0", "false", "no"}
VIDEO_SCENE_THRESHOLD = float(os.getenv("AI_VIDEO_SCENE_THRESHOLD", "0.3"))  # ffmpeg scene score 0-1
VIDEO_SCENE_DETECT_MAX_SIDE = 320       # low-res probe — only cut timing matters
VIDEO_SCENE_DETECT_TIMEOUT_S = int(os.getenv("AI_VIDEO_SCENE_TIMEOUT", "5"))

# --- Smart frame sampling (adaptive density, hard cap) ---
# (max_duration_s, interval_s): short clips are sampled densely, long clips
# sparsely — quality stays flat while decode work drops sharply.
VIDEO_SAMPLING_BANDS = (
    (30.0, 1.0),           # <= 30s   -> 1 frame per second
    (60.0, 2.0),           # 30-60s   -> 1 frame per 2 seconds
    (float("inf"), 4.0),   # 60-120s+ -> 1 frame per 4 seconds
)
VIDEO_MAX_SAMPLED_FRAMES = int(os.getenv("AI_VIDEO_MAX_FRAMES", "20"))
VIDEO_FRAME_INTERVAL_S = 2.0          # legacy default (used if duration unknown)

# Consecutive frames more similar than this are skipped (static scenes) —
# the saved budget effectively boosts density on videos WITH scene changes.
VIDEO_FRAME_DEDUP_SIMILARITY = float(os.getenv("AI_VIDEO_DEDUP_SIMILARITY", "0.98"))
# ...but never analyze fewer than this many frames (an almost-static clip must
# still give the temporal checks and the model subset something to work with).
VIDEO_MIN_ANALYZED_FRAMES = int(os.getenv("AI_VIDEO_MIN_FRAMES", "5"))

# Model-backed checks (OCR / NSFW / logo / YOLO) are far slower than the
# OpenCV metrics, so they run on an evenly spaced subset of the sampled frames.
VIDEO_MODEL_CHECK_FRAMES = int(os.getenv("AI_VIDEO_MODEL_FRAMES", "5"))
# OCR is by far the slowest model on CPU (~3-6s/frame) while watermarks are
# PERSISTENT overlays — a few spread-out frames catch them just as reliably.
# Trimmed from 3 to keep video review time down; a persistent watermark still
# shows up in 2 spread-out frames just as reliably as 3.
VIDEO_OCR_FRAMES = int(os.getenv("AI_VIDEO_OCR_FRAMES", "2"))

# Hardware-accelerated decode (NVDEC / Quick Sync / AMF via OpenCV+FFmpeg).
# Opt-in: on hosts without working GPU decode the FFmpeg fallback path logs a
# failure per picture and can be SLOWER than plain CPU decode.
VIDEO_HW_DECODE = os.getenv("AI_VIDEO_HW_DECODE", "0").strip() in {"1", "true", "yes"}

# --- Parallelism ---
# Worker count for frame decoding and per-frame metrics. cv2/numpy/torch all
# release the GIL during native work, so threads deliver real parallelism
# without pickling 4K frames across processes; set AI_VIDEO_EXECUTOR=process
# to force a ProcessPoolExecutor for the (pure-OpenCV) stage-2 metrics instead.
VIDEO_WORKERS = int(os.getenv("AI_VIDEO_WORKERS", str(min(4, os.cpu_count() or 2))))
VIDEO_EXECUTOR = os.getenv("AI_VIDEO_EXECUTOR", "thread").strip().lower()

# --- Staged pipeline ---
# Stage 2 (cheap OpenCV metrics) can already prove a clip hopeless — below
# this technical score the heavy stage-3 models are skipped entirely.
VIDEO_STAGE2_REJECT_SCORE = int(os.getenv("AI_VIDEO_STAGE2_REJECT", "40"))

# Codec whitelist for the early-rejection gate (None/unknown codec is allowed
# through — the OpenCV-only probe can't name codecs).
VIDEO_ALLOWED_CODECS = {
    "h264", "avc1", "hevc", "h265", "hvc1", "vp8", "vp9", "av1",
    "mpeg4", "mpeg2video", "prores", "dnxhd", "mjpeg",
}

# --- Review result cache (skip AI for byte-identical re-uploads) ---
VIDEO_REVIEW_CACHE_ENABLED = os.getenv("AI_VIDEO_CACHE", "1").strip() not in {"0", "false", "no"}
VIDEO_REVIEW_CACHE_DIR = os.getenv(
    "AI_VIDEO_CACHE_DIR",
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "cache", "video_reviews"),
)
VIDEO_REVIEW_CACHE_MAX = int(os.getenv("AI_VIDEO_CACHE_MAX", "500"))  # entries


_DEVICE = None


def get_device() -> str:
    """Inference device: AI_DEVICE override, else auto-detect CUDA → Apple MPS
    → DirectML → CPU. Lazy + cached so importing config stays lightweight."""
    global _DEVICE
    if _DEVICE is not None:
        return _DEVICE

    override = os.getenv("AI_DEVICE", "auto").strip().lower()
    if override and override != "auto":
        _DEVICE = override
        return _DEVICE

    device = "cpu"
    try:
        import torch

        if torch.cuda.is_available():
            device = "cuda"
        elif getattr(torch.backends, "mps", None) is not None and torch.backends.mps.is_available():
            device = "mps"
    except Exception:  # noqa: BLE001 - torch missing/broken -> CPU
        pass

    if device == "cpu":
        try:
            import torch_directml  # noqa: F401  (Windows DirectML build)

            device = "dml"
        except Exception:  # noqa: BLE001
            pass

    _DEVICE = device
    return _DEVICE

# --- Temporal quality thresholds ---
VIDEO_BLACK_FRAME_LUMA = 16.0         # mean luma below => black frame
VIDEO_BLACK_FRAME_MAX_RATIO = 0.10    # >10% dark/black frames => "too many dark frames"
VIDEO_FROZEN_FRAME_DIFF = 0.5         # mean abs diff below => frozen (stuck) frame
VIDEO_FROZEN_FRAME_MAX_RATIO = 0.20
VIDEO_SHAKE_GOOD = 2.0                # mean global motion jitter (px) => 100
VIDEO_SHAKE_BAD = 15.0                # => 0 (severe camera shake)
VIDEO_BRIGHTNESS_STD_OK = 12.0        # luma std-dev across frames considered consistent
VIDEO_BRIGHTNESS_STD_BAD = 50.0
VIDEO_COLOR_STD_OK = 8.0              # per-channel mean std-dev across frames
VIDEO_COLOR_STD_BAD = 35.0

# --- Compression (bits per pixel per frame; H.264/H.265 4K guidance) ---
VIDEO_BPP_GOOD = 0.08                 # >= => excellent compression quality
VIDEO_BPP_BAD = 0.02                  # <= => heavily over-compressed

# --- Decision bands ---
VIDEO_APPROVE_THRESHOLD = 90          # >= 90 auto-approve
VIDEO_MANUAL_REVIEW_THRESHOLD = 70    # 70-89 manual review, < 70 auto-reject

# --- Video scoring weights ---
VIDEO_TECHNICAL_WEIGHTS = {
    "resolution": 0.18,
    "fps": 0.10,
    "sharpness": 0.14,
    "brightness": 0.06,
    "contrast": 0.06,
    "noise": 0.06,
    "exposure": 0.05,
    "color_balance": 0.04,
    "compression": 0.08,
    "stability": 0.08,
    "black_frames": 0.05,
    "frozen_frames": 0.04,
    "brightness_consistency": 0.03,
    "color_consistency": 0.03,
}

VIDEO_OVERALL_WEIGHTS = {
    "technical": 0.55,
    "ocr": 0.12,
    "duplicate": 0.13,
    "metadata": 0.20,
}

# --- Thumbnails ---
VIDEO_THUMBNAIL_POSITIONS = (0.20, 0.50, 0.80)  # capture points (fraction of duration)
VIDEO_THUMBNAIL_MAX_SIDE = 640        # cover thumbnail longest side (px)
VIDEO_PREVIEW_MAX_SIDE = 1280         # preview image longest side (px)
