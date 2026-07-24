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
 * Runs the AI review for a single upload in the background.
 *
 * Only the upload id is serialized (not the whole model) so the job stays small
 * and always operates on fresh data. All logic is delegated to AiReviewService.
 */
class ReviewUploadedImageJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    public int $tries = 2;
    public int $timeout = 180;
    public int $backoff = 20;

    public function __construct(
        public readonly int $uploadId,
        public readonly bool $finalize = true,
    ) {
        // Pin to a real (async) queue connection so the review never runs inline
        // during the upload request, even while the global QUEUE_CONNECTION stays
        // "sync" for existing flows (mail, etc.).
        $this->onConnection(config('ai.review.queue_connection', 'database'));
    }

    public function handle(AiReviewService $service): void
    {
        $service->reviewById($this->uploadId, $this->finalize);
    }

    /** Ensure a permanently failed review never strands the upload in "reviewing". */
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
