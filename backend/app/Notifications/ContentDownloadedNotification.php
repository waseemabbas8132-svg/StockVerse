<?php

namespace App\Notifications;

use App\Models\Order;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

/**
 * Fires to the CONTRIBUTOR every time a customer actually downloads their
 * content (not just purchases it) — database/bell only, no mail, since a
 * plan with multiple downloads could trigger this several times per order
 * and emailing on every single one would be spammy.
 */
class ContentDownloadedNotification extends Notification
{
    use Queueable;

    public function __construct(
        private readonly Order $order,
        private readonly float $earningAmount,
    ) {
    }

    /** @return array<int, string> */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        $upload = $this->order->upload;

        return [
            'type' => 'content_downloaded',
            'upload_id' => $upload?->id,
            'content_type' => $upload?->content_type ?? 'image',
            'filename' => $upload?->original_name,
            'title' => $upload?->metadata?->title,
            'customer_name' => $this->order->customer?->name,
            'earning_amount' => $this->earningAmount,
            'currency' => $this->order->currency,
        ];
    }
}
