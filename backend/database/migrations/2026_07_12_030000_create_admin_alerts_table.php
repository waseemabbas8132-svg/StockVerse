<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Admin's own notification feed — content that needs a human decision (e.g.
 * a video AI-scored into the 70-89 "manual review" band). Admin auth is a
 * shared cache token, not a real User record, so this can't reuse Laravel's
 * per-user database notifications; it's a simple flat, shared inbox instead
 * (there's only ever "the admin", not many).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('admin_alerts', function (Blueprint $table) {
            $table->id();
            $table->string('type');
            $table->foreignId('upload_id')->nullable()->constrained()->nullOnDelete();
            $table->string('message');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('admin_alerts');
    }
};
