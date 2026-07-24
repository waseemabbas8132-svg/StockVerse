<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Video support: uploads become polymorphic on content_type (image|video).
 *
 * Existing image columns/flow are untouched — videos reuse review_status,
 * overall_score (AI score) and review_json exactly like images, and gain the
 * stream-level metadata below plus a processing_status that tracks the
 * background pipeline (queued → processing → completed | failed).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->string('content_type', 10)->default('image')->after('mime_type')->index();

            // Stream metadata (extracted by FFprobe in the AI service).
            $table->decimal('duration', 8, 2)->nullable()->after('size');
            $table->decimal('fps', 6, 2)->nullable()->after('duration');
            $table->unsignedInteger('width')->nullable()->after('fps');
            $table->unsignedInteger('height')->nullable()->after('width');
            $table->string('codec', 32)->nullable()->after('height');
            $table->unsignedBigInteger('bitrate')->nullable()->after('codec');
            $table->unsignedInteger('frame_count')->nullable()->after('bitrate');
            $table->string('aspect_ratio', 16)->nullable()->after('frame_count');
            $table->string('orientation', 12)->nullable()->after('aspect_ratio');
            $table->boolean('has_audio')->nullable()->after('orientation');

            // Generated assets (paths relative to public/, same as file_path).
            $table->string('thumbnail')->nullable()->after('has_audio');
            $table->string('preview_image')->nullable()->after('thumbnail');

            // Background pipeline state: queued | processing | completed | failed.
            $table->string('processing_status', 20)->nullable()->after('preview_image')->index();
        });
    }

    public function down(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->dropColumn([
                'content_type', 'duration', 'fps', 'width', 'height', 'codec',
                'bitrate', 'frame_count', 'aspect_ratio', 'orientation',
                'has_audio', 'thumbnail', 'preview_image', 'processing_status',
            ]);
        });
    }
};
