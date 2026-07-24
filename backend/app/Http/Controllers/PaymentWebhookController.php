<?php

namespace App\Http\Controllers;

use App\Services\Payments\StripePaymentService;
use App\Services\Payments\WebhookService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class PaymentWebhookController extends Controller
{
    public function __construct(private readonly WebhookService $webhookService)
    {
    }

    /** POST /api/payment/easypaisa/callback */
    public function easypaisa(Request $request): JsonResponse
    {
        $result = $this->webhookService->handleEasyPaisaCallback($request->all());

        return response()->json(
            ['message' => $result['message']],
            $result['ok'] ? Response::HTTP_OK : Response::HTTP_BAD_REQUEST
        );
    }

    /**
     * POST /api/payment/stripe/webhook — the production path, only usable
     * once a public HTTPS URL is registered in the Stripe dashboard. Signature
     * verification needs the RAW request body, which is why it happens here
     * (not inside StripePaymentService::verifyCallback, which only sees the
     * already-decoded array).
     */
    public function stripe(Request $request, StripePaymentService $stripe): JsonResponse
    {
        $signed = $stripe->verifySignedWebhook($request->getContent(), $request->header('Stripe-Signature'));

        if (! $signed['valid']) {
            return response()->json(['message' => $signed['reason']], Response::HTTP_BAD_REQUEST);
        }

        $verification = $stripe->verifyCallback($signed['event']);
        $result = $this->webhookService->handleVerifiedResult($verification, $signed['event']);

        return response()->json(
            ['message' => $result['message']],
            $result['ok'] ? Response::HTTP_OK : Response::HTTP_BAD_REQUEST
        );
    }
}
