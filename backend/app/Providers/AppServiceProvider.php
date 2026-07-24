<?php

namespace App\Providers;

use App\Services\Payments\Contracts\PaymentGatewayInterface;
use App\Services\Payments\StripePaymentService;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Swap the active payment gateway here (EasyPaisa/JazzCash/PayPal
        // later) — checkout, webhook and order logic depend only on the
        // interface. Stripe today runs on sandbox test keys (see
        // config/stripe.php) — swapping to live keys in .env is the only
        // step needed to go live, no code changes here.
        $this->app->bind(PaymentGatewayInterface::class, StripePaymentService::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        //
    }
}
