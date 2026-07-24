<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Order extends Model
{
    public const STATUS_PENDING = 'pending';
    public const STATUS_COMPLETED = 'completed';
    public const STATUS_CANCELLED = 'cancelled';

    protected $fillable = [
        'customer_id', 'contributor_id', 'upload_id', 'plan_id',
        'amount', 'platform_fee', 'tax', 'total', 'currency',
        'merchant_reference', 'order_status', 'download_count',
    ];

    protected $casts = [
        'amount' => 'float',
        'platform_fee' => 'float',
        'tax' => 'float',
        'total' => 'float',
        'download_count' => 'integer',
    ];

    public function customer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'customer_id');
    }

    public function contributor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'contributor_id');
    }

    public function upload(): BelongsTo
    {
        return $this->belongsTo(Upload::class);
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    public function payment(): HasOne
    {
        return $this->hasOne(Payment::class)->latestOfMany();
    }

    public function isPaid(): bool
    {
        return $this->payment?->payment_status === Payment::STATUS_PAID;
    }

    /**
     * A download someone actually paid for — either a direct purchase
     * (amount > 0) or a plan-pool unlock (amount 0, but backed by a real
     * plan purchase). Only the free trial falls outside this.
     */
    public function isPaidDownload(): bool
    {
        return $this->amount > 0 || $this->payment?->payment_method === 'plan-pool';
    }

    public function downloadsRemaining(): ?int
    {
        $limit = $this->plan?->download_limit;

        return $limit === null ? null : max(0, $limit - $this->download_count);
    }
}
