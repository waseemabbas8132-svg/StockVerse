<?php

namespace App\Http\Controllers;

use App\Http\Resources\OrderResource;
use App\Models\Order;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class AdminOrderController extends Controller
{
    /** GET /api/admin/orders — filterable, searchable, paginated. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $query = Order::query()->with(['upload.metadata', 'plan', 'customer', 'contributor', 'payment']);

        // type=payments → the money ledger (only orders that charged something);
        // type=downloads → every content unlock (paid, free-trial, or plan-pool).
        if ($request->query('type') === 'payments') {
            $query->where('amount', '>', 0);
        } elseif ($request->query('type') === 'downloads') {
            $query->whereHas('payment', fn ($q) => $q->where('payment_status', 'paid'));
        }

        if ($search = trim((string) $request->query('q', ''))) {
            $query->where(function ($outer) use ($search) {
                $outer->where('merchant_reference', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%"))
                    ->orWhereHas('contributor', fn ($q) => $q->where('name', 'like', "%{$search}%"))
                    ->orWhereHas('upload', fn ($q) => $q->where('original_name', 'like', "%{$search}%"))
                    ->orWhereHas('payment', fn ($q) => $q->where('transaction_id', 'like', "%{$search}%"));
            });
        }

        if ($paymentStatus = $request->query('payment_status')) {
            $query->whereHas('payment', fn ($q) => $q->where('payment_status', $paymentStatus));
        }

        if ($orderStatus = $request->query('order_status')) {
            $query->where('order_status', $orderStatus);
        }

        return OrderResource::collection($query->latest()->paginate(20));
    }
}
