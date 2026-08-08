<?php

namespace App\Services\Payments;

use App\Models\Order;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Upload;
use App\Models\User;
use App\Services\Payments\Contracts\PaymentGatewayInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

class OrderService
{
    public function __construct(private readonly PaymentGatewayInterface $gateway)
    {
    }

    /**
     * Create (or reuse) an order for a customer buying an image under a plan.
     *
     * Only a still-UNPAID order is reused (abandoned checkout → same order,
     * no duplicates). A previously PAID order must NOT be reused: buying the
     * same plan again is a legitimate repurchase that refills the customer's
     * download pool — reusing the old paid order here caused a second Stripe
     * charge whose webhook was then discarded as a duplicate, taking money
     * without crediting anything.
     */
    public function createOrder(User $customer, Upload $upload, Plan $plan): Order
    {
        if ($upload->status !== 'published') {
            throw new InvalidArgumentException('This image is not available for purchase.');
        }
        if (! $plan->active) {
            throw new InvalidArgumentException('This plan is not available.');
        }

        return DB::transaction(function () use ($customer, $upload, $plan) {
            $existing = Order::query()
                ->where('customer_id', $customer->id)
                ->where('upload_id', $upload->id)
                ->where('plan_id', $plan->id)
                ->where('order_status', Order::STATUS_PENDING)
                ->whereDoesntHave('payment', fn ($q) => $q->where('payment_status', Payment::STATUS_PAID))
                ->latest()
                ->lockForUpdate()
                ->first();

            if ($existing) {
                return $existing;
            }

            $amount = round((float) $plan->price, 2);
            $platformFee = round($amount * ((float) config('marketplace.platform_fee_percent', 0)) / 100, 2);
            $tax = round($amount * ((float) config('marketplace.tax_percent', 0)) / 100, 2);

            $order = Order::create([
                'customer_id' => $customer->id,
                'contributor_id' => $upload->user_id,
                'upload_id' => $upload->id,
                'plan_id' => $plan->id,
                'amount' => $amount,
                'platform_fee' => $platformFee,
                'tax' => $tax,
                'total' => round($amount + $platformFee + $tax, 2),
                'currency' => (string) config('marketplace.currency', 'PKR'),
                'merchant_reference' => 'NX-' . now()->format('Ymd') . '-' . strtoupper(Str::random(8)),
                'order_status' => Order::STATUS_PENDING,
            ]);

            Payment::create([
                'order_id' => $order->id,
                'payment_method' => $this->gateway->name(),
                'amount' => $order->total,
                'currency' => $order->currency,
                'payment_status' => Payment::STATUS_PENDING,
            ]);

            return $order;
        });
    }

    /**
     * Buy a plan straight from the public pricing page — no specific image
     * involved. The order carries no upload_id/contributor_id; once paid,
     * ProcessPaymentEventJob::creditPlanPool() adds the plan's image_limit/
     * video_limit onto the customer's shared pool exactly like a per-image
     * purchase does, just without also consuming one credit for "the image
     * the plan was bought through" (there isn't one).
     */
    public function createSubscriptionOrder(User $customer, Plan $plan): Order
    {
        if (! $plan->active) {
            throw new InvalidArgumentException('This plan is not available.');
        }

        return DB::transaction(function () use ($customer, $plan) {
            $existing = Order::query()
                ->where('customer_id', $customer->id)
                ->whereNull('upload_id')
                ->where('plan_id', $plan->id)
                ->where('order_status', Order::STATUS_PENDING)
                ->whereDoesntHave('payment', fn ($q) => $q->where('payment_status', Payment::STATUS_PAID))
                ->latest()
                ->lockForUpdate()
                ->first();

            if ($existing) {
                return $existing;
            }

            $amount = round((float) $plan->price, 2);
            $platformFee = round($amount * ((float) config('marketplace.platform_fee_percent', 0)) / 100, 2);
            $tax = round($amount * ((float) config('marketplace.tax_percent', 0)) / 100, 2);

            $order = Order::create([
                'customer_id' => $customer->id,
                'contributor_id' => null,
                'upload_id' => null,
                'plan_id' => $plan->id,
                'amount' => $amount,
                'platform_fee' => $platformFee,
                'tax' => $tax,
                'total' => round($amount + $platformFee + $tax, 2),
                'currency' => (string) config('marketplace.currency', 'PKR'),
                'merchant_reference' => 'NX-' . now()->format('Ymd') . '-' . strtoupper(Str::random(8)),
                'order_status' => Order::STATUS_PENDING,
            ]);

            Payment::create([
                'order_id' => $order->id,
                'payment_method' => $this->gateway->name(),
                'amount' => $order->total,
                'currency' => $order->currency,
                'payment_status' => Payment::STATUS_PENDING,
            ]);

            return $order;
        });
    }

    /**
     * Every new customer gets a one-time free quota (see
     * User::FREE_IMAGE_LIMIT/FREE_VIDEO_LIMIT) — no plan, no gateway, the
     * order is created already paid. Re-requesting the same upload just
     * returns the existing free order instead of consuming quota twice.
     */
    public function createFreeOrder(User $customer, Upload $upload): Order
    {
        if ($upload->status !== 'published') {
            throw new InvalidArgumentException('This image is not available for purchase.');
        }

        $freePlan = Plan::where('slug', 'free-trial')->firstOrFail();
        $isVideo = $upload->content_type === 'video';

        return DB::transaction(function () use ($customer, $upload, $freePlan, $isVideo) {
            $existing = Order::query()
                ->where('customer_id', $customer->id)
                ->where('upload_id', $upload->id)
                ->where('plan_id', $freePlan->id)
                ->latest()
                ->lockForUpdate()
                ->first();

            if ($existing) {
                return $existing;
            }

            $customer = User::where('id', $customer->id)->lockForUpdate()->first();
            $remaining = $isVideo ? $customer->freeVideosRemaining() : $customer->freeImagesRemaining();

            if ($remaining <= 0) {
                throw new InvalidArgumentException('Your free download quota has been used — please purchase a plan.');
            }

            $order = Order::create([
                'customer_id' => $customer->id,
                'contributor_id' => $upload->user_id,
                'upload_id' => $upload->id,
                'plan_id' => $freePlan->id,
                'amount' => 0,
                'platform_fee' => 0,
                'tax' => 0,
                'total' => 0,
                'currency' => (string) config('marketplace.currency', 'PKR'),
                'merchant_reference' => 'NX-FREE-' . now()->format('Ymd') . '-' . strtoupper(Str::random(8)),
                'order_status' => Order::STATUS_COMPLETED,
            ]);

            Payment::create([
                'order_id' => $order->id,
                'payment_method' => 'free',
                'amount' => 0,
                'currency' => $order->currency,
                'payment_status' => Payment::STATUS_PAID,
                'paid_at' => now(),
            ]);

            $customer->increment($isVideo ? 'free_videos_used' : 'free_images_used');

            return $order;
        });
    }

    /**
     * A customer with a paid plan already on file (see ProcessPaymentEventJob
     * ::creditPlanPool) can download ANY published image/video — not just the
     * one they originally bought a plan through — as long as their shared
     * pool still has capacity for that content type. Re-requesting an upload
     * already claimed from the pool just returns the existing order instead
     * of spending another credit.
     *
     * @throws PlanLimitReachedException when the pool for this content type is empty.
     */
    public function createPlanPoolOrder(User $customer, Upload $upload): Order
    {
        if ($upload->status !== 'published') {
            throw new InvalidArgumentException('This image is not available for purchase.');
        }

        $creditPlan = Plan::where('slug', 'plan-credit')->firstOrFail();
        $isVideo = $upload->content_type === 'video';

        return DB::transaction(function () use ($customer, $upload, $creditPlan, $isVideo) {
            // Any PAID unlock of this upload counts — an earlier pool claim OR
            // a direct purchase. Without the amount>0 arm, downloading the very
            // image a plan was just bought through would burn a second credit.
            // (Free-trial orders are deliberately excluded: they serve the
            // watermarked file, and a paying customer is owed the clean one.)
            $existing = Order::query()
                ->where('customer_id', $customer->id)
                ->where('upload_id', $upload->id)
                ->where(fn ($q) => $q->where('plan_id', $creditPlan->id)->orWhere('amount', '>', 0))
                ->whereHas('payment', fn ($q) => $q->where('payment_status', Payment::STATUS_PAID))
                ->latest()
                ->lockForUpdate()
                ->first();

            if ($existing) {
                return $existing;
            }

            $customer = User::where('id', $customer->id)->lockForUpdate()->first();

            if (! $customer->consumePlanCredit($isVideo ? 'video' : 'image')) {
                throw new PlanLimitReachedException(
                    "You've used all the {$upload->content_type}s included in your plan — upgrade to keep downloading."
                );
            }

            $order = Order::create([
                'customer_id' => $customer->id,
                'contributor_id' => $upload->user_id,
                'upload_id' => $upload->id,
                'plan_id' => $creditPlan->id,
                'amount' => 0,
                'platform_fee' => 0,
                'tax' => 0,
                'total' => 0,
                'currency' => (string) config('marketplace.currency', 'PKR'),
                'merchant_reference' => 'NX-PLAN-' . now()->format('Ymd') . '-' . strtoupper(Str::random(8)),
                'order_status' => Order::STATUS_COMPLETED,
            ]);

            Payment::create([
                'order_id' => $order->id,
                'payment_method' => 'plan-pool',
                'amount' => 0,
                'currency' => $order->currency,
                'payment_status' => Payment::STATUS_PAID,
                'paid_at' => now(),
            ]);

            return $order;
        });
    }
}
