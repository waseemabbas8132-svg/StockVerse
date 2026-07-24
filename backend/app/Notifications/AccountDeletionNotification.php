<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Carbon;

/**
 * Sent when a user requests account deletion (30-day recoverable grace
 * period, not an immediate hard delete) and again if an admin recovers it
 * within that window.
 */
class AccountDeletionNotification extends Notification
{
    use Queueable;

    /** @param 'requested'|'recovered' $action */
    public function __construct(
        private readonly string $action,
        private readonly ?Carbon $scheduledDeletionAt = null,
    ) {
    }

    /** @return array<int, string> */
    public function via(object $notifiable): array
    {
        return ['database', 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $adminEmail = config('marketplace.admin_contact_email');
        $mail = new MailMessage();

        if ($this->action === 'recovered') {
            return $mail
                ->subject('Your account has been recovered')
                ->greeting("Hi {$notifiable->name},")
                ->line('Good news — your account deletion request has been cancelled and your account is fully restored.')
                ->line('You can log in and use every feature as usual.');
        }

        return $mail
            ->subject('Your account is scheduled for deletion')
            ->greeting("Hi {$notifiable->name},")
            ->line('We received your request to delete your account.')
            ->line("Your account and all personal data will be permanently deleted on {$this->scheduledDeletionAt->format('M j, Y')} (30 days from today).")
            ->line("Changed your mind? You can recover your account within this window by emailing {$adminEmail} before the deletion date — no other way to undo this once the 30 days pass.")
            ->line('You have been logged out of all devices.');
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'account_deletion',
            'action' => $this->action,
            'scheduled_deletion_at' => $this->scheduledDeletionAt?->toIso8601String(),
        ];
    }
}
