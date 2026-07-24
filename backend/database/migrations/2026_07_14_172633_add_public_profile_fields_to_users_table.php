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
        Schema::table('users', function (Blueprint $table) {
            $table->string('avatar_path')->nullable()->after('display_name');
            $table->string('portfolio_slug')->nullable()->unique()->after('avatar_path');
            $table->string('website')->nullable()->after('portfolio_slug');
            $table->string('tagline', 150)->nullable()->after('website');
            $table->string('public_location')->nullable()->after('tagline');
            $table->string('contributor_type')->nullable()->after('public_location');
            $table->string('styles')->nullable()->after('contributor_type');
            $table->string('subjects')->nullable()->after('styles');
            $table->string('equipment')->nullable()->after('subjects');
            $table->text('biography')->nullable()->after('equipment');
            $table->string('social_facebook')->nullable()->after('biography');
            $table->string('social_instagram')->nullable()->after('social_facebook');
            $table->string('social_linkedin')->nullable()->after('social_instagram');
            $table->string('social_twitter')->nullable()->after('social_linkedin');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'avatar_path', 'portfolio_slug', 'website', 'tagline', 'public_location',
                'contributor_type', 'styles', 'subjects', 'equipment', 'biography',
                'social_facebook', 'social_instagram', 'social_linkedin', 'social_twitter',
            ]);
        });
    }
};
