<?php

namespace App\Notifications;

use App\Models\Upload;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Confirms receipt to the CONTRIBUTOR themselves the moment they submit
 * content for review — separate from ContentModeratedNotification (which
 * fires later, when an admin actually decides). Both database (bell) and
 * mail, matching every other notification in this app.
 */
class ContentSubmittedNotification extends Notification
{
    use Queueable;

    public function __construct(private readonly Upload $upload)
    {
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

        return (new MailMessage())
            ->subject('Your content was submitted for review')
            ->greeting("Hi {$notifiable->name},")
            ->line("Your {$type} \"{$title}\" has been submitted and is now in the AI review pipeline.")
            ->line('You will be notified again as soon as a decision is made.');
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'content_submitted',
            'upload_id' => $this->upload->id,
            'content_type' => $this->upload->content_type ?? 'image',
            'filename' => $this->upload->original_name,
            'title' => $this->upload->metadata?->title,
        ];
    }
}
