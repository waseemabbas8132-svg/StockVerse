<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Admin-manageable category taxonomy — previously hardcoded in
 * frontend/src/data/categoryTaxonomy.js. Seeded from
 * database/data/category_taxonomy.json (generated verbatim from that JS
 * file) so the live taxonomy starts exactly where the hardcoded one left
 * off; from then on admins own it via AdminCategoryController.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('categories', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->json('sub_categories')->nullable();
            // Presentation fields used by the guest category browse pages.
            $table->string('color', 16)->nullable();
            $table->text('blurb')->nullable();
            $table->timestamps();
        });

        $seedFile = database_path('data/category_taxonomy.json');
        if (! is_file($seedFile)) {
            return;
        }

        $now = now();
        $rows = collect(json_decode(file_get_contents($seedFile), true))
            ->map(fn ($row) => [
                'name' => $row['name'],
                'sub_categories' => json_encode($row['sub_categories'] ?? []),
                'color' => $row['color'] ?? null,
                'blurb' => $row['blurb'] ?? null,
                'created_at' => $now,
                'updated_at' => $now,
            ])
            ->all();

        DB::table('categories')->insert($rows);
    }

    public function down(): void
    {
        Schema::dropIfExists('categories');
    }
};
