<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Admin user management: restrict (blocks write actions — upload, submit,
 * place orders — but the account can still log in and browse) or ban
 * (blocks login entirely). Both support a temporary expiry via
 * `suspended_until` — null means permanent; a future timestamp auto-reverts
 * to active once passed (checked live in User::isBanned()/isRestricted(),
 * no cron needed).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('status', 20)->default('active')->after('role');
            $table->timestamp('suspended_until')->nullable()->after('status');
            $table->text('suspension_reason')->nullable()->after('suspended_until');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['status', 'suspended_until', 'suspension_reason']);
        });
    }
};
