<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Null = inherit the admin-wide default (see Setting keys
            // contributor_daily_upload_limit / contributor_weekly_upload_limit);
            // a set value overrides it for this contributor only.
            $table->unsignedInteger('daily_upload_limit_override')->nullable()->after('plan_videos_remaining');
            $table->unsignedInteger('weekly_upload_limit_override')->nullable()->after('daily_upload_limit_override');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['daily_upload_limit_override', 'weekly_upload_limit_override']);
        });
    }
};
