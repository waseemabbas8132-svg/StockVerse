<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Free-form message an admin composes and sends to one user or every user
 * (see AdminNotificationController::send). Unlike ContentModeratedNotification
 * (system-triggered by approve/reject), this one carries whatever
 * subject/body the admin typed — delivered both to the in-app bell
 * (database channel) and by email, so the recipient is reached even if they
 * never open the app.
 */
class AdminNotification extends Notification
{
    use Queueable;

    public function __construct(
        private readonly string $subject,
        private readonly string $body,
    ) {
    }

    /** @return array<int, string> */
    public function via(object $notifiable): array
    {
        return ['database', 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage())
            ->subject($this->subject)
            ->greeting("Hi {$notifiable->name},")
            ->line($this->body)
            ->line('You also have a new notification waiting in your dashboard.');
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'admin_message',
            'subject' => $this->subject,
            'message' => $this->body,
        ];
    }
}
