<?php

namespace App\Http\Controllers;

use App\Models\Earning;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /api/contributor/earnings — the "Earnings summary" page behind the
 * sidebar link. Mirrors Shutterstock's own earnings-summary layout: an
 * all-time stat strip, then a single selected month's earnings broken down
 * day by day. We only ever pay a flat per-download rate (no
 * subscription/on-demand/enhanced license tiers), so the day rows only ever
 * populate the "Single & other" (images) / "Cart sales" (videos) columns —
 * the rest report zero honestly rather than fabricate a breakdown we don't
 * track.
 */
class ContributorEarningController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $contributorId = $request->user()->id;
        $now = Carbon::now();

        $month = max(1, min(12, (int) $request->query('month', $now->month)));
        $year = (int) $request->query('year', $now->year);

        $breakdown = $this->monthBreakdown($contributorId, $year, $month);

        return response()->json([
            'summary' => $this->earningsSummary($contributorId),
            'available_years' => $this->availableYears($contributorId),
            'month' => $month,
            'year' => $year,
            'label' => Carbon::create($year, $month, 1)->format('F Y'),
            'days' => $breakdown['days'],
            'totals' => $breakdown['totals'],
        ]);
    }

    /**
     * GET /api/contributor/earnings/day — the drill-down opened by clicking a
     * day row: every asset licensed that day, grouped by the same
     * subscriptions/on_demand/enhanced/single_other/cart_sales/clip_packs/
     * enhanced_video buckets as the monthly table (see class docblock — only
     * single_other and cart_sales are ever populated, the rest report 0
     * honestly).
     */
    public function day(Request $request): JsonResponse
    {
        $contributorId = $request->user()->id;
        $day = Carbon::parse((string) $request->query('date'))->startOfDay();

        $assets = Earning::where('contributor_id', $contributorId)
            ->whereBetween('created_at', [$day, $day->copy()->endOfDay()])
            ->with('upload.metadata')
            ->get()
            ->groupBy('upload_id')
            ->map(function ($group) {
                $upload = $group->first()->upload;
                $isVideo = $upload?->content_type === 'video';
                $thumbnail = $upload ? ($isVideo ? ($upload->thumbnail ?: $upload->preview_image) : ($upload->thumbnail ?: $upload->file_path)) : null;

                return [
                    'upload_id' => $upload?->id,
                    'title' => $upload?->metadata?->title ?: $upload?->original_name,
                    'thumbnail_url' => $thumbnail ? asset($thumbnail) : null,
                    'content_type' => $upload?->content_type ?? 'image',
                    'downloads' => $group->count(),
                    'earnings' => (float) $group->sum('amount'),
                    'category' => $isVideo ? 'cart_sales' : 'single_other',
                ];
            })
            ->values();

        $categories = [
            'subscriptions' => 0, 'on_demand' => 0, 'enhanced' => 0, 'single_other' => 0,
            'cart_sales' => 0, 'clip_packs' => 0, 'enhanced_video' => 0,
        ];
        foreach ($assets as $asset) {
            $categories[$asset['category']]++;
        }

        return response()->json([
            'date' => $day->toDateString(),
            'total_earnings' => (float) $assets->sum('earnings'),
            'total_downloads' => (int) $assets->sum('downloads'),
            'categories' => $categories,
            'assets' => $assets,
        ]);
    }

    /**
     * total_earned/today/this_month/downloads_count in one query instead of
     * four separate sum()/count() round trips against the same rows.
     */
    private function earningsSummary(int $contributorId): array
    {
        $row = Earning::where('contributor_id', $contributorId)
            ->selectRaw(
                'COALESCE(SUM(amount), 0) as total_earned,
                 COALESCE(SUM(CASE WHEN DATE(created_at) = ? THEN amount ELSE 0 END), 0) as today,
                 COALESCE(SUM(CASE WHEN MONTH(created_at) = ? AND YEAR(created_at) = ? THEN amount ELSE 0 END), 0) as this_month,
                 COUNT(*) as downloads_count',
                [now()->toDateString(), now()->month, now()->year]
            )
            ->first();

        return [
            'total_earned' => (float) $row->total_earned,
            'today' => (float) $row->today,
            'this_month' => (float) $row->this_month,
            'downloads_count' => (int) $row->downloads_count,
        ];
    }

    /** Day-by-day totals for one calendar month, split by image/video content type. */
    private function monthBreakdown(int $contributorId, int $year, int $month): array
    {
        $start = Carbon::create($year, $month, 1)->startOfMonth();
        $end = $start->copy()->endOfMonth();

        $rows = Earning::where('earnings.contributor_id', $contributorId)
            ->whereBetween('earnings.created_at', [$start, $end])
            ->join('uploads', 'uploads.id', '=', 'earnings.upload_id')
            ->selectRaw(
                "DATE(earnings.created_at) as day,
                 COUNT(*) as total_downloads,
                 COALESCE(SUM(earnings.amount), 0) as total_earnings,
                 COALESCE(SUM(CASE WHEN uploads.content_type != 'video' THEN earnings.amount ELSE 0 END), 0) as image_earnings,
                 COALESCE(SUM(CASE WHEN uploads.content_type = 'video' THEN earnings.amount ELSE 0 END), 0) as video_earnings,
                 SUM(CASE WHEN uploads.content_type != 'video' THEN 1 ELSE 0 END) as image_downloads,
                 SUM(CASE WHEN uploads.content_type = 'video' THEN 1 ELSE 0 END) as video_downloads"
            )
            ->groupBy('day')
            ->orderBy('day')
            ->get();

        $days = $rows->map(fn ($row) => [
            'date' => $row->day,
            'total_downloads' => (int) $row->total_downloads,
            'total_earnings' => (float) $row->total_earnings,
            'image_earnings' => (float) $row->image_earnings,
            'video_earnings' => (float) $row->video_earnings,
            'image_downloads' => (int) $row->image_downloads,
            'video_downloads' => (int) $row->video_downloads,
        ])->values()->all();

        $totals = [
            'total_downloads' => array_sum(array_column($days, 'total_downloads')),
            'total_earnings' => array_sum(array_column($days, 'total_earnings')),
            'image_earnings' => array_sum(array_column($days, 'image_earnings')),
            'video_earnings' => array_sum(array_column($days, 'video_earnings')),
            'image_downloads' => array_sum(array_column($days, 'image_downloads')),
            'video_downloads' => array_sum(array_column($days, 'video_downloads')),
        ];

        return ['days' => $days, 'totals' => $totals];
    }

    /** Every year this contributor has earned in, plus the current year even if empty — populates the year picker. */
    private function availableYears(int $contributorId): array
    {
        $years = Earning::where('contributor_id', $contributorId)
            ->selectRaw('DISTINCT YEAR(created_at) as y')
            ->pluck('y')
            ->map(fn ($y) => (int) $y)
            ->all();

        $years[] = (int) now()->year;

        return collect($years)->unique()->sort()->values()->all();
    }
}
