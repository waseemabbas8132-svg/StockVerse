<?php

namespace App\Http\Controllers;

use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Http\Requests\ForgotPasswordRequest;
use App\Http\Requests\ResetPasswordRequest;
use App\Mail\PasswordOtpMail;
use App\Models\AdminAlert;
use App\Models\Earning;
use App\Models\Order;
use App\Models\PasswordResetToken;
use App\Models\Payment;
use App\Models\Upload;
use App\Models\UploadMetadata;
use App\Models\User;
use App\Notifications\ContentSubmittedNotification;
use App\Services\Ai\PythonReviewClient;
use App\Services\Ai\ReviewReportService;
use App\Services\Uploads\UploadQuotaService;
use Carbon\Carbon;
use Illuminate\Auth\Events\Registered;
use Illuminate\Auth\Events\Verified;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Illuminate\Support\Facades\URL;

class AuthController extends Controller
{
    private const ADMIN_EMAIL = 'admin@gmail.com';
    private const ADMIN_PASSWORD = 'Admin@123';

    private function normalizeEmail(string $email): string
    {
        return strtolower(trim($email));
    }

    public function register(RegisterRequest $request): JsonResponse
    {
        $email = $this->normalizeEmail($request->email);

        $user = User::create([
            'name' => $request->name,
            'email' => $email,
            'password' => Hash::make($request->password),
            'role' => $request->role,
            'email_verified_at' => null,
        ]);

        event(new Registered($user));
        $token = $user->createToken('auth-token')->plainTextToken;

        return response()->json([
            'message' => 'Verification email sent successfully. Please verify your email before logging in.',
            'user' => $user->only(['id', 'name', 'email', 'role']),
            'role' => $user->role,
            'token' => $token,
        ], Response::HTTP_CREATED);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $credentials = $request->only('email', 'password');
        $credentials['email'] = $this->normalizeEmail($credentials['email']);

        if ($credentials['email'] === self::ADMIN_EMAIL && $credentials['password'] === self::ADMIN_PASSWORD) {
            $token = Str::random(80);
            Cache::put('admin_auth_token', $token, now()->addHours(2));

            return response()->json([
                'message' => 'Admin login successful.',
                'role' => 'admin',
                'redirect' => '/admin/dashboard',
                'token' => $token,
            ], Response::HTTP_OK);
        }

        $user = User::where('email', $credentials['email'])->first();

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            return response()->json([
                'message' => 'Invalid email or password.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        if ($user->role !== 'admin' && empty($user->email_verified_at)) {
            return response()->json([
                'message' => 'Please verify your email before logging in.',
            ], Response::HTTP_FORBIDDEN);
        }

        if ($user->isBanned()) {
            $until = $user->suspended_until?->format('M j, Y g:i A');
            $message = $until
                ? "Your account is suspended until {$until}."
                : 'Your account has been permanently banned.';
            if ($user->suspension_reason) {
                $message .= " Reason: {$user->suspension_reason}";
            }

            return response()->json(['message' => $message], Response::HTTP_FORBIDDEN);
        }

        if ($user->isPendingDeletion()) {
            $deletionDate = $user->scheduled_deletion_at?->format('M j, Y');
            $adminEmail = config('marketplace.admin_contact_email');

            return response()->json([
                'message' => "This account is scheduled for permanent deletion on {$deletionDate}. To recover it before then, contact {$adminEmail}.",
            ], Response::HTTP_FORBIDDEN);
        }

        Auth::login($user);
        $token = $user->createToken('auth-token')->plainTextToken;

        // Only a contributor's genuine first login (profile_onboarded_at
        // still NULL) is routed through the onboarding form — everyone else,
        // including contributors who already completed or skipped it, goes
        // straight to their dashboard.
        $needsOnboarding = $user->role === 'contributor' && $user->profile_onboarded_at === null;
        $redirect = match (true) {
            $needsOnboarding => '/contributor/onboarding',
            $user->role === 'contributor' => '/contributor/dashboard',
            default => '/customer/dashboard',
        };

        return response()->json([
            'message' => 'Login successful.',
            'user' => [
                ...$user->only(['id', 'name', 'email', 'role']),
                'profile_onboarded' => $user->profile_onboarded_at !== null,
                'avatar_url' => $user->avatar_path ? asset($user->avatar_path) : null,
            ],
            'role' => $user->role,
            'redirect' => $redirect,
            'token' => $token,
        ], Response::HTTP_OK);
    }

    public function logout(Request $request): JsonResponse
    {
        // Admin (cache-token) cleanup — harmless for regular users.
        if ($request->bearerToken() === Cache::get('admin_auth_token')) {
            Cache::forget('admin_auth_token');
        }

        if ($request->hasSession()) {
            $request->session()->forget(['admin_auth_token', 'admin_logged_in']);
        }

        // Resolve the user via the session (web guard) or the bearer token (sanctum).
        $user = $request->user() ?? $request->user('sanctum');

        if ($user) {
            // Token-authenticated: revoke the presented token. Session-authenticated:
            // currentAccessToken() is a TransientToken (not deletable), so revoke the
            // user's issued tokens instead — the SPA stores exactly one per login.
            $accessToken = $user->currentAccessToken();
            if ($accessToken instanceof \Laravel\Sanctum\PersonalAccessToken) {
                $accessToken->delete();
            } else {
                $user->tokens()->delete();
            }

            Auth::guard('web')->logout();

            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
        }

        return response()->json(['message' => 'Logged out successfully.'], Response::HTTP_OK);
    }

    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        $email = strtolower(trim($request->email));
        $user = User::where('email', $email)->first();

        if (! $user) {
            return response()->json([
                'message' => 'We could not find a user with that email address.',
            ], Response::HTTP_NOT_FOUND);
        }

        PasswordResetToken::where('email', $email)->delete();

        $otp = rand(100000, 999999);
        $expiresAt = Carbon::now()->addMinutes(2);

        $resetToken = PasswordResetToken::create([
            'user_id' => $user->id,
            'email' => $email,
            'otp' => Hash::make($otp),
            'expires_at' => $expiresAt,
        ]);

        try {
            Mail::to($email)->send(new PasswordOtpMail($user, $otp, $expiresAt));
        } catch (\Throwable $exception) {
            return response()->json([
                'message' => 'Unable to send OTP email. Please try again later.',
            ], Response::HTTP_INTERNAL_SERVER_ERROR);
        }

        return response()->json([
            'message' => 'OTP sent to your email address.',
            'email' => $user->email,
            'expires_at' => $expiresAt->toDateTimeString(),
        ], Response::HTTP_OK);
    }

    public function resendOtp(ForgotPasswordRequest $request): JsonResponse
    {
        $email = strtolower(trim($request->email));
        $user = User::where('email', $email)->first();

        if (! $user) {
            return response()->json(['message' => 'Email not found.'], Response::HTTP_NOT_FOUND);
        }

        $existing = PasswordResetToken::where('email', $email)->latest()->first();

        if ($existing && $existing->created_at->diffInSeconds(now()) < 60) {
            return response()->json([
                'message' => 'You can request a new OTP after 60 seconds.',
                'retry_after' => 60 - $existing->created_at->diffInSeconds(now()),
            ], Response::HTTP_TOO_MANY_REQUESTS);
        }

        PasswordResetToken::where('email', $email)->delete();

        $otp = rand(100000, 999999);
        $expiresAt = Carbon::now()->addMinutes(2);

        PasswordResetToken::create([
            'user_id' => $user->id,
            'email' => $email,
            'otp' => Hash::make($otp),
            'expires_at' => $expiresAt,
        ]);

        try {
            Mail::to($email)->send(new PasswordOtpMail($user, $otp, $expiresAt));
        } catch (\Throwable $exception) {
            return response()->json([
                'message' => 'Unable to send OTP email. Please try again later.',
            ], Response::HTTP_INTERNAL_SERVER_ERROR);
        }

        return response()->json([
            'message' => 'A new OTP has been sent to your email.',
            'expires_at' => $expiresAt->toDateTimeString(),
        ], Response::HTTP_OK);
    }

    public function verifyOtp(Request $request): JsonResponse
    {
        $request->validate([
            'email' => ['required', 'email'],
            'otp' => ['required', 'digits:6'],
        ]);

        $email = $this->normalizeEmail($request->email);
        $resetToken = PasswordResetToken::where('email', $email)
            ->whereNull('used_at')
            ->latest()
            ->first();

        if (! $resetToken) {
            return response()->json(['message' => 'OTP not found or already used.'], Response::HTTP_NOT_FOUND);
        }

        if (Carbon::now()->greaterThan($resetToken->expires_at)) {
            $resetToken->delete();

            return response()->json(['message' => 'OTP has expired. Please request a new one.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        if ($resetToken->attempts >= 5) {
            return response()->json(['message' => 'Too many invalid attempts. Please request a new OTP.'], Response::HTTP_TOO_MANY_REQUESTS);
        }

        if (! Hash::check($request->otp, $resetToken->otp)) {
            $resetToken->increment('attempts');
            return response()->json(['message' => 'The provided OTP is invalid.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $resetToken->update(['used_at' => now()]);

        return response()->json([
            'message' => 'OTP verified successfully.',
            'email' => $request->email,
        ], Response::HTTP_OK);
    }

    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $email = $this->normalizeEmail($request->email);
        $resetToken = PasswordResetToken::where('email', $email)
            ->whereNotNull('used_at')
            ->latest()
            ->first();

        if (! $resetToken) {
            return response()->json(['message' => 'OTP verification required before resetting password.'], Response::HTTP_FORBIDDEN);
        }

        $user = User::where('email', $email)->first();

        if (! $user) {
            return response()->json(['message' => 'User not found.'], Response::HTTP_NOT_FOUND);
        }

        $user->update(['password' => Hash::make($request->password)]);
        $resetToken->delete();

        return response()->json(['message' => 'Password reset successful. Please log in.'], Response::HTTP_OK);
    }

    public function user(Request $request): JsonResponse
    {
        return response()->json(['user' => $request->user()]);
    }

    // Illustration/Vector files are legitimately much smaller than a
    // camera-quality photo (a flat icon or a small EPS vector can be a few
    // KB) — config/ai.php's image_min_kb (250 KB) is a Photo-specific floor
    // that would wrongly reject perfectly valid small artwork.
    private const ARTWORK_MIN_KB = 1;

    /**
     * Per-type file size rule (stock-marketplace standards):
     * photos 250 KB – 20 MB, videos 2 MB – 500 MB (configurable in
     * config/ai.php); illustrations/vectors 1 KB – 20 MB (same ceiling as
     * photos, no Photo-specific floor).
     */
    private function assetSizeRule(?string $contentTypeHint = null): \Closure
    {
        return function (string $attribute, $value, \Closure $fail) use ($contentTypeHint): void {
            if (! $value instanceof \Illuminate\Http\UploadedFile) {
                return;
            }

            $contentType = $this->detectContentType($value, $contentTypeHint);
            $isVideo = $contentType === 'video';
            $isArtwork = in_array($contentType, ['illustration', 'vector'], true);

            $format = fn (int $kb): string => $kb >= 1024 ? round($kb / 1024) . ' MB' : $kb . ' KB';

            $minKb = $isArtwork ? self::ARTWORK_MIN_KB : (int) config($isVideo ? 'ai.upload.video_min_kb' : 'ai.upload.image_min_kb');
            $maxKb = (int) config($isVideo ? 'ai.upload.video_max_kb' : 'ai.upload.image_max_kb');
            $type = $isVideo ? 'Videos' : ($isArtwork ? ucfirst($contentType) . 's' : 'Images');

            $sizeKb = (int) ceil($value->getSize() / 1024);
            if ($sizeKb < $minKb || $sizeKb > $maxKb) {
                $fail("{$type} must be between {$format($minKb)} and {$format($maxKb)}. \"{$value->getClientOriginalName()}\" is {$format($sizeKb)}.");
            }
        };
    }

    private const VECTOR_EXTENSIONS = ['eps', 'ai', 'svg'];
    // svg is deliberately excluded here — it's always caught by the vector
    // check above first, so it would never reach this branch anyway.
    private const ILLUSTRATION_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];

    /**
     * Classify an uploaded file as image|video|illustration|vector. Video
     * and Vector are both determined purely from the file itself (extension
     * is the fallback for video because AVI/MKV MIME detection is unreliable
     * across browsers — "application/octet-stream" is common; Vector
     * formats — EPS/AI/SVG — are simply never anything else). Illustration
     * can't be told apart from a plain Photo by file type alone (both are
     * ordinary JPG/PNG) — pixel-statistics heuristics (color-histogram,
     * edge/flatness) were tried and both misclassified real studio-style
     * stock photos (large flat/white backgrounds score as "flat" just like
     * an illustration), so this is a single upload button with a one-click
     * Photo/Illustration confirmation on the frontend instead — $hint
     * carries that choice through.
     */
    private function detectContentType(\Illuminate\Http\UploadedFile $file, ?string $hint = null): string
    {
        $mime = strtolower((string) $file->getClientMimeType());
        $extension = strtolower((string) $file->getClientOriginalExtension());

        $isVideo = str_starts_with($mime, 'video/')
            || in_array($mime, config('ai.video.mime_types', []), true)
            || in_array($extension, config('ai.video.extensions', []), true);

        if ($isVideo) {
            return 'video';
        }

        if (in_array($extension, self::VECTOR_EXTENSIONS, true)) {
            return 'vector';
        }

        if ($hint === 'illustration' && in_array($extension, self::ILLUSTRATION_EXTENSIONS, true)) {
            return 'illustration';
        }

        return 'image';
    }

    /**
     * Unique, sanitized stored filename — the extension is whitelisted and the
     * name is fully server-generated, so hostile original names never reach disk.
     */
    private function storedFilename(\Illuminate\Http\UploadedFile $file): string
    {
        $extension = strtolower(preg_replace('/[^a-z0-9]/i', '', (string) $file->getClientOriginalExtension()));

        return time() . '_' . Str::random(6) . ($extension !== '' ? ".{$extension}" : '');
    }

    private const ASSET_MIMES = 'mimes:eps,ai,svg,jpg,jpeg,png,webp,mp4,mov,avi,webm,mkv';

    public function uploadAsset(Request $request, PythonReviewClient $aiClient, ReviewReportService $reviewReports): JsonResponse
    {
        // Read before validate() so assetSizeRule() can apply the right
        // per-type floor (a small illustration/vector file must not be
        // held to the Photo minimum) — this is just a plain form field, so
        // reading it doesn't require validation to have run first.
        $contentTypeHint = $request->input('content_type');

        $request->validate([
            'file' => ['sometimes', 'file', self::ASSET_MIMES, 'max:512000', $this->assetSizeRule($contentTypeHint)],
            'files' => ['sometimes', 'array'],
            'files.*' => ['sometimes', 'file', self::ASSET_MIMES, 'max:512000', $this->assetSizeRule($contentTypeHint)],
            // Set automatically by which upload entry point the contributor
            // used (see ImageUploadModal's contentTypeHint prop) — never a
            // per-file manual picker. Only 'illustration' is meaningful here;
            // video/vector are always determined from the file itself.
            'content_type' => ['sometimes', 'string', 'in:illustration'],
        ]);

        $user = $request->user();

        if (! file_exists(public_path('uploads'))) {
            mkdir(public_path('uploads'), 0755, true);
        }

        $uploadedItems = [];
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
                if (is_array($fileGroup)) {
                    $files = array_merge($files, $fileGroup);
                } else {
                    $files[] = $fileGroup;
                }
            }
        }

        foreach ($files as $file) {
            $filename = $this->storedFilename($file);
            $size = $file->getSize();
            $originalName = $file->getClientOriginalName();
            $mimeType = $file->getClientMimeType();
            $contentType = $this->detectContentType($file, $contentTypeHint);

            $file->move(public_path('uploads'), $filename);
            $path = 'uploads/' . $filename;
            $absolutePath = public_path($path);

            // Safety gate #1 — screen images AND video synchronously BEFORE
            // they're saved as a normal draft, so flagged content never even
            // shows up in the portfolio waiting for Submit. Deliberately the
            // cheap, standalone check (~0.4s for images; video pays a small
            // extra cost for ffmpeg to grab one frame first — see
            // PythonReviewClient::safetyCheck[Video]()), not the full
            // multi-check pipeline. The full /review's safety stage still
            // runs again at Submit as a second, mandatory gate
            // (ReviewReportService::store()) regardless of this one.
            // Illustration/vector never go through the photo AI pipeline at
            // all (ArtworkQualityGate handles those instead) — not covered
            // by either gate yet.
            //
            // Only HARD categories (explicit nudity/porn/sexual activity,
            // violence, blood, weapons, drugs, hate symbols) block here —
            // "suggestive" (lingerie/swimwear/suggestive poses) is legitimate
            // mainstream stock content in many contexts and deserves a human
            // decision, not an instant block. It's allowed to upload
            // normally; ReviewReportService::store() routes it to
            // manual_review instead of auto-publishing once submitted.
            if ($contentType === 'image' || $contentType === 'video') {
                $safety = $contentType === 'video'
                    ? $aiClient->safetyCheckVideo($absolutePath, null)
                    : $aiClient->safetyCheck($absolutePath, null);

                $hardHit = array_intersect($safety['flagged_categories'] ?? [], ReviewReportService::NSFW_HARD_CATEGORIES) !== [];

                if ($hardHit) {
                    $upload = Upload::create([
                        'user_id' => $user->id,
                        'original_name' => $originalName,
                        'file_path' => $path,
                        'mime_type' => $mimeType,
                        'content_type' => $contentType,
                        'size' => $size,
                        'status' => 'rejected',
                        'review_status' => 'rejected',
                        'overall_score' => 0,
                        'review_completed_at' => now(),
                        'review_json' => [
                            'status' => 'rejected',
                            'reasons' => ['Automated safety screening flagged this file at upload — it was never made visible in your portfolio.'],
                            'suggestions' => [],
                            'checks' => ['nsfw' => $safety],
                        ],
                    ]);

                    $reviewReports->flagInappropriateContent($upload, $safety, $originalName);

                    // Don't leave the actual file sitting in storage even
                    // briefly longer than necessary.
                    @unlink($absolutePath);

                    return response()->json([
                        'message' => 'This file was flagged by our automated content safety screening and could not be uploaded. Your account has been restricted — check your email or notifications for details.',
                    ], Response::HTTP_FORBIDDEN);
                }
            }

            $upload = Upload::create([
                'user_id' => $user->id,
                'original_name' => $originalName,
                'file_path' => $path,
                'mime_type' => $mimeType,
                'content_type' => $contentType,
                'size' => $size,
                'status' => 'draft',
                // Videos enter the background pipeline (metadata, thumbnails,
                // frame review) as soon as the UploadObserver dispatches the job.
                'processing_status' => $contentType === 'video' ? 'queued' : null,
            ]);

            $uploadedItems[] = $upload;
        }

        return response()->json([
            'message' => 'Asset uploaded successfully.',
            'uploads' => $uploadedItems,
            'upload' => count($uploadedItems) === 1 ? $uploadedItems[0] : null,
        ], Response::HTTP_CREATED);
    }

    public function listUploads(Request $request): JsonResponse
    {
        $uploads = $request->user()->uploads()->with('metadata')->orderBy('created_at', 'desc')->get();

        return response()->json([
            'uploads' => $uploads,
        ]);
    }

    public function listImages(Request $request): JsonResponse
    {
        $images = $request->user()->uploads()->with('metadata')->orderBy('created_at', 'desc')->get()->map(function (Upload $upload) {
            return [
                'id' => $upload->id,
                'filename' => $upload->original_name,
                'image_url' => asset($upload->file_path),
                'content_type' => $upload->content_type ?? 'image',
                'status' => $upload->status,
                'review_status' => $upload->review_status,
                'overall_score' => $upload->overall_score,
                'uploaded_at' => $upload->created_at->toDateString(),
                'created_at' => $upload->created_at->toIso8601String(),
                // Only set once the AI review pipeline finishes — powers the
                // "Date approved"/"Date reviewed" line shown on each card in
                // the Recently reviewed / Marketplace catalog tabs.
                'review_completed_at' => $upload->review_completed_at?->toIso8601String(),
                // Grid thumbnail (480x270, generated right at upload — see
                // UploadObserver::created()/ExtractImageThumbnailJob) for
                // every content type; preview_image_url is video-only
                // (null/ignored for images — a leftover fallback field from
                // the AI pipeline's video cover-frame extraction).
                'thumbnail_url' => $upload->thumbnail ? asset($upload->thumbnail) : null,
                'thumbnail_blur' => $upload->thumbnail_blur,
                'preview_image_url' => $upload->preview_image ? asset($upload->preview_image) : null,
                'duration' => $upload->duration,
                'fps' => $upload->fps,
                'width' => $upload->width,
                'height' => $upload->height,
                'processing_status' => $upload->processing_status,
                // Searchable metadata (instant client-side search by title/keyword/category).
                'title' => $upload->metadata?->title,
                'keywords' => $upload->metadata?->keywords,
                'category' => $upload->metadata?->category,
                // Portfolio grid's "Missing Model Release" badge only makes
                // sense when there's actually a person in frame with no
                // release on file — needs both flags to judge that correctly.
                'people_visible' => $upload->metadata?->people_visible,
                'model_release' => $upload->metadata?->model_release,
            ];
        });

        // Object shape (not a bare array) so page-level UI config can ride
        // along — every consumer already handles `payload.uploads` as a
        // fallback to the old bare-array response. portfolio_page_size is
        // the admin-tunable grid pagination limit (AdminSettingController).
        return response()->json([
            'uploads' => $images,
            'portfolio_page_size' => AdminSettingController::portfolioPageSize(),
        ]);
    }

    public function showImage(Request $request, Upload $upload): JsonResponse
    {
        if ($upload->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Image not found.'], Response::HTTP_NOT_FOUND);
        }

        $metadata = $upload->metadata;
        $resolution = null;
        $dimensions = null;

        if (str_starts_with($upload->mime_type, 'image/') && file_exists(public_path($upload->file_path))) {
            $size = getimagesize(public_path($upload->file_path));
            if ($size) {
                $resolution = $size[0] . ' x ' . $size[1];
                $dimensions = $size[0] . ' x ' . $size[1];
            }
        }

        if ($upload->isVideo() && $upload->width && $upload->height) {
            $resolution = $upload->width . ' x ' . $upload->height;
            $dimensions = $resolution;
        }

        return response()->json([
            'id' => $upload->id,
            'filename' => $upload->original_name,
            'image_url' => asset($upload->file_path),
            'content_type' => $upload->content_type ?? 'image',
            'video_url' => $upload->isVideo() ? asset($upload->file_path) : null,
            'thumbnail_url' => $upload->thumbnail ? asset($upload->thumbnail) : null,
            'preview_image_url' => $upload->preview_image ? asset($upload->preview_image) : null,
            'duration' => $upload->duration,
            'fps' => $upload->fps,
            'codec' => $upload->codec,
            'bitrate' => $upload->bitrate,
            'frame_count' => $upload->frame_count,
            'aspect_ratio' => $upload->aspect_ratio,
            'orientation' => $upload->orientation,
            'has_audio' => $upload->has_audio,
            'processing_status' => $upload->processing_status,
            'status' => $upload->status,
            'review_status' => $upload->review_status,
            'overall_score' => $upload->overall_score,
            'technical_score' => $upload->technical_score,
            'confidence' => $upload->confidence,
            'error_message' => $upload->error_message,
            'review' => $upload->review_json,
            'ai_suggestions' => $upload->ai_suggestions,
            'review_started_at' => $upload->review_started_at?->toIso8601String(),
            'review_completed_at' => $upload->review_completed_at?->toIso8601String(),
            'uploaded_at' => $upload->created_at->toDateString(),
            'created_at' => $upload->created_at->toIso8601String(),
            'file_size' => $upload->size,
            'mime_type' => $upload->mime_type,
            'resolution' => $resolution,
            'dimensions' => $dimensions,
            'metadata' => $metadata,
            // Releases attached to THIS upload — powers the drawer's
            // Shutterstock-style Releases panel (attach/detach/create).
            'releases' => $upload->releases()->get()->map(fn ($release) => [
                'id' => $release->id,
                'type' => $release->type,
                'subject_name' => $release->subject_name,
                'document_url' => $release->file_path ? asset($release->file_path) : null,
                'model_ethnicity' => $release->model_ethnicity,
                'model_age_range' => $release->model_age_range,
                'model_gender' => $release->model_gender,
                'created_at' => $release->created_at->toIso8601String(),
            ])->values(),
        ]);
    }

    public function submitContent(Request $request, Upload $upload): JsonResponse
    {
        if ($upload->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Image not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string', 'max:2000'],
            'category' => ['required', 'string', 'max:100'],
            'sub_category' => ['nullable', 'string', 'max:100'],
            'keywords' => ['required', 'string', 'max:2000'],
            'image_type' => ['nullable', 'string', 'max:100'],
            'commercial' => ['nullable', 'boolean'],
            'editorial' => ['nullable', 'boolean'],
            'ai_generated' => ['nullable', 'boolean'],
            'people_visible' => ['nullable', 'boolean'],
            'property_release' => ['nullable', 'boolean'],
            'model_release' => ['nullable', 'boolean'],
            'license' => ['required', 'string', Rule::in(['Standard', 'Extended'])],
        ]);

        // No "exactly one Rights & Releases toggle" requirement anymore —
        // that section was replaced by the Shutterstock-style Releases panel
        // (attach an actual signed release document to the upload; see
        // ReleaseController). Whether a release is genuinely REQUIRED is
        // enforced where it can be judged accurately: the review pipeline's
        // model-release gate (ReviewReportService::store) blocks publish
        // when the AI detects a person and no model release is attached.
        // The boolean flags above stay accepted for API compatibility and
        // AI hints (people_visible feeds the release gate + Releases page).
        $metadata = UploadMetadata::updateOrCreate(
            ['upload_id' => $upload->id],
            array_filter($validated, fn ($value) => $value !== null)
        );

        // "submitted" hands the upload to the AI pipeline — the UploadObserver
        // reacts to this status change and dispatches the review automatically.
        $upload->status = 'submitted';
        $upload->review_status = 'submitted';
        $upload->save();

        $upload->user?->notify(new ContentSubmittedNotification($upload));

        // Admin's own feed: every fresh submission shows up here too, not
        // just the ones that later land in manual_review — this is the
        // "something new came in" signal, separate from "this one needs your decision".
        AdminAlert::create([
            'type' => 'new_submission',
            'upload_id' => $upload->id,
            'message' => sprintf(
                'New %s submitted by %s: "%s" — awaiting AI review.',
                $upload->content_type === 'video' ? 'video' : 'image',
                $upload->user?->name ?? 'a contributor',
                $metadata->title ?: $upload->original_name,
            ),
        ]);

        return response()->json([
            'message' => 'Content submitted successfully.',
            'upload' => array_merge([
                'id' => $upload->id,
                'filename' => $upload->original_name,
                'image_url' => asset($upload->file_path),
                'status' => $upload->status,
                'uploaded_at' => $upload->created_at->toDateString(),
            ], $metadata->toArray()),
        ]);
    }

    public function showUpload(Request $request, Upload $upload): JsonResponse
    {
        if ($upload->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Upload not found.'], Response::HTTP_NOT_FOUND);
        }

        $upload->load('metadata');

        return response()->json([
            'upload' => array_merge($upload->toArray(), [
                'image_url' => asset($upload->file_path),
            ]),
        ]);
    }

    public function updateUpload(Request $request, Upload $upload): JsonResponse
    {
        if ($upload->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Upload not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'title' => ['nullable', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'category' => ['nullable', 'string', 'max:100'],
            'sub_category' => ['nullable', 'string', 'max:100'],
            'keywords' => ['nullable', 'string', 'max:2000'],
            'image_type' => ['nullable', 'string', 'max:100'],
            'commercial' => ['nullable', 'boolean'],
            'editorial' => ['nullable', 'boolean'],
            'ai_generated' => ['nullable', 'boolean'],
            'people_visible' => ['nullable', 'boolean'],
            'property_release' => ['nullable', 'boolean'],
            'model_release' => ['nullable', 'boolean'],
            'license' => ['nullable', 'string', Rule::in(['Standard', 'Extended'])],
        ]);

        // A partial draft may legitimately have zero or more than one Rights &
        // Releases flag set mid-edit — the single-choice rule is only
        // enforced at Submit (see submitContent()), same as title/description/
        // category/keywords already being lenient here and required there.
        UploadMetadata::updateOrCreate(
            ['upload_id' => $upload->id],
            array_filter($validated, fn ($value) => $value !== null)
        );

        return response()->json([
            'message' => 'Asset metadata saved successfully.',
            'upload' => $upload->load('metadata'),
        ]);
    }

    /**
     * Fast, non-judgmental AI metadata suggestions (title/description/
     * keywords) for a draft that hasn't been through real AI review yet —
     * review only runs on Submit now (see UploadObserver), so this is the
     * only source of "AI Suggested Keywords" before that. Cached on the
     * upload after the first call so re-opening the drawer doesn't re-hit
     * the AI service every time.
     */
    public function suggestMetadata(Request $request, Upload $upload, PythonReviewClient $client): JsonResponse
    {
        if ($upload->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Upload not found.'], Response::HTTP_NOT_FOUND);
        }

        if ($upload->ai_suggestions) {
            return response()->json(['suggestions' => $upload->ai_suggestions, 'cached' => true]);
        }

        // A video file itself isn't analyzable by the (image-only) suggest
        // model — ExtractVideoMetadataJob grabs a first-frame thumbnail at
        // upload time specifically so there's a real image to suggest from.
        $sourceRelativePath = $upload->isVideo() ? $upload->thumbnail : $upload->file_path;
        if (! $sourceRelativePath) {
            return response()->json(['message' => 'A preview frame isn\'t ready yet — try again in a moment.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $absolutePath = public_path($sourceRelativePath);
        if (! is_file($absolutePath)) {
            return response()->json(['message' => 'Original file is missing.'], Response::HTTP_NOT_FOUND);
        }

        $suggestions = $client->suggest($absolutePath, $upload->id);
        if ($suggestions === null) {
            return response()->json(['message' => 'AI suggestions are unavailable right now.'], Response::HTTP_SERVICE_UNAVAILABLE);
        }

        $upload->forceFill(['ai_suggestions' => $suggestions])->save();

        return response()->json(['suggestions' => $suggestions, 'cached' => false]);
    }

    public function replaceUpload(Request $request, Upload $upload): JsonResponse
    {
        if ($upload->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Upload not found.'], Response::HTTP_NOT_FOUND);
        }

        $request->validate([
            'file' => ['required', 'file', self::ASSET_MIMES, 'max:512000', $this->assetSizeRule($upload->content_type === 'illustration' ? 'illustration' : null)],
        ]);

        if (! file_exists(public_path('uploads'))) {
            mkdir(public_path('uploads'), 0755, true);
        }

        $file = $request->file('file');
        $filename = $this->storedFilename($file);
        $mimeType = $file->getClientMimeType();
        $size = $file->getSize();
        $originalName = $file->getClientOriginalName();
        // Preserve Illustration classification across a file replace — the
        // hint only ever comes from which upload entry point was originally
        // used, and that doesn't change just because the file did.
        $contentType = $this->detectContentType($file, $upload->content_type === 'illustration' ? 'illustration' : null);

        if (file_exists(public_path($upload->file_path))) {
            @unlink(public_path($upload->file_path));
        }

        $file->move(public_path('uploads'), $filename);
        $upload->update([
            'original_name' => $originalName,
            'file_path' => 'uploads/' . $filename,
            'mime_type' => $mimeType,
            'content_type' => $contentType,
            'size' => $size,
            'status' => 'draft',
            'processing_status' => $contentType === 'video' ? 'queued' : null,
            'thumbnail' => null,
            'preview_image' => null,
        ]);

        $freshUpload = $upload->fresh()->load('metadata');

        return response()->json([
            'message' => 'Upload file replaced successfully.',
            'upload' => array_merge($freshUpload->toArray(), [
                'image_url' => asset($freshUpload->file_path),
            ]),
        ]);
    }

    /** Remove the stored file plus any generated video thumbnail/preview. */
    private function deleteUploadFiles(Upload $upload): void
    {
        foreach ([$upload->file_path, $upload->thumbnail, $upload->preview_image] as $path) {
            if ($path && file_exists(public_path($path))) {
                @unlink(public_path($path));
            }
        }
    }

    public function deleteUpload(Request $request, Upload $upload): JsonResponse
    {
        if ($upload->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Upload not found.'], Response::HTTP_NOT_FOUND);
        }

        $this->deleteUploadFiles($upload);

        $upload->metadata()->delete();
        $upload->delete();

        return response()->json([
            'message' => 'Upload deleted successfully.',
        ]);
    }

    public function bulkDeleteUploads(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
        ]);

        $uploads = Upload::whereIn('id', $validated['ids'])
            ->where('user_id', $request->user()->id)
            ->get();

        if ($uploads->isEmpty()) {
            return response()->json(['message' => 'No matching uploads found.'], Response::HTTP_NOT_FOUND);
        }

        // File cleanup is necessarily per-row (each upload has its own path
        // on disk), but the DB side isn't — deleting metadata/uploads one
        // row at a time turned N selected images into 2N+1 queries. Two
        // bulk statements do the same deletion in 2 queries total.
        foreach ($uploads as $upload) {
            $this->deleteUploadFiles($upload);
        }

        $deletedIds = $uploads->pluck('id')->all();
        UploadMetadata::whereIn('upload_id', $deletedIds)->delete();
        Upload::whereIn('id', $deletedIds)->delete();

        return response()->json([
            'message' => count($deletedIds) . ' images deleted successfully.',
            'deleted_ids' => $deletedIds,
        ]);
    }

    public function verify(Request $request)
    {
        if (! URL::hasValidSignature($request)) {
            return response()->json([
                'message' => 'Invalid or expired verification link.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $user = User::findOrFail($request->route('id'));

        if (! hash_equals((string) $request->route('hash'), sha1($user->getEmailForVerification()))) {
            return response()->json([
                'message' => 'Invalid verification link.',
            ], Response::HTTP_FORBIDDEN);
        }

        if (! $user->hasVerifiedEmail()) {
            $user->markEmailAsVerified();
            event(new Verified($user));
        }

        $frontendUrl = rtrim(config('app.frontend_url', 'http://localhost:5173'), '/');

        return redirect()->to($frontendUrl . '/email-verified?verified=1');
    }

    public function resendVerificationNotification(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], Response::HTTP_UNAUTHORIZED);
        }

        if ($user->hasVerifiedEmail()) {
            return response()->json(['message' => 'Your email is already verified.'], Response::HTTP_OK);
        }

        $lastSentAt = Cache::get('email_verification_sent_at:' . $user->id);

        if ($lastSentAt && now()->diffInSeconds($lastSentAt) < 60) {
            return response()->json([
                'message' => 'Please wait before requesting another verification email.',
                'retry_after' => 60 - now()->diffInSeconds($lastSentAt),
            ], Response::HTTP_TOO_MANY_REQUESTS);
        }

        $user->sendEmailVerificationNotification();
        Cache::put('email_verification_sent_at:' . $user->id, now(), now()->addMinutes(5));

        return response()->json([
            'message' => 'Verification email sent successfully. Please verify your email before logging in.',
        ], Response::HTTP_OK);
    }

    public function customerDashboard(): JsonResponse
    {
        return response()->json(['message' => 'Welcome to the customer dashboard.']);
    }

    public function contributorDashboard(Request $request, UploadQuotaService $uploadQuota): JsonResponse
    {
        // Only the columns the stat-counting and recent-uploads list below
        // actually touch — the row also carries several large JSON blobs
        // (embedding, review_json, ai_suggestions, detected_objects) that
        // this endpoint never reads but was pulling for every upload on
        // every dashboard load regardless of catalog size.
        $uploads = $request->user()->uploads()
            ->select(['id', 'user_id', 'original_name', 'file_path', 'content_type', 'thumbnail', 'duration', 'status', 'review_status', 'processing_status', 'size', 'created_at'])
            ->orderBy('created_at', 'desc')
            ->get();
        $statusCounts = $uploads->groupBy('status')->map->count();

        $recentUploads = $uploads->take(6)->map(function (Upload $upload) {
            return [
                'id' => $upload->id,
                'filename' => $upload->original_name,
                'image_url' => asset($upload->file_path),
                'content_type' => $upload->content_type ?? 'image',
                'thumbnail_url' => $upload->thumbnail ? asset($upload->thumbnail) : null,
                'duration' => $upload->duration,
                'status' => $upload->status,
                'uploaded_at' => $upload->created_at->toDateString(),
            ];
        })->values();

        $videos = $uploads->where('content_type', 'video');
        $videoReviewCounts = $videos->groupBy(fn (Upload $upload) => (string) $upload->review_status)->map->count();

        // Strictly 'image' now — illustration/vector get their own stat
        // blocks below instead of being silently lumped into "Image
        // Statistics" (same distinction the rest of the app already makes:
        // Upload::scopeIllustrations()/scopeVectors()).
        $images = $uploads->where('content_type', 'image');
        $imageReviewCounts = $images->groupBy(fn (Upload $upload) => (string) $upload->review_status)->map->count();

        $illustrations = $uploads->where('content_type', 'illustration');
        $illustrationReviewCounts = $illustrations->groupBy(fn (Upload $upload) => (string) $upload->review_status)->map->count();

        $vectors = $uploads->where('content_type', 'vector');
        $vectorReviewCounts = $vectors->groupBy(fn (Upload $upload) => (string) $upload->review_status)->map->count();

        return response()->json([
            'stats' => [
                'total' => $uploads->count(),
                'draft' => $statusCounts->get('draft', 0),
                'pending' => $statusCounts->get('pending', 0),
                'submitted' => $statusCounts->get('submitted', 0),
            ],
            'image_stats' => [
                'uploaded' => $images->count(),
                'pending_review' => $imageReviewCounts->get('submitted', 0)
                    + $imageReviewCounts->get('reviewing', 0)
                    + $imageReviewCounts->get('manual_review', 0),
                'approved' => $imageReviewCounts->get('approved', 0) + $imageReviewCounts->get('published', 0),
                'rejected' => $imageReviewCounts->get('rejected', 0),
                'processing' => $images->whereIn('processing_status', ['queued', 'processing'])->count(),
                'storage_bytes' => (int) $images->sum('size'),
            ],
            'video_stats' => [
                'uploaded' => $videos->count(),
                'pending_review' => $videoReviewCounts->get('submitted', 0)
                    + $videoReviewCounts->get('reviewing', 0)
                    + $videoReviewCounts->get('manual_review', 0),
                'approved' => $videoReviewCounts->get('approved', 0) + $videoReviewCounts->get('published', 0),
                'rejected' => $videoReviewCounts->get('rejected', 0),
                'processing' => $videos->whereIn('processing_status', ['queued', 'processing'])->count(),
                'storage_bytes' => (int) $videos->sum('size'),
            ],
            'illustration_stats' => [
                'uploaded' => $illustrations->count(),
                'pending_review' => $illustrationReviewCounts->get('submitted', 0)
                    + $illustrationReviewCounts->get('reviewing', 0)
                    + $illustrationReviewCounts->get('manual_review', 0),
                'approved' => $illustrationReviewCounts->get('approved', 0) + $illustrationReviewCounts->get('published', 0),
                'rejected' => $illustrationReviewCounts->get('rejected', 0),
                'processing' => $illustrations->whereIn('processing_status', ['queued', 'processing'])->count(),
                'storage_bytes' => (int) $illustrations->sum('size'),
            ],
            'vector_stats' => [
                'uploaded' => $vectors->count(),
                'pending_review' => $vectorReviewCounts->get('submitted', 0)
                    + $vectorReviewCounts->get('reviewing', 0)
                    + $vectorReviewCounts->get('manual_review', 0),
                'approved' => $vectorReviewCounts->get('approved', 0) + $vectorReviewCounts->get('published', 0),
                'rejected' => $vectorReviewCounts->get('rejected', 0),
                'processing' => $vectors->whereIn('processing_status', ['queued', 'processing'])->count(),
                'storage_bytes' => (int) $vectors->sum('size'),
            ],
            'status_breakdown' => $statusCounts,
            'recent_uploads' => $recentUploads,
            'earnings' => $this->earningsSummary($request->user()->id),
            'monthly_earnings' => $this->monthlyEarnings($request->user()->id),
            'upload_quota' => $uploadQuota->remaining($request->user()),
        ]);
    }

    /**
     * total/today/this_month/downloads_count in one query instead of four
     * separate sum()/count() round trips against the same rows.
     */
    private function earningsSummary(int $contributorId): array
    {
        $row = Earning::where('contributor_id', $contributorId)
            ->selectRaw(
                'COALESCE(SUM(amount), 0) as total,
                 COALESCE(SUM(CASE WHEN DATE(created_at) = ? THEN amount ELSE 0 END), 0) as today,
                 COALESCE(SUM(CASE WHEN MONTH(created_at) = ? AND YEAR(created_at) = ? THEN amount ELSE 0 END), 0) as this_month,
                 COUNT(*) as downloads_count',
                [now()->toDateString(), now()->month, now()->year]
            )
            ->first();

        return [
            'total' => (float) $row->total,
            'today' => (float) $row->today,
            'this_month' => (float) $row->this_month,
            'downloads_count' => (int) $row->downloads_count,
        ];
    }

    /** Last 6 months of a contributor's earnings, zero-filled — same shape as monthlyRevenue() below. */
    private function monthlyEarnings(int $contributorId): array
    {
        $start = Carbon::now()->startOfMonth()->subMonths(5);

        $rows = Earning::query()
            ->where('contributor_id', $contributorId)
            ->where('created_at', '>=', $start)
            ->selectRaw("DATE_FORMAT(created_at, '%Y-%m') as month, SUM(amount) as earned, COUNT(*) as downloads")
            ->groupBy('month')
            ->get()
            ->keyBy('month');

        $months = [];
        for ($i = 0; $i < 6; $i++) {
            $cursor = $start->copy()->addMonths($i);
            $key = $cursor->format('Y-m');
            $row = $rows->get($key);
            $months[] = [
                'month' => $key,
                'label' => $cursor->format('M Y'),
                'earned' => (float) ($row->earned ?? 0),
                'downloads' => (int) ($row->downloads ?? 0),
            ];
        }

        return $months;
    }

    public function adminDashboard(): JsonResponse
    {
        $userCounts = User::query()->where('role', '!=', 'admin')->selectRaw('role, count(*) as count')->groupBy('role')->pluck('count', 'role');
        $suspendedCount = User::query()->whereIn('status', ['restricted', 'banned'])->count();

        $reviewCounts = Upload::query()->selectRaw('review_status, count(*) as count')->groupBy('review_status')->pluck('count', 'review_status');
        $videoCount = Upload::videos()->count();
        $imageCount = Upload::where('content_type', 'image')->count();
        $illustrationCount = Upload::illustrations()->count();
        $vectorCount = Upload::vectors()->count();

        $paidOrders = Order::query()->whereHas('payment', fn ($q) => $q->where('payment_status', 'paid'));

        return response()->json([
            'monthly_revenue' => $this->monthlyRevenue(),
            'users' => [
                'contributors' => (int) ($userCounts['contributor'] ?? 0),
                'customers' => (int) ($userCounts['customer'] ?? 0),
                'suspended' => $suspendedCount,
            ],
            'content' => [
                'total' => $imageCount + $videoCount + $illustrationCount + $vectorCount,
                'images' => $imageCount,
                'videos' => $videoCount,
                'illustrations' => $illustrationCount,
                'vectors' => $vectorCount,
                'published' => (int) ($reviewCounts['published'] ?? 0),
                'pending' => (int) ($reviewCounts['submitted'] ?? 0) + (int) ($reviewCounts['reviewing'] ?? 0),
                'manual_review' => (int) ($reviewCounts['manual_review'] ?? 0),
                'rejected' => (int) ($reviewCounts['rejected'] ?? 0),
            ],
            'orders' => [
                'total_paid' => (clone $paidOrders)->count(),
                'revenue' => (float) (clone $paidOrders)->sum('total'),
            ],
            'alerts_unread' => AdminAlert::whereNull('read_at')->count(),
        ]);
    }

    /**
     * Last 6 months of realized revenue, zero-filled for months with no paid
     * orders. Grouped by Payment.paid_at (when money actually landed) rather
     * than Order.created_at, since a placed order isn't revenue until paid.
     */
    private function monthlyRevenue(): array
    {
        $start = Carbon::now()->startOfMonth()->subMonths(5);

        $rows = Payment::query()
            ->where('payment_status', 'paid')
            ->where('paid_at', '>=', $start)
            ->selectRaw("DATE_FORMAT(paid_at, '%Y-%m') as month, SUM(amount) as revenue, COUNT(*) as orders")
            ->groupBy('month')
            ->get()
            ->keyBy('month');

        $months = [];
        for ($i = 0; $i < 6; $i++) {
            $cursor = $start->copy()->addMonths($i);
            $key = $cursor->format('Y-m');
            $row = $rows->get($key);
            $months[] = [
                'month' => $key,
                'label' => $cursor->format('M Y'),
                'revenue' => (float) ($row->revenue ?? 0),
                'orders' => (int) ($row->orders ?? 0),
            ];
        }

        return $months;
    }
}
