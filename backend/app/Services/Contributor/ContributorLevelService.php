<?php

namespace App\Services\Contributor;

use App\Models\ContributorLevel;
use App\Models\Earning;
use Illuminate\Support\Collection;

/**
 * A contributor's level is never stored — it's always resolved live from
 * their paid-download count (one Earning row per actual paid download,
 * already the source of truth the earnings page uses) against the
 * admin-configurable ContributorLevel thresholds. This means editing a
 * threshold, or adding/removing a tier in the admin panel, instantly
 * re-applies to every contributor with no backfill/migration needed.
 */
class ContributorLevelService
{
    public function paidDownloadCount(int $contributorId): int
    {
        return Earning::where('contributor_id', $contributorId)->count();
    }

    /** Every level ordered by threshold, each with a derived 1-indexed `level_number` (see the migration's docblock for why this isn't a stored column). */
    public function allLevelsRanked(): Collection
    {
        return ContributorLevel::orderBy('min_paid_downloads')->get()->values()->map(function ($level, $index) {
            $level->level_number = $index + 1;

            return $level;
        });
    }

    /** The highest tier whose threshold the contributor has reached. Always non-null as long as at least one level exists (the lowest starts at 0 downloads). */
    public function currentLevelFor(int $contributorId, ?Collection $ranked = null): ?ContributorLevel
    {
        $count = $this->paidDownloadCount($contributorId);
        $ranked ??= $this->allLevelsRanked();

        return $ranked->filter(fn ($level) => $level->min_paid_downloads <= $count)->last();
    }

    /** The next tier above the contributor's current one — null once they're at the top tier. */
    public function nextLevelFor(int $contributorId, ?Collection $ranked = null, ?ContributorLevel $current = null): ?ContributorLevel
    {
        $ranked ??= $this->allLevelsRanked();
        $current ??= $this->currentLevelFor($contributorId, $ranked);
        if (! $current) {
            return null;
        }

        return $ranked->first(fn ($level) => $level->min_paid_downloads > $current->min_paid_downloads);
    }

    /** Everything the contributor-facing Levels page and the welcome popup need in one call. */
    public function summaryFor(int $contributorId): array
    {
        $ranked = $this->allLevelsRanked();
        $count = $this->paidDownloadCount($contributorId);
        $current = $this->currentLevelFor($contributorId, $ranked);
        $next = $this->nextLevelFor($contributorId, $ranked, $current);

        return [
            'paid_downloads' => $count,
            'current_level' => $current,
            'next_level' => $next,
            'downloads_to_next_level' => $next ? max(0, $next->min_paid_downloads - $count) : null,
            'all_levels' => $ranked,
        ];
    }
}
