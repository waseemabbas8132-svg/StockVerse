<?php

namespace App\Jobs;

use App\Models\Upload;
use App\Services\Media\VideoMetadataService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

/**
 * Lightweight companion to ProcessUploadedVideoJob — a single `ffprobe` call
 * (no frame decoding/AI), dispatched right at upload time so the contributor
 * sees real resolution/fps/duration/codec numbers while filling in details,
 * long before Submit ever triggers the full review.
 */
class ExtractVideoMetadataJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    public int $tries = 1;
    public int $timeout = 30;

    public function __construct(public readonly int $uploadId)
    {
        $this->onConnection(config('ai.review.queue_connection', 'database'));
    }

    public function handle(VideoMetadataService $service): void
    {
        $upload = Upload::find($this->uploadId);
        if ($upload) {
            $service->extract($upload);
        }
    }
}
