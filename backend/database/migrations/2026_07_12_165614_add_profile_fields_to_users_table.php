<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('display_name')->nullable();
            $table->string('level_of_expertise')->nullable();

            $table->string('mailing_address')->nullable();
            $table->string('mailing_address_line2')->nullable();
            $table->string('mailing_city')->nullable();
            $table->string('mailing_postal_code')->nullable();
            $table->string('mailing_country')->nullable();
            $table->string('mailing_province')->nullable();

            $table->boolean('residential_same_as_mailing')->default(true);
            $table->string('residential_address')->nullable();
            $table->string('residential_address_line2')->nullable();
            $table->string('residential_city')->nullable();
            $table->string('residential_postal_code')->nullable();
            $table->string('residential_country')->nullable();
            $table->string('residential_province')->nullable();
            $table->string('phone')->nullable();

            $table->string('payee_name')->nullable();
            $table->string('payout_method')->nullable();
            $table->string('payout_email')->nullable();
            $table->decimal('minimum_payout', 8, 2)->default(25);
            $table->string('payout_currency', 8)->default('USD');

            $table->boolean('license_image')->default(true);
            $table->boolean('license_video')->default(true);
            $table->boolean('license_image_data')->default(true);
            $table->boolean('license_video_data')->default(true);
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'display_name', 'level_of_expertise',
                'mailing_address', 'mailing_address_line2', 'mailing_city', 'mailing_postal_code', 'mailing_country', 'mailing_province',
                'residential_same_as_mailing', 'residential_address', 'residential_address_line2', 'residential_city', 'residential_postal_code', 'residential_country', 'residential_province', 'phone',
                'payee_name', 'payout_method', 'payout_email', 'minimum_payout', 'payout_currency',
                'license_image', 'license_video', 'license_image_data', 'license_video_data',
            ]);
        });
    }
};
