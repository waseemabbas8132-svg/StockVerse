<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * content_type was varchar(10) — enough for "image"/"video" but not
 * "illustration" (12 chars), the new third content type alongside "vector".
 * Raw SQL (not Schema::table()->change()) to avoid a doctrine/dbal dependency
 * just for a single column resize.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement("ALTER TABLE uploads MODIFY content_type VARCHAR(20) NOT NULL DEFAULT 'image'");
    }

    public function down(): void
    {
        DB::statement("ALTER TABLE uploads MODIFY content_type VARCHAR(10) NOT NULL DEFAULT 'image'");
    }
};
