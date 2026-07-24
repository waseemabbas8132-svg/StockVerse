<?php

namespace App\Http\Controllers;

use App\Models\Earning;
use App\Models\Order;
use App\Models\Payout;
use App\Models\Upload;
use App\Models\User;
use App\Notifications\AccountDeletionNotification;
use App\Notifications\AccountStatusNotification;
use App\Services\Uploads\UploadQuotaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * Admin management of all platform users (contributors + customers):
 * restrict (blocks uploads/orders, login still allowed), ban (blocks login
 * entirely), or reactivate. Both restrict and ban support an optional
 * expiry — a temporary action that lifts itself once the expiry passes
 * (see User::isBanned()/isRestricted()), or a permanent one when omitted.
 */
class AdminUserController extends Controller
{
    private const PER_PAGE = 20;

    public function index(Request $request): JsonResponse
    {
        $query = User::query()->where('role', '!=', 'admin');

        if ($search = trim((string) $request->query('q', ''))) {
            $query->where(function ($inner) use ($search) {
                $inner->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($role = $request->query('role')) {
            $query->where('role', $role);
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $users = $query->orderByDesc('created_at')->paginate(self::PER_PAGE);

        return response()->json([
            'items' => collect($users->items())->map(fn (User $user) => $this->summary($user)),
            'page' => $users->currentPage(),
            'last_page' => $users->lastPage(),
            'total' => $users->total(),
        ]);
    }

    /** Full profile view behind the admin's "View Profile" action — basic account info plus role-specific activity stats. */
    public function show(User $user, UploadQuotaService $quota): JsonResponse
    {
        $profile = $this->summary($user);

        if ($user->role === 'contributor') {
            $uploads = Upload::where('user_id', $user->id);
            $statusCounts = (clone $uploads)->selectRaw('review_status, count(*) as count')->groupBy('review_status')->pluck('count', 'review_status');

            $profile['contributor_stats'] = [
                'total_uploads' => (clone $uploads)->count(),
                'images' => (clone $uploads)->images()->count(),
                'videos' => (clone $uploads)->videos()->count(),
                'published' => (int) ($statusCounts['published'] ?? 0),
                'manual_review' => (int) ($statusCounts['manual_review'] ?? 0),
                'rejected' => (int) ($statusCounts['rejected'] ?? 0),
                'storage_bytes' => (int) (clone $uploads)->sum('size'),
            ];
            $profile['upload_quota'] = array_merge($quota->remaining($user), [
                'daily_override' => $user->daily_upload_limit_override,
                'weekly_override' => $user->weekly_upload_limit_override,
            ]);
            $profile['contributor_earnings'] = $this->contributorEarnings($user->id);
        } elseif ($user->role === 'customer') {
            $orders = Order::where('customer_id', $user->id);
            $paidOrders = (clone $orders)->whereHas('payment', fn ($q) => $q->where('payment_status', 'paid'));

            $profile['customer_stats'] = [
                'total_orders' => (clone $orders)->count(),
                'paid_orders' => (clone $paidOrders)->count(),
                'total_spent' => (float) (clone $paidOrders)->sum('total'),
            ];
        }

        return response()->json(['user' => $profile]);
    }

    public function restrict(Request $request, User $user): JsonResponse
    {
        return $this->suspend($request, $user, 'restricted');
    }

    public function ban(Request $request, User $user): JsonResponse
    {
        $response = $this->suspend($request, $user, 'banned');

        // Cut off any session already in progress — a ban should take effect
        // immediately, not just on the user's next login attempt.
        $user->tokens()->delete();

        return $response;
    }

    private function suspend(Request $request, User $user, string $status): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:1000'],
            'until' => ['nullable', 'date', 'after:now'],
        ]);

        $user->update([
            'status' => $status,
            'suspended_until' => $validated['until'] ?? null,
            'suspension_reason' => $validated['reason'],
        ]);

        $user->notify(new AccountStatusNotification($status, $validated['reason'], $validated['until'] ?? null));

        $durationNote = isset($validated['until'])
            ? ' until ' . Carbon::parse($validated['until'])->format('M j, Y g:i A')
            : ' permanently';

        return response()->json([
            'message' => ucfirst($status) . " {$user->name}{$durationNote}.",
            'user' => $this->summary($user->fresh()),
        ]);
    }

    public function reactivate(User $user): JsonResponse
    {
        $user->update([
            'status' => 'active',
            'suspended_until' => null,
            'suspension_reason' => null,
        ]);

        $user->notify(new AccountStatusNotification('reactivated'));

        return response()->json([
            'message' => "{$user->name} reactivated.",
            'user' => $this->summary($user->fresh()),
        ]);
    }

    /** Cancels a self-requested account deletion within its 30-day grace window, restoring full access. */
    public function recover(User $user): JsonResponse
    {
        if (! $user->isPendingDeletion()) {
            return response()->json(['message' => "{$user->name}'s account isn't scheduled for deletion."], 422);
        }

        $user->update([
            'status' => 'active',
            'deletion_requested_at' => null,
            'scheduled_deletion_at' => null,
        ]);

        $user->notify(new AccountDeletionNotification('recovered'));

        return response()->json([
            'message' => "{$user->name}'s account has been recovered.",
            'user' => $this->summary($user->fresh()),
        ]);
    }

    /**
     * How many of this contributor's uploads have been paid-downloaded, what
     * that's earned them (Earning is a pure append-only ledger), and how much
     * of it has actually been paid out (Payout is the offsetting ledger) —
     * balance_due is simply earned minus paid, no status column to drift.
     */
    private function contributorEarnings(int $contributorId): array
    {
        $earningRow = Earning::where('contributor_id', $contributorId)
            ->selectRaw('COUNT(*) as paid_downloads, COALESCE(SUM(amount), 0) as total_earned')
            ->first();

        $totalEarned = (float) $earningRow->total_earned;
        $totalPaidOut = (float) Payout::where('contributor_id', $contributorId)->sum('amount');

        return [
            'paid_downloads' => (int) $earningRow->paid_downloads,
            'total_earned' => $totalEarned,
            'total_paid_out' => $totalPaidOut,
            'balance_due' => round($totalEarned - $totalPaidOut, 2),
            'recent_payouts' => Payout::where('contributor_id', $contributorId)
                ->orderByDesc('paid_at')
                ->limit(10)
                ->get()
                ->map(fn (Payout $payout) => [
                    'id' => $payout->id,
                    'amount' => $payout->amount,
                    'currency' => $payout->currency,
                    'note' => $payout->note,
                    'paid_at' => $payout->paid_at->toIso8601String(),
                ]),
        ];
    }

    /** Admin records a payment they made to the contributor outside the system (bank transfer, etc.) — this is bookkeeping, not a live payment integration. */
    public function recordPayout(Request $request, User $user): JsonResponse
    {
        if ($user->role !== 'contributor') {
            return response()->json(['message' => 'Payouts only apply to contributor accounts.'], 422);
        }

        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01', 'max:10000000'],
            'note' => ['nullable', 'string', 'max:255'],
            'paid_at' => ['nullable', 'date'],
        ]);

        Payout::create([
            'contributor_id' => $user->id,
            'amount' => $validated['amount'],
            'currency' => 'PKR',
            'note' => $validated['note'] ?? null,
            'paid_at' => $validated['paid_at'] ?? now(),
        ]);

        return response()->json([
            'message' => "Payout of Rs. " . number_format($validated['amount'], 2) . " recorded for {$user->name}.",
            'contributor_earnings' => $this->contributorEarnings($user->id),
        ]);
    }

    /** Per-contributor daily/weekly upload cap override — null clears it back to the site-wide default. */
    public function updateUploadLimits(Request $request, User $user, UploadQuotaService $quota): JsonResponse
    {
        if ($user->role !== 'contributor') {
            return response()->json(['message' => 'Upload limits only apply to contributor accounts.'], 422);
        }

        $validated = $request->validate([
            'daily_upload_limit_override' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'weekly_upload_limit_override' => ['nullable', 'integer', 'min:0', 'max:50000'],
        ]);

        $user->update([
            'daily_upload_limit_override' => $validated['daily_upload_limit_override'] ?? null,
            'weekly_upload_limit_override' => $validated['weekly_upload_limit_override'] ?? null,
        ]);

        return response()->json([
            'message' => "Upload limits updated for {$user->name}.",
            'upload_quota' => array_merge($quota->remaining($user->fresh()), [
                'daily_override' => $user->daily_upload_limit_override,
                'weekly_override' => $user->weekly_upload_limit_override,
            ]),
        ]);
    }

    private function summary(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
            'status' => $user->effectiveStatus(),
            'suspended_until' => $user->suspended_until?->toIso8601String(),
            'suspension_reason' => $user->suspension_reason,
            'scheduled_deletion_at' => $user->scheduled_deletion_at?->toIso8601String(),
            'email_verified' => $user->email_verified_at !== null,
            'created_at' => $user->created_at->toIso8601String(),
        ];
    }
}
