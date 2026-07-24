<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            // 'subscription' = recurring-styled plan card (existing behavior);
            // 'on_demand' = one-time, no-commitment pack (e.g. "2 images for Rs. X").
            // Both are charged identically today (a single Stripe Checkout Session) —
            // this only changes how the plan is grouped/labelled on PlansPage.
            $table->string('plan_type')->default('subscription')->after('license');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            $table->dropColumn('plan_type');
        });
    }
};
