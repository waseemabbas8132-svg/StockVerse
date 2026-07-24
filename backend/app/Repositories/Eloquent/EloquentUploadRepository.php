<?php

namespace App\Repositories\Eloquent;

use App\Models\Upload;
use App\Repositories\Contracts\UploadRepositoryInterface;
use Illuminate\Support\Collection;

class EloquentUploadRepository implements UploadRepositoryInterface
{
    public function find(int $id): ?Upload
    {
        return Upload::find($id);
    }

    public function previousHashes(int $userId, int $excludeUploadId, int $limit): Collection
    {
        return Upload::query()
            ->where('user_id', $userId)
            ->where('id', '!=', $excludeUploadId)
            ->whereNotNull('phash')
            ->orderByDesc('id')
            ->limit($limit)
            ->pluck('phash');
    }

    public function update(Upload $upload, array $attributes): Upload
    {
        $upload->fill($attributes);
        $upload->save();

        return $upload;
    }
}
