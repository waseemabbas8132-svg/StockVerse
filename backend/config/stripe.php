<?php

/*
|--------------------------------------------------------------------------
| Stripe Checkout Gateway
|--------------------------------------------------------------------------
| All values come from .env — never hardcode credentials. While the .env
| still contains the YOUR_* placeholders the gateway runs in Development
| Mode (see EasyPaisa's config for the same pattern): orders are created
| normally but no redirect to Stripe happens.
|
| Swapping sandbox test keys (pk_test_.../sk_test_...) for live keys
| (pk_live_.../sk_live_...) later is the ONLY step needed to go live —
| no code changes.
*/

$placeholders = ['', null, 'YOUR_PUBLISHABLE_KEY', 'YOUR_SECRET_KEY'];

return [
    'key' => env('STRIPE_KEY', 'YOUR_PUBLISHABLE_KEY'),
    'secret' => env('STRIPE_SECRET', 'YOUR_SECRET_KEY'),

    // Only set once a real webhook endpoint is registered in the Stripe
    // dashboard (requires a public HTTPS URL) — until then, the webhook
    // route accepts unsigned events and logs a warning instead of rejecting.
    'webhook_secret' => env('STRIPE_WEBHOOK_SECRET', 'whsec_YOUR_WEBHOOK_SECRET'),

    // Where Stripe Checkout redirects the customer back to.
    'frontend_url' => env('FRONTEND_URL', 'http://localhost:5173'),

    // True only when both API keys have been replaced with real values.
    'configured' => ! in_array(env('STRIPE_KEY', 'YOUR_PUBLISHABLE_KEY'), $placeholders, true)
        && ! in_array(env('STRIPE_SECRET', 'YOUR_SECRET_KEY'), $placeholders, true),
];
