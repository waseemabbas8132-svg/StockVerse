<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('upload_metadata', function (Blueprint $table) {
            if (!Schema::hasColumn('upload_metadata', 'location')) {
                $table->string('location')->nullable();
            }
            if (!Schema::hasColumn('upload_metadata', 'language')) {
                $table->string('language')->nullable();
            }
            if (!Schema::hasColumn('upload_metadata', 'image_type')) {
                $table->string('image_type')->nullable();
            }
            if (!Schema::hasColumn('upload_metadata', 'commercial')) {
                $table->boolean('commercial')->default(false);
            }
            if (!Schema::hasColumn('upload_metadata', 'editorial')) {
                $table->boolean('editorial')->default(false);
            }
            if (!Schema::hasColumn('upload_metadata', 'ai_generated')) {
                $table->boolean('ai_generated')->default(false);
            }
            if (!Schema::hasColumn('upload_metadata', 'people_visible')) {
                $table->boolean('people_visible')->default(false);
            }
            if (!Schema::hasColumn('upload_metadata', 'property_release')) {
                $table->boolean('property_release')->default(false);
            }
            if (!Schema::hasColumn('upload_metadata', 'model_release')) {
                $table->boolean('model_release')->default(false);
            }
            if (!Schema::hasColumn('upload_metadata', 'license')) {
                $table->string('license')->nullable();
            }
            if (!Schema::hasColumn('upload_metadata', 'price')) {
                $table->decimal('price', 10, 2)->nullable();
            }
            if (!Schema::hasColumn('upload_metadata', 'notes')) {
                $table->text('notes')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('upload_metadata', function (Blueprint $table) {
            $columns = [
                'location',
                'language',
                'image_type',
                'commercial',
                'editorial',
                'ai_generated',
                'people_visible',
                'property_release',
                'model_release',
                'license',
                'price',
                'notes',
            ];

            foreach ($columns as $column) {
                if (Schema::hasColumn('upload_metadata', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};