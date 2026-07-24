<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * content_type (image/video/illustration/vector) is filtered on nearly every
 * browse/search/dashboard endpoint — CustomerImageController::index(),
 * PublicMarketplaceController::search()/contributor()/contributorUploads(),
 * ContributorCatalogManager's type tabs, Upload::scopeVideos/Illustrations/
 * Vectors — but had no index of its own, only the plain `status` and
 * (status, published_at) indexes from the 2026_07_15 migration. Every
 * type-filtered listing was scanning all published rows and discarding the
 * wrong-type ones in memory.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            // Public/customer browse: status + type filter, newest first.
            $table->index(['status', 'content_type', 'published_at'], 'uploads_status_content_type_published_at_index');
            // Contributor-scoped stats/portfolio: owner + status + type counts.
            $table->index(['user_id', 'status', 'content_type'], 'uploads_user_id_status_content_type_index');
        });
    }

    public function down(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            $table->dropIndex('uploads_status_content_type_published_at_index');
            $table->dropIndex('uploads_user_id_status_content_type_index');
        });
    }
};
