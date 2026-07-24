<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            // 512-dim CLIP ViT-B-32 vector, JSON-encoded — brute-force cosine
            // similarity at this catalog size, no vector index needed.
            $table->longText('embedding')->nullable()->after('detected_objects');
        });
    }

    public function down(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->dropColumn('embedding');
        });
    }
};
