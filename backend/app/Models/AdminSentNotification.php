<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Audit-log row for one admin "send notification" action — see migration for rationale. */
class AdminSentNotification extends Model
{
    protected $fillable = [
        'subject',
        'message',
        'broadcast',
        'user_id',
        'recipient_name',
        'recipient_email',
        'recipient_count',
    ];

    protected $casts = [
        'broadcast' => 'boolean',
    ];
}
