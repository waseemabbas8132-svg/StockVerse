<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            if (! Schema::hasColumn('uploads', 'published_at')) {
                $table->timestamp('published_at')->nullable()->after('review_completed_at')->index();
            }
        });

        // Backfill: anything already published gets its last-update time.
        DB::table('uploads')
            ->where('status', 'published')
            ->whereNull('published_at')
            ->update(['published_at' => DB::raw('updated_at')]);
    }

    public function down(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            if (Schema::hasColumn('uploads', 'published_at')) {
                $table->dropColumn('published_at');
            }
        });
    }
};
