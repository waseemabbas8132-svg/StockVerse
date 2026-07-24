"""Video metadata extraction + audio detection via FFprobe/FFmpeg.

Binary discovery is NEVER a bare `shutil.which()` call — PATH alone is
fragile in production (services, containers, and already-running processes
on Windows all commonly have a stale or empty PATH; a process started before
an installer finished never sees the update without a restart). Discovery
order (first hit wins, cached per-process):

  1. explicit override — AI_FFPROBE_PATH / AI_FFMPEG_PATH env vars
  2. PATH (shutil.which)
  3. common install locations for this OS (winget, Program Files, choco,
     scoop on Windows; /usr/*bin, homebrew on Linux/macOS)
  4. the ffmpeg binary bundled with the `imageio-ffmpeg` pip package
     (ffprobe only — no ffmpeg-in-pip counterpart exists, so ffprobe absence
     always falls through to ffmpeg-stderr parsing or OpenCV)

The returned dict is stable regardless of which backend answered, so the
reviewer and Laravel never care how the probe happened. Every discovery
outcome is logged once at startup-ish (first call) so "which binary is this
process actually using" is never a guessing game — see startup_diagnostics().
"""
from __future__ import annotations

import glob
import json
import os
import re
import shutil
import subprocess
from functools import lru_cache
from typing import Any, Dict, List, Optional

import cv2

import utils

# Formats the marketplace accepts; everything else is rejected before decoding.
SUPPORTED_EXTENSIONS = {".mp4", ".mov", ".avi", ".webm", ".mkv"}

_SUBPROCESS_TIMEOUT = 60


def _search_common_locations(binary_name: str) -> Optional[str]:
    """Glob well-known install directories PATH commonly misses.

    Covers: winget (per-user, versioned dir), Chocolatey, Scoop, manual
    Program Files installs on Windows; standard *nix/macOS/Homebrew paths
    elsewhere. Every pattern is a glob so version-numbered folders
    (ffmpeg-8.1.2-full_build) are found without hardcoding a version.
    """
    exe = f"{binary_name}.exe" if os.name == "nt" else binary_name
    if os.name == "nt":
        patterns = [
            rf"C:\Users\*\AppData\Local\Microsoft\WinGet\Packages\*FFmpeg*\**\{exe}",
            rf"C:\ProgramData\chocolatey\bin\{exe}",
            rf"C:\Users\*\scoop\apps\ffmpeg\current\bin\{exe}",
            rf"C:\ffmpeg\bin\{exe}",
            rf"C:\Program Files\ffmpeg\bin\{exe}",
            rf"C:\Program Files (x86)\ffmpeg\bin\{exe}",
        ]
    else:
        patterns = [
            f"/usr/bin/{exe}", f"/usr/local/bin/{exe}", f"/opt/homebrew/bin/{exe}",
            f"/snap/bin/{exe}", f"/usr/local/opt/ffmpeg/bin/{exe}",
        ]

    for pattern in patterns:
        matches = sorted(glob.glob(pattern, recursive=True), reverse=True)  # newest version first
        if matches:
            return matches[0]
    return None


def _resolve_binary(env_var: str, binary_name: str) -> Optional[str]:
    override = os.getenv(env_var, "").strip()
    if override:
        if os.path.isfile(override):
            return override
        utils.logger.warning("%s=%s does not exist; falling back to auto-discovery", env_var, override)

    on_path = shutil.which(binary_name)
    if on_path:
        return on_path

    return _search_common_locations(binary_name)


@lru_cache(maxsize=1)
def find_ffprobe() -> Optional[str]:
    path = _resolve_binary("AI_FFPROBE_PATH", "ffprobe")
    utils.logger.info("ffprobe resolved to: %s", path or "NOT FOUND")
    return path


@lru_cache(maxsize=1)
def find_ffmpeg() -> Optional[str]:
    path = _resolve_binary("AI_FFMPEG_PATH", "ffmpeg")
    if path:
        utils.logger.info("ffmpeg resolved to: %s", path)
        return path
    try:
        import imageio_ffmpeg

        bundled = imageio_ffmpeg.get_ffmpeg_exe()
        utils.logger.info("ffmpeg resolved to bundled imageio-ffmpeg: %s", bundled)
        return bundled
    except Exception as exc:  # noqa: BLE001 - package missing or download failed
        utils.logger.warning("ffmpeg not found anywhere (PATH, common locations, imageio-ffmpeg): %s", exc)
        return None


def refresh_binary_cache() -> None:
    """Drop the cached discovery result and re-probe. Useful after installing
    FFmpeg without restarting the service, or from an admin/ops endpoint."""
    find_ffprobe.cache_clear()
    find_ffmpeg.cache_clear()


def startup_diagnostics() -> Dict[str, Any]:
    """One-shot, structured discovery report — logged at FastAPI startup and
    exposed on /health so 'why is video review failing' is never a guess."""
    ffprobe = find_ffprobe()
    ffmpeg = find_ffmpeg()
    return {
        "ffprobe": ffprobe,
        "ffmpeg": ffmpeg,
        "ready": bool(ffprobe or ffmpeg),
        "full_probe_available": bool(ffprobe),  # richest metadata path
        "path_env_sample": os.environ.get("PATH", "")[:200],
    }


def _run(cmd: list) -> subprocess.CompletedProcess:
    return subprocess.run(  # noqa: S603 - fixed binary, path argument only
        cmd,
        capture_output=True,
        text=True,
        timeout=_SUBPROCESS_TIMEOUT,
        encoding="utf-8",
        errors="replace",
    )


def _parse_fraction(value: str) -> Optional[float]:
    """ffprobe rates come as "60000/1001" — evaluate safely."""
    try:
        if "/" in value:
            num, den = value.split("/", 1)
            den_f = float(den)
            return float(num) / den_f if den_f else None
        return float(value)
    except (ValueError, ZeroDivisionError):
        return None


def _probe_ffprobe(path: str) -> Optional[Dict[str, Any]]:
    ffprobe = find_ffprobe()
    if not ffprobe:
        return None
    try:
        result = _run([
            ffprobe, "-v", "error",
            "-print_format", "json",
            "-show_format", "-show_streams",
            path,
        ])
        if result.returncode != 0:
            utils.logger.warning("ffprobe failed for %s: %s", path, result.stderr[:300])
            return None
        payload = json.loads(result.stdout or "{}")
    except (subprocess.TimeoutExpired, json.JSONDecodeError, OSError) as exc:
        utils.logger.warning("ffprobe error for %s: %s", path, exc)
        return None

    # Pick the PRIMARY video stream, not just the first one: phone-recorded
    # MP4/MOV files very commonly embed a small MJPEG "cover art" / thumbnail
    # stream that ffprobe also reports as codec_type=video. If that stream
    # happens to be listed first, blindly taking "the first video stream"
    # silently returns the cover art's tiny resolution/fps/duration instead
    # of the real footage — ffprobe flags cover art explicitly via
    # disposition.attached_pic, and as a second guard we prefer the stream
    # with the largest frame area among whatever remains.
    video_candidates = [
        s for s in payload.get("streams", [])
        if s.get("codec_type") == "video" and not s.get("disposition", {}).get("attached_pic")
    ]
    if not video_candidates:
        return None
    video = max(video_candidates, key=lambda s: int(s.get("width") or 0) * int(s.get("height") or 0))
    audio_streams = [s for s in payload.get("streams", []) if s.get("codec_type") == "audio"]
    fmt = payload.get("format", {})

    fps = _parse_fraction(str(video.get("avg_frame_rate") or video.get("r_frame_rate") or ""))
    duration = None
    for candidate in (video.get("duration"), fmt.get("duration")):
        try:
            duration = float(candidate)
            break
        except (TypeError, ValueError):
            continue

    frame_count = None
    try:
        frame_count = int(video.get("nb_frames"))
    except (TypeError, ValueError):
        if duration and fps:
            frame_count = int(round(duration * fps))

    bitrate = None
    for candidate in (video.get("bit_rate"), fmt.get("bit_rate")):
        try:
            bitrate = int(candidate)
            break
        except (TypeError, ValueError):
            continue

    tags = {**(fmt.get("tags") or {}), **(video.get("tags") or {})}
    creation = tags.get("creation_time")

    return {
        "backend": "ffprobe",
        "width": int(video.get("width") or 0),
        "height": int(video.get("height") or 0),
        "duration": round(duration, 3) if duration else None,
        "fps": round(fps, 3) if fps else None,
        "frame_count": frame_count,
        "codec": video.get("codec_name"),
        "bitrate": bitrate,
        "color_space": video.get("color_space") or video.get("pix_fmt"),
        "creation_date": creation,
        "has_audio": len(audio_streams) > 0,
        "audio_codec": audio_streams[0].get("codec_name") if audio_streams else None,
    }


# `ffmpeg -i` stderr:  "Stream #0:1(und): Audio: aac (LC) ..., 48000 Hz"
# Each stream's full description is captured as ONE line so fps/resolution
# are read from the SAME stream they're claimed to belong to (a document-wide
# search previously could grab an unrelated stream's "NN fps" text).
_STREAM_LINE_RE = re.compile(r"Stream #\d+:\d+[^\n]*: (Video|Audio):[^\n]*", re.IGNORECASE)
_DURATION_RE = re.compile(r"Duration: (\d+):(\d+):(\d+(?:\.\d+)?)")
_BITRATE_RE = re.compile(r"bitrate: (\d+) kb/s")
_VIDEO_DETAIL_RE = re.compile(r"Video: ([a-z0-9_]+)[^,]*, ([a-z0-9]+[^,]*), (\d{2,5})x(\d{2,5})", re.IGNORECASE)
_FPS_RE = re.compile(r"(\d+(?:\.\d+)?) fps")
_CREATION_RE = re.compile(r"creation_time\s*:\s*(\S+)")
_ATTACHED_PIC_RE = re.compile(r"attached\s*pic", re.IGNORECASE)


def _probe_ffmpeg_stderr(path: str) -> Optional[Dict[str, Any]]:
    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        return None
    try:
        # `-i` with no output exits non-zero by design; the banner still prints.
        result = _run([ffmpeg, "-hide_banner", "-i", path])
    except (subprocess.TimeoutExpired, OSError) as exc:
        utils.logger.warning("ffmpeg probe error for %s: %s", path, exc)
        return None

    stderr = result.stderr or ""
    all_lines = list(_STREAM_LINE_RE.finditer(stderr))
    if not all_lines:
        return None

    # Same guard as the ffprobe path: skip embedded cover-art/thumbnail video
    # streams (ffmpeg marks them "(attached pic)" in the banner) and, among
    # what's left, pick the video line with the largest resolution.
    video_lines = [m.group(0) for m in all_lines if m.group(1).lower() == "video" and not _ATTACHED_PIC_RE.search(m.group(0))]
    audio_lines = [m.group(0) for m in all_lines if m.group(1).lower() == "audio"]
    if not video_lines:
        return None

    def _line_area(line: str) -> int:
        match = _VIDEO_DETAIL_RE.search(line)
        return int(match.group(3)) * int(match.group(4)) if match else 0

    primary_line = max(video_lines, key=_line_area)

    duration = None
    if match := _DURATION_RE.search(stderr):
        hours, minutes, seconds = match.groups()
        duration = int(hours) * 3600 + int(minutes) * 60 + float(seconds)

    bitrate = int(match.group(1)) * 1000 if (match := _BITRATE_RE.search(stderr)) else None
    fps = float(match.group(1)) if (match := _FPS_RE.search(primary_line)) else None
    creation = match.group(1) if (match := _CREATION_RE.search(stderr)) else None

    width = height = 0
    codec = None
    color_space = None
    if match := _VIDEO_DETAIL_RE.search(primary_line):
        codec = match.group(1)
        color_space = match.group(2).split("(")[0].strip()
        width, height = int(match.group(3)), int(match.group(4))

    audio_codec_match = re.search(r"Audio: ([a-z0-9_]+)", audio_lines[0], re.IGNORECASE) if audio_lines else None

    return {
        "backend": "ffmpeg",
        "width": width,
        "height": height,
        "duration": round(duration, 3) if duration else None,
        "fps": round(fps, 3) if fps else None,
        "frame_count": int(round(duration * fps)) if duration and fps else None,
        "codec": codec,
        "bitrate": bitrate,
        "color_space": color_space,
        "creation_date": creation,
        "has_audio": len(audio_lines) > 0,
        "audio_codec": audio_codec_match.group(1) if audio_codec_match else None,
    }


def _probe_opencv(path: str) -> Optional[Dict[str, Any]]:
    cap = cv2.VideoCapture(path)
    try:
        if not cap.isOpened():
            return None
        fps = cap.get(cv2.CAP_PROP_FPS) or 0
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        return {
            "backend": "opencv",
            "width": int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0),
            "height": int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0),
            "duration": round(frame_count / fps, 3) if fps and frame_count else None,
            "fps": round(fps, 3) if fps else None,
            "frame_count": frame_count or None,
            "codec": None,
            "bitrate": None,
            "color_space": None,
            "creation_date": None,
            "has_audio": None,  # OpenCV cannot see audio streams
            "audio_codec": None,
        }
    finally:
        cap.release()


def extract_video_metadata(path: str) -> Dict[str, Any]:
    """Return the normalized metadata dict; raises for missing/undecodable files."""
    if not os.path.exists(path):
        raise FileNotFoundError(f"Video not found: {path}")

    info = _probe_ffprobe(path) or _probe_ffmpeg_stderr(path) or _probe_opencv(path)
    if info is None or not info.get("width") or not info.get("height"):
        # Self-diagnosing error: says whether the file is empty/tiny (bad
        # upload) or the probe backends are missing (bad environment), so a
        # failure never needs guesswork.
        size = os.path.getsize(path)
        backends = (
            f"ffprobe={'ok' if find_ffprobe() else 'MISSING'}, "
            f"ffmpeg={'ok' if find_ffmpeg() else 'MISSING'}, opencv=failed"
        )
        raise ValueError(
            f"Could not decode video (corrupted or unsupported): {path} "
            f"[size={size} bytes, probes: {backends}]"
        )

    width, height = info["width"], info["height"]
    orientation = "landscape" if width > height else ("portrait" if height > width else "square")
    aspect_ratio = round(width / height, 4) if height else None

    info.update(
        {
            "file_size_mb": round(utils.file_size_mb(path), 2),
            "aspect_ratio": aspect_ratio,
            "aspect_ratio_label": _aspect_label(width, height),
            "orientation": orientation,
        }
    )
    return info


def _aspect_label(width: int, height: int) -> Optional[str]:
    """Human label like "16:9" for the closest common aspect ratio."""
    if not width or not height:
        return None
    ratio = width / height
    common = {"16:9": 16 / 9, "9:16": 9 / 16, "4:3": 4 / 3, "3:4": 3 / 4, "21:9": 21 / 9, "1:1": 1.0}
    label, value = min(common.items(), key=lambda item: abs(item[1] - ratio))
    return label if abs(value - ratio) / value < 0.03 else f"{width}:{height}"
