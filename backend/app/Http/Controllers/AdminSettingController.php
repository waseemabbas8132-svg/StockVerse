<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Admin-tunable platform settings — starts with the new-customer free-download quota. */
class AdminSettingController extends Controller
{
    /** Contributor portfolio grid page size — read here AND by AuthController::listImages. */
    public static function portfolioPageSize(): int
    {
        return (int) Setting::get('portfolio_page_size', 6);
    }

    public function index(): JsonResponse
    {
        return response()->json([
            'free_image_limit' => User::freeImageLimit(),
            'free_video_limit' => User::freeVideoLimit(),
            'contributor_earning_per_download' => (float) Setting::get('contributor_earning_per_download', 10),
            'contributor_daily_upload_limit' => User::dailyUploadLimit(),
            'contributor_weekly_upload_limit' => User::weeklyUploadLimit(),
            'portfolio_page_size' => self::portfolioPageSize(),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'free_image_limit' => ['required', 'integer', 'min:0', 'max:100'],
            'free_video_limit' => ['required', 'integer', 'min:0', 'max:100'],
            'contributor_earning_per_download' => ['required', 'numeric', 'min:0'],
            'contributor_daily_upload_limit' => ['required', 'integer', 'min:1', 'max:10000'],
            'contributor_weekly_upload_limit' => ['required', 'integer', 'min:1', 'max:50000'],
            'portfolio_page_size' => ['required', 'integer', 'min:1', 'max:100'],
        ]);

        Setting::set('free_image_limit', $validated['free_image_limit']);
        Setting::set('free_video_limit', $validated['free_video_limit']);
        Setting::set('contributor_earning_per_download', $validated['contributor_earning_per_download']);
        Setting::set('contributor_daily_upload_limit', $validated['contributor_daily_upload_limit']);
        Setting::set('contributor_weekly_upload_limit', $validated['contributor_weekly_upload_limit']);
        Setting::set('portfolio_page_size', $validated['portfolio_page_size']);

        return response()->json([
            'message' => 'Settings updated.',
            'free_image_limit' => $validated['free_image_limit'],
            'free_video_limit' => $validated['free_video_limit'],
            'contributor_earning_per_download' => $validated['contributor_earning_per_download'],
            'contributor_daily_upload_limit' => $validated['contributor_daily_upload_limit'],
            'contributor_weekly_upload_limit' => $validated['contributor_weekly_upload_limit'],
            'portfolio_page_size' => $validated['portfolio_page_size'],
        ]);
    }
}
