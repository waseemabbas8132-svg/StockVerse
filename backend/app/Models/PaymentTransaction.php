<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Immutable audit log of every gateway interaction (initiate/callback/verify). */
class PaymentTransaction extends Model
{
    protected $fillable = ['payment_id', 'type', 'payload', 'hash_valid', 'gateway_transaction_id'];

    protected $casts = [
        'payload' => 'array',
        'hash_valid' => 'boolean',
    ];

    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class);
    }
}
