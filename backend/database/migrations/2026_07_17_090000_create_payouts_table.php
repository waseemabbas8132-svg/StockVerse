<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Offsetting ledger for admin-recorded payments to a contributor. `earnings`
 * stays a pure append-only record of what was EARNED (never edited); this
 * table records what was actually PAID OUT, so "balance due" is simply
 * SUM(earnings) - SUM(payouts) — no status column to drift out of sync.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payouts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('contributor_id')->constrained('users')->cascadeOnDelete();
            $table->decimal('amount', 10, 2);
            $table->string('currency', 8)->default('PKR');
            $table->string('note')->nullable();
            $table->timestamp('paid_at');
            $table->timestamps();

            $table->index(['contributor_id', 'paid_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payouts');
    }
};
