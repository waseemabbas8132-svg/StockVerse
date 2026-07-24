<?php

namespace App\Http\Controllers;

use App\Jobs\ProcessUploadedVideoJob;
use App\Models\Upload;
use App\Services\Ai\PythonReviewClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * Video-specific contributor endpoints.
 *
 * Upload, metadata editing, delete and submit intentionally reuse the shared
 * /contributor/upload(s) endpoints — a video is an Upload with
 * content_type=video, so the whole existing workflow (observer, metadata,
 * submit, AI pipeline) applies unchanged. This controller only adds what has
 * no image equivalent: the video list/detail projections and the AI retry.
 */
class ContributorVideoController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $videos = $request->user()->uploads()
            ->videos()
            ->with('metadata')
            ->orderBy('created_at', 'desc')
            ->get()
            ->map(fn (Upload $upload) => $this->summary($upload));

        return response()->json(['videos' => $videos]);
    }

    public function show(Request $request, Upload $upload): JsonResponse
    {
        if ($upload->user_id !== $request->user()->id || ! $upload->isVideo()) {
            return response()->json(['message' => 'Video not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json($this->detail($upload));
    }

    /**
     * Live pipeline stage for the progressive upload UX (Uploading → Metadata
     * → Frame Sampling → AI Review → Completed). Thin proxy to the AI
     * service's in-memory registry — no live entry (not started yet, already
     * finished, or the AI service restarted) is not an error, it just means
     * the frontend falls back to the coarse processing_status column.
     */
    public function progress(Request $request, Upload $upload, PythonReviewClient $client): JsonResponse
    {
        if ($upload->user_id !== $request->user()->id || ! $upload->isVideo()) {
            return response()->json(['message' => 'Video not found.'], Response::HTTP_NOT_FOUND);
        }

        $progress = $client->videoProgress($upload->id);

        return response()->json($progress ?? [
            'upload_id' => $upload->id,
            'stage' => $upload->processing_status ?? 'unknown',
            'percent' => in_array($upload->processing_status, ['completed', 'failed'], true) ? 100 : null,
            'detail' => null,
        ]);
    }

    /**
     * Re-queue the AI review — used when a video is stuck in pending_ai
     * (service was down) or the contributor wants a re-run after a fix.
     */
    public function retryReview(Request $request, Upload $upload): JsonResponse
    {
        if ($upload->user_id !== $request->user()->id || ! $upload->isVideo()) {
            return response()->json(['message' => 'Video not found.'], Response::HTTP_NOT_FOUND);
        }

        if (in_array($upload->review_status, ['reviewing'], true)) {
            return response()->json(['message' => 'A review is already running for this video.'], Response::HTTP_CONFLICT);
        }

        $upload->update(['processing_status' => 'queued', 'error_message' => null]);

        $finalize = $upload->status === 'submitted' || $upload->metadata()->exists();
        ProcessUploadedVideoJob::dispatch($upload->id, $finalize);

        return response()->json([
            'message' => 'AI review restarted.',
            'video' => $this->summary($upload->fresh()),
        ]);
    }

    private function summary(Upload $upload): array
    {
        return [
            'id' => $upload->id,
            'filename' => $upload->original_name,
            'video_url' => asset($upload->file_path),
            'thumbnail_url' => $upload->thumbnail ? asset($upload->thumbnail) : null,
            'preview_image_url' => $upload->preview_image ? asset($upload->preview_image) : null,
            'content_type' => 'video',
            'status' => $upload->status,
            'review_status' => $upload->review_status,
            'processing_status' => $upload->processing_status,
            'overall_score' => $upload->overall_score,
            'duration' => $upload->duration,
            'fps' => $upload->fps,
            'width' => $upload->width,
            'height' => $upload->height,
            'size' => $upload->size,
            'uploaded_at' => $upload->created_at->toDateString(),
            'created_at' => $upload->created_at->toIso8601String(),
            'title' => $upload->metadata?->title,
            'keywords' => $upload->metadata?->keywords,
            'category' => $upload->metadata?->category,
        ];
    }

    private function detail(Upload $upload): array
    {
        return array_merge($this->summary($upload->loadMissing('metadata')), [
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
            'review_started_at' => $upload->review_started_at?->toIso8601String(),
            'review_completed_at' => $upload->review_completed_at?->toIso8601String(),
            'metadata' => $upload->metadata,
        ]);
    }
}
