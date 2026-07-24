<?php

namespace App\Http\Controllers;

use App\Models\Collection;
use App\Models\Upload;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Shutterstock's "Collections": contributor-curated named groups of their own assets. */
class CollectionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $collections = Collection::where('contributor_id', $request->user()->id)
            ->withCount('uploads')
            ->with('coverUpload')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Collection $collection) => $this->summary($collection));

        return response()->json(['items' => $collections]);
    }

    public function show(Request $request, Collection $collection): JsonResponse
    {
        if ($collection->contributor_id !== $request->user()->id) {
            return response()->json(['message' => 'Collection not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json([
            'collection' => array_merge($this->summary($collection->loadCount('uploads')), [
                'uploads' => $collection->uploads->map(fn (Upload $upload) => $this->uploadSummary($upload)),
            ]),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'upload_ids' => ['nullable', 'array'],
            'upload_ids.*' => ['integer'],
        ]);

        $collection = Collection::create([
            'contributor_id' => $request->user()->id,
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
        ]);

        if (! empty($validated['upload_ids'])) {
            $ownedIds = $request->user()->uploads()->whereIn('id', $validated['upload_ids'])->pluck('id');
            $collection->uploads()->sync($ownedIds);
            if ($ownedIds->isNotEmpty()) {
                $collection->update(['cover_upload_id' => $ownedIds->first()]);
            }
        }

        return response()->json([
            'message' => "Collection \"{$collection->name}\" created.",
            'collection' => $this->summary($collection->fresh()->loadCount('uploads')->load('coverUpload')),
        ], Response::HTTP_CREATED);
    }

    public function update(Request $request, Collection $collection): JsonResponse
    {
        if ($collection->contributor_id !== $request->user()->id) {
            return response()->json(['message' => 'Collection not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'cover_upload_id' => ['nullable', 'integer'],
        ]);

        if (array_key_exists('cover_upload_id', $validated) && $validated['cover_upload_id'] !== null) {
            $belongsToCollection = $collection->uploads()->where('uploads.id', $validated['cover_upload_id'])->exists();
            if (! $belongsToCollection) {
                unset($validated['cover_upload_id']);
            }
        }

        $collection->update($validated);

        return response()->json([
            'message' => 'Collection updated.',
            'collection' => $this->summary($collection->fresh()->loadCount('uploads')->load('coverUpload')),
        ]);
    }

    public function destroy(Request $request, Collection $collection): JsonResponse
    {
        if ($collection->contributor_id !== $request->user()->id) {
            return response()->json(['message' => 'Collection not found.'], Response::HTTP_NOT_FOUND);
        }

        $name = $collection->name;
        $collection->delete();

        return response()->json(['message' => "Collection \"{$name}\" deleted."]);
    }

    public function addUploads(Request $request, Collection $collection): JsonResponse
    {
        if ($collection->contributor_id !== $request->user()->id) {
            return response()->json(['message' => 'Collection not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'upload_ids' => ['required', 'array', 'min:1'],
            'upload_ids.*' => ['integer'],
        ]);

        $ownedIds = $request->user()->uploads()->whereIn('id', $validated['upload_ids'])->pluck('id');
        $collection->uploads()->syncWithoutDetaching($ownedIds);

        if (! $collection->cover_upload_id && $ownedIds->isNotEmpty()) {
            $collection->update(['cover_upload_id' => $ownedIds->first()]);
        }

        return response()->json([
            'message' => $ownedIds->count() . ' asset' . ($ownedIds->count() === 1 ? '' : 's') . ' added to this collection.',
            'collection' => array_merge($this->summary($collection->fresh()->loadCount('uploads')->load('coverUpload')), [
                'uploads' => $collection->uploads->map(fn (Upload $upload) => $this->uploadSummary($upload)),
            ]),
        ]);
    }

    public function removeUpload(Request $request, Collection $collection, Upload $upload): JsonResponse
    {
        if ($collection->contributor_id !== $request->user()->id) {
            return response()->json(['message' => 'Collection not found.'], Response::HTTP_NOT_FOUND);
        }

        $collection->uploads()->detach($upload->id);

        if ($collection->cover_upload_id === $upload->id) {
            $nextCoverId = $collection->uploads()->value('uploads.id');
            $collection->update(['cover_upload_id' => $nextCoverId]);
        }

        return response()->json(['message' => 'Asset removed from this collection.']);
    }

    private function summary(Collection $collection): array
    {
        return [
            'id' => $collection->id,
            'name' => $collection->name,
            'description' => $collection->description,
            'uploads_count' => $collection->uploads_count ?? $collection->uploads()->count(),
            'cover_url' => $collection->coverUpload
                ? asset($collection->coverUpload->thumbnail ?: $collection->coverUpload->file_path)
                : null,
            'created_at' => $collection->created_at->toIso8601String(),
        ];
    }

    private function uploadSummary(Upload $upload): array
    {
        $isVideo = $upload->content_type === 'video';

        return [
            'id' => $upload->id,
            'filename' => $upload->original_name,
            'content_type' => $upload->content_type ?? 'image',
            'thumbnail_url' => $isVideo
                ? ($upload->thumbnail ? asset($upload->thumbnail) : null)
                : asset($upload->thumbnail ?: $upload->file_path),
        ];
    }
}
