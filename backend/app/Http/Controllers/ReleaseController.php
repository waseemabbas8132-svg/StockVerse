<?php

namespace App\Http\Controllers;

use App\Models\Release;
use App\Models\Upload;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Shutterstock's "Manage releases": model/property release documents that
 * can each cover many uploads from the same shoot. Separate from the
 * property_release/model_release booleans on upload_metadata (which just
 * flag "this content needs one") — this is where the actual signed
 * document gets attached and linked to the relevant assets.
 */
class ReleaseController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $contributorId = $request->user()->id;

        $releases = Release::where('contributor_id', $contributorId)
            ->withCount('uploads')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Release $release) => $this->summary($release));

        // Content flagged (during submission) as needing a release but not yet
        // linked to one — the contributor's action list.
        $linkedUploadIds = DB::table('release_upload')
            ->whereIn('release_id', Release::where('contributor_id', $contributorId)->pluck('id'))
            ->pluck('upload_id');

        $needsRelease = Upload::where('user_id', $contributorId)
            ->whereHas('metadata', fn ($query) => $query->where('property_release', true)->orWhere('model_release', true))
            ->whereNotIn('id', $linkedUploadIds)
            ->with('metadata')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Upload $upload) => $this->uploadSummary($upload));

        return response()->json([
            'items' => $releases,
            'needs_release' => $needsRelease,
        ]);
    }

    public function show(Request $request, Release $release): JsonResponse
    {
        if ($release->contributor_id !== $request->user()->id) {
            return response()->json(['message' => 'Release not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json([
            'release' => array_merge($this->summary($release), [
                'uploads' => $release->uploads->map(fn (Upload $upload) => $this->uploadSummary($upload)),
            ]),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'in:model,property'],
            'subject_name' => ['required', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'document' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            'upload_ids' => ['nullable', 'array'],
            'upload_ids.*' => ['integer'],
            // Model-release-only demographics — ignored/null for property releases.
            'model_ethnicity' => ['nullable', 'string', 'max:100'],
            'model_age_range' => ['nullable', 'string', 'max:50'],
            'model_gender' => ['nullable', 'string', 'max:50'],
        ]);

        $filePath = null;
        if ($request->hasFile('document')) {
            $filePath = $this->storeDocument($request);
        }

        $release = Release::create([
            'contributor_id' => $request->user()->id,
            'type' => $validated['type'],
            'subject_name' => $validated['subject_name'],
            'notes' => $validated['notes'] ?? null,
            'file_path' => $filePath,
            'model_ethnicity' => $validated['type'] === 'model' ? ($validated['model_ethnicity'] ?? null) : null,
            'model_age_range' => $validated['type'] === 'model' ? ($validated['model_age_range'] ?? null) : null,
            'model_gender' => $validated['type'] === 'model' ? ($validated['model_gender'] ?? null) : null,
        ]);

        if (! empty($validated['upload_ids'])) {
            $ownedIds = $request->user()->uploads()->whereIn('id', $validated['upload_ids'])->pluck('id');
            $release->uploads()->sync($ownedIds);
        }

        return response()->json([
            'message' => "Release for \"{$release->subject_name}\" created.",
            'release' => $this->summary($release->fresh()->loadCount('uploads')),
        ], Response::HTTP_CREATED);
    }

    public function update(Request $request, Release $release): JsonResponse
    {
        if ($release->contributor_id !== $request->user()->id) {
            return response()->json(['message' => 'Release not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'subject_name' => ['sometimes', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $release->update($validated);

        return response()->json([
            'message' => 'Release updated.',
            'release' => $this->summary($release->fresh()->loadCount('uploads')),
        ]);
    }

    public function destroy(Request $request, Release $release): JsonResponse
    {
        if ($release->contributor_id !== $request->user()->id) {
            return response()->json(['message' => 'Release not found.'], Response::HTTP_NOT_FOUND);
        }

        $subjectName = $release->subject_name;
        if ($release->file_path && file_exists(public_path($release->file_path))) {
            @unlink(public_path($release->file_path));
        }
        $release->delete();

        return response()->json(['message' => "Release for \"{$subjectName}\" deleted."]);
    }

    public function attachUploads(Request $request, Release $release): JsonResponse
    {
        if ($release->contributor_id !== $request->user()->id) {
            return response()->json(['message' => 'Release not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'upload_ids' => ['required', 'array', 'min:1'],
            'upload_ids.*' => ['integer'],
        ]);

        $ownedIds = $request->user()->uploads()->whereIn('id', $validated['upload_ids'])->pluck('id');
        $release->uploads()->syncWithoutDetaching($ownedIds);

        return response()->json([
            'message' => $ownedIds->count() . ' asset' . ($ownedIds->count() === 1 ? '' : 's') . ' linked to this release.',
            'release' => array_merge($this->summary($release->fresh()->loadCount('uploads')), [
                'uploads' => $release->uploads->map(fn (Upload $upload) => $this->uploadSummary($upload)),
            ]),
        ]);
    }

    public function detachUpload(Request $request, Release $release, Upload $upload): JsonResponse
    {
        if ($release->contributor_id !== $request->user()->id) {
            return response()->json(['message' => 'Release not found.'], Response::HTTP_NOT_FOUND);
        }

        $release->uploads()->detach($upload->id);

        return response()->json(['message' => 'Asset unlinked from this release.']);
    }

    private function storeDocument(Request $request): string
    {
        $directory = public_path('releases');
        if (! is_dir($directory)) {
            mkdir($directory, 0755, true);
        }

        $file = $request->file('document');
        $extension = strtolower(preg_replace('/[^a-z0-9]/i', '', (string) $file->getClientOriginalExtension()));
        $filename = time() . '_' . Str::random(6) . ($extension !== '' ? ".{$extension}" : '');
        $file->move($directory, $filename);

        return 'releases/' . $filename;
    }

    private function summary(Release $release): array
    {
        return [
            'id' => $release->id,
            'type' => $release->type,
            'subject_name' => $release->subject_name,
            'notes' => $release->notes,
            'model_ethnicity' => $release->model_ethnicity,
            'model_age_range' => $release->model_age_range,
            'model_gender' => $release->model_gender,
            'document_url' => $release->file_path ? asset($release->file_path) : null,
            'uploads_count' => $release->uploads_count ?? $release->uploads()->count(),
            'created_at' => $release->created_at->toIso8601String(),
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
            'title' => $upload->metadata?->title,
        ];
    }
}
