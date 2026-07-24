<?php

namespace App\Jobs;

use App\Services\Ai\AiReviewService;
use App\Services\Ai\ReviewReportService;
use App\Repositories\Contracts\UploadRepositoryInterface;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Throwable;

/**
 * Video counterpart of ReviewUploadedImageJob.
 *
 * One background job covers the whole pipeline the Python service performs in
 * a single call: metadata extraction (FFprobe), frame sampling, thumbnail +
 * preview generation and the per-frame AI review. Only the timeout differs —
 * decoding ~60 frames of 4K footage is far slower than a single image, so
 * videos get their own job class instead of stretching the image job's limits.
 */
class ProcessUploadedVideoJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    public int $tries = 2;
    public int $timeout = 960;
    public int $backoff = 30;

    public function __construct(
        public readonly int $uploadId,
        public readonly bool $finalize = true,
    ) {
        // Same dedicated async connection as the image review job.
        $this->onConnection(config('ai.review.queue_connection', 'database'));
    }

    public function handle(AiReviewService $service): void
    {
        $service->reviewById($this->uploadId, $this->finalize);
    }

    /** Ensure a permanently failed review never strands the video in "processing". */
    public function failed(Throwable $exception): void
    {
        /** @var UploadRepositoryInterface $uploads */
        $uploads = app(UploadRepositoryInterface::class);
        $upload = $uploads->find($this->uploadId);

        if ($upload !== null) {
            app(ReviewReportService::class)->markPendingAi($upload, $exception->getMessage());
        }
    }
}
