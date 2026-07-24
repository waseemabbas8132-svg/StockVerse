<?php

namespace App\Http\Controllers;

use App\Jobs\ProcessUploadedVideoJob;
use App\Jobs\ReviewUploadedImageJob;
use App\Models\Upload;
use App\Notifications\ContentModeratedNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;

/**
 * Admin moderation of contributor content (images + videos).
 *
 * The AI pipeline auto-decides most uploads; admins handle the manual_review
 * band (video score 70-89), can override any AI verdict, and can re-queue a
 * review. Overrides are recorded inside review_json (admin_override) so the
 * original AI report is never lost.
 */
class AdminContentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Upload::query()->with(['metadata', 'user:id,name,email'])->orderByDesc('created_at');

        // "image" means strictly plain photos here — Illustration/Vector get
        // their own tabs now, so they'd otherwise show up under both.
        if ($type = $request->query('type')) {
            match ($type) {
                'video' => $query->videos(),
                'illustration' => $query->illustrations(),
                'vector' => $query->vectors(),
                default => $query->where('content_type', 'image'),
            };
        }

        if ($status = $request->query('status')) {
            // "pending" groups everything an admin may still act on.
            $status === 'pending'
                ? $query->whereIn('review_status', ['submitted', 'reviewing', 'manual_review', 'pending_ai'])
                : $query->where('review_status', $status);
        }

        if ($search = trim((string) $request->query('search'))) {
            $query->where(function ($inner) use ($search) {
                $inner->where('original_name', 'like', "%{$search}%")
                    ->orWhereHas('metadata', function ($meta) use ($search) {
                        $meta->where('title', 'like', "%{$search}%")
                            ->orWhere('keywords', 'like', "%{$search}%")
                            ->orWhere('category', 'like', "%{$search}%");
                    })
                    ->orWhereHas('user', fn ($user) => $user->where('email', 'like', "%{$search}%"));
            });
        }

        $uploads = $query->paginate(min((int) $request->query('per_page', 24), 100));

        return response()->json([
            'items' => collect($uploads->items())->map(fn (Upload $upload) => $this->summary($upload)),
            'total' => $uploads->total(),
            'page' => $uploads->currentPage(),
            'last_page' => $uploads->lastPage(),
        ]);
    }

    public function show(Upload $upload): JsonResponse
    {
        $upload->loadMissing('metadata', 'user:id,name,email');

        return response()->json(array_merge($this->summary($upload), [
            'codec' => $upload->codec,
            'bitrate' => $upload->bitrate,
            'frame_count' => $upload->frame_count,
            'aspect_ratio' => $upload->aspect_ratio,
            'orientation' => $upload->orientation,
            'has_audio' => $upload->has_audio,
            'technical_score' => $upload->technical_score,
            'confidence' => $upload->confidence,
            'error_message' => $upload->error_message,
            'review' => $upload->review_json,
            'metadata' => $upload->metadata,
        ]));
    }

    /** Approve (and publish) regardless of the AI verdict. */
    public function approve(Request $request, Upload $upload): JsonResponse
    {
        $this->recordOverride($upload, 'approved', (string) $request->input('note', ''));

        $upload->update([
            'status' => 'published',
            'review_status' => 'published',
            'published_at' => Carbon::now(),
        ]);

        $upload->user?->notify(new ContentModeratedNotification($upload, 'approved'));

        return response()->json([
            'message' => 'Content approved and published.',
            'item' => $this->summary($upload->fresh()->loadMissing('metadata', 'user:id,name,email')),
        ]);
    }

    /** Reject with an admin-supplied reason (shown to the contributor). */
    public function reject(Request $request, Upload $upload): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:1000'],
        ]);

        $reason = $validated['reason'] ?? 'Rejected by marketplace moderation.';
        $this->recordOverride($upload, 'rejected', $reason);

        $upload->update([
            'status' => 'rejected',
            'review_status' => 'rejected',
            'published_at' => null,
        ]);

        $upload->user?->notify(new ContentModeratedNotification($upload, 'rejected', $reason));

        return response()->json([
            'message' => 'Content rejected.',
            'item' => $this->summary($upload->fresh()->loadMissing('metadata', 'user:id,name,email')),
        ]);
    }

    /**
     * Pull ALREADY-LIVE content off the marketplace. Distinct from reject()
     * (which is for content still in review) — this exists specifically for
     * "I can see it in the marketplace and want it gone", so the contributor
     * gets a "removed from marketplace" message instead of a confusing
     * "rejected" one for something that was live for a while.
     */
    public function remove(Request $request, Upload $upload): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:1000'],
        ]);

        $reason = $validated['reason'] ?? 'Removed from the marketplace by an admin.';
        $this->recordOverride($upload, 'removed', $reason);

        $upload->update([
            'status' => 'removed',
            'review_status' => 'removed',
            'published_at' => null,
        ]);

        $upload->user?->notify(new ContentModeratedNotification($upload, 'removed', $reason));

        return response()->json([
            'message' => 'Content removed from the marketplace.',
            'item' => $this->summary($upload->fresh()->loadMissing('metadata', 'user:id,name,email')),
        ]);
    }

    /** Re-queue the AI review (video job for videos, image job otherwise). */
    public function retryReview(Upload $upload): JsonResponse
    {
        if ($upload->review_status === 'reviewing') {
            return response()->json(['message' => 'A review is already running.'], Response::HTTP_CONFLICT);
        }

        if ($upload->isVideo()) {
            $upload->update(['processing_status' => 'queued', 'error_message' => null]);
            ProcessUploadedVideoJob::dispatch($upload->id, $upload->metadata()->exists());
        } else {
            ReviewUploadedImageJob::dispatch($upload->id, $upload->metadata()->exists());
        }

        return response()->json(['message' => 'AI review re-queued.']);
    }

    /** Keep the AI report intact and append the human decision on top. */
    private function recordOverride(Upload $upload, string $decision, string $note): void
    {
        $review = $upload->review_json ?? [];
        $review['admin_override'] = [
            'decision' => $decision,
            'note' => $note,
            'ai_status' => $review['status'] ?? $upload->review_status,
            'decided_at' => Carbon::now()->toIso8601String(),
        ];

        $upload->review_json = $review;
        $upload->save();
    }

    private function summary(Upload $upload): array
    {
        return [
            'id' => $upload->id,
            'filename' => $upload->original_name,
            'content_type' => $upload->content_type ?? 'image',
            'file_url' => asset($upload->file_path),
            'thumbnail_url' => $upload->thumbnail ? asset($upload->thumbnail) : null,
            'preview_image_url' => $upload->preview_image ? asset($upload->preview_image) : null,
            'status' => $upload->status,
            'review_status' => $upload->review_status,
            'processing_status' => $upload->processing_status,
            'overall_score' => $upload->overall_score,
            'duration' => $upload->duration,
            'fps' => $upload->fps,
            'width' => $upload->width,
            'height' => $upload->height,
            'size' => $upload->size,
            'title' => $upload->metadata?->title,
            'category' => $upload->metadata?->category,
            'contributor' => $upload->user ? ['id' => $upload->user->id, 'name' => $upload->user->name, 'email' => $upload->user->email] : null,
            'admin_override' => $upload->review_json['admin_override'] ?? null,
            'created_at' => $upload->created_at->toIso8601String(),
        ];
    }
}
