<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    // Raw SQL (not Schema::table(...)->change()) — this project doesn't have
    // doctrine/dbal installed, which Laravel's column-modification builder
    // requires.
    public function up(): void
    {
        // A subscription bought straight from the public pricing page
        // (PricingPage.jsx) isn't tied to unlocking any specific image or
        // crediting any one contributor — it just tops up the customer's
        // shared download pool (see OrderService::createSubscriptionOrder()
        // / ProcessPaymentEventJob::creditPlanPool()). Every other order type
        // still always sets both columns.
        DB::statement('ALTER TABLE orders MODIFY upload_id BIGINT UNSIGNED NULL');
        DB::statement('ALTER TABLE orders MODIFY contributor_id BIGINT UNSIGNED NULL');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE orders MODIFY upload_id BIGINT UNSIGNED NOT NULL');
        DB::statement('ALTER TABLE orders MODIFY contributor_id BIGINT UNSIGNED NOT NULL');
    }
};
