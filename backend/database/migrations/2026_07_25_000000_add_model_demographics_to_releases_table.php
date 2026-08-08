<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Model-release-only demographic fields (Shutterstock's "Create new
 * release" form: ethnicity/age/gender dropdowns, shown only for type
 * 'model'). Nullable and simply ignored for property releases.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('releases', function (Blueprint $table) {
            $table->string('model_ethnicity')->nullable()->after('subject_name');
            $table->string('model_age_range')->nullable()->after('model_ethnicity');
            $table->string('model_gender')->nullable()->after('model_age_range');
        });
    }

    public function down(): void
    {
        Schema::table('releases', function (Blueprint $table) {
            $table->dropColumn(['model_ethnicity', 'model_age_range', 'model_gender']);
        });
    }
};
