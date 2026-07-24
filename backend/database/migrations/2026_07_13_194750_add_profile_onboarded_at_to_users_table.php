<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->timestamp('profile_onboarded_at')->nullable()->after('level_of_expertise');
        });

        // Existing accounts predate this feature — only genuinely new
        // registrations (NULL from here on) should see the first-login form.
        DB::table('users')->whereNull('profile_onboarded_at')->update(['profile_onboarded_at' => now()]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('profile_onboarded_at');
        });
    }
};
