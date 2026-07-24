<?php

namespace App\Notifications;

use App\Models\Upload;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Sent to a contributor the moment an admin manually approves, rejects, or
 * removes their content (image or video) — independent of the automated AI
 * verdict, which the contributor may already have seen via the review-status
 * poll. Both database (bell) and mail, matching every other admin-action
 * notification in this app.
 */
class ContentModeratedNotification extends Notification
{
    use Queueable;

    /** @param 'approved'|'rejected'|'removed' $decision */
    public function __construct(
        private readonly Upload $upload,
        private readonly string $decision,
        private readonly ?string $reason = null,
    ) {
    }

    /** @return array<int, string> */
    public function via(object $notifiable): array
    {
        return ['database', 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $type = $this->upload->content_type === 'video' ? 'video' : 'image';
        $title = $this->upload->metadata?->title ?: $this->upload->original_name;
        $mail = new MailMessage();

        return match ($this->decision) {
            'approved' => $mail
                ->subject('Your content was approved')
                ->greeting("Hi {$notifiable->name},")
                ->line("Your {$type} \"{$title}\" was approved and is now live in the marketplace."),
            'removed' => $mail
                ->subject('Your content was removed from the marketplace')
                ->greeting("Hi {$notifiable->name},")
                ->line("Your {$type} \"{$title}\" has been removed from the marketplace by an admin.")
                ->when($this->reason, fn ($message) => $message->line("Reason: {$this->reason}")),
            default => $mail
                ->subject('Your content was rejected')
                ->greeting("Hi {$notifiable->name},")
                ->line("Your {$type} \"{$title}\" was rejected.")
                ->when($this->reason, fn ($message) => $message->line("Reason: {$this->reason}")),
        };
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'content_moderated',
            'upload_id' => $this->upload->id,
            'content_type' => $this->upload->content_type ?? 'image',
            'filename' => $this->upload->original_name,
            'title' => $this->upload->metadata?->title,
            'decision' => $this->decision,
            'reason' => $this->reason,
        ];
    }
}
