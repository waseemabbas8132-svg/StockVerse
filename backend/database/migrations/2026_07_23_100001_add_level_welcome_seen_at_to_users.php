<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Same nullable-timestamp convention as `profile_onboarded_at` — null means the one-time "Level 1 achieved" welcome popup hasn't been dismissed yet. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->timestamp('level_welcome_seen_at')->nullable()->after('profile_onboarded_at');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('level_welcome_seen_at');
        });
    }
};
