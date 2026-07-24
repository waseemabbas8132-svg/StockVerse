<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('plans')) {
            Schema::create('plans', function (Blueprint $table) {
                $table->id();
                $table->string('name');
                $table->string('slug')->unique();
                $table->decimal('price', 10, 2);
                $table->unsignedInteger('download_limit')->nullable(); // null = unlimited
                $table->string('license')->default('Standard');
                $table->json('features')->nullable();
                $table->boolean('active')->default(true);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('orders')) {
            Schema::create('orders', function (Blueprint $table) {
                $table->id();
                $table->foreignId('customer_id')->constrained('users')->cascadeOnDelete();
                $table->foreignId('contributor_id')->constrained('users')->cascadeOnDelete();
                $table->foreignId('upload_id')->constrained('uploads')->cascadeOnDelete();
                $table->foreignId('plan_id')->constrained('plans');
                $table->decimal('amount', 10, 2);
                $table->decimal('platform_fee', 10, 2)->default(0);
                $table->decimal('tax', 10, 2)->default(0);
                $table->decimal('total', 10, 2);
                $table->string('currency', 8)->default('PKR');
                $table->string('merchant_reference')->unique();
                $table->string('order_status')->default('pending')->index(); // pending|completed|cancelled
                $table->unsignedInteger('download_count')->default(0);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('payments')) {
            Schema::create('payments', function (Blueprint $table) {
                $table->id();
                $table->foreignId('order_id')->constrained('orders')->cascadeOnDelete();
                $table->string('payment_method')->default('easypaisa');
                $table->string('transaction_id')->nullable()->unique();
                $table->decimal('amount', 10, 2);
                $table->string('currency', 8)->default('PKR');
                // pending|processing|paid|failed|cancelled|refunded
                $table->string('payment_status')->default('pending')->index();
                $table->json('gateway_response')->nullable();
                $table->timestamp('paid_at')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('payment_transactions')) {
            Schema::create('payment_transactions', function (Blueprint $table) {
                $table->id();
                $table->foreignId('payment_id')->constrained('payments')->cascadeOnDelete();
                $table->string('type'); // initiate|callback|verify
                $table->json('payload')->nullable();
                $table->boolean('hash_valid')->nullable();
                $table->string('gateway_transaction_id')->nullable()->index();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_transactions');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('orders');
        Schema::dropIfExists('plans');
    }
};
