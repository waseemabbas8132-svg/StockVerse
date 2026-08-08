<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Categories become per-content-type: Image/Video/Illustration/Vector each
 * get their own independently admin-managed list (previously Video/
 * Illustration/Vector were hardcoded flat lists in
 * frontend/src/data/mediaTypeCategories.js, only Image was admin-managed).
 * The unique constraint moves from just `name` to (name, content_type) —
 * "Business" as an Image category and "Business" as a Video category are
 * two independent rows now, not a conflict.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('categories', function (Blueprint $table) {
            $table->string('content_type', 20)->default('image')->after('name');
        });

        Schema::table('categories', function (Blueprint $table) {
            $table->dropUnique(['name']);
            $table->unique(['name', 'content_type']);
        });

        $seedFile = database_path('data/category_taxonomy_other_types.json');
        if (! is_file($seedFile)) {
            return;
        }

        $now = now();
        $rows = collect(json_decode(file_get_contents($seedFile), true))
            ->map(fn ($row) => [
                'name' => $row['name'],
                'content_type' => $row['content_type'],
                'sub_categories' => json_encode($row['sub_categories'] ?? []),
                'color' => null,
                'blurb' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ])
            ->all();

        DB::table('categories')->insert($rows);
    }

    public function down(): void
    {
        Schema::table('categories', function (Blueprint $table) {
            $table->dropUnique(['name', 'content_type']);
            $table->unique(['name']);
            $table->dropColumn('content_type');
        });
    }
};
