<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Model/property release documents (Shutterstock's "Manage releases"): one
 * signed release can cover many uploads from the same shoot/subject, hence
 * the many-to-many pivot rather than a column on `upload_metadata`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('releases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('contributor_id')->constrained('users')->cascadeOnDelete();
            $table->enum('type', ['model', 'property']);
            $table->string('subject_name');
            $table->string('file_path')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('release_upload', function (Blueprint $table) {
            $table->id();
            $table->foreignId('release_id')->constrained('releases')->cascadeOnDelete();
            $table->foreignId('upload_id')->constrained('uploads')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['release_id', 'upload_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('release_upload');
        Schema::dropIfExists('releases');
    }
};
