<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Shutterstock's "Collections": contributor-curated named groups of their own assets. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('collections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('contributor_id')->constrained('users')->cascadeOnDelete();
            $table->string('name');
            $table->text('description')->nullable();
            $table->foreignId('cover_upload_id')->nullable()->constrained('uploads')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('collection_upload', function (Blueprint $table) {
            $table->id();
            $table->foreignId('collection_id')->constrained('collections')->cascadeOnDelete();
            $table->foreignId('upload_id')->constrained('uploads')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['collection_id', 'upload_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('collection_upload');
        Schema::dropIfExists('collections');
    }
};
