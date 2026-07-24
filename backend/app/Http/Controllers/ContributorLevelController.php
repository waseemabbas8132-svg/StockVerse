<?php

namespace App\Http\Controllers;

use App\Models\ContributorLevel;
use App\Services\Contributor\ContributorLevelService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ContributorLevelController extends Controller
{
    public function __construct(private readonly ContributorLevelService $levels)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $summary = $this->levels->summaryFor($user->id);

        return response()->json([
            'paid_downloads' => $summary['paid_downloads'],
            'current_level' => $this->levelPayload($summary['current_level']),
            'next_level' => $this->levelPayload($summary['next_level']),
            'downloads_to_next_level' => $summary['downloads_to_next_level'],
            'all_levels' => $summary['all_levels']->map(fn ($level) => $this->levelPayload($level))->values(),
            // Only true once, right after signup, until the contributor
            // dismisses the welcome popup (see markWelcomeSeen()).
            'show_welcome_popup' => $user->level_welcome_seen_at === null,
        ]);
    }

    /** Dismisses the one-time "Level 1 achieved" welcome popup. */
    public function markWelcomeSeen(Request $request): JsonResponse
    {
        $request->user()->update(['level_welcome_seen_at' => now()]);

        return response()->json(['message' => 'Welcome popup dismissed.']);
    }

    private function levelPayload(?ContributorLevel $level): ?array
    {
        if (! $level) {
            return null;
        }

        return [
            'id' => $level->id,
            'level_number' => $level->level_number,
            'name' => $level->name,
            'min_paid_downloads' => $level->min_paid_downloads,
        ];
    }
}
