<?php

namespace App\Providers;

use App\Models\Upload;
use App\Observers\UploadObserver;
use App\Repositories\Contracts\UploadRepositoryInterface;
use App\Repositories\Eloquent\EloquentUploadRepository;
use Illuminate\Support\ServiceProvider;

class AiReviewServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(UploadRepositoryInterface::class, EloquentUploadRepository::class);
    }

    public function boot(): void
    {
        Upload::observe(UploadObserver::class);
    }
}
