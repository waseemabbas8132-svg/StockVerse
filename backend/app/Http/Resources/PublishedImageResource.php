<?php

namespace App\Http\Resources;

use App\Services\Media\WatermarkService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public marketplace representation of a published upload.
 * Never leaks contributor-private fields (file paths, review internals).
 */
class PublishedImageResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $metadata = $this->metadata;
        $isVideo = $this->content_type === 'video';

        // A video's file_path is the raw .mp4 — never usable as an <img> src,
        // so it always needs a generated cover frame. An image's own
        // `thumbnail`/`preview` columns hold resized+compressed WebP renditions
        // (see ImageThumbnailService: 400px grid, 1200px detail-page) — fall
        // back progressively (preview -> thumbnail -> full-res original) only
        // if generation hasn't happened yet (e.g. FFmpeg unavailable), so the
        // catalog never breaks, just isn't optimized for that item.
        $gridSource = $isVideo ? ($this->thumbnail ?: $this->preview_image) : ($this->thumbnail ?: $this->preview ?: $this->file_path);
        $heroSource = $isVideo ? ($this->preview ?: $this->thumbnail ?: $this->preview_image) : ($this->preview ?: $this->thumbnail ?: $this->file_path);

        // Every pre-purchase preview — card grid, photo-detail hero, video
        // poster — must show the watermark, exactly like the paid download
        // must NOT: a customer only ever sees the clean file after actually
        // buying it (see OrderController::download()). Falls back to the
        // plain (unwatermarked) source if watermarking isn't available yet,
        // so a hiccup here never breaks the catalog — it just temporarily
        // isn't watermarked.
        $watermarkService = app(WatermarkService::class);
        $thumbnailUrl = $gridSource
            ? ($watermarkService->getWatermarkedPreviewPath($this->resource, $gridSource, 'thumbnail') ?: $gridSource)
            : null;
        $imageUrl = $heroSource
            ? ($watermarkService->getWatermarkedPreviewPath($this->resource, $heroSource, 'preview') ?: $heroSource)
            : null;

        return [
            'id' => $this->id,
            'title' => $metadata?->title ?: pathinfo($this->original_name, PATHINFO_FILENAME),
            'content_type' => $this->content_type ?? 'image',
            // thumbnail_url: small (400px), for grid/card views — use this
            // wherever many items render on one page. image_url: larger
            // (1200px), for the detail-page hero — keeps the old field name
            // so every existing detail-page caller keeps working unchanged.
            'thumbnail_url' => $thumbnailUrl ? asset($thumbnailUrl) : null,
            // Tiny base64 data URI — paint this immediately (blurred via
            // CSS) while thumbnail_url is still downloading, then swap.
            'thumbnail_blur' => $this->thumbnail_blur,
            'image_url' => $imageUrl ? asset($imageUrl) : null,
            'video_url' => $isVideo ? asset($this->file_path) : null,
            'duration' => $isVideo ? $this->duration : null,
            'width' => $isVideo ? $this->width : null,
            'height' => $isVideo ? $this->height : null,
            'contributor' => [
                'id' => $this->user?->id,
                'name' => $this->user?->name ?? 'Nexora Contributor',
            ],
            'category' => $metadata?->category ?: 'General',
            'sub_category' => $metadata?->sub_category,
            'license' => $metadata?->license ?: 'Standard',
            'published_at' => $this->published_at?->toIso8601String(),
        ];
    }
}
