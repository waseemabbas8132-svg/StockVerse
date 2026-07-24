<?php

namespace App\Observers;

use App\Jobs\ExtractImageThumbnailJob;
use App\Jobs\ExtractVideoMetadataJob;
use App\Jobs\ProcessUploadedVideoJob;
use App\Jobs\ReviewUploadedImageJob;
use App\Models\Upload;
use App\Services\Ai\ReviewReportService;
use App\Services\Media\ArtworkQualityGate;
use App\Services\Media\DownloadFrameService;
use App\Services\Media\ImageThumbnailService;
use App\Services\Media\WatermarkService;

/**
 * AI review trigger: review only runs once, on final Submit.
 *
 * Uploading (or replacing a file) never dispatches AI review on its own
 * anymore — a fresh upload just sits as a draft with no review_status
 * verdict until the contributor clicks Submit (status → "submitted"),
 * which is the ONLY thing that dispatches a review job. This matches the
 * contributor-facing status model: not-yet-submitted content is either
 * "Action Required" (no metadata saved yet) or "Saved Content" (metadata
 * saved, still waiting on Submit) — neither state involves the AI at all.
 *
 * Using a model observer keeps the controllers completely thin.
 *
 * Dispatch modes (config ai.review.dispatch):
 *  - "after_response" (default): runs right after the HTTP response is sent —
 *    no queue worker required (local/dev).
 *  - "queue": pushed to the database queue for `php artisan queue:work database`.
 */
class UploadObserver
{
    /**
     * Fires once, right at upload. Deliberately NOT the AI review trigger
     * (see updated() below) — just a fast thumbnail/metadata generation so
     * the contributor sees a real preview (and, for video, real resolution/
     * fps/duration/codec numbers) immediately in their portfolio grid,
     * without waiting on (or paying the compute cost of) the full pipeline
     * for a draft that might never even get submitted.
     */
    public function created(Upload $upload): void
    {
        $queued = config('ai.review.dispatch', 'after_response') === 'queue';

        if ($upload->isVideo()) {
            $queued ? ExtractVideoMetadataJob::dispatch($upload->id) : ExtractVideoMetadataJob::dispatchAfterResponse($upload->id);

            return;
        }

        $queued ? ExtractImageThumbnailJob::dispatch($upload->id) : ExtractImageThumbnailJob::dispatchAfterResponse($upload->id);
    }

    public function updated(Upload $upload): void
    {
        if ($upload->wasChanged('status') && $upload->status === 'submitted') {
            // Illustration/Vector don't run through the full photo/video AI
            // pipeline (no duplicate/NSFW/quality scoring exists for this
            // content yet) — instead ArtworkQualityGate does a quick
            // technical-only pass/fail check (corrupted file, blank canvas,
            // empty SVG) and that verdict goes straight through the same
            // ReviewReportService the real AI/admin decisions use, so a
            // normal, passable upload auto-publishes immediately and only a
            // clearly broken one gets rejected — no manual_review queue.
            if ($upload->skipsAiReview()) {
                // AiReviewService normally generates these; skipping the
                // full pipeline means nothing else will, so do it here
                // instead — best-effort (both already gracefully return null
                // on failure): FFmpeg can rasterize Illustration files
                // (plain JPG/PNG/WEBP) reliably, but a genuine vector file
                // (EPS/AI) may not decode into a preview depending on the
                // FFmpeg build, in which case the catalog just falls back to
                // showing a placeholder, same as any other thumbnail miss.
                $thumbnails = app(ImageThumbnailService::class);
                $thumbnailPath = $thumbnails->getThumbnailPath($upload);
                if ($thumbnailPath) {
                    $upload->thumbnail = $thumbnailPath;
                }
                $previewPath = $thumbnails->getPreviewPath($upload);
                if ($previewPath) {
                    $upload->preview = $previewPath;
                }
                if (! $upload->thumbnail_blur) {
                    $blurDataUri = $thumbnails->getBlurPlaceholder($upload);
                    if ($blurDataUri) {
                        $upload->thumbnail_blur = $blurDataUri;
                    }
                }
                $watermarkService = app(WatermarkService::class);
                if ($thumbnailPath) {
                    $watermarkService->getWatermarkedPreviewPath($upload, $thumbnailPath, 'thumbnail');
                }
                if ($previewPath) {
                    $watermarkService->getWatermarkedPreviewPath($upload, $previewPath, 'preview');
                }

                $report = app(ArtworkQualityGate::class)->evaluate($upload);
                app(ReviewReportService::class)->store($upload, $report, finalize: true);

                return;
            }

            $this->dispatchReview($upload, finalize: true);

            return;
        }

        // A replaced file invalidates any previous review, but does NOT
        // trigger a new one on its own — the contributor still has to
        // (re-)submit for the new file to actually be reviewed. This just
        // clears stale cached renditions so they regenerate from the new file.
        if ($upload->wasChanged('file_path')) {
            if (! $upload->isVideo()) {
                app(ImageThumbnailService::class)->forget($upload);
            }
            app(WatermarkService::class)->forget($upload);
            app(DownloadFrameService::class)->forget($upload);
        }
    }

    private function dispatchReview(Upload $upload, bool $finalize): void
    {
        if (! config('ai.review.enabled', true)) {
            return;
        }

        // Videos run through their own job (longer timeout: FFprobe metadata,
        // frame sampling, thumbnails and per-frame AI happen in one review call).
        $job = $upload->isVideo() ? ProcessUploadedVideoJob::class : ReviewUploadedImageJob::class;

        if (config('ai.review.dispatch', 'after_response') === 'queue') {
            $job::dispatch($upload->id, $finalize);

            return;
        }

        $job::dispatchAfterResponse($upload->id, $finalize);
    }
}
