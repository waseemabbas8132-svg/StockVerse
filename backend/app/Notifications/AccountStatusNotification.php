<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Carbon;

/**
 * Sent to a user the moment an admin restricts, bans, or reactivates their
 * account — both to the in-app bell (database channel) and by email, so they
 * find out even if they're not currently logged in (which matters most for
 * a ban, since it also revokes their session).
 */
class AccountStatusNotification extends Notification
{
    use Queueable;

    /** @param 'restricted'|'banned'|'reactivated' $action */
    public function __construct(
        private readonly string $action,
        private readonly ?string $reason = null,
        private readonly string|Carbon|null $until = null,
    ) {
    }

    /** @return array<int, string> */
    public function via(object $notifiable): array
    {
        return ['database', 'mail'];
    }

    private function untilCarbon(): ?Carbon
    {
        return $this->until ? Carbon::parse($this->until) : null;
    }

    public function toMail(object $notifiable): MailMessage
    {
        $until = $this->untilCarbon();
        $mail = new MailMessage();

        return match ($this->action) {
            'banned' => $mail
                ->subject('Your account has been banned')
                ->greeting("Hi {$notifiable->name},")
                ->line($until
                    ? "Your account has been suspended until {$until->format('M j, Y g:i A')}."
                    : 'Your account has been permanently banned.')
                ->when($this->reason, fn ($message) => $message->line("Reason: {$this->reason}"))
                ->line('You will not be able to log in while this is in effect.'),
            'restricted' => $mail
                ->subject('Your account has been restricted')
                ->greeting("Hi {$notifiable->name},")
                ->line($until
                    ? "Your account has been restricted until {$until->format('M j, Y g:i A')}."
                    : 'Your account has been restricted.')
                ->when($this->reason, fn ($message) => $message->line("Reason: {$this->reason}"))
                ->line('You can still log in and browse, but uploading content or placing orders is temporarily disabled.'),
            default => $mail
                ->subject('Your account has been reactivated')
                ->greeting("Hi {$notifiable->name},")
                ->line('Your account is back to normal — all restrictions have been lifted.')
                ->line('You can now log in and use every feature as usual.'),
        };
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'account_status',
            'action' => $this->action,
            'reason' => $this->reason,
            'until' => $this->untilCarbon()?->toIso8601String(),
        ];
    }
}
