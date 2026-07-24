<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Collection extends Model
{
    protected $fillable = ['contributor_id', 'name', 'description', 'cover_upload_id'];

    public function contributor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'contributor_id');
    }

    public function uploads(): BelongsToMany
    {
        return $this->belongsToMany(Upload::class, 'collection_upload')->withTimestamps();
    }

    public function coverUpload(): BelongsTo
    {
        return $this->belongsTo(Upload::class, 'cover_upload_id');
    }
}
