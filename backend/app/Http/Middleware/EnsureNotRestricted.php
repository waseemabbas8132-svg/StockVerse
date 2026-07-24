<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Blocks write actions (upload, submit content, place orders) for a
 * restricted user — unlike a ban, they can still log in and browse. Applied
 * per-route (not globally) so read-only endpoints stay available.
 */
class EnsureNotRestricted
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && $user->isRestricted()) {
            $message = 'Your account is restricted and cannot perform this action.';
            if ($user->suspension_reason) {
                $message .= " Reason: {$user->suspension_reason}";
            }

            return response()->json(['message' => $message], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}
