<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            if (! Schema::hasColumn('uploads', 'review_status')) {
                $table->string('review_status')->default('draft')->after('status');
            }
            if (! Schema::hasColumn('uploads', 'overall_score')) {
                $table->unsignedTinyInteger('overall_score')->nullable()->after('review_status');
            }
            if (! Schema::hasColumn('uploads', 'technical_score')) {
                $table->unsignedTinyInteger('technical_score')->nullable()->after('overall_score');
            }
            if (! Schema::hasColumn('uploads', 'review_json')) {
                $table->longText('review_json')->nullable()->after('technical_score');
            }
            // Perceptual hash — supporting column required for cross-upload duplicate detection.
            if (! Schema::hasColumn('uploads', 'phash')) {
                $table->string('phash', 64)->nullable()->index()->after('review_json');
            }
            if (! Schema::hasColumn('uploads', 'review_started_at')) {
                $table->timestamp('review_started_at')->nullable()->after('phash');
            }
            if (! Schema::hasColumn('uploads', 'review_completed_at')) {
                $table->timestamp('review_completed_at')->nullable()->after('review_started_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            foreach ([
                'review_status', 'overall_score', 'technical_score',
                'review_json', 'phash', 'review_started_at', 'review_completed_at',
            ] as $column) {
                if (Schema::hasColumn('uploads', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
