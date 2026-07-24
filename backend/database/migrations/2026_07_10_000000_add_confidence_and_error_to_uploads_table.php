<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            if (! Schema::hasColumn('uploads', 'confidence')) {
                $table->decimal('confidence', 5, 1)->nullable()->after('technical_score');
            }
            if (! Schema::hasColumn('uploads', 'error_message')) {
                $table->text('error_message')->nullable()->after('review_json');
            }
        });
    }

    public function down(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            foreach (['confidence', 'error_message'] as $column) {
                if (Schema::hasColumn('uploads', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
