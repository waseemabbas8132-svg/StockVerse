<?php

namespace App\Console\Commands;

use App\Models\Upload;
use App\Services\Media\ImageThumbnailService;
use App\Services\Media\VideoMetadataService;
use Illuminate\Console\Command;

/**
 * One-time (re-runnable) backfill for uploads that predate the
 * thumbnail/preview pipeline (ExtractImageThumbnailJob/ExtractVideoMetadataJob
 * only run for uploads created AFTER that code shipped) — without this,
 * older items keep serving their full-resolution original in the grid
 * forever, since nothing else ever re-triggers generation for them.
 * Safe to re-run: getThumbnailPath()/getPreviewPath()/extract() are all
 * cache-hit no-ops for anything already generated.
 */
class BackfillThumbnails extends Command
{
    protected $signature = 'media:backfill-thumbnails {--only= : Comma-separated content_type filter, e.g. image,video}';
    protected $description = 'Generate missing thumbnail/preview renditions for uploads that predate the thumbnail pipeline';

    public function handle(ImageThumbnailService $images, VideoMetadataService $videos): int
    {
        $types = $this->option('only') ? explode(',', $this->option('only')) : null;

        $query = Upload::query()->where(function ($q) {
            $q->whereNull('thumbnail')->orWhereNull('preview')->orWhereNull('thumbnail_blur');
        });
        if ($types) {
            $query->whereIn('content_type', $types);
        }

        $total = $query->count();
        if ($total === 0) {
            $this->info('Nothing to backfill — every upload already has a thumbnail and preview.');

            return self::SUCCESS;
        }

        $this->info("Backfilling {$total} upload(s)...");
        $bar = $this->output->createProgressBar($total);
        $done = 0;
        $failed = 0;

        $query->orderBy('id')->chunkById(50, function ($chunk) use ($images, $videos, $bar, &$done, &$failed) {
            foreach ($chunk as $upload) {
                try {
                    if ($upload->isVideo()) {
                        $videos->extract($upload);
                    } else {
                        $thumbnail = $images->getThumbnailPath($upload);
                        $preview = $images->getPreviewPath($upload);
                        $blur = $images->getBlurPlaceholder($upload);
                        $upload->forceFill(array_filter([
                            'thumbnail' => $thumbnail,
                            'preview' => $preview,
                            'thumbnail_blur' => $blur,
                        ]))->saveQuietly();
                    }
                    $done++;
                } catch (\Throwable $e) {
                    $failed++;
                    $this->newLine();
                    $this->error("Upload {$upload->id} failed: {$e->getMessage()}");
                }
                $bar->advance();
            }
        });

        $bar->finish();
        $this->newLine(2);
        $this->info("Done. {$done} succeeded, {$failed} failed.");

        return self::SUCCESS;
    }
}
