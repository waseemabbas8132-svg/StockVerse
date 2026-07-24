<?php

return [

    /*
    |--------------------------------------------------------------------------
    | AI Review Service
    |--------------------------------------------------------------------------
    |
    | Configuration for the external Python (FastAPI) image review service.
    | Laravel dispatches a queued job after each upload which calls this
    | service and stores the returned JSON report on the upload record.
    |
    */

    'review' => [
        // Base URL of the FastAPI service (no trailing slash).
        'url' => env('AI_REVIEW_URL', 'http://127.0.0.1:8001'),

        // Master switch — when false, no review job is dispatched on upload.
        'enabled' => env('AI_REVIEW_ENABLED', true),

        // Request timeout in seconds. Model inference can be slow on CPU.
        'timeout' => env('AI_REVIEW_TIMEOUT', 120),

        // HTTP retry attempts against the Python service before giving up.
        'retries' => env('AI_REVIEW_RETRIES', 2),

        // "after_response": review runs right after the upload response is sent
        // (no queue worker needed). "queue": push to the database queue and run
        // via `php artisan queue:work database`.
        'dispatch' => env('AI_REVIEW_DISPATCH', 'after_response'),

        // Queue connection the review job runs on. Kept separate from the global
        // QUEUE_CONNECTION so reviews are always async without altering existing
        // (synchronous) behaviour elsewhere in the app.
        'queue_connection' => env('AI_REVIEW_QUEUE_CONNECTION', 'database'),

        // Number of previous uploads (per contributor) whose phashes are sent
        // for duplicate detection. Keeps the payload bounded on large accounts.
        'duplicate_lookback' => env('AI_REVIEW_DUPLICATE_LOOKBACK', 500),

        // Video reviews decode + analyze ~60 frames of 4K footage — much
        // slower than a single image. Separate timeout keeps images snappy.
        'video_timeout' => env('AI_REVIEW_VIDEO_TIMEOUT', 900),
    ],

    /*
    |--------------------------------------------------------------------------
    | Video constraints
    |--------------------------------------------------------------------------
    |
    | Marketplace acceptance rules for footage. The Python service enforces
    | the same gates during review (config.py VIDEO_*); the values here feed
    | upload-time validation and API responses.
    |
    */

    'video' => [
        'extensions' => ['mp4', 'mov', 'avi', 'webm', 'mkv'],
        'mime_types' => [
            'video/mp4', 'video/quicktime', 'video/x-msvideo', 'video/avi',
            'video/webm', 'video/x-matroska',
        ],
        'max_duration_s' => env('AI_VIDEO_MAX_DURATION_S', 120),
        'min_width' => env('AI_VIDEO_MIN_WIDTH', 3840),
        'min_height' => env('AI_VIDEO_MIN_HEIGHT', 2160),
        // Directory (under public/) where video thumbnails/previews are written.
        'thumbnail_dir' => 'uploads/thumbnails',
    ],

    /*
    |--------------------------------------------------------------------------
    | Upload size limits (KB)
    |--------------------------------------------------------------------------
    |
    | Marketplace standards: images 250 KB – 20 MB, videos 2 MB – 500 MB.
    | Override via .env for local testing (e.g. AI_UPLOAD_IMAGE_MIN_KB=10).
    | Keep in sync with ai-review/config.py (MIN/MAX_FILE_SIZE_MB).
    |
    */

    'upload' => [
        'image_min_kb' => env('AI_UPLOAD_IMAGE_MIN_KB', 250),
        'image_max_kb' => env('AI_UPLOAD_IMAGE_MAX_KB', 20 * 1024),
        'video_min_kb' => env('AI_UPLOAD_VIDEO_MIN_KB', 2 * 1024),
        'video_max_kb' => env('AI_UPLOAD_VIDEO_MAX_KB', 500 * 1024),
    ],

];
