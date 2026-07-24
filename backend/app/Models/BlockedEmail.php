<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BlockedEmail extends Model
{
    protected $fillable = ['email', 'reason', 'blocked_at'];

    protected $casts = [
        'blocked_at' => 'datetime',
    ];
}
