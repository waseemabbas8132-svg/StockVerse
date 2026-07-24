<?php

namespace App\Services\Payments;

use App\Jobs\ProcessPaymentEventJob;
use App\Models\Order;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Services\Payments\Contracts\PaymentGatewayInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class WebhookService
{
    public function __construct(private readonly PaymentGatewayInterface $gateway)
    {
    }

    /**
     * Handle a gateway callback: verify identity/signature/amount, reject
     * duplicates & replays, then update payment + order atomically.
     *
     * @param array<string, mixed> $payload
     * @return array{ok: bool, message: string}
     */
    public function handleEasyPaisaCallback(array $payload): array
    {
        $verification = $this->gateway->verifyCallback($payload);

        return $this->handleVerifiedResult($verification, $payload);
    }

    /**
     * Same atomic order-completion logic as above, but for entry points that
     * verify the gateway's response themselves before handing over the
     * already-normalized result — e.g. a Stripe webhook (signature checked
     * in the controller against the raw body) or a direct Checkout Session
     * retrieval when the customer lands back on our success_url.
     *
     * @param array{valid: bool, reason: ?string, merchant_reference: ?string, transaction_id: ?string, amount: ?float, paid: bool} $verification
     * @param array<string, mixed> $payload
     * @return array{ok: bool, message: string}
     */
    public function handleVerifiedResult(array $verification, array $payload = []): array
    {
        if (! $verification['valid']) {
            Log::warning('Payment callback rejected', [
                'reason' => $verification['reason'],
                'merchant_reference' => $verification['merchant_reference'],
            ]);

            return ['ok' => false, 'message' => $verification['reason'] ?? 'Verification failed.'];
        }

        return DB::transaction(function () use ($payload, $verification) {
            $order = Order::query()
                ->where('merchant_reference', $verification['merchant_reference'])
                ->lockForUpdate()
                ->first();

            if (! $order) {
                Log::warning('Payment callback for unknown order', $verification);

                return ['ok' => false, 'message' => 'Unknown merchant reference.'];
            }

            $payment = $order->payment()->lockForUpdate()->first();

            // Replay / duplicate-callback protection.
            if ($payment->payment_status === Payment::STATUS_PAID) {
                Log::info('Duplicate payment callback ignored', ['order_id' => $order->id]);

                return ['ok' => true, 'message' => 'Already processed.'];
            }
            if (PaymentTransaction::query()
                ->where('gateway_transaction_id', $verification['transaction_id'])
                ->where('type', 'callback')
                ->exists()) {
                Log::warning('Replayed transaction id ignored', ['transaction_id' => $verification['transaction_id']]);

                return ['ok' => false, 'message' => 'Transaction already recorded.'];
            }

            // Amount must exactly match what we asked for.
            if (round($verification['amount'], 2) !== round($order->total, 2)) {
                Log::error('Payment callback amount mismatch', [
                    'order_id' => $order->id,
                    'expected' => $order->total,
                    'received' => $verification['amount'],
                ]);

                return ['ok' => false, 'message' => 'Amount mismatch.'];
            }

            PaymentTransaction::create([
                'payment_id' => $payment->id,
                'type' => 'callback',
                'payload' => $payload,
                'hash_valid' => true,
                'gateway_transaction_id' => $verification['transaction_id'],
            ]);

            if ($verification['paid']) {
                $payment->update([
                    'transaction_id' => $verification['transaction_id'],
                    'payment_status' => Payment::STATUS_PAID,
                    'gateway_response' => $payload,
                    'paid_at' => now(),
                ]);
                $order->update(['order_status' => Order::STATUS_COMPLETED]);
            } else {
                $payment->update([
                    'transaction_id' => $verification['transaction_id'],
                    'payment_status' => Payment::STATUS_FAILED,
                    'gateway_response' => $payload,
                ]);
            }

            // Post-payment side effects run off the request path.
            ProcessPaymentEventJob::dispatch($payment->id);

            Log::info('Payment callback processed', [
                'order_id' => $order->id,
                'paid' => $verification['paid'],
                'transaction_id' => $verification['transaction_id'],
            ]);

            return ['ok' => true, 'message' => $verification['paid'] ? 'Payment recorded.' : 'Failure recorded.'];
        });
    }
}
