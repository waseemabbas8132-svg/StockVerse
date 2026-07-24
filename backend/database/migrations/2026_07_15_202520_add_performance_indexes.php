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
        // uploads.status and uploads.review_status are filtered on every
        // customer-catalog and admin-moderation query (CustomerImageController,
        // CustomerContributorController, AdminContentController) but never had
        // an index — every one of those was a full table scan. The composite
        // (status, published_at) additionally lets the catalog's
        // where(status)->orderByDesc(published_at) run as a single index
        // range scan instead of a filter-then-sort.
        Schema::table('uploads', function (Blueprint $table) {
            $table->index('status');
            $table->index('review_status');
            $table->index(['status', 'published_at']);
        });

        // Category filtering (CustomerImageController, AdminContentController)
        // runs as a correlated subquery against upload_metadata — upload_id
        // was indexed, category was not, so every category filter scanned
        // the whole metadata table.
        Schema::table('upload_metadata', function (Blueprint $table) {
            $table->index('category');
        });

        // AdminUserController filters the user list by role and/or status on
        // every page load; neither column was indexed.
        Schema::table('users', function (Blueprint $table) {
            $table->index(['role', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->dropIndex(['status']);
            $table->dropIndex(['review_status']);
            $table->dropIndex(['status', 'published_at']);
        });

        Schema::table('upload_metadata', function (Blueprint $table) {
            $table->dropIndex(['category']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex(['role', 'status']);
        });
    }
};
