<?php

namespace App\Jobs;

use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Post-payment side effects, off the webhook request path (queued).
 * Extend here later: receipts, notifications.
 */
class ProcessPaymentEventJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    public int $tries = 2;

    public function __construct(public readonly int $paymentId)
    {
        // No onConnection() override here on purpose: this previously reused
        // the unrelated AI-review feature's queue_connection config key,
        // which silently pinned every payment job onto the 'database'
        // connection even in environments (like local dev) where nothing
        // consumes it — pool credits, contributor earnings, etc. would sit
        // in the jobs table forever. Just inherit the app's own configured
        // default queue connection instead.
    }

    public function handle(): void
    {
        $payment = Payment::with(['order.plan', 'order.upload'])->find($this->paymentId);
        if (! $payment) {
            return;
        }

        Log::info('Payment event processed', [
            'payment_id' => $payment->id,
            'order_id' => $payment->order_id,
            'status' => $payment->payment_status,
        ]);

        $this->creditPlanPool($payment);
    }

    /**
     * A PAID, non-free order (amount > 0) adds its plan's image_limit/
     * video_limit onto the customer's shared download pool — usable on any
     * image/video sitewide, not just the one the plan was bought through.
     * Guarded by pool_credited_at so a re-dispatched/retried job (or a
     * webhook + confirm-session race) never double-credits.
     */
    private function creditPlanPool(Payment $payment): void
    {
        if ($payment->payment_status !== Payment::STATUS_PAID || $payment->pool_credited_at !== null) {
            return;
        }

        $order = $payment->order;
        if (! $order || $order->amount <= 0) {
            return;
        }

        $plan = $order->plan;
        if (! $plan) {
            return;
        }

        DB::transaction(function () use ($payment, $order, $plan) {
            // Lock the payment row itself as the idempotency gate — cheaper
            // than locking the user row for the whole transaction, and still
            // race-safe against a duplicate dispatch of this same job.
            $locked = Payment::where('id', $payment->id)->lockForUpdate()->first();
            if (! $locked || $locked->pool_credited_at !== null) {
                return;
            }

            $customer = User::where('id', $order->customer_id)->lockForUpdate()->first();
            if ($customer) {
                $customer->creditPlanPool($plan->image_limit, $plan->video_limit);

                // The image/video the plan was bought through counts as one
                // of the plan's downloads — a "10 images" plan means 10
                // total, including the one on the checkout page. On a
                // REPURCHASE through content the customer already unlocked,
                // nothing new is being taken, so nothing is consumed. A plan
                // bought straight from the public pricing page has no
                // upload at all — nothing to consume, the customer just
                // walks away with the full pool.
                $alreadyOwned = $order->upload_id && Order::query()
                    ->where('customer_id', $order->customer_id)
                    ->where('upload_id', $order->upload_id)
                    ->where('id', '!=', $order->id)
                    ->where('amount', '>', 0)
                    ->whereHas('payment', fn ($q) => $q->where('payment_status', Payment::STATUS_PAID))
                    ->exists();
                if ($order->upload_id && ! $alreadyOwned) {
                    $customer->consumePlanCredit($order->upload?->content_type === 'video' ? 'video' : 'image');
                }
            }

            $locked->update(['pool_credited_at' => now()]);
        });

        Log::info('Plan pool credited', [
            'payment_id' => $payment->id,
            'customer_id' => $order->customer_id,
            'plan_id' => $plan->id,
            'image_limit' => $plan->image_limit,
            'video_limit' => $plan->video_limit,
        ]);
    }
}
