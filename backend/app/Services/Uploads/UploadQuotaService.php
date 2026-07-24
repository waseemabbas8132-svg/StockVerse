<?php

namespace App\Services\Uploads;

use App\Models\User;
use Illuminate\Support\Carbon;

/**
 * Admin-configurable daily/weekly cap on how many files a contributor can
 * upload — global default lives in Setting (contributor_daily_upload_limit /
 * contributor_weekly_upload_limit), optionally overridden per-contributor via
 * User::daily_upload_limit_override / weekly_upload_limit_override.
 *
 * "Daily" resets at midnight (server time); "weekly" resets at the start of
 * the calendar week (Carbon's default, Monday) — both are simple rolling
 * windows measured against Upload.created_at, not a separate counter table,
 * so nothing needs a scheduled reset job.
 */
class UploadQuotaService
{
    /**
     * @return array{daily_limit:int,daily_used:int,daily_remaining:int,weekly_limit:int,weekly_used:int,weekly_remaining:int}
     */
    public function remaining(User $user): array
    {
        $dailyLimit = $user->effectiveDailyUploadLimit();
        $weeklyLimit = $user->effectiveWeeklyUploadLimit();

        $usedToday = $user->uploadCountSince(Carbon::now()->startOfDay());
        $usedThisWeek = $user->uploadCountSince(Carbon::now()->startOfWeek());

        return [
            'daily_limit' => $dailyLimit,
            'daily_used' => $usedToday,
            'daily_remaining' => max(0, $dailyLimit - $usedToday),
            'weekly_limit' => $weeklyLimit,
            'weekly_used' => $usedThisWeek,
            'weekly_remaining' => max(0, $weeklyLimit - $usedThisWeek),
        ];
    }

    /**
     * @throws UploadQuotaExceededException when uploading $count more files
     *         would exceed either window's remaining allowance.
     */
    public function assertCanUpload(User $user, int $count): void
    {
        $quota = $this->remaining($user);

        if ($count > $quota['daily_remaining']) {
            throw new UploadQuotaExceededException($quota['daily_remaining'] === 0
                ? "You've reached your daily upload limit of {$quota['daily_limit']}. Try again tomorrow."
                : "That would exceed your daily upload limit of {$quota['daily_limit']} — you have {$quota['daily_remaining']} left today.");
        }

        if ($count > $quota['weekly_remaining']) {
            throw new UploadQuotaExceededException($quota['weekly_remaining'] === 0
                ? "You've reached your weekly upload limit of {$quota['weekly_limit']}. Try again next week."
                : "That would exceed your weekly upload limit of {$quota['weekly_limit']} — you have {$quota['weekly_remaining']} left this week.");
        }
    }
}
