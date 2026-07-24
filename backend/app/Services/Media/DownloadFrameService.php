<?php

namespace App\Services\Media;

use App\Models\Upload;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Process;

/**
 * Aspect-ratio "frames" offered to a customer AFTER payment — a centered
 * crop to a standard ratio (Square, 4:3, 16:9, etc.) instead of always
 * handing over the original frame. Reuses the same FFmpeg binary and
 * atomic-temp-then-rename caching pattern as ImageThumbnailService/
 * WatermarkService; the master file itself is never touched or replaced —
 * a framed copy is just an alternate cached rendition next to it.
 */
class DownloadFrameService
{
    private const CACHE_DIR = 'uploads/framed';

    /** key => [ratioWidth, ratioHeight, common-use label for the picker UI]. */
    private const RATIOS = [
        'square' => [1, 1, 'Instagram posts, profile pictures'],
        '4:3' => [4, 3, 'Digital cameras, presentations'],
        '3:4' => [3, 4, 'Portrait photos, posters'],
        '16:9' => [16, 9, 'YouTube videos, TVs, monitors'],
        '9:16' => [9, 16, 'TikTok, Instagram Reels, YouTube Shorts'],
        '3:2' => [3, 2, 'DSLR cameras, prints'],
        '2:3' => [2, 3, 'Portrait photography'],
    ];

    /** @return array<string, array{0: int, 1: int, 2: string}> */
    public static function ratios(): array
    {
        return self::RATIOS;
    }

    public static function isValidFrame(?string $frame): bool
    {
        return $frame !== null && ($frame === 'original' || array_key_exists($frame, self::RATIOS));
    }

    /**
     * Returns the public-relative path to the cropped file, generating it
     * first if needed. Returns null when the caller should fall back to
     * the original master — no frame requested, an invalid/unrecognized
     * key, a video (cropping needs real re-encoding we haven't built for
     * that case), missing dimensions, or the crop encode failing — a
     * framing hiccup must never block a paid download.
     */
    public function getFramedPath(Upload $upload, ?string $frame): ?string
    {
        if ($upload->content_type === 'video') {
            return null;
        }

        if (! $frame || $frame === 'original' || ! array_key_exists($frame, self::RATIOS)) {
            return null;
        }

        $sourcePath = public_path($upload->file_path);
        if (! is_file($sourcePath)) {
            return null;
        }

        [$displayWidth, $displayHeight, $rotationFilter] = $this->displayDimensions($upload, $sourcePath);
        if ($displayWidth <= 0 || $displayHeight <= 0) {
            return null;
        }

        $extension = pathinfo($upload->file_path, PATHINFO_EXTENSION) ?: 'jpg';
        $relativePath = self::CACHE_DIR . "/{$upload->id}_" . str_replace(':', '-', $frame) . ".{$extension}";
        $outputPath = public_path($relativePath);

        if (is_file($outputPath) && filesize($outputPath) > 0) {
            return $relativePath;
        }

        $ffmpeg = config('media.ffmpeg_path');
        if (! $ffmpeg || ! is_file($ffmpeg)) {
            Log::warning('Download frame skipped: FFmpeg binary not found', ['path' => $ffmpeg]);
            return null;
        }

        File::ensureDirectoryExists(public_path(self::CACHE_DIR));

        // Same atomic-rename pattern as the other media caches — a
        // concurrent request must never see a half-written "framed" file.
        $tempPath = public_path(self::CACHE_DIR . "/{$upload->id}_" . str_replace(':', '-', $frame) . '.tmp-' . bin2hex(random_bytes(6)) . ".{$extension}");

        [$ratioW, $ratioH] = self::RATIOS[$frame];
        [$cropWidth, $cropHeight, $cropX, $cropY] = $this->centeredCrop($displayWidth, $displayHeight, $ratioW, $ratioH);

        $cropFilter = "crop={$cropWidth}:{$cropHeight}:{$cropX}:{$cropY}";
        $filter = $rotationFilter ? "{$rotationFilter},{$cropFilter}" : $cropFilter;

        $process = new Process([$ffmpeg, '-y', '-i', $sourcePath, '-vf', $filter, '-q:v', '2', $tempPath]);
        $process->setTimeout(60);
        $process->run();

        if (! $process->isSuccessful() || ! is_file($tempPath) || filesize($tempPath) === 0) {
            Log::warning('Download frame encode failed', [
                'upload_id' => $upload->id,
                'frame' => $frame,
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
            Log::warning('Download frame cache rename failed', ['upload_id' => $upload->id, 'frame' => $frame]);
            return null;
        }

        return $relativePath;
    }

    /** Deletes every cached frame for an upload — used when the source file is replaced. */
    public function forget(Upload $upload): void
    {
        $extension = pathinfo($upload->file_path, PATHINFO_EXTENSION) ?: 'jpg';
        foreach (array_keys(self::RATIOS) as $frame) {
            $path = public_path(self::CACHE_DIR . "/{$upload->id}_" . str_replace(':', '-', $frame) . ".{$extension}");
            if (is_file($path)) {
                @unlink($path);
            }
        }
    }

    /**
     * The largest centered rectangle matching ratioW:ratioH that fits
     * inside a width×height frame.
     *
     * @return array{0: int, 1: int, 2: int, 3: int} [cropWidth, cropHeight, x, y]
     */
    private function centeredCrop(int $width, int $height, int $ratioW, int $ratioH): array
    {
        $targetRatio = $ratioW / $ratioH;
        $sourceRatio = $width / $height;

        if ($targetRatio > $sourceRatio) {
            // Target is relatively wider than the source — width is the
            // constraining dimension, height gets cropped top/bottom.
            $cropWidth = $width;
            $cropHeight = (int) round($width / $targetRatio);
        } else {
            $cropHeight = $height;
            $cropWidth = (int) round($height * $targetRatio);
        }

        $x = (int) floor(($width - $cropWidth) / 2);
        $y = (int) floor(($height - $cropHeight) / 2);

        return [$cropWidth, $cropHeight, $x, $y];
    }

    /**
     * The dimensions the crop math must target, and the EXIF pre-rotation
     * filter — a source with a 90°/270° EXIF orientation tag has display
     * dimensions swapped relative to the raw file on disk, and the DB's
     * width/height columns aren't guaranteed to already reflect that, so
     * this re-derives from the actual file rather than trusting them blindly.
     *
     * @return array{0: int, 1: int, 2: ?string}
     */
    private function displayDimensions(Upload $upload, string $sourcePath): array
    {
        $rotationFilter = $this->exifRotationFilter($sourcePath);
        $swapped = in_array($rotationFilter, ['transpose=0', 'transpose=1', 'transpose=2', 'transpose=3'], true);

        $size = @getimagesize($sourcePath);
        $rawWidth = $size[0] ?? ($upload->width ?: 0);
        $rawHeight = $size[1] ?? ($upload->height ?: 0);

        return $swapped ? [$rawHeight, $rawWidth, $rotationFilter] : [$rawWidth, $rawHeight, $rotationFilter];
    }

    /** Same EXIF-orientation handling as ImageThumbnailService/WatermarkService — see those for why this is necessary. */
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
