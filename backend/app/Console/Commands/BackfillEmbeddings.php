<?php

namespace App\Console\Commands;

use App\Models\Upload;
use App\Services\Ai\PythonReviewClient;
use Illuminate\Console\Command;

/**
 * One-off backfill: computes CLIP embeddings for published images that
 * predate the "Similar Images" feature (uploads reviewed before the
 * /embed pipeline existed never got one). Safe to re-run — only touches
 * rows where embedding is still null.
 */
class BackfillEmbeddings extends Command
{
    protected $signature = 'ai:backfill-embeddings';

    protected $description = 'Compute and persist CLIP embeddings for published images missing one';

    public function handle(PythonReviewClient $client): int
    {
        $uploads = Upload::query()
            ->where('status', 'published')
            ->where('content_type', '!=', 'video')
            ->whereNull('embedding')
            ->get();

        $this->info("To backfill: {$uploads->count()}");

        $ok = 0;
        $fail = 0;

        foreach ($uploads as $upload) {
            $absolutePath = public_path($upload->file_path);
            if (! is_file($absolutePath)) {
                $this->warn("Missing file for upload {$upload->id}: {$absolutePath}");
                $fail++;
                continue;
            }

            $embedding = $client->embed($absolutePath, $upload->id);
            if ($embedding !== null) {
                $upload->forceFill(['embedding' => $embedding])->save();
                $ok++;
                $this->line("Upload {$upload->id}: embedded ({$ok}/{$uploads->count()})");
            } else {
                $fail++;
                $this->warn("Upload {$upload->id}: embedding failed");
            }
        }

        $this->info("Backfilled: {$ok}, Failed: {$fail}");

        return self::SUCCESS;
    }
}
