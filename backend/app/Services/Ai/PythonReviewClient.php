<?php

namespace App\Services\Ai;

use Illuminate\Http\Client\Factory as HttpClient;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * Thin HTTP wrapper around the Python (FastAPI) review service.
 *
 * Single responsibility: transport. It knows how to POST an image path to the
 * Python service and return the decoded report — nothing about scoring or
 * persistence. Every request, response and failure is logged.
 */
class PythonReviewClient
{
    public function __construct(private readonly HttpClient $http)
    {
    }

    /**
     * @param array<int, string> $previousHashes
     * @param array<string, mixed>|null $metadata
     * @return array<string, mixed>
     */
    public function review(string $imagePath, array $previousHashes = [], ?int $uploadId = null, ?array $metadata = null): array
    {
        $baseUrl = rtrim((string) config('ai.review.url'), '/');
        $timeout = (int) config('ai.review.timeout', 120);
        $retries = (int) config('ai.review.retries', 2);

        Log::info('AI review request', [
            'upload_id' => $uploadId,
            'image_path' => $imagePath,
            'previous_hashes' => count($previousHashes),
            'url' => "{$baseUrl}/review",
        ]);

        $startedAt = microtime(true);

        try {
            $response = $this->http
                ->timeout($timeout)
                ->retry($retries, 1000, throw: false)
                ->acceptJson()
                ->post("{$baseUrl}/review", [
                    'image_path' => $imagePath,
                    'previous_hashes' => array_values($previousHashes),
                    'upload_id' => $uploadId,
                    'metadata' => $metadata,
                ]);
        } catch (\Throwable $exception) {
            Log::error('AI review connection failed', [
                'upload_id' => $uploadId,
                'error' => $exception->getMessage(),
            ]);

            throw new RuntimeException("AI review service unreachable: {$exception->getMessage()}", 0, $exception);
        }

        if ($response->failed()) {
            Log::error('AI review request failed', [
                'upload_id' => $uploadId,
                'status' => $response->status(),
                'body' => mb_substr($response->body(), 0, 500),
            ]);

            throw new RuntimeException(
                "AI review service returned {$response->status()}: {$response->body()}"
            );
        }

        $report = $response->json();

        Log::info('AI review response', [
            'upload_id' => $uploadId,
            'status' => $report['status'] ?? null,
            'overall_score' => $report['overall_score'] ?? null,
            'technical_score' => $report['technical_score'] ?? null,
            'duration_ms' => (int) round((microtime(true) - $startedAt) * 1000),
            'ai_processing_s' => $report['report']['processing_seconds'] ?? $report['processing_seconds'] ?? null,
        ]);

        return $report;
    }

    /**
     * Video counterpart of review(): POSTs the video path plus the directory
     * where the Python service should write the generated thumbnails.
     *
     * @param array<int, string> $previousHashes
     * @param array<string, mixed>|null $metadata
     * @return array<string, mixed>
     */
    public function reviewVideo(
        string $videoPath,
        array $previousHashes = [],
        ?int $uploadId = null,
        ?array $metadata = null,
        ?string $thumbnailDir = null,
        ?string $thumbnailBase = null,
    ): array {
        $baseUrl = rtrim((string) config('ai.review.url'), '/');
        $timeout = (int) config('ai.review.video_timeout', 900);
        $retries = (int) config('ai.review.retries', 2);

        Log::info('AI video review request', [
            'upload_id' => $uploadId,
            'video_path' => $videoPath,
            'previous_hashes' => count($previousHashes),
            'url' => "{$baseUrl}/review/video",
        ]);

        $startedAt = microtime(true);

        try {
            $response = $this->http
                ->timeout($timeout)
                ->retry($retries, 2000, throw: false)
                ->acceptJson()
                ->post("{$baseUrl}/review/video", [
                    'video_path' => $videoPath,
                    'previous_hashes' => array_values($previousHashes),
                    'upload_id' => $uploadId,
                    'metadata' => $metadata,
                    'thumbnail_dir' => $thumbnailDir,
                    'thumbnail_base' => $thumbnailBase,
                ]);
        } catch (\Throwable $exception) {
            Log::error('AI video review connection failed', [
                'upload_id' => $uploadId,
                'error' => $exception->getMessage(),
            ]);

            throw new RuntimeException("AI review service unreachable: {$exception->getMessage()}", 0, $exception);
        }

        if ($response->failed()) {
            Log::error('AI video review request failed', [
                'upload_id' => $uploadId,
                'status' => $response->status(),
                'body' => mb_substr($response->body(), 0, 500),
            ]);

            throw new RuntimeException(
                "AI review service returned {$response->status()}: {$response->body()}"
            );
        }

        $report = $response->json();

        Log::info('AI video review response', [
            'upload_id' => $uploadId,
            'status' => $report['status'] ?? null,
            'overall_score' => $report['overall_score'] ?? null,
            'duration_ms' => (int) round((microtime(true) - $startedAt) * 1000),
            'ai_processing_s' => $report['report']['processing_seconds'] ?? null,
        ]);

        return $report;
    }

    /**
     * Live pipeline stage for a running video review (queued → metadata →
     * early_checks → frame_sampling → fast_checks → ai_review → saving →
     * completed | failed). Returns null when nothing is recorded (review not
     * yet started, already finished and expired, or the AI service restarted)
     * — callers treat that as "no live progress to show", never as an error.
     *
     * @return array<string, mixed>|null
     */
    public function videoProgress(int $uploadId): ?array
    {
        $baseUrl = rtrim((string) config('ai.review.url'), '/');

        try {
            $response = $this->http->timeout(5)->get("{$baseUrl}/review/video/progress/{$uploadId}");
        } catch (\Throwable $exception) {
            Log::warning('AI video progress request failed', ['upload_id' => $uploadId, 'error' => $exception->getMessage()]);

            return null;
        }

        return $response->successful() ? $response->json() : null;
    }

    /**
     * Semantic (CLIP) embedding for the "Similar Images" feature. Returns
     * null on any failure (service down, CLIP unavailable, file missing) —
     * callers treat that as "no embedding for this upload yet", never fatal;
     * an image still publishes fine without one, it just won't surface in
     * similarity results until a later retry/backfill fills it in.
     *
     * @return array<int, float>|null
     */
    public function embed(string $imagePath, ?int $uploadId = null): ?array
    {
        $baseUrl = rtrim((string) config('ai.review.url'), '/');
        $timeout = (int) config('ai.review.timeout', 120);

        try {
            $response = $this->http
                ->timeout($timeout)
                ->acceptJson()
                ->post("{$baseUrl}/embed", ['image_path' => $imagePath]);
        } catch (\Throwable $exception) {
            Log::warning('AI embed connection failed', ['upload_id' => $uploadId, 'error' => $exception->getMessage()]);

            return null;
        }

        if ($response->failed()) {
            Log::warning('AI embed request failed', [
                'upload_id' => $uploadId,
                'status' => $response->status(),
                'body' => mb_substr($response->body(), 0, 500),
            ]);

            return null;
        }

        $body = $response->json();

        return ($body['available'] ?? false) ? ($body['embedding'] ?? null) : null;
    }

    /**
     * Fast, non-judgmental metadata suggestions (title/description/keywords)
     * for a draft that hasn't been through AI review yet — review only runs
     * on Submit now, so this is what powers "AI Suggested Keywords" before
     * that. Returns null on any failure (service down, file missing); the
     * caller falls back to showing no suggestions rather than erroring the
     * whole drawer over an optional nicety.
     *
     * @return array<string, mixed>|null
     */
    public function suggest(string $imagePath, ?int $uploadId = null): ?array
    {
        $baseUrl = rtrim((string) config('ai.review.url'), '/');
        $timeout = (int) config('ai.review.timeout', 120);

        try {
            $response = $this->http
                ->timeout($timeout)
                ->acceptJson()
                ->post("{$baseUrl}/suggest", ['image_path' => $imagePath, 'upload_id' => $uploadId]);
        } catch (\Throwable $exception) {
            Log::warning('AI suggest connection failed', ['upload_id' => $uploadId, 'error' => $exception->getMessage()]);

            return null;
        }

        if ($response->failed()) {
            Log::warning('AI suggest request failed', [
                'upload_id' => $uploadId,
                'status' => $response->status(),
                'body' => mb_substr($response->body(), 0, 500),
            ]);

            return null;
        }

        return $response->json();
    }

    /**
     * Minimal-latency safety screen (just the CLIP nsfw check, ~0.4s) — used
     * synchronously in the upload request itself (AuthController::
     * uploadAsset) so flagged content never even lands as a normal draft,
     * instead of only being caught later at Submit. On any failure (service
     * down, file issue) returns "not flagged" rather than blocking the
     * upload — an unreachable safety check must never itself become the
     * reason a legitimate upload fails; Submit-time review is still a
     * second, mandatory gate regardless.
     *
     * @return array{flagged: bool, flagged_categories: array<int, string>, available: bool}
     */
    public function safetyCheck(string $imagePath, ?int $uploadId = null): array
    {
        $baseUrl = rtrim((string) config('ai.review.url'), '/');

        try {
            $response = $this->http
                ->timeout(8)
                ->acceptJson()
                ->post("{$baseUrl}/safety-check", [
                    'image_path' => $imagePath,
                    'upload_id' => $uploadId,
                ]);
        } catch (\Throwable $exception) {
            Log::warning('Upload-time safety check connection failed', ['upload_id' => $uploadId, 'error' => $exception->getMessage()]);

            return ['flagged' => false, 'flagged_categories' => [], 'available' => false];
        }

        if ($response->failed()) {
            Log::warning('Upload-time safety check request failed', [
                'upload_id' => $uploadId,
                'status' => $response->status(),
                'body' => mb_substr($response->body(), 0, 500),
            ]);

            return ['flagged' => false, 'flagged_categories' => [], 'available' => false];
        }

        $body = $response->json();

        return [
            'flagged' => (bool) ($body['flagged'] ?? false),
            'flagged_categories' => $body['flagged_categories'] ?? [],
            'available' => (bool) ($body['available'] ?? false),
        ];
    }

    /**
     * Video counterpart of safetyCheck() — the Python side extracts a
     * single frame near the start (not the full multi-frame pipeline) and
     * runs the same CLIP check. Longer timeout than the image version to
     * cover ffmpeg's frame-extraction step; same fail-open behavior.
     *
     * @return array{flagged: bool, flagged_categories: array<int, string>, available: bool}
     */
    public function safetyCheckVideo(string $videoPath, ?int $uploadId = null): array
    {
        $baseUrl = rtrim((string) config('ai.review.url'), '/');

        try {
            $response = $this->http
                ->timeout(20)
                ->acceptJson()
                ->post("{$baseUrl}/safety-check-video", [
                    'video_path' => $videoPath,
                    'upload_id' => $uploadId,
                ]);
        } catch (\Throwable $exception) {
            Log::warning('Upload-time video safety check connection failed', ['upload_id' => $uploadId, 'error' => $exception->getMessage()]);

            return ['flagged' => false, 'flagged_categories' => [], 'available' => false];
        }

        if ($response->failed()) {
            Log::warning('Upload-time video safety check request failed', [
                'upload_id' => $uploadId,
                'status' => $response->status(),
                'body' => mb_substr($response->body(), 0, 500),
            ]);

            return ['flagged' => false, 'flagged_categories' => [], 'available' => false];
        }

        $body = $response->json();

        return [
            'flagged' => (bool) ($body['flagged'] ?? false),
            'flagged_categories' => $body['flagged_categories'] ?? [],
            'available' => (bool) ($body['available'] ?? false),
        ];
    }

    public function isHealthy(): bool
    {
        try {
            $baseUrl = rtrim((string) config('ai.review.url'), '/');

            return $this->http->timeout(5)->get("{$baseUrl}/health")->successful();
        } catch (\Throwable) {
            return false;
        }
    }
}
