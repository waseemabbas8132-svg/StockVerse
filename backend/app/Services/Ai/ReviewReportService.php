<?php

namespace App\Services\Ai;

use App\Models\AdminAlert;
use App\Models\Upload;
use App\Repositories\Contracts\UploadRepositoryInterface;
use Illuminate\Support\Carbon;

/**
 * Persists a Python review report onto an Upload and derives its final status.
 *
 * Single responsibility: translate the AI report into upload columns. The
 * Python service owns the approve/reject decision; this service records it and
 * mirrors it onto the human-facing `status` column.
 */
class ReviewReportService
{
    /**
     * Map the AI decision onto the upload's workflow status.
     *
     * Final review (after Submit): approved images publish automatically.
     * Pre-review (right after upload): approved means "passed AI checks" but the
     * upload stays a draft until the contributor completes metadata and submits.
     */
    private const FINAL_STATUS_MAP = [
        'approved' => 'published',
        'rejected' => 'rejected',
        // Videos scoring 70-89: parked for a human decision in the admin panel.
        'manual_review' => 'manual_review',
    ];

    public function __construct(private readonly UploadRepositoryInterface $uploads)
    {
    }

    public function markReviewing(Upload $upload): Upload
    {
        $attributes = [
            'review_status' => 'reviewing',
            'review_started_at' => Carbon::now(),
        ];

        if ($upload->isVideo()) {
            $attributes['processing_status'] = 'processing';
        }

        return $this->uploads->update($upload, $attributes);
    }

    /**
     * @param array<string, mixed> $report
     */
    public function store(Upload $upload, array $report, bool $finalize = true): Upload
    {
        $aiStatus = $report['status'] ?? 'rejected';

        $publishedAt = $upload->published_at;

        if ($finalize) {
            $reviewStatus = self::FINAL_STATUS_MAP[$aiStatus] ?? 'rejected';
            $workflowStatus = $reviewStatus;
            // Auto-publish: the moment a final review approves, the image goes
            // live on the customer marketplace — no admin action involved.
            $publishedAt = $reviewStatus === 'published' ? Carbon::now() : null;
        } else {
            // Pre-review: record the verdict but keep drafts editable/submittable.
            // "manual_review" behaves like an approved draft — the contributor
            // may still complete metadata and submit; the final review decides.
            $reviewStatus = in_array($aiStatus, ['approved', 'manual_review'], true) ? $aiStatus : 'rejected';
            $workflowStatus = $reviewStatus === 'rejected' ? 'rejected' : $upload->status;
        }

        $updated = $this->uploads->update($upload, array_merge([
            'published_at' => $publishedAt,
            'review_status' => $reviewStatus,
            'status' => $workflowStatus,
            'overall_score' => $report['overall_score'] ?? null,
            'technical_score' => $report['technical_score'] ?? null,
            'confidence' => $report['confidence'] ?? null,
            'phash' => $report['phash'] ?? null,
            'detected_objects' => $report['detected_objects'] ?? [],
            'review_json' => $report,
            'error_message' => null,
            'review_completed_at' => Carbon::now(),
        ], $this->videoAttributes($upload, $report)));

        // Only the FINAL decision landing in manual_review is actionable —
        // a pre-review manual_review just means "keep editing", the
        // contributor hasn't even submitted yet, so admin has nothing to do.
        if ($finalize && $reviewStatus === 'manual_review') {
            $this->alertAdmin($updated);
        }

        return $updated;
    }

    private function alertAdmin(Upload $upload): void
    {
        $type = $upload->isVideo() ? 'video' : 'image';
        $title = $upload->metadata?->title ?: $upload->original_name;

        AdminAlert::create([
            'type' => 'manual_review',
            'upload_id' => $upload->id,
            'message' => "A {$type} \"{$title}\" scored {$upload->overall_score}/100 and needs a manual decision.",
        ]);
    }

    /**
     * Map the Python video report onto the video metadata columns.
     * Empty for images so the existing flow stores exactly what it always has.
     *
     * @param array<string, mixed> $report
     * @return array<string, mixed>
     */
    private function videoAttributes(Upload $upload, array $report): array
    {
        if (! $upload->isVideo()) {
            return [];
        }

        $meta = $report['video_metadata'] ?? [];
        $thumbnails = $report['thumbnails'] ?? [];

        return [
            'duration' => $meta['duration'] ?? null,
            'fps' => $meta['fps'] ?? null,
            'width' => $meta['width'] ?? null,
            'height' => $meta['height'] ?? null,
            'codec' => $meta['codec'] ?? null,
            'bitrate' => $meta['bitrate'] ?? null,
            'frame_count' => $meta['frame_count'] ?? null,
            'aspect_ratio' => $meta['aspect_ratio_label'] ?? null,
            'orientation' => $meta['orientation'] ?? null,
            'has_audio' => $meta['has_audio'] ?? null,
            'thumbnail' => $this->publicRelativePath($thumbnails['thumbnail'] ?? null),
            'preview_image' => $this->publicRelativePath($thumbnails['preview_image'] ?? null),
            'processing_status' => 'completed',
        ];
    }

    /** Convert an absolute path written by the Python service into a public/ relative one. */
    private function publicRelativePath(?string $absolute): ?string
    {
        if ($absolute === null || $absolute === '') {
            return null;
        }

        $publicRoot = str_replace('\\', '/', public_path());
        $normalized = str_replace('\\', '/', $absolute);

        return str_starts_with($normalized, $publicRoot)
            ? ltrim(substr($normalized, strlen($publicRoot)), '/')
            : $normalized;
    }

    /**
     * Record that the AI service was unreachable/failed, without losing the
     * upload. "pending_ai" keeps the image visible (Pending tab) and lets it be
     * retried later; the reasons explain the state to the contributor.
     */
    public function markPendingAi(Upload $upload, string $reason): Upload
    {
        return $this->uploads->update($upload, [
            'review_status' => 'pending_ai',
            'status' => 'pending_ai',
            'processing_status' => $upload->isVideo() ? 'failed' : $upload->processing_status,
            'error_message' => $reason,
            'review_json' => [
                'status' => 'pending_ai',
                'reasons' => ['Automated review could not be completed.'],
                'suggestions' => ['The AI review service was unavailable. Your image is stored safely and will be reviewed once the service is back.'],
                'error' => $reason,
            ],
            'review_completed_at' => Carbon::now(),
        ]);
    }
}
