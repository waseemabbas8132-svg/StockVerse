<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

class AdminTokenMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();

        if (! $token || ! Cache::has('admin_auth_token') || Cache::get('admin_auth_token') !== $token) {
            return response()->json(['message' => 'Unauthorized admin access.'], Response::HTTP_UNAUTHORIZED);
        }

        return $next($request);
    }
}
