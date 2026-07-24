<?php

namespace App\Http\Controllers;

use App\Http\Resources\PublishedImageResource;
use App\Models\Upload;
use App\Models\UploadMetadata;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Collection;
use Symfony\Component\HttpFoundation\Response;

/**
 * Customer-facing marketplace catalog. Only images the AI pipeline has
 * PUBLISHED are ever returned — pending, draft, reviewing and rejected
 * uploads are invisible to customers by construction (status filter).
 */
class CustomerImageController extends Controller
{
    private const PER_PAGE = 24;

    public function index(Request $request): AnonymousResourceCollection
    {
        $query = Upload::query()
            ->with(['metadata', 'user'])
            ->where('status', 'published');

        if ($search = trim((string) $request->query('q', ''))) {
            $query->where(function ($outer) use ($search) {
                $outer->where('original_name', 'like', "%{$search}%")
                    ->orWhereHas('metadata', function ($meta) use ($search) {
                        $meta->where('title', 'like', "%{$search}%")
                            ->orWhere('keywords', 'like', "%{$search}%")
                            ->orWhere('description', 'like', "%{$search}%");
                    });
            });
        }

        if ($category = trim((string) $request->query('category', ''))) {
            $query->whereHas('metadata', fn ($meta) => $meta->where('category', $category));
        }

        if ($subCategory = trim((string) $request->query('sub_category', ''))) {
            $query->whereHas('metadata', fn ($meta) => $meta->where('sub_category', $subCategory));
        }

        // Top-level nav filter — content_type is the only real type
        // distinction this marketplace has (no music/3D/etc.). Illustration/
        // Vector are real content types too now (just not AI-reviewed), so
        // they're included here — same behavior as the guest
        // PublicMarketplaceController::search().
        if (in_array($request->query('type'), ['image', 'video', 'illustration', 'vector'], true)) {
            $query->where('content_type', $request->query('type'));
        }

        // Bulk lookup by id — used by the Favorites page, which only has a
        // client-side (localStorage) list of ids to resolve into full cards.
        if ($ids = trim((string) $request->query('ids', ''))) {
            $idList = array_filter(array_map('intval', explode(',', $ids)));
            $query->whereIn('id', $idList);
        }

        $images = $query
            ->orderByContributorRank()
            ->orderByDesc('published_at')
            ->orderByDesc('created_at')
            ->paginate(self::PER_PAGE);

        return PublishedImageResource::collection($images);
    }

    public function show(Request $request, Upload $upload): JsonResponse
    {
        if ($upload->status !== 'published') {
            return response()->json(['message' => 'Image not found.'], Response::HTTP_NOT_FOUND);
        }

        $upload->load(['metadata', 'user']);
        $metadata = $upload->metadata;

        $similar = $this->similarByEmbedding($upload) ?? $this->similarByCategory($upload, $metadata);

        return response()->json([
            'image' => array_merge((new PublishedImageResource($upload))->toArray($request), [
                'description' => $metadata?->description,
                'keywords' => collect(explode(',', (string) $metadata?->keywords))
                    ->map(fn ($keyword) => trim($keyword))
                    ->filter()
                    ->values(),
                'review_status' => $upload->review_status,
                'overall_score' => $upload->overall_score,
                'contributor_member_since' => $upload->user?->created_at?->toDateString(),
            ]),
            'similar' => PublishedImageResource::collection($similar),
        ]);
    }

    /**
     * Real semantic similarity via cosine distance between CLIP embeddings.
     * Returns null (not an empty collection) when the current upload has no
     * embedding yet, so show() falls back to the category-based heuristic —
     * "no data" and "genuinely nothing similar" must stay distinguishable.
     *
     * Brute-force over the published catalog, capped to the most recent
     * CANDIDATE_POOL rows — no vector index infrastructure needed yet, but
     * an unbounded scan would grow linearly with total catalog size and run
     * on every single photo-detail page view. Newest-first keeps the pool
     * relevant (recent uploads are what customers browse) while bounding
     * the per-request PHP cosine-similarity cost as the catalog grows.
     */
    private const SIMILARITY_CANDIDATE_POOL = 500;

    private function similarByEmbedding(Upload $upload): ?Collection
    {
        $target = $upload->embedding;
        if (! $target) {
            return null;
        }

        $candidates = Upload::query()
            ->where('status', 'published')
            ->whereKeyNot($upload->id)
            ->whereNotNull('embedding')
            ->select(['id', 'embedding'])
            ->orderByDesc('published_at')
            ->limit(self::SIMILARITY_CANDIDATE_POOL)
            ->get();

        if ($candidates->isEmpty()) {
            return null;
        }

        $rankedIds = $candidates
            ->map(fn ($candidate) => [
                'id' => $candidate->id,
                'similarity' => $this->cosineSimilarity($target, $candidate->embedding),
            ])
            ->sortByDesc('similarity')
            ->take(8)
            ->pluck('id');

        $byId = Upload::query()
            ->with(['metadata', 'user'])
            ->whereIn('id', $rankedIds)
            ->get()
            ->keyBy('id');

        // whereIn() doesn't preserve order — restore the similarity ranking.
        return $rankedIds->map(fn ($id) => $byId->get($id))->filter()->values();
    }

    /**
     * @param array<int, float> $a
     * @param array<int, float> $b
     */
    private function cosineSimilarity(array $a, array $b): float
    {
        $dot = 0.0;
        $normA = 0.0;
        $normB = 0.0;
        $count = min(count($a), count($b));

        for ($i = 0; $i < $count; $i++) {
            $dot += $a[$i] * $b[$i];
            $normA += $a[$i] ** 2;
            $normB += $b[$i] ** 2;
        }

        if ($normA <= 0.0 || $normB <= 0.0) {
            return 0.0;
        }

        return $dot / (sqrt($normA) * sqrt($normB));
    }

    /**
     * Fallback used when the current upload has no embedding (CLIP was
     * unreachable at review time, or it predates the embedding backfill).
     */
    private function similarByCategory(Upload $upload, ?UploadMetadata $metadata): Collection
    {
        $similar = Upload::query()
            ->with(['metadata', 'user'])
            ->where('status', 'published')
            ->whereKeyNot($upload->id)
            ->when($metadata?->category, function ($query, $category) {
                $query->whereHas('metadata', fn ($meta) => $meta->where('category', $category));
            })
            ->orderByContributorRank()
            ->orderByDesc('published_at')
            ->limit(8)
            ->get();

        // Not enough same-category matches — pad with the newest other images.
        if ($similar->count() < 4) {
            $padding = Upload::query()
                ->with(['metadata', 'user'])
                ->where('status', 'published')
                ->whereKeyNot($upload->id)
                ->whereNotIn('id', $similar->pluck('id'))
                ->orderByContributorRank()
                ->orderByDesc('published_at')
                ->limit(8 - $similar->count())
                ->get();
            $similar = $similar->concat($padding);
        }

        return $similar;
    }
}
