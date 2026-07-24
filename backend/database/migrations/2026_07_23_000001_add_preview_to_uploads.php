<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Splits the old single ~1280px JPG "thumbnail" into two purpose-sized
     * WebP renditions: `thumbnail` (400px, grid/card use) stays the same
     * column but now holds the smaller file; `preview` (new, 1200px) is for
     * the detail-page hero — a customer never needs to download 1280px just
     * to see a 200px grid tile.
     */
    public function up(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->string('preview')->nullable()->after('thumbnail');
        });
    }

    public function down(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->dropColumn('preview');
        });
    }
};
