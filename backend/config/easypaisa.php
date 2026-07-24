<?php

/*
|--------------------------------------------------------------------------
| EasyPaisa Merchant Gateway
|--------------------------------------------------------------------------
| All values come from .env — never hardcode credentials. While the .env
| still contains the YOUR_* placeholders the gateway runs in Development
| Mode: orders are created normally but no redirect to EasyPaisa happens
| and payments remain "pending" until real credentials are configured.
*/

$placeholders = ['', null, 'YOUR_MERCHANT_ID', 'YOUR_STORE_ID', 'YOUR_USERNAME', 'YOUR_PASSWORD', 'YOUR_HASH_KEY'];

return [
    'merchant_id' => env('EASYPAY_MERCHANT_ID', 'YOUR_MERCHANT_ID'),
    'store_id' => env('EASYPAY_STORE_ID', 'YOUR_STORE_ID'),
    'username' => env('EASYPAY_USERNAME', 'YOUR_USERNAME'),
    'password' => env('EASYPAY_PASSWORD', 'YOUR_PASSWORD'),
    'hash_key' => env('EASYPAY_HASH_KEY', 'YOUR_HASH_KEY'),
    'callback_url' => env('EASYPAY_CALLBACK_URL', 'http://localhost:8000/api/payment/easypaisa/callback'),

    // Easypay checkout endpoint (sandbox by default; override in production).
    'checkout_url' => env('EASYPAY_CHECKOUT_URL', 'https://easypaystg.easypaisa.com.pk/easypay/Index.jsf'),

    // True only when every credential has been replaced with a real value.
    'configured' => ! in_array(env('EASYPAY_MERCHANT_ID', 'YOUR_MERCHANT_ID'), $placeholders, true)
        && ! in_array(env('EASYPAY_STORE_ID', 'YOUR_STORE_ID'), $placeholders, true)
        && ! in_array(env('EASYPAY_HASH_KEY', 'YOUR_HASH_KEY'), $placeholders, true),
];
