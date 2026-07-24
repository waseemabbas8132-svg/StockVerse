<?php

namespace App\Services\Payments;

use App\Models\Order;
use App\Services\Payments\Contracts\PaymentGatewayInterface;
use Illuminate\Support\Facades\Log;

/**
 * EasyPaisa Merchant (Easypay) gateway integration.
 *
 * Credentials come exclusively from config/easypaisa.php (.env). While the
 * placeholders are in place the service runs in Development Mode: it builds
 * the full request exactly as production would, but returns no redirect and
 * clearly reports the state instead of throwing.
 *
 * NOTE on the hash: this implementation signs requests/callbacks with
 * HMAC-SHA256 over the sorted "key=value&…" string. When you receive the
 * official merchant onboarding pack, align buildHash() with the exact
 * algorithm in your EasyPaisa integration document (some tenants use
 * AES-encrypted merchantHashedReq instead) — it is the only method to touch.
 */
class EasyPaisaPaymentService implements PaymentGatewayInterface
{
    public function name(): string
    {
        return 'easypaisa';
    }

    public function isConfigured(): bool
    {
        return (bool) config('easypaisa.configured');
    }

    public function initiate(Order $order): array
    {
        $params = [
            'storeId' => (string) config('easypaisa.store_id'),
            'amount' => number_format($order->total, 2, '.', ''),
            'postBackURL' => (string) config('easypaisa.callback_url'),
            'orderRefNum' => $order->merchant_reference,
            'expiryDate' => now()->addHours(2)->format('Ymd His'),
            'merchantId' => (string) config('easypaisa.merchant_id'),
            'paymentMethod' => 'MA_PAYMENT_METHOD',
        ];
        $params['merchantHashedReq'] = $this->buildHash($params);

        if (! $this->isConfigured()) {
            Log::info('EasyPaisa initiate (DEV MODE)', [
                'order_id' => $order->id,
                'merchant_reference' => $order->merchant_reference,
                'amount' => $params['amount'],
            ]);

            return [
                'dev_mode' => true,
                'redirect_url' => null,
                'params' => $params,
                'message' => 'EasyPaisa Merchant credentials are not configured. Running in Development Mode.',
            ];
        }

        $query = http_build_query($params);

        Log::info('EasyPaisa initiate', [
            'order_id' => $order->id,
            'merchant_reference' => $order->merchant_reference,
            'amount' => $params['amount'],
        ]);

        return [
            'dev_mode' => false,
            'redirect_url' => rtrim((string) config('easypaisa.checkout_url'), '?') . '?' . $query,
            'params' => $params,
            'message' => null,
        ];
    }

    public function verifyCallback(array $payload): array
    {
        $reference = $payload['orderRefNum'] ?? $payload['orderRefNumber'] ?? null;
        $transactionId = $payload['transactionId'] ?? $payload['transaction_id'] ?? null;
        $amount = isset($payload['amount']) ? (float) $payload['amount'] : null;
        $status = strtolower((string) ($payload['status'] ?? $payload['transactionStatus'] ?? ''));

        $failure = fn (string $reason) => [
            'valid' => false, 'reason' => $reason,
            'merchant_reference' => $reference, 'transaction_id' => $transactionId,
            'amount' => $amount, 'paid' => false,
        ];

        if (! $this->isConfigured()) {
            return $failure('Gateway is in development mode — callbacks cannot be verified without real credentials.');
        }

        // 1. Merchant/store identity.
        if (($payload['storeId'] ?? null) !== (string) config('easypaisa.store_id')) {
            return $failure('Store ID mismatch.');
        }

        // 2. Signature: recompute over every field except the hash itself.
        $provided = (string) ($payload['merchantHashedResp'] ?? $payload['hash'] ?? '');
        $unsigned = array_diff_key($payload, array_flip(['merchantHashedResp', 'hash']));
        if ($provided === '' || ! hash_equals($this->buildHash($unsigned), $provided)) {
            return $failure('Invalid signature hash.');
        }

        // 3. Required identifiers.
        if (! $reference || ! $transactionId || $amount === null) {
            return $failure('Missing orderRefNum / transactionId / amount.');
        }

        return [
            'valid' => true,
            'reason' => null,
            'merchant_reference' => $reference,
            'transaction_id' => (string) $transactionId,
            'amount' => $amount,
            'paid' => in_array($status, ['paid', 'success', '0000'], true),
        ];
    }

    /** @param array<string, mixed> $params */
    private function buildHash(array $params): string
    {
        ksort($params);
        $canonical = collect($params)
            ->map(fn ($value, $key) => "{$key}={$value}")
            ->implode('&');

        return hash_hmac('sha256', $canonical, (string) config('easypaisa.hash_key'));
    }
}
