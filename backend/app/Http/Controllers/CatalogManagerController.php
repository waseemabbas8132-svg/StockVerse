<?php

namespace App\Http\Controllers;

use App\Models\Upload;
use App\Models\UploadMetadata;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Shutterstock's "Catalog manager": bulk-edit title/description/keywords/
 * category across many of a contributor's own assets at once, spreadsheet-
 * style, instead of opening each one individually via the portfolio drawer.
 */
class CatalogManagerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        // row() only ever reads these columns — skip pulling the JSON blob
        // columns (embedding, review_json, ai_suggestions, detected_objects)
        // for every asset on every catalog-manager page load.
        $items = $request->user()->uploads()
            ->select(['id', 'user_id', 'original_name', 'file_path', 'content_type', 'thumbnail', 'preview_image', 'status', 'review_status', 'created_at'])
            ->with('metadata')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Upload $upload) => $this->row($upload));

        return response()->json(['items' => $items]);
    }

    public function bulkUpdate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'rows' => ['required', 'array', 'min:1', 'max:200'],
            'rows.*.upload_id' => ['required', 'integer'],
            'rows.*.title' => ['nullable', 'string', 'max:255'],
            'rows.*.description' => ['nullable', 'string', 'max:2000'],
            'rows.*.category' => ['nullable', 'string', 'max:100'],
            'rows.*.sub_category' => ['nullable', 'string', 'max:100'],
            'rows.*.keywords' => ['nullable', 'string', 'max:2000'],
        ]);

        $ownedIds = $request->user()->uploads()->pluck('id')->all();
        $updated = 0;
        $skipped = 0;

        foreach ($validated['rows'] as $row) {
            if (! in_array($row['upload_id'], $ownedIds, true)) {
                $skipped++;
                continue;
            }

            UploadMetadata::updateOrCreate(
                ['upload_id' => $row['upload_id']],
                collect($row)->except('upload_id')->filter(fn ($value) => $value !== null)->all()
            );
            $updated++;
        }

        return response()->json([
            'message' => "{$updated} asset" . ($updated === 1 ? '' : 's') . ' updated.' . ($skipped ? " {$skipped} skipped." : ''),
            'updated' => $updated,
            'skipped' => $skipped,
        ]);
    }

    private function row(Upload $upload): array
    {
        $metadata = $upload->metadata;
        $isVideo = $upload->content_type === 'video';

        return [
            'id' => $upload->id,
            'filename' => $upload->original_name,
            'content_type' => $upload->content_type ?? 'image',
            'thumbnail_url' => $isVideo
                ? ($upload->thumbnail ? asset($upload->thumbnail) : ($upload->preview_image ? asset($upload->preview_image) : null))
                : asset($upload->thumbnail ?: $upload->file_path),
            'status' => $upload->status,
            'review_status' => $upload->review_status,
            'title' => $metadata?->title ?? '',
            'description' => $metadata?->description ?? '',
            'category' => $metadata?->category ?? '',
            'sub_category' => $metadata?->sub_category ?? '',
            'keywords' => $metadata?->keywords ?? '',
        ];
    }
}
