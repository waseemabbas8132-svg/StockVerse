<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OrderResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $upload = $this->upload;
        $isVideo = $upload?->content_type === 'video';
        // A video's file_path is the raw .mp4 — never usable as an <img> src;
        // the thumbnail/cover image is the only thing that renders as a preview.
        $thumbnail = $upload ? ($isVideo ? ($upload->thumbnail ?: $upload->preview_image) : $upload->file_path) : null;

        return [
            'id' => $this->id,
            'merchant_reference' => $this->merchant_reference,
            'image' => [
                'id' => $upload?->id,
                'title' => $upload?->metadata?->title ?: $upload?->original_name,
                'image_url' => $thumbnail ? asset($thumbnail) : null,
                'content_type' => $upload?->content_type ?? 'image',
            ],
            'contributor' => $this->contributor?->name,
            'customer' => $this->when($request->user()?->role !== 'customer' || $request->routeIs('admin.*'), $this->customer?->name),
            'plan' => [
                'id' => $this->plan?->id,
                'name' => $this->plan?->name,
                'license' => $this->plan?->license,
                'download_limit' => $this->plan?->download_limit,
            ],
            'amount' => $this->amount,
            'platform_fee' => $this->platform_fee,
            'tax' => $this->tax,
            'total' => $this->total,
            'currency' => $this->currency,
            'payment_method' => $this->payment?->payment_method,
            'payment_status' => $this->payment?->payment_status ?? 'pending',
            'transaction_id' => $this->payment?->transaction_id,
            'order_status' => $this->order_status,
            'download_count' => $this->download_count,
            'downloads_remaining' => $this->downloadsRemaining(),
            'paid_at' => $this->payment?->paid_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
