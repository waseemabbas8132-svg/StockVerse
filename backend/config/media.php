<?php

return [
    // The AI review service (ai-review/) already bundles an FFmpeg binary via
    // the imageio-ffmpeg Python package — reused here so downloads don't need
    // a second FFmpeg install. Override via env if a system FFmpeg is preferred.
    'ffmpeg_path' => env('MEDIA_FFMPEG_PATH', base_path('../ai-review/.venv/Lib/site-packages/imageio_ffmpeg/binaries/ffmpeg-win64-v4.2.2.exe')),

    // imageio-ffmpeg only bundles the ffmpeg binary, not ffprobe — this points
    // at the system FFmpeg install (winget) for the lightweight metadata-only
    // read (VideoMetadataService). Override via env on machines without it.
    'ffprobe_path' => env('MEDIA_FFPROBE_PATH', 'C:/Users/SUNNY.COMPUTERS/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.1.2-full_build/bin/ffprobe.exe'),

    'watermark_font' => env('MEDIA_WATERMARK_FONT', 'C:/Windows/Fonts/arialbd.ttf'),
    'watermark_text' => env('MEDIA_WATERMARK_TEXT', 'nexora.com'),
];
