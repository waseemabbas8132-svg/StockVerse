<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Every upload listing (contributor portfolio, admin moderation,
     * customer catalog) sorts by created_at/published_at desc — the
     * 2026_07_15 performance migration indexed (status, published_at) but
     * missed plain created_at, so any query ordering by it alone (or
     * without a status filter first) still does a full sort.
     */
    public function up(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->dropIndex(['created_at']);
        });
    }
};
