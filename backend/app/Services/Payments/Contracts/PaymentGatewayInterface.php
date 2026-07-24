<?php

namespace App\Services\Payments\Contracts;

use App\Models\Order;

/**
 * Every payment gateway (EasyPaisa today; Stripe/JazzCash/PayPal later)
 * implements this contract. Checkout logic depends ONLY on this interface —
 * swapping gateways means binding a different implementation, nothing else.
 */
interface PaymentGatewayInterface
{
    /** Machine name, stored on the payment row (e.g. "easypaisa"). */
    public function name(): string;

    /** True when real merchant credentials are configured. */
    public function isConfigured(): bool;

    /**
     * Build the gateway payment request for an order.
     *
     * @return array{
     *   dev_mode: bool,
     *   redirect_url: string|null,
     *   params: array<string, mixed>,
     *   message: string|null,
     * }
     */
    public function initiate(Order $order): array;

    /**
     * Verify an incoming gateway callback.
     *
     * @param array<string, mixed> $payload
     * @return array{
     *   valid: bool,
     *   reason: string|null,
     *   merchant_reference: string|null,
     *   transaction_id: string|null,
     *   amount: float|null,
     *   paid: bool,
     * }
     */
    public function verifyCallback(array $payload): array;
}
