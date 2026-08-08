<?php

namespace App\Services\Ai;

use App\Models\AdminAlert;
use App\Models\Upload;
use App\Models\UploadMetadata;
use App\Notifications\AccountStatusNotification;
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

        // Model-release gate: a finalize review that would otherwise approve
        // and auto-publish is held back if the AI detected a recognizable
        // person and no Model Release is attached to THIS specific upload
        // yet. Pre-review (finalize=false) is exempt — nothing publishes
        // from that pass anyway, and blocking it here would stop the
        // contributor from even drafting metadata before Submit.
        if ($finalize && $reviewStatus === 'approved' && in_array('person', $report['detected_objects'] ?? [], true)) {
            $hasModelRelease = $upload->releases()->where('type', 'model')->exists();
            if (! $hasModelRelease) {
                $reviewStatus = 'rejected';
                $workflowStatus = 'rejected';
                $publishedAt = null;
                $report['reasons'] = array_merge(
                    ['A recognizable person was detected in this content, but no Model Release is attached.'],
                    $report['reasons'] ?? [],
                );
                $report['suggestions'] = array_merge(
                    ['Go to Manage releases, attach (or create) a Model Release covering this asset, then resubmit.'],
                    $report['suggestions'] ?? [],
                );
            }
        }

        // Safety severity split: the Python engine only knows binary
        // flagged/not-flagged (scoring_engine.decide() adds a single generic
        // "nsfw" hard_failure regardless of which sub-category tripped it) —
        // only Laravel has the category-level detail (self::
        // NSFW_HARD_CATEGORIES) to decide per-category severity. Currently
        // EVERY category is hard (explicit nudity, suggestive/intimate
        // content, violence, weapons, drugs, hate symbols all reject +
        // auto-restrict, no exceptions) — this was a deliberate policy call,
        // not the only possible one: "suggestive" was previously routed to
        // manual_review instead (a human decides, account untouched) since
        // lingerie/swimwear content is legitimate mainstream stock
        // photography in many contexts. The reclassification path below is
        // kept intact (not deleted) so that softer handling can come back
        // for any specific category with a one-line change to the constant.
        $nsfwResult = $report['checks']['nsfw'] ?? [];
        $nsfwCategories = $nsfwResult['flagged_categories'] ?? [];
        $nsfwHardHit = array_intersect($nsfwCategories, self::NSFW_HARD_CATEGORIES) !== [];
        $nsfwSuggestiveOnly = ($nsfwResult['flagged'] ?? false) && ! $nsfwHardHit;

        if ($finalize && $nsfwSuggestiveOnly && $reviewStatus === 'rejected' && ($report['hard_failures'] ?? []) === ['nsfw']) {
            $reviewStatus = 'manual_review';
            $workflowStatus = 'manual_review';
            $publishedAt = null;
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

        // Reflect the AI's own finding, not just the contributor's
        // self-reported checkbox — this is what makes the "Needs a release"
        // list on the Releases page (ReleaseController::index) pick up a
        // person the contributor didn't flag themselves. No-op if the
        // metadata row doesn't exist yet (pre-review, before Submit).
        if (in_array('person', $updated->detected_objects ?? [], true)) {
            UploadMetadata::where('upload_id', $updated->id)->update(['people_visible' => true]);
        }

        // Safety gate — regardless of finalize, HARD-category content
        // (explicit nudity/porn/sexual activity, violence, blood, weapons,
        // drugs, hate symbols) immediately restricts the contributor's
        // account, not just this one upload. "suggestive"-only content was
        // already reclassified to manual_review above and does NOT restrict
        // the account — see the severity split before the persist call.
        // Note: this is the SECOND gate — see AuthController::uploadAsset()
        // for the first one, at upload time, using this same method.
        if ($nsfwHardHit) {
            $this->flagInappropriateContent($updated, $nsfwResult);
        }

        return $updated;
    }

    /**
     * Categories severe enough to auto-reject AND restrict the contributor's
     * account without human review — used by both gates (this method's
     * Submit-time review and AuthController::uploadAsset()'s upload-time
     * check) so the two stay in sync automatically. "suggestive" (lingerie/
     * swimwear/suggestive poses, intimate/romantic content beyond ordinary
     * affection) is included here per explicit policy decision — no manual-
     * review exception, treated the same as explicit nudity.
     */
    public const NSFW_HARD_CATEGORIES = ['nsfw', 'suggestive', 'violence', 'blood', 'weapons', 'drugs', 'hate_symbols'];

    /** Human-readable labels for ai-review/nsfw_checker.py's UNSAFE_CATEGORIES keys. */
    private const NSFW_CATEGORY_LABELS = [
        'nsfw' => 'explicit/nude content',
        'suggestive' => 'sexually suggestive/intimate content',
        'violence' => 'graphic violence',
        'blood' => 'blood/gore',
        'weapons' => 'weapons',
        'drugs' => 'drugs',
        'hate_symbols' => 'hate symbols',
    ];

    /**
     * Auto-restricts the contributor the moment any upload trips the AI
     * safety gate — called both from store() above (Submit-time review) and
     * directly from AuthController::uploadAsset() (upload-time, via the
     * lightweight PythonReviewClient::safetyCheck()), so this account-level
     * consequence is identical regardless of which gate caught it.
     * EnsureNotRestricted already blocks upload/submit for a restricted
     * account, so setting status='restricted' alone stops further uploads
     * immediately — no separate "ban" flow needed. AccountStatusNotification
     * (already used for admin-issued restrictions) covers both the in-app
     * warning and the email. Skipped if the contributor is already
     * restricted, so repeated flags while the first one is still pending
     * review don't resend duplicate warnings.
     *
     * @param array{flagged?: bool, flagged_categories?: array<int, string>} $nsfwResult
     */
    public function flagInappropriateContent(Upload $upload, array $nsfwResult, ?string $titleOverride = null): void
    {
        $contributor = $upload->user;
        if ($contributor === null || $contributor->isRestricted()) {
            return;
        }

        $categories = $nsfwResult['flagged_categories'] ?? [];
        $labels = array_map(
            fn ($category) => self::NSFW_CATEGORY_LABELS[$category] ?? $category,
            $categories
        );
        $categoryText = $labels === [] ? 'inappropriate content' : implode(', ', $labels);
        // At upload time there's no metadata row yet (title doesn't exist
        // until the contributor fills the form) — the caller passes the raw
        // filename instead in that case.
        $title = $titleOverride ?? ($upload->metadata?->title ?: $upload->original_name);

        $reason = "Automated content review flagged \"{$title}\" for {$categoryText}. "
            . 'Uploading is disabled while our team reviews this — contact support if you believe this was a mistake.';

        $contributor->update([
            'status' => 'restricted',
            'suspended_until' => null,
            'suspension_reason' => $reason,
        ]);

        $contributor->notify(new AccountStatusNotification('restricted', $reason));

        AdminAlert::create([
            'type' => 'content_policy_violation',
            'upload_id' => $upload->id,
            'message' => sprintf(
                'Automated review flagged %s "%s" from %s for %s — the contributor has been auto-restricted pending your review.',
                $upload->isVideo() ? 'video' : 'image',
                $title,
                $contributor->name,
                $categoryText,
            ),
        ]);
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
