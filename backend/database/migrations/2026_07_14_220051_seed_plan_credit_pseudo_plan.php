<?php

use App\Models\Plan;
use Illuminate\Database\Migrations\Migration;

/**
 * A hidden ($0, inactive) plan — same pattern as 'free-trial' — used only as
 * the required orders.plan_id anchor when a customer downloads an image/video
 * using their EXISTING shared plan-pool balance (see
 * OrderService::createPlanPoolOrder()). The credit itself was already paid
 * for by an earlier real plan purchase; this row exists purely so the order
 * has a valid plan reference, never appears in the public /plans listing.
 */
return new class extends Migration
{
    public function up(): void
    {
        Plan::updateOrCreate(
            ['slug' => 'plan-credit'],
            [
                'name' => 'Plan Credit',
                'price' => 0,
                'download_limit' => 10,
                'license' => 'Standard',
                'features' => ['Covered by your plan'],
                'active' => false,
            ],
        );
    }

    public function down(): void
    {
        Plan::where('slug', 'plan-credit')->delete();
    }
};
