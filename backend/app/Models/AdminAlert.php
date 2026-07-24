<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One item in admin's own notification feed — see migration for rationale. */
class AdminAlert extends Model
{
    protected $fillable = ['type', 'upload_id', 'message', 'read_at'];

    protected $casts = [
        'read_at' => 'datetime',
    ];

    public function upload()
    {
        return $this->belongsTo(Upload::class);
    }
}
