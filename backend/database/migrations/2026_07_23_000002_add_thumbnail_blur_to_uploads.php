<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Tiny (~20px wide) base64 data URI, embedded directly in API responses
     * (not a file path — no extra HTTP request needed) so the grid can paint
     * a blurred placeholder the instant the page loads, before the real
     * 480x270 thumbnail even starts downloading.
     */
    public function up(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->text('thumbnail_blur')->nullable()->after('preview');
        });
    }

    public function down(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->dropColumn('thumbnail_blur');
        });
    }
};
