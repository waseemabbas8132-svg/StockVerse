<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payout extends Model
{
    protected $fillable = ['contributor_id', 'amount', 'currency', 'note', 'paid_at'];

    protected $casts = [
        'amount' => 'float',
        'paid_at' => 'datetime',
    ];

    public function contributor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'contributor_id');
    }
}
