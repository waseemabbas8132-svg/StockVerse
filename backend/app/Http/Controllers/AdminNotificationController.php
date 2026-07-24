<?php

namespace App\Http\Controllers;

use App\Models\AdminSentNotification;
use App\Models\User;
use App\Notifications\AdminNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Notification;

/**
 * Lets an admin compose a free-form message and send it — as an in-app
 * notification AND an email — to one specific user or to every user.
 * Admin auth here is a shared token (see AdminTokenMiddleware), not a real
 * User record, so "who can I send to" is simply every row in `users`
 * (contributors and customers alike).
 */
class AdminNotificationController extends Controller
{
    /** Small user picker for the admin UI — search by name or email. */
    public function searchUsers(Request $request): JsonResponse
    {
        $query = trim((string) $request->query('q', ''));

        $users = User::query()
            ->when($query !== '', function ($builder) use ($query) {
                $builder->where('name', 'like', "%{$query}%")
                    ->orWhere('email', 'like', "%{$query}%");
            })
            ->orderBy('name')
            ->limit(20)
            ->get(['id', 'name', 'email', 'role']);

        return response()->json(['users' => $users]);
    }

    public function send(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'broadcast' => ['sometimes', 'boolean'],
            'user_id' => ['required_if:broadcast,false', 'nullable', 'integer', 'exists:users,id'],
            'subject' => ['required', 'string', 'max:150'],
            'message' => ['required', 'string', 'max:2000'],
        ]);

        $notification = new AdminNotification($validated['subject'], $validated['message']);
        $broadcast = (bool) ($validated['broadcast'] ?? false);
        $sentCount = 0;
        $targetUser = null;

        if ($broadcast) {
            // Chunk so a large user base never loads into memory at once;
            // each chunk gets one Notification::send() call (Laravel handles
            // per-user delivery — one database row + one email per user).
            User::query()->chunk(100, function ($users) use ($notification, &$sentCount) {
                Notification::send($users, $notification);
                $sentCount += $users->count();
            });
        } else {
            $targetUser = User::findOrFail($validated['user_id']);
            $targetUser->notify($notification);
            $sentCount = 1;
        }

        // Audit-log the SEND ACTION itself (see AdminSentNotification) so the
        // admin can review what they've sent — separate from the per-recipient
        // rows in `notifications`, which can't be regrouped back into "one send".
        AdminSentNotification::create([
            'subject' => $validated['subject'],
            'message' => $validated['message'],
            'broadcast' => $broadcast,
            'user_id' => $targetUser?->id,
            'recipient_name' => $targetUser?->name,
            'recipient_email' => $targetUser?->email,
            'recipient_count' => $sentCount,
        ]);

        return response()->json([
            'message' => $broadcast
                ? "Notification sent to {$sentCount} user(s)."
                : 'Notification sent.',
            'sent_count' => $sentCount,
        ]);
    }

    /** History of every notification the admin has sent, newest first. */
    public function sent(Request $request): JsonResponse
    {
        $sent = AdminSentNotification::query()
            ->orderByDesc('created_at')
            ->paginate(min((int) $request->query('per_page', 20), 100));

        return response()->json([
            'items' => $sent->items(),
            'page' => $sent->currentPage(),
            'last_page' => $sent->lastPage(),
            'total' => $sent->total(),
        ]);
    }
}
