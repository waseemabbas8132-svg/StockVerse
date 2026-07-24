<?php

namespace App\Repositories\Contracts;

use App\Models\Upload;
use Illuminate\Support\Collection;

interface UploadRepositoryInterface
{
    public function find(int $id): ?Upload;

    /**
     * Perceptual hashes of a contributor's other uploads, for duplicate detection.
     *
     * @return Collection<int, string>
     */
    public function previousHashes(int $userId, int $excludeUploadId, int $limit): Collection;

    /**
     * Persist arbitrary review columns on an upload.
     *
     * @param array<string, mixed> $attributes
     */
    public function update(Upload $upload, array $attributes): Upload;
}
