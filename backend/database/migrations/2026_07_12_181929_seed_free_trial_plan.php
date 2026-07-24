<?php

use App\Models\Plan;
use Illuminate\Database\Migrations\Migration;

/**
 * A hidden ($0, inactive) plan used only for the new-customer free-download
 * quota (3 images + 1 video, see OrderService::createFreeOrder()). `active`
 * is false so it never appears in the public /plans listing — customers
 * never pick this plan, the backend assigns it automatically.
 */
return new class extends Migration
{
    public function up(): void
    {
        Plan::updateOrCreate(
            ['slug' => 'free-trial'],
            [
                'name' => 'Free Trial',
                'price' => 0,
                'download_limit' => 1,
                'license' => 'Standard',
                'features' => ['1 download', 'Personal & web use'],
                'active' => false,
            ],
        );
    }

    public function down(): void
    {
        Plan::where('slug', 'free-trial')->delete();
    }
};
