<?php

namespace App\Http\Controllers;

use App\Http\Resources\PublishedImageResource;
use App\Models\Upload;
use App\Models\User;
use App\Services\Contributor\ContributorLevelService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\Response;

/**
 * Public-facing contributor profile shown to customers — name, join date,
 * location, and every image/video that contributor has published. Never
 * exposes anything beyond what's already public on the marketplace catalog
 * (no email, payout info, addresses, etc.).
 */
class CustomerContributorController extends Controller
{
    private const PER_PAGE = 24;

    public function __construct(private readonly ContributorLevelService $levels)
    {
    }

    public function show(User $user): JsonResponse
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

        // "contributor_level" (Silver/Gold/Platinum gamification tier) —
        // named distinctly from the existing level_of_expertise (Beginner/
        // Pro self-reported skill field) to avoid confusing the two.
        $currentLevel = $this->levels->currentLevelFor($user->id);

        return response()->json([
            'contributor' => [
                'id' => $user->id,
                'name' => $user->display_name ?: $user->name,
                'member_since' => $user->created_at->toDateString(),
                'location' => collect([$user->mailing_city, $user->mailing_country])->filter()->implode(', ') ?: null,
                'level_of_expertise' => $user->level_of_expertise,
                'contributor_level' => $currentLevel?->name,
                'images_count' => (int) $countsByType->get('image', 0),
                'videos_count' => (int) $countsByType->get('video', 0),
                'illustrations_count' => (int) $countsByType->get('illustration', 0),
                'vectors_count' => (int) $countsByType->get('vector', 0),
            ],
        ]);
    }

    public function uploads(Request $request, User $user): AnonymousResourceCollection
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
            ->paginate(self::PER_PAGE);

        return PublishedImageResource::collection($uploads);
    }
}
