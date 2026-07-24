<?php

namespace App\Services\Payments;

use App\Models\Order;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Services\Payments\Contracts\PaymentGatewayInterface;
use Illuminate\Support\Facades\Log;

class PaymentService
{
    public function __construct(private readonly PaymentGatewayInterface $gateway)
    {
    }

    /**
     * Kick off payment for an order through the bound gateway.
     *
     * @return array{dev_mode: bool, redirect_url: string|null, message: string|null, payment_status: string}
     */
    public function initiatePayment(Order $order): array
    {
        $payment = $order->payment;

        // Already paid — never initiate twice.
        if ($payment && $payment->payment_status === Payment::STATUS_PAID) {
            return [
                'dev_mode' => false,
                'redirect_url' => null,
                'message' => 'This order is already paid.',
                'payment_status' => Payment::STATUS_PAID,
            ];
        }

        $result = $this->gateway->initiate($order);

        $payment->update([
            'payment_method' => $this->gateway->name(),
            'payment_status' => $result['dev_mode'] ? Payment::STATUS_PENDING : Payment::STATUS_PROCESSING,
        ]);

        PaymentTransaction::create([
            'payment_id' => $payment->id,
            'type' => 'initiate',
            'payload' => [
                'dev_mode' => $result['dev_mode'],
                'params' => collect($result['params'])->except(['merchantHashedReq'])->all(),
            ],
        ]);

        Log::info('Payment initiated', [
            'order_id' => $order->id,
            'gateway' => $this->gateway->name(),
            'dev_mode' => $result['dev_mode'],
        ]);

        return [
            'dev_mode' => $result['dev_mode'],
            'redirect_url' => $result['redirect_url'],
            'message' => $result['message'],
            'payment_status' => $payment->fresh()->payment_status,
        ];
    }
}
