<?php

namespace App\Http\Middleware;

use App\Services\Uploads\UploadQuotaExceededException;
use App\Services\Uploads\UploadQuotaService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Blocks a contributor's upload request before any file touches disk once
 * they've hit their admin-set daily/weekly limit (see UploadQuotaService).
 * Mirrors EnsureNotRestricted's per-route middleware pattern.
 */
class EnsureUploadQuotaNotExceeded
{
    public function __construct(private readonly UploadQuotaService $quota)
    {
    }

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        try {
            $this->quota->assertCanUpload($user, $this->fileCount($request));
        } catch (UploadQuotaExceededException $exception) {
            return response()->json(['message' => $exception->getMessage()], Response::HTTP_TOO_MANY_REQUESTS);
        }

        return $next($request);
    }

    /** Mirrors AuthController::uploadAsset()'s own file-gathering so the count checked here matches what actually gets persisted. */
    private function fileCount(Request $request): int
    {
        $files = [];

        if ($request->hasFile('file')) {
            $files[] = $request->file('file');
        }
        if ($request->hasFile('files')) {
            $files = array_merge($files, $request->file('files'));
        }
        if ($request->hasFile('files[]')) {
            $files = array_merge($files, $request->file('files[]'));
        }
        if (empty($files)) {
            foreach ($request->allFiles() as $fileGroup) {
                $files = is_array($fileGroup) ? array_merge($files, $fileGroup) : [...$files, $fileGroup];
            }
        }

        return count($files);
    }
}
