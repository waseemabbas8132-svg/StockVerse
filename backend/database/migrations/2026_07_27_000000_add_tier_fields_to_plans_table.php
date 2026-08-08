<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            // Plans sharing the same non-null tier_group render as ONE pricing
            // card with a tier-selector button row (e.g. 10/50/350/750
            // downloads) instead of each being its own separate card — see
            // PricingPage.jsx. tier_label is the short text on that button
            // ("10", "50 downloads"); sort order within a group is by price.
            $table->string('tier_group')->nullable()->after('plan_type');
            $table->string('tier_label')->nullable()->after('tier_group');
            // Marks the one plan/tier-group that gets the "Best Value"
            // badge + highlighted border on the public pricing page.
            $table->boolean('is_featured')->default(false)->after('active');
        });
    }

    public function down(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            $table->dropColumn(['tier_group', 'tier_label', 'is_featured']);
        });
    }
};
