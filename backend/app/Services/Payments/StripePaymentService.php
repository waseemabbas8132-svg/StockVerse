<?php

namespace App\Services\Payments;

use App\Models\Order;
use App\Services\Payments\Contracts\PaymentGatewayInterface;
use Illuminate\Support\Facades\Log;
use Stripe\Checkout\Session;
use Stripe\Exception\ApiErrorException;
use Stripe\StripeClient;
use Stripe\Webhook;
use UnexpectedValueException;

/**
 * Stripe Checkout gateway integration.
 *
 * Credentials come exclusively from config/stripe.php (.env). While the
 * placeholders are in place the service runs in Development Mode: it never
 * calls the Stripe API and returns no redirect, clearly reporting the state
 * instead of throwing — same convention as EasyPaisaPaymentService.
 *
 * Stripe Checkout is redirect-based (Stripe hosts the payment page), so the
 * only thing this service builds is a Checkout Session URL — no card data
 * ever touches our servers.
 */
class StripePaymentService implements PaymentGatewayInterface
{
    public function name(): string
    {
        return 'stripe';
    }

    public function isConfigured(): bool
    {
        return (bool) config('stripe.configured');
    }

    private function client(): StripeClient
    {
        return new StripeClient(config('stripe.secret'));
    }

    public function initiate(Order $order): array
    {
        if (! $this->isConfigured()) {
            Log::info('Stripe initiate (DEV MODE)', [
                'order_id' => $order->id,
                'merchant_reference' => $order->merchant_reference,
                'amount' => $order->total,
            ]);

            return [
                'dev_mode' => true,
                'redirect_url' => null,
                'params' => [],
                'message' => 'Stripe credentials are not configured. Running in Development Mode.',
            ];
        }

        $frontendUrl = rtrim((string) config('stripe.frontend_url'), '/');
        $order->loadMissing('plan');

        try {
            $session = $this->client()->checkout->sessions->create([
                'mode' => 'payment',
                'payment_method_types' => ['card'],
                'client_reference_id' => $order->merchant_reference,
                'customer_email' => $order->customer?->email,
                'line_items' => [[
                    'price_data' => [
                        'currency' => strtolower($order->currency),
                        'product_data' => [
                            'name' => $order->plan?->name ? "{$order->plan->name} plan" : 'nexora order',
                        ],
                        // Stripe wants the smallest currency unit (e.g. paisa for PKR).
                        'unit_amount' => (int) round($order->total * 100),
                    ],
                    'quantity' => 1,
                ]],
                'metadata' => [
                    'order_id' => (string) $order->id,
                    'merchant_reference' => $order->merchant_reference,
                ],
                'success_url' => "{$frontendUrl}/customer/orders/{$order->id}/status?session_id={CHECKOUT_SESSION_ID}",
                'cancel_url' => "{$frontendUrl}/customer/orders/{$order->id}/status",
            ]);
        } catch (ApiErrorException $exception) {
            Log::error('Stripe session creation failed', [
                'order_id' => $order->id,
                'error' => $exception->getMessage(),
            ]);

            return [
                'dev_mode' => false,
                'redirect_url' => null,
                'params' => [],
                'message' => 'Could not start Stripe checkout: ' . $exception->getMessage(),
            ];
        }

        Log::info('Stripe session created', [
            'order_id' => $order->id,
            'session_id' => $session->id,
            'merchant_reference' => $order->merchant_reference,
        ]);

        return [
            'dev_mode' => false,
            'redirect_url' => $session->url,
            'params' => ['session_id' => $session->id],
            'message' => null,
        ];
    }

    /**
     * Verify an already-decoded Stripe webhook event (signature checked
     * separately in the controller, where the raw request body is available).
     */
    public function verifyCallback(array $payload): array
    {
        $type = $payload['type'] ?? null;
        $acceptedTypes = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed'];

        if (! in_array($type, $acceptedTypes, true)) {
            return $this->failure(null, null, null, "Ignored event type: {$type}");
        }

        $session = $payload['data']['object'] ?? [];

        return $this->normalizeSession($session);
    }

    /**
     * Verify the raw Stripe webhook signature — the ONLY method here that
     * needs the unparsed request body, since signature verification is an
     * HMAC over the exact raw bytes Stripe sent.
     *
     * @return array{valid: bool, reason: ?string, event: ?array}
     */
    public function verifySignedWebhook(string $rawBody, ?string $signatureHeader): array
    {
        $webhookSecret = config('stripe.webhook_secret');
        $configured = $webhookSecret && ! in_array($webhookSecret, ['', 'whsec_YOUR_WEBHOOK_SECRET'], true);

        if (! $configured) {
            // No real webhook secret yet (expected until a public HTTPS URL
            // is registered in the Stripe dashboard) — accept the payload
            // unverified rather than reject every webhook outright.
            Log::warning('Stripe webhook received without signature verification — STRIPE_WEBHOOK_SECRET not configured.');
            $decoded = json_decode($rawBody, true);

            return $decoded === null
                ? ['valid' => false, 'reason' => 'Malformed JSON payload.', 'event' => null]
                : ['valid' => true, 'reason' => null, 'event' => $decoded];
        }

        try {
            $event = Webhook::constructEvent($rawBody, (string) $signatureHeader, $webhookSecret);

            return ['valid' => true, 'reason' => null, 'event' => json_decode(json_encode($event), true)];
        } catch (UnexpectedValueException|\Stripe\Exception\SignatureVerificationException $exception) {
            return ['valid' => false, 'reason' => $exception->getMessage(), 'event' => null];
        }
    }

    /**
     * Local-dev-friendly confirmation path: retrieve the Checkout Session
     * directly via the Stripe API when the customer lands back on our
     * success_url. Works without any public webhook URL, since it's a
     * direct server-to-server call authenticated with our own secret key.
     */
    public function retrieveSession(string $sessionId): array
    {
        if (! $this->isConfigured()) {
            return $this->failure(null, null, null, 'Stripe is not configured.');
        }

        try {
            $session = $this->client()->checkout->sessions->retrieve($sessionId);
        } catch (ApiErrorException $exception) {
            return $this->failure(null, null, null, 'Could not retrieve Stripe session: ' . $exception->getMessage());
        }

        return $this->normalizeSession($session->toArray());
    }

    /** @param array<string, mixed>|Session $session */
    private function normalizeSession(array|Session $session): array
    {
        $data = is_array($session) ? $session : $session->toArray();

        $reference = $data['client_reference_id'] ?? ($data['metadata']['merchant_reference'] ?? null);
        $transactionId = $data['payment_intent'] ?? ($data['id'] ?? null);
        $amountTotal = $data['amount_total'] ?? null;
        $paymentStatus = $data['payment_status'] ?? null;

        if (! $reference) {
            return $this->failure($reference, $transactionId, null, 'Missing client_reference_id / merchant reference on session.');
        }

        return [
            'valid' => true,
            'reason' => null,
            'merchant_reference' => $reference,
            'transaction_id' => $transactionId,
            'amount' => $amountTotal !== null ? round($amountTotal / 100, 2) : null,
            'paid' => $paymentStatus === 'paid',
        ];
    }

    private function failure(?string $reference, ?string $transactionId, ?float $amount, string $reason): array
    {
        return [
            'valid' => false,
            'reason' => $reason,
            'merchant_reference' => $reference,
            'transaction_id' => $transactionId,
            'amount' => $amount,
            'paid' => false,
        ];
    }
}
