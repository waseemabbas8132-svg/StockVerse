<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->string('title')->nullable()->after('status');
            $table->text('description')->nullable()->after('title');
            $table->string('keywords')->nullable()->after('description');
            $table->string('category')->nullable()->after('keywords');
        });
    }

    public function down(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->dropColumn(['title', 'description', 'keywords', 'category']);
        });
    }
};
