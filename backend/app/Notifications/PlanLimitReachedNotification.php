<?php

namespace App\Notifications;

use App\Models\Upload;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Sent the moment a customer tries to download an image/video but has used
 * up every download in their plan's shared pool (see
 * OrderService::createPlanPoolOrder / PlanLimitReachedException). The
 * "Upgrade" button sends them straight back to the plan picker for the exact
 * item they were trying to download when they hit the limit.
 */
class PlanLimitReachedNotification extends Notification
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
        $upgradeUrl = rtrim((string) config('stripe.frontend_url', 'http://localhost:5173'), '/')
            . "/customer/plans/{$this->upload->id}";

        return (new MailMessage())
            ->subject("You've reached your plan's download limit")
            ->greeting("Hi {$notifiable->name},")
            ->line("You've used every download included in your current plan, so \"{$this->contentLabel()}\" couldn't be downloaded.")
            ->line('Upgrade to a bigger plan to keep downloading images and videos across the marketplace.')
            ->action('Upgrade Plan', $upgradeUrl)
            ->line('Your existing plan and any downloads already claimed are unaffected.');
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'plan_limit_reached',
            'upload_id' => $this->upload->id,
            'content_type' => $this->upload->content_type,
            'title' => $this->contentLabel(),
        ];
    }

    private function contentLabel(): string
    {
        return $this->upload->metadata?->title ?: $this->upload->original_name;
    }
}
