<?php

namespace App\Http\Controllers;

use App\Http\Resources\PublishedImageResource;
use App\Models\DashboardPost;
use App\Models\Plan;
use App\Models\Upload;
use App\Models\UploadMetadata;
use App\Models\User;
use App\Services\Contributor\ContributorLevelService;
use App\Services\Media\WatermarkService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * Public, unauthenticated preview of the marketplace — powers the guest
 * landing page with real thumbnails instead of placeholder boxes.
 * PublishedImageResource already strips anything not safe for public
 * display; this never accepts a search/page param, just the newest
 * published items, capped small.
 */
class PublicMarketplaceController extends Controller
{
    private const MAX_LIMIT = 24;

    public function __construct(
        private readonly WatermarkService $watermarkService,
        private readonly ContributorLevelService $levels,
    ) {
    }

    public function preview(Request $request): AnonymousResourceCollection
    {
        $limit = min(self::MAX_LIMIT, max(1, (int) $request->query('limit', 12)));

        $uploads = Upload::query()
            ->with(['metadata', 'user'])
            ->where('status', 'published')
            ->orderByContributorRank()
            ->orderByDesc('published_at')
            ->limit($limit)
            ->get();

        return PublishedImageResource::collection($uploads);
    }

    /**
     * GET /api/public/category-counts — real published-content counts per
     * category and per sub-category, so category/subcategory browse tiles
     * (AllCategoriesPage.jsx, CategoryPage.jsx) can show "how many images"
     * on hover instead of a fake/static number. One grouped query, not
     * hundreds of per-tile requests.
     */
    public function categoryCounts(): JsonResponse
    {
        // Identical response for every visitor (no auth, no query params) and
        // hit on every landing/category page load — cache briefly rather
        // than re-running the grouped join on every request. A short TTL
        // means new uploads reflect within minutes without needing a
        // publish-time cache-invalidation hook.
        $payload = Cache::remember('public:category-counts', 300, function () {
            $rows = UploadMetadata::query()
                ->join('uploads', 'uploads.id', '=', 'upload_metadata.upload_id')
                ->where('uploads.status', 'published')
                ->whereNotNull('upload_metadata.category')
                ->selectRaw('upload_metadata.category as category, upload_metadata.sub_category as sub_category, count(*) as total')
                ->groupBy('upload_metadata.category', 'upload_metadata.sub_category')
                ->get();

            $categories = [];
            $subcategories = [];
            foreach ($rows as $row) {
                $categories[$row->category] = ($categories[$row->category] ?? 0) + $row->total;
                if ($row->sub_category) {
                    $subcategories[$row->category][$row->sub_category] = $row->total;
                }
            }

            return ['categories' => $categories, 'subcategories' => $subcategories];
        });

        return response()->json($payload);
    }

    /**
     * GET /api/public/plans — the same real, admin-configured plans
     * OrderController::plans() returns, just without the auth requirement —
     * the guest Photo Detail page's purchase panel needs real prices
     * (including any on_demand pack an admin has actually created), not
     * fabricated placeholder numbers.
     */
    public function plans(): JsonResponse
    {
        // Admin-configured, changes rarely — cache rather than hitting the
        // plans table on every guest pricing-panel render.
        $plans = Cache::remember('public:plans', 300, fn () => Plan::query()->where('active', true)->orderBy('price')->get());

        return response()->json([
            'plans' => $plans,
            'currency' => config('marketplace.currency'),
        ]);
    }

    /**
     * GET /api/public/dashboard-posts — the contributor dashboard's hero
     * section (admin-managed via AdminDashboardPostController). The same
     * rows feed both the rotating carousel banner and the stacked side
     * list — oldest-created first, so a newly added post appears at the
     * end of the list/carousel rather than reordering what's already there.
     */
    public function dashboardPosts(): JsonResponse
    {
        return response()->json([
            'items' => DashboardPost::orderBy('id')->get()->map(fn ($post) => [
                'id' => $post->id,
                'title' => $post->title,
                'description' => $post->description,
                'image_url' => asset($post->image_path),
                'cta_label' => $post->cta_label,
                'cta_url' => $post->cta_url,
                'is_video_style' => $post->is_video_style,
            ]),
        ]);
    }

    /**
     * GET /api/public/search — powers the guest Search Results page
     * (/search). Same q/category/type filters and pagination shape as
     * CustomerImageController::index(), just without the auth requirement —
     * a guest has to be able to see what's in the catalog before signing up.
     */
    public function search(Request $request): AnonymousResourceCollection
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

        // Sub-category is the contributor's Category 2 pick (Category
        // Page's subcategory tiles/pills use this, not a `q` text search —
        // a contributor tagging "Dogs" under "Pets and animals" now maps
        // exactly onto a customer browsing that same tile).
        if ($subCategory = trim((string) $request->query('sub_category', ''))) {
            $query->whereHas('metadata', fn ($meta) => $meta->where('sub_category', $subCategory));
        }

        // content_type is 'image', 'video', 'illustration' or 'vector' — an
        // unrecognized value legitimately matches nothing rather than being
        // ignored, so the results page honestly shows 0 instead of quietly
        // falling back to every published item.
        if ($type = trim((string) $request->query('type', ''))) {
            $query->where('content_type', $type);
        }

        $images = $query
            ->orderByContributorRank()
            ->orderByDesc('published_at')
            ->orderByDesc('created_at')
            ->paginate(min((int) $request->query('per_page', 24), 48));

        return PublishedImageResource::collection($images);
    }

    /**
     * GET /api/public/photos/{upload} — the guest Photo Detail page
     * (/photo/:id). Same shape as CustomerImageController::show() (full
     * detail + similar-images panel), just without the auth requirement —
     * a guest clicking a card in /search needs to see the real detail page,
     * not just a locked preview.
     */
    public function show(Request $request, Upload $upload): JsonResponse
    {
        if ($upload->status !== 'published') {
            return response()->json(['message' => 'Content not found.'], Response::HTTP_NOT_FOUND);
        }

        $upload->load(['metadata', 'user']);
        $metadata = $upload->metadata;

        $similar = $this->similarByEmbedding($upload) ?? $this->similarByCategory($upload, $metadata);

        // A single lookup here is cheap — this is one contributor, not a
        // list, so it's safe unlike adding it to PublishedImageResource
        // itself (which would turn into an N+1 across every search/browse
        // listing that resource powers).
        $imageArray = (new PublishedImageResource($upload))->toArray($request);
        $imageArray['contributor']['contributor_level'] = $this->levels->currentLevelFor($upload->user_id)?->name;

        return response()->json([
            'image' => array_merge($imageArray, [
                'description' => $metadata?->description,
                'keywords' => collect(explode(',', (string) $metadata?->keywords))
                    ->map(fn ($keyword) => trim($keyword))
                    ->filter()
                    ->values(),
                'size' => $upload->size,
            ]),
            'similar' => PublishedImageResource::collection($similar),
        ]);
    }

    /**
     * GET /api/public/contributors/{user} — the guest contributor profile
     * page (/contributors/:id), reached by clicking a contributor's credit
     * on the Photo Detail page. Same shape as
     * CustomerContributorController::show(), just without the auth
     * requirement — plus the public-profile fields (avatar, tagline, bio,
     * contributor type) a signed-in customer's dashboard-chrome version
     * doesn't need, since this guest page structurally clones a real public
     * contributor gallery rather than living inside the app shell.
     */
    public function contributor(User $user): JsonResponse
    {
        if ($user->role !== 'contributor') {
            return response()->json(['message' => 'Contributor not found.'], Response::HTTP_NOT_FOUND);
        }

        // One grouped query instead of four separate COUNT round trips
        // against the same rows (images/videos/illustrations/vectors).
        $countsByType = Upload::where('user_id', $user->id)
            ->where('status', 'published')
            ->selectRaw('content_type, count(*) as total')
            ->groupBy('content_type')
            ->pluck('total', 'content_type');

        $currentLevel = $this->levels->currentLevelFor($user->id);

        return response()->json([
            'contributor' => [
                'id' => $user->id,
                'name' => $user->display_name ?: $user->name,
                'avatar_url' => $user->avatar_path ? asset($user->avatar_path) : null,
                'tagline' => $user->tagline,
                'biography' => $user->biography,
                'contributor_type' => $user->contributor_type,
                'member_since' => $user->created_at->toDateString(),
                'location' => $user->public_location ?: collect([$user->mailing_city, $user->mailing_country])->filter()->implode(', ') ?: null,
                'level_of_expertise' => $user->level_of_expertise,
                'contributor_level' => $currentLevel?->name,
                'images_count' => (int) $countsByType->get('image', 0),
                'videos_count' => (int) $countsByType->get('video', 0),
                'illustrations_count' => (int) $countsByType->get('illustration', 0),
                'vectors_count' => (int) $countsByType->get('vector', 0),
            ],
        ]);
    }

    /**
     * GET /api/public/contributors/{user}/uploads — mirrors
     * CustomerContributorController::uploads(), just without the auth
     * requirement.
     */
    public function contributorUploads(Request $request, User $user): AnonymousResourceCollection
    {
        $query = Upload::query()
            ->with(['metadata', 'user'])
            ->where('user_id', $user->id)
            ->where('status', 'published');

        match ($request->query('type')) {
            'video' => $query->videos(),
            'illustration' => $query->illustrations(),
            'vector' => $query->vectors(),
            'image' => $query->where('content_type', 'image'),
            default => null,
        };

        $uploads = $query
            ->orderByDesc('published_at')
            ->orderByDesc('created_at')
            ->paginate(min((int) $request->query('per_page', 24), 48));

        return PublishedImageResource::collection($uploads);
    }

    /**
     * GET /api/public/photos/{upload}/try — the "Try" button on the guest
     * Photo Detail page: a free, unlimited, no-account-needed watermarked
     * preview download. Same WatermarkService/cache path OrderController's
     * free-trial download already uses (watermark, never the clean
     * master) — the difference is this one isn't an Order-backed claim at
     * all, so it carries no purchase/ownership weight and never counts
     * against a customer's free-trial quota.
     */
    public function tryDownload(Upload $upload): BinaryFileResponse|JsonResponse
    {
        if ($upload->status !== 'published') {
            return response()->json(['message' => 'Content not found.'], Response::HTTP_NOT_FOUND);
        }

        if (! is_file(public_path($upload->file_path))) {
            return response()->json(['message' => 'File is no longer available.'], Response::HTTP_NOT_FOUND);
        }

        // A first-time watermark encode of a large video can take a while —
        // don't let PHP's default execution limit kill the request mid-encode.
        set_time_limit(310);

        $watermarkedRelativePath = $this->watermarkService->getWatermarkedPath($upload);
        $path = $watermarkedRelativePath
            ? public_path($watermarkedRelativePath)
            : public_path($upload->file_path);

        return response()->download($path, 'nexora-preview-' . $upload->original_name);
    }

    /**
     * Real semantic similarity via cosine distance between CLIP embeddings —
     * mirrors CustomerImageController's private method of the same name.
     * Returns null (not an empty collection) when the current upload has no
     * embedding yet, so show() falls back to the category-based heuristic.
     */
    // Bounds the brute-force cosine-similarity scan to the most recent N
    // published+embedded uploads — see CustomerImageController's identical
    // guard for why an unbounded scan on every photo-detail view doesn't
    // scale with catalog growth.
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

    /** Fallback used when the current upload has no embedding. */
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
