<?php

namespace App\Services\Media;

use App\Models\Upload;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Process;

/**
 * Fast, read-only enrichment for a freshly uploaded video — technical
 * metadata (resolution/fps/duration/codec/bitrate) via a single `ffprobe`
 * call, plus a first-frame thumbnail. Deliberately separate from the full AI
 * review pipeline (ProcessUploadedVideoJob), which only runs on Submit and
 * can take minutes on 4K footage — this runs immediately at upload time so
 * the contributor sees real numbers and a real preview (and AIReviewCard has
 * a frame to request keyword/title/description suggestions from) before
 * ever committing to Submit. It never touches status/review_status —
 * approve/reject stays exclusively Submit-triggered.
 *
 * Extracts both the 480px-wide grid thumbnail and the 1200px-wide
 * detail-page preview (same two renditions ImageThumbnailService produces
 * for photos, both aspect-preserving — no crop) from a single decoded
 * frame, as WebP. NOT delegated to ImageThumbnailService itself —
 * that service's FFmpeg command has no `-vframes 1`, which FFmpeg tolerates
 * for a single-frame image source (Illustration/Vector rasterizing) but
 * rejects for a genuine multi-frame video ("Could not get frame filename
 * number 2 from pattern ... Use '-frames:v 1' for a single image"). This
 * uses the same cache path/atomic-rename pattern with that flag added.
 */
class VideoMetadataService
{
    private const THUMBNAIL_CACHE_DIR = 'uploads/thumbnails';
    private const PREVIEW_CACHE_DIR = 'uploads/previews';
    private const THUMBNAIL_MAX_WIDTH = 480;
    private const PREVIEW_MAX_WIDTH = 1200;
    private const THUMBNAIL_QUALITY = '75';
    private const PREVIEW_QUALITY = '82';
    private const BLUR_WIDTH = 24;
    private const BLUR_QUALITY = '8';

    public function extract(Upload $upload): void
    {
        $thumbnailScale = 'scale=' . self::THUMBNAIL_MAX_WIDTH . ':-2:force_original_aspect_ratio=decrease:flags=lanczos';
        $previewScale = 'scale=' . self::PREVIEW_MAX_WIDTH . ':-2:force_original_aspect_ratio=decrease:flags=lanczos';

        $thumbnailPath = $this->extractFrame($upload, self::THUMBNAIL_CACHE_DIR, $thumbnailScale, self::THUMBNAIL_QUALITY);
        $previewPath = $this->extractFrame($upload, self::PREVIEW_CACHE_DIR, $previewScale, self::PREVIEW_QUALITY);
        $blurDataUri = $this->extractBlurPlaceholder($upload);
        if ($thumbnailPath || $previewPath || $blurDataUri) {
            $upload->forceFill(array_filter([
                'thumbnail' => $thumbnailPath,
                'preview' => $previewPath,
                'thumbnail_blur' => $blurDataUri,
            ]))->saveQuietly();
        }

        $ffprobe = config('media.ffprobe_path');
        if (! $ffprobe || ! is_file($ffprobe)) {
            Log::warning('Video metadata extraction skipped: ffprobe binary not found', ['path' => $ffprobe]);

            return;
        }

        $sourcePath = public_path($upload->file_path);
        if (! is_file($sourcePath)) {
            return;
        }

        $process = new Process([
            $ffprobe, '-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', $sourcePath,
        ]);
        $process->setTimeout(30);
        $process->run();

        if (! $process->isSuccessful()) {
            Log::warning('ffprobe failed for video metadata extraction', [
                'upload_id' => $upload->id,
                'error' => $process->getErrorOutput(),
            ]);

            return;
        }

        $data = json_decode($process->getOutput(), true);
        if (! is_array($data)) {
            return;
        }

        $videoStream = collect($data['streams'] ?? [])->firstWhere('codec_type', 'video');
        if (! $videoStream) {
            return;
        }

        $upload->forceFill([
            'width' => $videoStream['width'] ?? null,
            'height' => $videoStream['height'] ?? null,
            'fps' => $this->parseFrameRate($videoStream['r_frame_rate'] ?? null),
            'duration' => isset($data['format']['duration']) ? (float) $data['format']['duration'] : null,
            'codec' => $videoStream['codec_name'] ?? null,
            'bitrate' => isset($data['format']['bit_rate']) ? (int) $data['format']['bit_rate'] : null,
        ])->saveQuietly();
    }

    private function extractFrame(Upload $upload, string $cacheDir, string $scale, string $quality): ?string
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
            Log::warning('Video frame extraction skipped: FFmpeg binary not found', ['path' => $ffmpeg]);

            return null;
        }

        File::ensureDirectoryExists(public_path($cacheDir));

        $tempPath = public_path("{$cacheDir}/{$upload->id}.tmp-" . bin2hex(random_bytes(6)) . '.webp');

        $process = new Process([$ffmpeg, '-y', '-i', $sourcePath, '-vf', $scale, '-c:v', 'libwebp', '-q:v', $quality, '-vframes', '1', $tempPath]);
        $process->setTimeout(60);
        $process->run();

        if (! $process->isSuccessful() || ! is_file($tempPath) || filesize($tempPath) === 0) {
            Log::warning('Video frame encode failed', [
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
            Log::warning('Video frame cache rename failed', ['upload_id' => $upload->id, 'cache_dir' => $cacheDir]);

            return null;
        }

        return $relativePath;
    }

    /** Same idea as ImageThumbnailService::getBlurPlaceholder() — a ~24px-wide base64 JPEG data URI. */
    private function extractBlurPlaceholder(Upload $upload): ?string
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
        $scale = 'scale=' . self::BLUR_WIDTH . ':-2';

        $process = new Process([$ffmpeg, '-y', '-i', $sourcePath, '-vf', $scale, '-q:v', self::BLUR_QUALITY, '-vframes', '1', $tempPath]);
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

    /** ffprobe reports frame rate as a fraction string like "30/1" or "30000/1001". */
    private function parseFrameRate(?string $raw): ?float
    {
        if (! $raw || ! str_contains($raw, '/')) {
            return $raw !== null ? (float) $raw : null;
        }

        [$numerator, $denominator] = array_map('floatval', explode('/', $raw, 2));

        return $denominator > 0 ? round($numerator / $denominator, 2) : null;
    }
}
