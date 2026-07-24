<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Separate from review_json: review_json is a FULL review report (only ever
// written once AI review actually runs, which now only happens on Submit —
// see UploadObserver). ai_suggestions is a lightweight, fast, non-judgmental
// pass (object detection + category only, no scoring/decision) so drafts can
// still show "AI Suggested Keywords/Title/Description" before the
// contributor has submitted anything.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            if (! Schema::hasColumn('uploads', 'ai_suggestions')) {
                $table->text('ai_suggestions')->nullable()->after('review_json');
            }
        });
    }

    public function down(): void
    {
        Schema::table('uploads', function (Blueprint $table) {
            if (Schema::hasColumn('uploads', 'ai_suggestions')) {
                $table->dropColumn('ai_suggestions');
            }
        });
    }
};
