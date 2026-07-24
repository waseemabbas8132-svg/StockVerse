<?php

namespace App\Services\Media;

use App\Models\Upload;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Process;

/**
 * Burns a Shutterstock-style repeating diagonal watermark into a
 * customer-facing copy of a purchased/previewed image or video — the
 * original uploaded file is never touched, so contributor-side review/
 * editing keeps working on a clean master. The watermarked copy is
 * generated once on first request and cached at
 * uploads/watermarked/{id}.{ext} for every request after.
 *
 * Technique: FFmpeg's drawtext filter can't draw at an arbitrary angle, so
 * instead of rotating the TEXT we rotate the whole frame, draw a plain
 * horizontal grid of text onto it, then rotate back and crop to the
 * original size. Two opposite rotations cancel out exactly (the photo
 * returns to its exact original pixels), but the text — drawn only in the
 * rotated intermediate step — comes back out diagonal. This avoids ever
 * needing a transparent overlay layer (FFmpeg's `color=...@0.0` lavfi
 * source silently drops alpha on this build, which is what a separate
 * transparent-canvas + overlay attempt kept rendering as solid black).
 */
class WatermarkService
{
    private const CACHE_DIR = 'uploads/watermarked';

    // Customer-facing catalog/detail-page preview — sourced from the already
    // resized thumbnail/cover-frame rather than the full master, so it's a
    // fast still-image encode, not a video re-encode. Every marketplace
    // preview (card grid, photo-detail hero) must show this, never the
    // clean file, so a customer only ever gets the watermark-free version by
    // actually paying (see OrderController::download()).
    private const PREVIEW_CACHE_DIR = 'uploads/watermarked-preview';

    private const TILE_ANGLE_DEGREES = 25;
    private const TILE_FONT_SIZE = 34;
    private const TILE_OPACITY = 0.30;

    // Video re-encodes this filter chain per frame, so it uses a much
    // sparser grid than a one-shot image encode to keep runtime bounded.
    private const IMAGE_TILE_SPACING_X = 420;
    private const IMAGE_TILE_SPACING_Y = 260;
    private const VIDEO_TILE_SPACING_X = 640;
    private const VIDEO_TILE_SPACING_Y = 420;

    /**
     * Returns the public-relative path to the watermarked file, generating
     * it first if this is the first time it's been requested. Returns null
     * (caller should fall back to the original) if FFmpeg is unavailable or
     * the encode fails — a watermarking hiccup must never block a paid download.
     */
    public function getWatermarkedPath(Upload $upload): ?string
    {
        $extension = $this->extensionFor($upload);
        $isVideo = $upload->content_type === 'video';

        return $this->watermark($upload, public_path($upload->file_path), self::CACHE_DIR, $extension, $isVideo);
    }

    /**
     * Watermarked customer-preview image — sourced from an already resized
     * thumbnail/preview/cover-frame (fast still-image encode) rather than
     * the full master, so every marketplace/detail-page preview can point
     * here instead of ever exposing the clean file pre-purchase.
     * $sourceRelativePath is whatever the caller already resolved (grid
     * thumbnail or detail-page preview). $variant keys the cache separately
     * per size — both are cached under the SAME upload id, so without this
     * the second call (e.g. the larger preview, requested after the grid
     * thumbnail already warmed the cache) would just silently return the
     * first result instead of encoding its own. Returns null (caller falls
     * back to the plain, unwatermarked source) if there's nothing to
     * watermark yet or the encode fails.
     */
    public function getWatermarkedPreviewPath(Upload $upload, ?string $sourceRelativePath, string $variant = 'preview'): ?string
    {
        if (! $sourceRelativePath) {
            return null;
        }

        return $this->watermark($upload, public_path($sourceRelativePath), self::PREVIEW_CACHE_DIR . "/{$variant}", 'webp', false);
    }

    /**
     * Shared encode: burns the diagonal tile watermark into $sourcePath and
     * caches the result at {$cacheDir}/{$upload->id}.{$extension}. Returns
     * null (caller falls back to the original) if FFmpeg is unavailable or
     * the encode fails — a watermarking hiccup must never block a preview
     * or a download.
     */
    private function watermark(Upload $upload, string $sourcePath, string $cacheDir, string $extension, bool $isVideo): ?string
    {
        $relativePath = "{$cacheDir}/{$upload->id}.{$extension}";
        $outputPath = public_path($relativePath);
        $failureMarkerPath = "{$outputPath}.failed";

        if (is_file($outputPath) && filesize($outputPath) > 0) {
            return $relativePath;
        }

        // A source FFmpeg genuinely can't decode (e.g. a real vector .eps/.ai
        // file, as opposed to a rasterizable Illustration) fails the exact
        // same way on every request — without this, every page view for
        // that item pays a full ~1s subprocess-spawn-then-fail cost. Once
        // we've seen it fail, skip straight to the "no preview" fallback
        // until the source file actually changes (forget() below clears
        // this alongside the real cache on replace).
        if (is_file($failureMarkerPath)) {
            return null;
        }

        if (! is_file($sourcePath)) {
            return null;
        }

        $ffmpeg = config('media.ffmpeg_path');
        if (! $ffmpeg || ! is_file($ffmpeg)) {
            Log::warning('Watermark skipped: FFmpeg binary not found', ['path' => $ffmpeg]);
            return null;
        }

        $font = config('media.watermark_font');
        if (! $font || ! is_file($font)) {
            Log::warning('Watermark skipped: font file not found', ['path' => $font]);
            return null;
        }

        File::ensureDirectoryExists(public_path($cacheDir));

        // Two requests hitting an uncached item at the same moment must
        // never both write $outputPath — the second request could read a
        // half-written file mid-encode and serve it as "done" (the size>0
        // check above isn't enough to catch that; a partial file is still
        // >0 bytes). Encode into a unique temp file per request, then
        // atomically rename into place, so the canonical path only ever
        // appears once the file is actually complete.
        // The extension must stay LAST in the filename — FFmpeg infers the
        // output container/format from it, so "{id}.jpeg.tmp-x" (extension
        // no longer trailing) fails with "unable to find output format".
        $tempPath = public_path($cacheDir . "/{$upload->id}.tmp-" . bin2hex(random_bytes(6)) . ".{$extension}");
        $scriptPath = public_path($cacheDir . "/{$upload->id}.tmp-" . bin2hex(random_bytes(6)) . '.filter.txt');

        [$displayWidth, $displayHeight, $rotationFilter] = $this->displayDimensions($upload, $sourcePath, $isVideo);
        $filterComplex = $this->buildFilterComplex($displayWidth, $displayHeight, $rotationFilter, $font, $isVideo);
        file_put_contents($scriptPath, $filterComplex);

        $command = $isVideo
            ? $this->videoCommand($ffmpeg, $sourcePath, $scriptPath, $tempPath)
            : $this->imageCommand($ffmpeg, $sourcePath, $scriptPath, $tempPath, $extension);

        $process = new Process($command);
        // A large video re-encode can genuinely take a couple of minutes —
        // this only ever happens once per upload (result is cached after).
        $process->setTimeout(300);
        $process->run();
        @unlink($scriptPath);

        if (! $process->isSuccessful() || ! is_file($tempPath) || filesize($tempPath) === 0) {
            Log::warning('Watermark encode failed', [
                'upload_id' => $upload->id,
                'error' => $process->getErrorOutput(),
            ]);
            @unlink($tempPath);
            @touch($failureMarkerPath);
            return null;
        }

        // Another concurrent request may have finished first while we were
        // encoding — in that case just drop our copy and use theirs.
        if (is_file($outputPath) && filesize($outputPath) > 0) {
            @unlink($tempPath);
            return $relativePath;
        }

        if (! @rename($tempPath, $outputPath)) {
            @unlink($tempPath);
            Log::warning('Watermark cache rename failed', ['upload_id' => $upload->id]);
            return null;
        }

        return $relativePath;
    }

    private function extensionFor(Upload $upload): string
    {
        return pathinfo($upload->file_path, PATHINFO_EXTENSION) ?: ($upload->content_type === 'video' ? 'mp4' : 'jpg');
    }

    /** Deletes cached watermarked files so the next request regenerates them — used when the source file is replaced. */
    public function forget(Upload $upload): void
    {
        $path = public_path(self::CACHE_DIR . "/{$upload->id}.{$this->extensionFor($upload)}");
        $this->unlinkWithFailureMarker($path);

        foreach (['thumbnail', 'preview'] as $variant) {
            $previewPath = public_path(self::PREVIEW_CACHE_DIR . "/{$variant}/{$upload->id}.webp");
            $this->unlinkWithFailureMarker($previewPath);
        }
    }

    private function unlinkWithFailureMarker(string $path): void
    {
        if (is_file($path)) {
            @unlink($path);
        }
        if (is_file("{$path}.failed")) {
            @unlink("{$path}.failed");
        }
    }

    /**
     * The dimensions the watermark grid/crop must target, and the EXIF
     * pre-rotation filter (images only) — a source with a 90°/270° EXIF
     * orientation tag has display dimensions swapped relative to the raw
     * file on disk, which the final crop step needs to match.
     *
     * @return array{0: int, 1: int, 2: ?string}
     */
    private function displayDimensions(Upload $upload, string $sourcePath, bool $isVideo): array
    {
        if ($isVideo) {
            $width = $upload->width ?: 1920;
            $height = $upload->height ?: 1080;
            return [$width, $height, null];
        }

        $rotationFilter = $this->exifRotationFilter($sourcePath);
        $swapped = in_array($rotationFilter, ['transpose=0', 'transpose=1', 'transpose=2', 'transpose=3'], true);

        $size = @getimagesize($sourcePath);
        $rawWidth = $size[0] ?? ($upload->width ?: 2000);
        $rawHeight = $size[1] ?? ($upload->height ?: 2000);

        return $swapped ? [$rawHeight, $rawWidth, $rotationFilter] : [$rawWidth, $rawHeight, $rotationFilter];
    }

    /**
     * Rotate the whole frame, draw a plain horizontal grid of text onto
     * it, rotate back, crop to the original display size — see class
     * docblock for why this (rather than a transparent overlay) is what
     * actually produces a diagonal repeating watermark here.
     */
    private function buildFilterComplex(int $width, int $height, ?string $rotationFilter, string $font, bool $isVideo): string
    {
        $diag = (int) ceil(sqrt($width ** 2 + $height ** 2)) + 200;
        $tiles = $this->tiledTextFilter($diag, $font, $isVideo);
        $angleIn = '-' . self::TILE_ANGLE_DEGREES . '*PI/180';
        $angleOut = self::TILE_ANGLE_DEGREES . '*PI/180';

        $pre = $rotationFilter ? "{$rotationFilter}," : '';

        return "[0:v]{$pre}rotate={$angleIn}:ow={$diag}:oh={$diag}:c=black,"
            . "{$tiles},"
            . "rotate={$angleOut}:ow={$diag}:oh={$diag}:c=black,"
            . "crop={$width}:{$height}:({$diag}-{$width})/2:({$diag}-{$height})/2[out]";
    }

    /** Comma-joined chain of drawtext filters tiling the watermark text across a diag×diag canvas. */
    private function tiledTextFilter(int $diag, string $font, bool $isVideo): string
    {
        $fontEsc = str_replace(':', '\\:', $font);
        $textEsc = addcslashes(config('media.watermark_text'), ":'\\");

        $spacingX = $isVideo ? self::VIDEO_TILE_SPACING_X : self::IMAGE_TILE_SPACING_X;
        $spacingY = $isVideo ? self::VIDEO_TILE_SPACING_Y : self::IMAGE_TILE_SPACING_Y;

        $tiles = [];
        for ($y = -$spacingY; $y <= $diag + $spacingY; $y += $spacingY) {
            // Stagger alternate rows by half a column width — a plain grid
            // (no offset) leaves visible vertical "seams" once rotated.
            $rowOffset = (((int) round($y / $spacingY)) % 2 === 0) ? 0 : (int) ($spacingX / 2);
            for ($x = -$spacingX; $x <= $diag + $spacingX; $x += $spacingX) {
                $tiles[] = "drawtext=fontfile='{$fontEsc}':text='{$textEsc}':fontcolor=white@" . self::TILE_OPACITY
                    . ':fontsize=' . self::TILE_FONT_SIZE . ':x=' . ($x + $rowOffset) . ":y={$y}";
            }
        }

        return implode(',', $tiles);
    }

    /**
     * FFmpeg's mjpeg decoder does not auto-apply EXIF orientation the way it
     * does container-level video rotation — a naive re-encode silently drops
     * it, so a portrait phone photo that renders upright in every browser
     * (via its Orientation tag) comes out sideways once passed through
     * ffmpeg. Read the tag ourselves and bake the equivalent rotation in
     * before drawing text, so the watermark lands correctly either way.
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

    /**
     * -q:v means different things per encoder: mjpeg's scale is 2 (best)..31
     * (worst), libwebp's is 0 (worst)..100 (best) — using the mjpeg value
     * for a .webp output would silently produce a near-worst-quality file.
     *
     * @return array<int, string>
     */
    private function imageCommand(string $ffmpeg, string $source, string $scriptPath, string $output, string $extension): array
    {
        $codecArgs = $extension === 'webp' ? ['-c:v', 'libwebp', '-q:v', '82'] : ['-q:v', '2'];

        return [$ffmpeg, '-y', '-i', $source, '-filter_complex_script', $scriptPath, '-map', '[out]', '-frames:v', '1', ...$codecArgs, $output];
    }

    /** @return array<int, string> */
    private function videoCommand(string $ffmpeg, string $source, string $scriptPath, string $output): array
    {
        return [
            $ffmpeg, '-y', '-i', $source,
            '-filter_complex_script', $scriptPath,
            '-map', '[out]', '-map', '0:a?',
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
            '-c:a', 'copy',
            $output,
        ];
    }
}
