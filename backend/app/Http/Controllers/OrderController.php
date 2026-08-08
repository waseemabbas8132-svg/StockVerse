<?php

namespace App\Http\Controllers;

use App\Http\Resources\OrderResource;
use App\Models\Earning;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Setting;
use App\Models\Upload;
use App\Models\User;
use App\Notifications\ContentDownloadedNotification;
use App\Notifications\PlanLimitReachedNotification;
use App\Services\Media\DownloadFrameService;
use App\Services\Media\WatermarkService;
use App\Services\Payments\OrderService;
use App\Services\Payments\PaymentService;
use App\Services\Payments\PlanLimitReachedException;
use App\Services\Payments\StripePaymentService;
use App\Services\Payments\WebhookService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * Customer checkout, order history and secure downloads.
 * Thin by design: all business logic lives in OrderService/PaymentService.
 */
class OrderController extends Controller
{
    public function __construct(
        private readonly OrderService $orderService,
        private readonly PaymentService $paymentService,
        private readonly WatermarkService $watermarkService,
        private readonly DownloadFrameService $downloadFrameService,
        private readonly StripePaymentService $stripe,
        private readonly WebhookService $webhookService,
    ) {
    }

    /** GET /api/plans — the three purchase plans. */
    public function plans(): JsonResponse
    {
        return response()->json([
            'plans' => Plan::query()->where('active', true)->orderBy('price')->get(),
            'platform_fee_percent' => (float) config('marketplace.platform_fee_percent'),
            'tax_percent' => (float) config('marketplace.tax_percent'),
            'currency' => config('marketplace.currency'),
        ]);
    }

    /**
     * GET /api/customer/images/{upload}/order — "do I already own this?"
     * Used by the Photo Detail page to switch from a Buy panel to a
     * Download panel. A customer can end up with more than one paid order
     * for the same upload (repurchase, different plan) — no DB uniqueness
     * constraint enforces one — so this always takes the most recent paid
     * one, matching downloadsRemaining()'s per-order accounting.
     */
    public function myOrderFor(Request $request, Upload $upload): JsonResponse
    {
        $order = Order::where('customer_id', $request->user()->id)
            ->where('upload_id', $upload->id)
            ->whereHas('payment', fn ($query) => $query->where('payment_status', Payment::STATUS_PAID))
            ->with(['upload.metadata', 'plan', 'contributor', 'payment'])
            ->latest()
            ->first();

        return response()->json(['order' => $order ? new OrderResource($order) : null]);
    }

    /**
     * POST /api/customer/orders — create order + initiate gateway payment.
     * upload_id is optional: omit it to buy a plan straight from the public
     * pricing page (PricingPage.jsx) with no specific image involved — see
     * OrderService::createSubscriptionOrder().
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'upload_id' => ['nullable', 'integer', 'exists:uploads,id'],
            'plan_id' => ['required', 'integer', 'exists:plans,id'],
        ]);

        $plan = Plan::findOrFail($validated['plan_id']);

        try {
            if (! empty($validated['upload_id'])) {
                $upload = Upload::findOrFail($validated['upload_id']);
                $order = $this->orderService->createOrder($request->user(), $upload, $plan);
            } else {
                $order = $this->orderService->createSubscriptionOrder($request->user(), $plan);
            }
        } catch (InvalidArgumentException $exception) {
            return response()->json(['message' => $exception->getMessage()], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // Belt-and-braces: never start a gateway session for an order that is
        // already paid — that's how customers get charged twice.
        if ($order->isPaid()) {
            $order->load(['upload.metadata', 'plan', 'contributor', 'payment']);

            return response()->json([
                'order' => new OrderResource($order),
                'payment' => ['already_paid' => true, 'redirect_url' => null, 'message' => 'This order is already paid.'],
            ], Response::HTTP_OK);
        }

        $payment = $this->paymentService->initiatePayment($order);
        $order->load(['upload.metadata', 'plan', 'contributor', 'payment']);

        return response()->json([
            'order' => new OrderResource($order),
            'payment' => $payment,
        ], Response::HTTP_CREATED);
    }

    /** GET /api/customer/free-quota — how many free downloads this customer has left. */
    public function freeQuota(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'images_remaining' => $user->freeImagesRemaining(),
            'videos_remaining' => $user->freeVideosRemaining(),
            'images_limit' => User::freeImageLimit(),
            'videos_limit' => User::freeVideoLimit(),
        ]);
    }

    /**
     * POST /api/customer/orders/free — claim a free download against the
     * new-customer quota, bypassing plan selection and payment entirely.
     */
    public function storeFree(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'upload_id' => ['required', 'integer', 'exists:uploads,id'],
        ]);

        $upload = Upload::findOrFail($validated['upload_id']);

        try {
            $order = $this->orderService->createFreeOrder($request->user(), $upload);
        } catch (InvalidArgumentException $exception) {
            return response()->json(['message' => $exception->getMessage()], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $order->load(['upload.metadata', 'plan', 'contributor', 'payment']);

        return response()->json([
            'order' => new OrderResource($order),
            'message' => 'Free download unlocked.',
        ], Response::HTTP_CREATED);
    }

    /**
     * GET /api/customer/plan-quota — how many images/videos the customer can
     * still download from their shared plan pool. Null = unlimited.
     */
    public function planQuota(Request $request): JsonResponse
    {
        $user = $request->user();

        // has_plan: did this customer EVER buy a plan? Distinguishes "plan
        // exhausted → Upgrade" from "never subscribed → Buy Plan": a zeroed
        // pool looks identical in the counters, but the first-time buyer
        // must be sent to the plans page, never shown a limit-reached modal.
        $hasPlan = $user->plan_images_remaining === null
            || $user->plan_videos_remaining === null
            || Payment::query()
                ->whereNotNull('pool_credited_at')
                ->whereHas('order', fn ($q) => $q->where('customer_id', $user->id))
                ->exists();

        return response()->json([
            'images_remaining' => $user->planImagesRemaining(),
            'videos_remaining' => $user->planVideosRemaining(),
            'has_plan' => $hasPlan,
        ]);
    }

    /**
     * POST /api/customer/orders/plan-download — claim a download against the
     * customer's existing plan pool (any image/video sitewide), bypassing
     * plan selection and payment entirely. Mirrors storeFree() above, but
     * for paid-plan capacity instead of the new-customer free quota.
     */
    public function storePlanDownload(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'upload_id' => ['required', 'integer', 'exists:uploads,id'],
        ]);

        $upload = Upload::findOrFail($validated['upload_id']);
        $user = $request->user();

        try {
            $order = $this->orderService->createPlanPoolOrder($user, $upload);
        } catch (PlanLimitReachedException $exception) {
            $upload->loadMissing('metadata');
            $user->notify(new PlanLimitReachedNotification($upload));

            return response()->json([
                'message' => $exception->getMessage(),
                'limit_reached' => true,
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        } catch (InvalidArgumentException $exception) {
            return response()->json(['message' => $exception->getMessage()], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $order->load(['upload.metadata', 'plan', 'contributor', 'payment']);

        return response()->json([
            'order' => new OrderResource($order),
            'message' => 'Download unlocked from your plan.',
        ], Response::HTTP_CREATED);
    }

    /** GET /api/customer/orders — the customer's order history. */
    /**
     * GET /api/customer/orders — paginated (12/page).
     * type=payments → only real charges (Order History: what was paid).
     * type=downloads → every unlocked content — free, pool, or purchased
     * (My Downloads: what can be re-downloaded). Omit type for everything.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $query = Order::query()
            ->with(['upload.metadata', 'plan', 'contributor', 'payment'])
            ->where('customer_id', $request->user()->id);

        if ($request->query('type') === 'payments') {
            $query->where('amount', '>', 0);
        } elseif ($request->query('type') === 'downloads') {
            $query->whereHas('payment', fn ($q) => $q->where('payment_status', Payment::STATUS_PAID));
        }

        $orders = $query->latest()->paginate(12);

        return OrderResource::collection($orders);
    }

    /** GET /api/customer/orders/{order} */
    public function show(Request $request, Order $order): JsonResponse
    {
        if ($order->customer_id !== $request->user()->id) {
            return response()->json(['message' => 'Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $order->load(['upload.metadata', 'plan', 'contributor', 'payment']);

        return response()->json(['order' => new OrderResource($order)]);
    }

    /**
     * POST /api/customer/orders/{order}/stripe/confirm
     *
     * Local-dev-friendly confirmation: the customer lands back on our
     * success_url with a Checkout Session id after paying on Stripe. Rather
     * than wait for a webhook (which needs a public HTTPS URL Stripe can
     * reach — not available on localhost), we retrieve the session directly
     * from Stripe's API using our own secret key and finalize the order
     * through the same atomic, replay-protected path a webhook would use.
     */
    public function confirmStripeSession(Request $request, Order $order): JsonResponse
    {
        if ($order->customer_id !== $request->user()->id) {
            return response()->json(['message' => 'Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'session_id' => ['required', 'string'],
        ]);

        $verification = $this->stripe->retrieveSession($validated['session_id']);
        $result = $this->webhookService->handleVerifiedResult($verification, ['session_id' => $validated['session_id']]);

        $order->load(['upload.metadata', 'plan', 'contributor', 'payment']);

        return response()->json([
            'message' => $result['message'],
            'order' => new OrderResource($order),
        ], $result['ok'] ? Response::HTTP_OK : Response::HTTP_UNPROCESSABLE_ENTITY);
    }

    /**
     * POST /api/customer/orders/{order}/download-link
     * Issues a short-lived SIGNED url — download gated strictly on paid status
     * and the plan's download limit. Links expire, so sharing them is useless.
     *
     * Accepts an optional `frame` — an aspect ratio (square/4:3/3:4/16:9/
     * 9:16/3:2/2:3/original — see DownloadFrameService::ratios()) for a PAID
     * download: a centered crop to that ratio, offered only once the
     * customer has actually paid, instead of always handing over the
     * original frame. Free-trial/plan-pool-pending downloads ignore it —
     * those are always watermarked at the original frame regardless, this
     * choice only applies to a genuinely paid, clean-master download.
     */
    public function downloadLink(Request $request, Order $order): JsonResponse
    {
        if ($order->customer_id !== $request->user()->id) {
            return response()->json(['message' => 'Order not found.'], Response::HTTP_NOT_FOUND);
        }
        if (! $order->isPaid()) {
            return response()->json(['message' => 'Download is available after payment is completed.'], Response::HTTP_FORBIDDEN);
        }
        $remaining = $order->downloadsRemaining();
        if ($remaining !== null && $remaining <= 0) {
            return response()->json(['message' => 'Download limit for this plan has been reached.'], Response::HTTP_FORBIDDEN);
        }

        // Re-downloads draw from the customer's sitewide plan pool too — once
        // every download included in the plan is spent (even on one image,
        // over and over), the only way forward is an upgrade.
        if ($order->download_count >= 1 && $order->isPaidDownload()) {
            $contentType = $order->upload?->content_type === 'video' ? 'video' : 'image';
            if (! $request->user()->hasPlanCapacityFor($contentType)) {
                return response()->json(['message' => "Your plan's download limit is used up — upgrade to keep downloading."], Response::HTTP_FORBIDDEN);
            }
        }

        $frame = $request->input('frame');
        $routeParams = ['order' => $order->id];
        if (DownloadFrameService::isValidFrame($frame)) {
            $routeParams['frame'] = $frame;
        }

        $url = URL::temporarySignedRoute(
            'orders.download',
            now()->addMinutes((int) config('marketplace.download_link_ttl', 5)),
            $routeParams
        );

        return response()->json([
            'download_url' => $url,
            'expires_in_minutes' => (int) config('marketplace.download_link_ttl', 5),
            'downloads_remaining' => $remaining,
        ]);
    }

    /** GET /api/orders/{order}/download — signed route (no session needed). */
    public function download(Request $request, Order $order): BinaryFileResponse|JsonResponse
    {
        // Signature middleware already validated expiry + integrity.
        if (! $order->isPaid()) {
            return response()->json(['message' => 'Payment required.'], Response::HTTP_FORBIDDEN);
        }
        $remaining = $order->downloadsRemaining();
        if ($remaining !== null && $remaining <= 0) {
            return response()->json(['message' => 'Download limit reached.'], Response::HTTP_FORBIDDEN);
        }

        // Each RE-download consumes one credit from the customer's plan pool
        // (the first download was already covered by the claim/purchase). A
        // customer re-downloading the same image over and over burns through
        // their plan exactly like downloading different images would.
        if ($order->download_count >= 1 && $order->isPaidDownload()) {
            $contentType = $order->upload?->content_type === 'video' ? 'video' : 'image';
            $consumed = DB::transaction(function () use ($order, $contentType) {
                $customer = User::where('id', $order->customer_id)->lockForUpdate()->first();

                return $customer !== null && $customer->consumePlanCredit($contentType);
            });
            if (! $consumed) {
                return response()->json(['message' => "Your plan's download limit is used up — upgrade to keep downloading."], Response::HTTP_FORBIDDEN);
            }
        }

        if (! is_file(public_path($order->upload->file_path))) {
            return response()->json(['message' => 'File is no longer available.'], Response::HTTP_NOT_FOUND);
        }

        // Only the free-trial quota carries the watermark. Direct purchases
        // AND plan-pool unlocks both paid for the clean, watermark-free
        // master — that's the whole point of buying a plan. A paid download
        // may additionally ask for a specific aspect-ratio "frame" — a
        // centered crop to that ratio; Original (or no frame at all)
        // serves the master file untouched.
        if ($order->isPaidDownload()) {
            $framedRelativePath = $order->upload
                ? $this->downloadFrameService->getFramedPath($order->upload, $request->query('frame'))
                : null;
            $path = $framedRelativePath
                ? public_path($framedRelativePath)
                : public_path($order->upload->file_path);
        } else {
            // First-time watermark encode of a large video can take a while —
            // don't let PHP's default execution limit kill the request mid-encode.
            set_time_limit(310);

            // If watermarking fails for any reason, fall back to the
            // original rather than blocking the download entirely.
            $watermarkedRelativePath = $this->watermarkService->getWatermarkedPath($order->upload);
            $path = $watermarkedRelativePath
                ? public_path($watermarkedRelativePath)
                : public_path($order->upload->file_path);
        }

        $order->increment('download_count');
        $this->creditContributorEarning($order);

        return response()->download($path, $order->upload->original_name);
    }

    /**
     * Contributor payout is tied to the actual download action, not the
     * purchase — per plan, a customer may redownload up to the plan's
     * limit, and the contributor earns their cut each time. Every PAID
     * download counts: direct purchases and plan-pool unlocks both credit
     * the contributor; only free-trial downloads earn nothing.
     *
     * Flat rate per paid download, admin-tunable via Setting (no more
     * per-item pricing — content no longer carries its own price field).
     */
    private function creditContributorEarning(Order $order): void
    {
        if (! $order->isPaidDownload() || ! $order->contributor_id) {
            return;
        }

        $order->loadMissing('customer');

        $earningAmount = round((float) Setting::get('contributor_earning_per_download', 10), 2);

        $earning = Earning::create([
            'contributor_id' => $order->contributor_id,
            'order_id' => $order->id,
            'upload_id' => $order->upload_id,
            'customer_id' => $order->customer_id,
            'amount' => $earningAmount,
            'currency' => $order->currency,
        ]);

        $order->contributor?->notify(new ContentDownloadedNotification($order, $earning->amount));
    }
}
