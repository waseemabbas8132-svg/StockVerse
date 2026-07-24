<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Shared download-pool balance from PAID plan purchases — usable
            // on any image/video sitewide, separate from the free-trial quota
            // (free_images_used/free_videos_used). Null = unlimited (granted
            // by a plan whose own image_limit/video_limit is null); a finite
            // number decrements by 1 each time a download is claimed from it.
            // Multiple plan purchases stack (add together) rather than reset.
            $table->unsignedInteger('plan_images_remaining')->nullable()->default(0)->after('free_videos_used');
            $table->unsignedInteger('plan_videos_remaining')->nullable()->default(0)->after('plan_images_remaining');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['plan_images_remaining', 'plan_videos_remaining']);
        });
    }
};
