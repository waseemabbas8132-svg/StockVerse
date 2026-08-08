<?php

namespace App\Http\Controllers;

use App\Models\Category;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

/**
 * Admin CRUD for the content category taxonomy — independently managed per
 * content type (image/video/illustration/vector; only Photo used to be
 * admin-managed, the other three were hardcoded flat lists). Contributor
 * metadata forms read the same rows through the public endpoint (see
 * routes: GET /public/categories), so an admin edit here shows up in the
 * submit form's dropdowns on next load.
 *
 * Renaming/deleting a category deliberately does NOT rewrite the plain
 * category strings already saved on existing upload_metadata rows — that
 * content keeps its original label (same behavior as every stock
 * marketplace: a taxonomy change applies going forward).
 */
class AdminCategoryController extends Controller
{
    private const CONTENT_TYPES = ['image', 'video', 'illustration', 'vector'];

    public function index(Request $request): JsonResponse
    {
        $query = Category::query();

        if ($request->filled('content_type')) {
            $request->validate(['content_type' => [Rule::in(self::CONTENT_TYPES)]]);
            $query->where('content_type', $request->query('content_type'));
        }

        return response()->json([
            'items' => $query->orderBy('content_type')->orderBy('name')->get(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $this->validated($request);

        $category = Category::create($validated);

        return response()->json([
            'message' => "Category \"{$category->name}\" created.",
            'category' => $category,
        ], Response::HTTP_CREATED);
    }

    public function update(Request $request, Category $category): JsonResponse
    {
        $validated = $this->validated($request, $category);

        $category->update($validated);

        return response()->json([
            'message' => "Category \"{$category->name}\" updated.",
            'category' => $category->fresh(),
        ]);
    }

    public function destroy(Category $category): JsonResponse
    {
        $name = $category->name;
        $category->delete();

        return response()->json([
            'message' => "Category \"{$name}\" deleted. Existing content tagged with it keeps its label.",
        ]);
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, ?Category $editing = null): array
    {
        // content_type can't change on an existing row (its subcategory
        // shape/meaning is type-specific) — only settable at creation.
        $contentType = $editing?->content_type ?? $request->input('content_type', 'image');

        $validated = $request->validate([
            'content_type' => ['sometimes', Rule::in(self::CONTENT_TYPES)],
            'name' => [
                'required', 'string', 'max:100',
                Rule::unique('categories', 'name')
                    ->where('content_type', $contentType)
                    ->ignore($editing?->id),
            ],
            'sub_categories' => ['nullable', 'array', 'max:100'],
            'sub_categories.*' => ['string', 'max:100'],
            'color' => ['nullable', 'string', 'max:16'],
            'blurb' => ['nullable', 'string', 'max:500'],
        ]);

        $validated['content_type'] = $contentType;

        // Trim + dedupe subcategories, drop empties.
        $validated['sub_categories'] = collect($validated['sub_categories'] ?? [])
            ->map(fn ($sub) => trim($sub))
            ->filter()
            ->unique()
            ->values()
            ->all();

        return $validated;
    }
}
