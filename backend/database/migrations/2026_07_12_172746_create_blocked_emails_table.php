<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Emails permanently purged after a self-requested account deletion —
     * kept forever (independent of the `users` row, which gets hard-deleted)
     * so the same email can never be used to register a fresh account and
     * dodge the deletion.
     */
    public function up(): void
    {
        Schema::create('blocked_emails', function (Blueprint $table) {
            $table->id();
            $table->string('email')->unique();
            $table->string('reason')->default('account_deleted');
            $table->timestamp('blocked_at');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('blocked_emails');
    }
};
