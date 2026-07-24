<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Audit log of each SEND ACTION an admin takes (distinct from the polymorphic
 * `notifications` table, which stores one row per RECIPIENT — a broadcast to
 * 50 users would be 50 rows there and unreconstructable as "one send"). This
 * table records the send itself: what was said, who it targeted, and how
 * many people received it, so the admin can review their own history.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('admin_sent_notifications', function (Blueprint $table) {
            $table->id();
            $table->string('subject');
            $table->text('message');
            $table->boolean('broadcast')->default(false);
            // Null when broadcast=true; the recipient's name/email are
            // denormalized so this row still reads correctly if the user
            // account is later deleted.
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('recipient_name')->nullable();
            $table->string('recipient_email')->nullable();
            $table->unsignedInteger('recipient_count')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('admin_sent_notifications');
    }
};
