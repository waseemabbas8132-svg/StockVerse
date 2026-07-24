<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Admin-configurable contributor gamification tiers (Silver/Gold/Platinum/...)
 * — a contributor's CURRENT level is never stored on the user; it's always
 * resolved live from their paid-download count (see Earning — one row per
 * paid download, already the source of truth for the earnings page) against
 * these thresholds, so raising/lowering a threshold or adding a new tier
 * instantly re-applies to every contributor with no backfill needed.
 *
 * No stored "level number" column deliberately — "Level 1/2/3..." is just
 * the 1-indexed rank when every row is sorted by min_paid_downloads, derived
 * at read time. A stored ordinal would need renumbering every time an admin
 * inserts a new tier between two existing ones; deriving it sidesteps that
 * entirely.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contributor_levels', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->unsignedInteger('min_paid_downloads')->unique();
            $table->timestamps();
        });

        // Level 1 (Silver) always exists — every contributor starts here at
        // 0 downloads. Gold/Platinum are reasonable starting tiers an admin
        // can freely edit, remove, or add more of afterward.
        DB::table('contributor_levels')->insert([
            ['name' => 'Silver', 'min_paid_downloads' => 0, 'created_at' => now(), 'updated_at' => now()],
            ['name' => 'Gold', 'min_paid_downloads' => 50, 'created_at' => now(), 'updated_at' => now()],
            ['name' => 'Platinum', 'min_paid_downloads' => 250, 'created_at' => now(), 'updated_at' => now()],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('contributor_levels');
    }
};
