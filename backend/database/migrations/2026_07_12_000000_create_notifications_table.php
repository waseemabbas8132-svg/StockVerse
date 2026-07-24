<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Laravel's standard database-notifications table (User already uses the
 * Notifiable trait for email verification) — reused here for persistent,
 * poll-friendly in-app notifications: e.g. "admin approved/rejected your
 * video", which must reach the contributor even if they were offline when
 * the admin acted, unlike the ephemeral AI-review-complete toast.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notifications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('type');
            $table->morphs('notifiable');
            $table->text('data');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notifications');
    }
};
