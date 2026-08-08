<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Release extends Model
{
    protected $fillable = [
        'contributor_id', 'type', 'subject_name', 'file_path', 'notes',
        'model_ethnicity', 'model_age_range', 'model_gender',
    ];

    public function contributor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'contributor_id');
    }

    public function uploads(): BelongsToMany
    {
        return $this->belongsToMany(Upload::class, 'release_upload')->withTimestamps();
    }
}
