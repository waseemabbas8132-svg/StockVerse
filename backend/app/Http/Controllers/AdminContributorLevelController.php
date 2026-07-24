<?php

namespace App\Http\Controllers;

use App\Models\ContributorLevel;
use App\Services\Contributor\ContributorLevelService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Admin management of contributor gamification tiers (Silver/Gold/
 * Platinum/...) — how many levels exist and how many paid downloads each
 * one requires. A contributor's current level is never stored anywhere;
 * changes here apply instantly to every contributor (see
 * ContributorLevelService).
 */
class AdminContributorLevelController extends Controller
{
    public function __construct(private readonly ContributorLevelService $levels)
    {
    }

    public function index(): JsonResponse
    {
        return response()->json([
            'items' => $this->levels->allLevelsRanked()->map(fn ($level) => $this->summary($level))->values(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $this->validated($request);
        $level = ContributorLevel::create($validated);

        return response()->json([
            'message' => "Level \"{$level->name}\" created.",
            'item' => $this->summary($level, true),
        ], 201);
    }

    public function update(Request $request, ContributorLevel $contributorLevel): JsonResponse
    {
        $validated = $this->validated($request, $contributorLevel->id);
        $contributorLevel->update($validated);

        return response()->json([
            'message' => "Level \"{$contributorLevel->name}\" updated.",
            'item' => $this->summary($contributorLevel->fresh(), true),
        ]);
    }

    public function destroy(ContributorLevel $contributorLevel): JsonResponse
    {
        // The lowest tier (0 paid downloads) is what every contributor
        // starts at — deleting it would leave a brand-new contributor
        // resolving to no level at all.
        if ((int) $contributorLevel->min_paid_downloads === 0 && ContributorLevel::where('min_paid_downloads', 0)->count() === 1) {
            return response()->json([
                'message' => 'The starting tier (0 paid downloads) can\'t be deleted — every contributor needs a level to start at. Edit it instead.',
            ], 422);
        }

        $name = $contributorLevel->name;
        $contributorLevel->delete();

        return response()->json(['message' => "Level \"{$name}\" deleted."]);
    }

    private function validated(Request $request, ?int $ignoreId = null): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'min_paid_downloads' => [
                'required', 'integer', 'min:0',
                \Illuminate\Validation\Rule::unique('contributor_levels', 'min_paid_downloads')->ignore($ignoreId),
            ],
        ]);
    }

    private function summary(ContributorLevel $level, bool $refreshRank = false): array
    {
        // store()/update() return the single affected row, which doesn't
        // carry the derived level_number allLevelsRanked() computes — look
        // it back up so the response is never stale after a create/edit
        // that could shift every other tier's rank.
        $rank = $refreshRank
            ? $this->levels->allLevelsRanked()->firstWhere('id', $level->id)?->level_number
            : $level->level_number;

        return [
            'id' => $level->id,
            'level_number' => $rank,
            'name' => $level->name,
            'min_paid_downloads' => $level->min_paid_downloads,
        ];
    }
}
