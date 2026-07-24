<?php

namespace App\Http\Controllers;

use App\Models\AdminAlert;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Admin's own notification feed — see AdminAlert model for rationale. */
class AdminAlertController extends Controller
{
    private const LIMIT = 30;

    public function index(): JsonResponse
    {
        $alerts = AdminAlert::query()
            ->with('upload:id,content_type,original_name')
            ->latest()
            ->limit(self::LIMIT)
            ->get()
            ->map(fn (AdminAlert $alert) => [
                'id' => $alert->id,
                'type' => $alert->type,
                'message' => $alert->message,
                'upload_id' => $alert->upload_id,
                'filename' => $alert->upload?->original_name,
                'content_type' => $alert->upload?->content_type ?? 'image',
                'read_at' => $alert->read_at?->toIso8601String(),
                'created_at' => $alert->created_at->toIso8601String(),
            ]);

        return response()->json([
            'alerts' => $alerts,
            'unread_count' => AdminAlert::whereNull('read_at')->count(),
        ]);
    }

    public function markRead(string $id): JsonResponse
    {
        $alert = AdminAlert::find($id);

        if (! $alert) {
            return response()->json(['message' => 'Alert not found.'], Response::HTTP_NOT_FOUND);
        }

        $alert->update(['read_at' => now()]);

        return response()->json(['message' => 'Marked as read.']);
    }

    public function markAllRead(): JsonResponse
    {
        AdminAlert::whereNull('read_at')->update(['read_at' => now()]);

        return response()->json(['message' => 'All alerts marked as read.']);
    }
}
