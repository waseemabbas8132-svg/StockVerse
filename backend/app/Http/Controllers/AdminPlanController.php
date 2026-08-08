<?php

namespace App\Http\Controllers;

use App\Models\Plan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Admin management of subscription/download plans (e.g. Basic, Professional,
 * Extended) shown to customers on the checkout plan-selection screen.
 */
class AdminPlanController extends Controller
{
    public function index(): JsonResponse
    {
        $plans = Plan::query()->withCount('orders')->orderBy('price')->get();

        return response()->json([
            'items' => $plans->map(fn (Plan $plan) => $this->summary($plan)),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $this->validated($request);
        $validated['slug'] = $this->uniqueSlug($validated['name']);
        $validated['active'] = $validated['active'] ?? true;

        $plan = Plan::create($validated);

        return response()->json([
            'message' => "Plan \"{$plan->name}\" created.",
            'plan' => $this->summary($plan),
        ], 201);
    }

    public function update(Request $request, Plan $plan): JsonResponse
    {
        $validated = $this->validated($request);

        if ($validated['name'] !== $plan->name) {
            $validated['slug'] = $this->uniqueSlug($validated['name'], $plan->id);
        }

        $plan->update($validated);

        return response()->json([
            'message' => "Plan \"{$plan->name}\" updated.",
            'plan' => $this->summary($plan->fresh()),
        ]);
    }

    public function toggle(Plan $plan): JsonResponse
    {
        $plan->update(['active' => ! $plan->active]);

        return response()->json([
            'message' => $plan->active ? "\"{$plan->name}\" is now enabled." : "\"{$plan->name}\" is now disabled.",
            'plan' => $this->summary($plan->fresh()),
        ]);
    }

    public function destroy(Plan $plan): JsonResponse
    {
        if ($plan->orders()->exists()) {
            return response()->json([
                'message' => "\"{$plan->name}\" has existing orders and can't be deleted — disable it instead.",
            ], 422);
        }

        $plan->delete();

        return response()->json(['message' => "Plan \"{$plan->name}\" deleted."]);
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'price' => ['required', 'numeric', 'min:0'],
            'download_limit' => ['nullable', 'integer', 'min:1'],
            'image_limit' => ['nullable', 'integer', 'min:0'],
            'video_limit' => ['nullable', 'integer', 'min:0'],
            'license' => ['required', 'string', 'max:100'],
            'plan_type' => ['sometimes', Rule::in(['subscription', 'on_demand'])],
            // Plans sharing the same tier_group render as one card with a
            // tier-selector on the public pricing page instead of separate
            // cards — see PricingPage.jsx.
            'tier_group' => ['nullable', 'string', 'max:100'],
            'tier_label' => ['nullable', 'string', 'max:50'],
            'features' => ['nullable', 'array'],
            'features.*' => ['string', 'max:200'],
            'active' => ['sometimes', 'boolean'],
            'is_featured' => ['sometimes', 'boolean'],
        ]);
    }

    private function uniqueSlug(string $name, ?int $ignoreId = null): string
    {
        $base = Str::slug($name);
        $slug = $base;
        $suffix = 1;

        while (Plan::query()->where('slug', $slug)->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))->exists()) {
            $slug = "{$base}-" . ++$suffix;
        }

        return $slug;
    }

    private function summary(Plan $plan): array
    {
        return [
            'id' => $plan->id,
            'name' => $plan->name,
            'slug' => $plan->slug,
            'price' => $plan->price,
            'download_limit' => $plan->download_limit,
            'image_limit' => $plan->image_limit,
            'video_limit' => $plan->video_limit,
            'license' => $plan->license,
            'plan_type' => $plan->plan_type,
            'tier_group' => $plan->tier_group,
            'tier_label' => $plan->tier_label,
            'features' => $plan->features ?? [],
            'active' => $plan->active,
            'is_featured' => $plan->is_featured,
            'orders_count' => $plan->orders_count ?? $plan->orders()->count(),
            'created_at' => $plan->created_at?->toIso8601String(),
        ];
    }
}
