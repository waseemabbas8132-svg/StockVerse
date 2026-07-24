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
        Schema::table('plans', function (Blueprint $table) {
            // How many DIFFERENT images/videos (sitewide, not just the one the
            // plan was bought through) this plan's purchase adds to the
            // customer's shared download pool. Null = unlimited.
            $table->unsignedInteger('image_limit')->nullable()->after('download_limit');
            $table->unsignedInteger('video_limit')->nullable()->after('image_limit');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            $table->dropColumn(['image_limit', 'video_limit']);
        });
    }
};
