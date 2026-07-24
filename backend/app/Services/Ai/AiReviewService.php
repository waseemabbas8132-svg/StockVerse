<?php

namespace App\Services\Ai;

use App\Models\Upload;
use App\Repositories\Contracts\UploadRepositoryInterface;
use App\Services\Media\ImageThumbnailService;
use App\Services\Media\WatermarkService;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * Orchestrates a single image review:
 *   1. mark the upload as "reviewing"
 *   2. gather the contributor's previous phashes (duplicate detection)
 *   3. call the Python service
 *   4. persist the report + final status
 *
 * All collaborators are injected (DIP) so the service is trivially testable and
 * the controller/job stay free of business logic.
 */
class AiReviewService
{
    public function __construct(
        private readonly PythonReviewClient $client,
        private readonly ReviewReportService $reportService,
        private readonly UploadRepositoryInterface $uploads,
        private readonly ImageThumbnailService $thumbnails,
        private readonly WatermarkService $watermarkService,
    ) {
    }

    public function reviewById(int $uploadId, bool $finalize = true): void
    {
        $upload = $this->uploads->find($uploadId);
        if ($upload === null) {
            return; // upload was deleted before the job ran — nothing to do.
        }

        $this->review($upload, $finalize);
    }

    /**
     * @param bool $finalize false = pre-review right after upload (no metadata
     *                       requirement, approved does NOT publish); true =
     *                       final review after Submit (approved publishes).
     */
    public function review(Upload $upload, bool $finalize = true): Upload
    {
        $absolutePath = public_path($upload->file_path);
        if (! is_file($absolutePath)) {
            Log::warning('AI review skipped — file missing', ['upload_id' => $upload->id, 'path' => $absolutePath]);

            return $this->reportService->markPendingAi($upload, "File missing: {$absolutePath}");
        }

        $startedAt = microtime(true);
        Log::info('AI review started', ['upload_id' => $upload->id, 'finalize' => $finalize]);
        $this->reportService->markReviewing($upload);

        // Marketplace-grid/preview thumbnail — videos get theirs from the
        // Python pipeline below; images get a resized+compressed copy here
        // so the catalog never ships a multi-MB original. Cheap/idempotent:
        // a cache hit on the second (finalize) review call is a no-op.
        if (! $upload->isVideo()) {
            $thumbnailPath = $this->thumbnails->getThumbnailPath($upload);
            if ($thumbnailPath && $upload->thumbnail !== $thumbnailPath) {
                $upload->forceFill(['thumbnail' => $thumbnailPath])->save();
            }

            $previewPath = $this->thumbnails->getPreviewPath($upload);
            if ($previewPath && $upload->preview !== $previewPath) {
                $upload->forceFill(['preview' => $previewPath])->save();
            }

            // Belt-and-suspenders: ExtractImageThumbnailJob already generates
            // this at upload time, but a fallback here means a blur
            // placeholder never permanently stays missing just because that
            // earlier job happened to fail.
            if (! $upload->thumbnail_blur) {
                $blurDataUri = $this->thumbnails->getBlurPlaceholder($upload);
                if ($blurDataUri) {
                    $upload->forceFill(['thumbnail_blur' => $blurDataUri])->save();
                }
            }

            // Pre-warm both watermarked sizes so the first customer to view
            // this once it's published never pays the encode delay — every
            // marketplace preview must show the watermark (see
            // PublishedImageResource), grid thumbnail and detail-page hero alike.
            if ($thumbnailPath) {
                $this->watermarkService->getWatermarkedPreviewPath($upload, $thumbnailPath, 'thumbnail');
            }
            if ($previewPath) {
                $this->watermarkService->getWatermarkedPreviewPath($upload, $previewPath, 'preview');
            }
        }

        // Semantic embedding for "Similar Images" — only needed once the
        // upload could actually be published (finalize=true), so a fresh
        // upload's instant pre-review isn't slowed down by an extra AI call.
        if ($finalize && ! $upload->isVideo()) {
            $embedding = $this->client->embed($absolutePath, $upload->id);
            if ($embedding !== null) {
                $upload->forceFill(['embedding' => $embedding])->save();
            }
        }

        $lookback = (int) config('ai.review.duplicate_lookback', 500);
        $previousHashes = $this->uploads
            ->previousHashes($upload->user_id, $upload->id, $lookback)
            ->all();

        // Metadata validation only applies to the final (Submit) review — a
        // fresh upload has no metadata yet and must not be judged on it.
        //
        // IMPORTANT: when finalize=true but no UploadMetadata row exists at
        // all (e.g. a review re-queued without ever going through Submit),
        // `$upload->metadata?->only(...)` evaluates to null via the
        // null-safe operator — and null is indistinguishable, on the Python
        // side, from "pre-review, not yet judged" (which skips validation
        // with a neutral pass). That silently let content with ZERO title/
        // description/category/keywords reach "published". A finalize=true
        // review must always send an (possibly all-empty) array so missing
        // fields score as missing, never as "not applicable".
        $metadata = $finalize
            ? ($upload->metadata?->only(['title', 'description', 'keywords', 'category']) ?? [
                'title' => '', 'description' => '', 'keywords' => '', 'category' => '',
            ])
            : null;

        try {
            if ($upload->isVideo()) {
                $report = $this->client->reviewVideo(
                    $absolutePath,
                    $previousHashes,
                    $upload->id,
                    $metadata,
                    $this->thumbnailDirectory(),
                    "video_{$upload->id}_" . time(),
                );
            } else {
                $report = $this->client->review($absolutePath, $previousHashes, $upload->id, $metadata);
            }
        } catch (RuntimeException $exception) {
            // AI service offline/unreachable — never crash the flow; park as pending_ai.
            return $this->reportService->markPendingAi($upload, $exception->getMessage());
        }

        // The Python service nests the full breakdown under "report"; fall back
        // to the top-level payload if the shape ever changes.
        $normalized = $report['report'] ?? $report;

        $stored = $this->reportService->store($upload, $normalized, $finalize);

        Log::info('AI review completed', [
            'upload_id' => $upload->id,
            'finalize' => $finalize,
            'review_status' => $stored->review_status,
            'overall_score' => $stored->overall_score,
            'total_ms' => (int) round((microtime(true) - $startedAt) * 1000),
        ]);

        return $stored;
    }

    /**
     * Absolute directory (created on demand) where the Python service writes
     * video thumbnails/previews — lives under public/ so results are servable.
     */
    private function thumbnailDirectory(): string
    {
        $directory = public_path(config('ai.video.thumbnail_dir', 'uploads/thumbnails'));

        if (! is_dir($directory)) {
            mkdir($directory, 0755, true);
        }

        return $directory;
    }
}
