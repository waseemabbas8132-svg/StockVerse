<?php

namespace App\Services\Media;

use App\Models\Upload;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Process;

/**
 * Two purpose-sized, resized+compressed previews of an uploaded image —
 * originals are left untouched (a paid download always serves the full
 * file). Two sizes because a grid tile and a detail-page hero have very
 * different bandwidth needs:
 *  - thumbnail: max 480px wide, aspect ratio preserved (no crop) — a
 *    portrait source stays tall, a landscape source stays wide, matching
 *    Shutterstock's own masonry gallery (nothing is ever cropped, cards are
 *    variable-height). For the marketplace grid/card/search results.
 *  - preview: 1200px wide, aspect preserved (no crop) — for the photo-detail
 *    hero and other large views, where showing the whole image matters.
 * Both are WebP (libwebp is compiled into the bundled FFmpeg) — typically
 * 25-40% smaller than an equivalent-quality JPEG. No GD/Imagick extension is
 * installed in this PHP environment, so this reuses the same FFmpeg binary
 * WatermarkService already depends on — a single-frame resize+encode, not a
 * video re-encode, so it's fast (well under a second even for a 4MB source).
 */
class ImageThumbnailService
{
    private const THUMBNAIL_CACHE_DIR = 'uploads/thumbnails';
    private const PREVIEW_CACHE_DIR = 'uploads/previews';
    private const THUMBNAIL_MAX_WIDTH = 480;
    private const PREVIEW_MAX_WIDTH = 1200;
    // libwebp -q:v scale: 0 = worst .. 100 = best. 75/82 are visually
    // near-lossless at their respective display sizes while still compressing hard.
    private const THUMBNAIL_QUALITY = '75';
    private const PREVIEW_QUALITY = '82';
    // Deliberately tiny+ugly (a blur-up placeholder is never seen at full
    // clarity — it's covered by a CSS blur and swapped out once the real
    // thumbnail loads) — a couple hundred bytes, cheap to embed directly in
    // every API response as a data URI instead of a second file request.
    private const BLUR_WIDTH = 24;
    private const BLUR_QUALITY = '8';

    /**
     * Returns the public-relative path to the 480px-wide grid/card WebP
     * (aspect ratio preserved, never cropped), generating it first if this
     * is the first time it's been requested. Returns null (caller falls
     * back to the original file) if FFmpeg is unavailable or the encode
     * fails — a thumbnail hiccup must never block the catalog.
     */
    public function getThumbnailPath(Upload $upload): ?string
    {
        // force_original_aspect_ratio=decrease means a source already
        // narrower than the max width is never upscaled.
        $scale = 'scale=' . self::THUMBNAIL_MAX_WIDTH . ':-2:force_original_aspect_ratio=decrease:flags=lanczos';

        return $this->render($upload, self::THUMBNAIL_CACHE_DIR, $scale, self::THUMBNAIL_QUALITY);
    }

    /**
     * A ~24px-wide, heavily-compressed JPEG as a base64 `data:` URI — small
     * enough (a couple hundred bytes) to embed directly in the API response
     * instead of a file path, so the browser can paint a blurred placeholder
     * before the real thumbnail has even started downloading. Returns null
     * on the same conditions as getThumbnailPath() (missing file, no FFmpeg).
     */
    public function getBlurPlaceholder(Upload $upload): ?string
    {
        $sourcePath = public_path($upload->file_path);
        if (! is_file($sourcePath)) {
            return null;
        }

        $ffmpeg = config('media.ffmpeg_path');
        if (! $ffmpeg || ! is_file($ffmpeg)) {
            return null;
        }

        $tempPath = sys_get_temp_dir() . '/blur-' . $upload->id . '-' . bin2hex(random_bytes(6)) . '.jpg';
        $rotation = $this->exifRotationFilter($sourcePath);
        $scale = 'scale=' . self::BLUR_WIDTH . ':-2';
        $filter = $rotation ? "{$rotation},{$scale}" : $scale;

        $process = new Process([$ffmpeg, '-y', '-i', $sourcePath, '-vf', $filter, '-q:v', self::BLUR_QUALITY, $tempPath]);
        $process->setTimeout(30);
        $process->run();

        if (! $process->isSuccessful() || ! is_file($tempPath) || filesize($tempPath) === 0) {
            @unlink($tempPath);

            return null;
        }

        $dataUri = 'data:image/jpeg;base64,' . base64_encode(file_get_contents($tempPath));
        @unlink($tempPath);

        return $dataUri;
    }

    /** Same as getThumbnailPath() but the larger 1200px-wide, uncropped detail-page rendition. */
    public function getPreviewPath(Upload $upload): ?string
    {
        // "-2" keeps height divisible by 2 (required by some encoders) while
        // preserving aspect ratio; force_original_aspect_ratio=decrease means
        // a source already smaller than the max width is never upscaled.
        $scale = 'scale=' . self::PREVIEW_MAX_WIDTH . ':-2:force_original_aspect_ratio=decrease:flags=lanczos';

        return $this->render($upload, self::PREVIEW_CACHE_DIR, $scale, self::PREVIEW_QUALITY);
    }

    private function render(Upload $upload, string $cacheDir, string $scale, string $quality): ?string
    {
        $relativePath = "{$cacheDir}/{$upload->id}.webp";
        $outputPath = public_path($relativePath);

        if (is_file($outputPath) && filesize($outputPath) > 0) {
            return $relativePath;
        }

        $sourcePath = public_path($upload->file_path);
        if (! is_file($sourcePath)) {
            return null;
        }

        $ffmpeg = config('media.ffmpeg_path');
        if (! $ffmpeg || ! is_file($ffmpeg)) {
            Log::warning('Image preview skipped: FFmpeg binary not found', ['path' => $ffmpeg]);

            return null;
        }

        File::ensureDirectoryExists(public_path($cacheDir));

        // Same atomic-rename pattern as WatermarkService: encode into a
        // unique temp file, then rename into place, so a concurrent reader
        // never sees a half-written file.
        $tempPath = public_path("{$cacheDir}/{$upload->id}.tmp-" . bin2hex(random_bytes(6)) . '.webp');

        $rotation = $this->exifRotationFilter($sourcePath);
        $filter = $rotation ? "{$rotation},{$scale}" : $scale;

        $process = new Process([$ffmpeg, '-y', '-i', $sourcePath, '-vf', $filter, '-c:v', 'libwebp', '-q:v', $quality, $tempPath]);
        $process->setTimeout(60);
        $process->run();

        if (! $process->isSuccessful() || ! is_file($tempPath) || filesize($tempPath) === 0) {
            Log::warning('Image preview encode failed', [
                'upload_id' => $upload->id,
                'cache_dir' => $cacheDir,
                'error' => $process->getErrorOutput(),
            ]);
            @unlink($tempPath);

            return null;
        }

        if (is_file($outputPath) && filesize($outputPath) > 0) {
            @unlink($tempPath);

            return $relativePath;
        }

        if (! @rename($tempPath, $outputPath)) {
            @unlink($tempPath);
            Log::warning('Image preview cache rename failed', ['upload_id' => $upload->id, 'cache_dir' => $cacheDir]);

            return null;
        }

        return $relativePath;
    }

    /** Deletes both cached renditions so the next request regenerates them — used when the source file is replaced. */
    public function forget(Upload $upload): void
    {
        foreach ([self::THUMBNAIL_CACHE_DIR, self::PREVIEW_CACHE_DIR] as $dir) {
            $path = public_path("{$dir}/{$upload->id}.webp");
            if (is_file($path)) {
                @unlink($path);
            }
        }
    }

    /**
     * FFmpeg's mjpeg decoder does not auto-apply EXIF orientation — a naive
     * resize silently drops it, so a portrait phone photo that renders
     * upright in every browser (via its Orientation tag) comes out sideways
     * once passed through ffmpeg. Same fix as WatermarkService.
     */
    private function exifRotationFilter(string $source): ?string
    {
        if (! function_exists('exif_read_data')) {
            return null;
        }

        $exif = @exif_read_data($source);
        $orientation = $exif['Orientation'] ?? 1;

        return match ((int) $orientation) {
            2 => 'hflip',
            3 => 'hflip,vflip',
            4 => 'vflip',
            5 => 'transpose=0',
            6 => 'transpose=1',
            7 => 'transpose=3',
            8 => 'transpose=2',
            default => null,
        };
    }
}
