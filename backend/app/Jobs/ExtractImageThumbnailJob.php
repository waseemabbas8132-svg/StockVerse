<?php

namespace App\Jobs;

use App\Models\Upload;
use App\Services\Media\ImageThumbnailService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

/**
 * Same idea as ExtractVideoMetadataJob but for Image/Illustration/Vector —
 * generates the 480x270 grid thumbnail (and the 1200px preview) right at
 * upload time, not deferred until AI review/Submit, so a freshly uploaded
 * item shows a real thumbnail in the contributor's portfolio grid
 * immediately instead of falling back to the full-resolution original.
 */
class ExtractImageThumbnailJob implements ShouldQueue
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

    public function handle(ImageThumbnailService $service): void
    {
        $upload = Upload::find($this->uploadId);
        if (! $upload) {
            return;
        }

        $thumbnailPath = $service->getThumbnailPath($upload);
        $previewPath = $service->getPreviewPath($upload);
        $blurDataUri = $service->getBlurPlaceholder($upload);

        $upload->forceFill(array_filter([
            'thumbnail' => $thumbnailPath,
            'preview' => $previewPath,
            'thumbnail_blur' => $blurDataUri,
        ]))->saveQuietly();
    }
}
