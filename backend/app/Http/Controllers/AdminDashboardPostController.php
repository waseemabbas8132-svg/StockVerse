<?php

namespace App\Http\Controllers;

use App\Models\DashboardPost;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Admin CRUD for the contributor dashboard's hero section. The same rows
 * drive two visual spots on the contributor dashboard (see GET
 * /public/dashboard-posts): the large rotating carousel banner and the
 * stacked, independently-scrolling list of posts beside it — one admin
 * post, two renderings, no separate "carousel slide" vs "tip card" entities.
 */
class AdminDashboardPostController extends Controller
{
    private const UPLOAD_DIR = 'uploads/dashboard-posts';

    public function index(): JsonResponse
    {
        return response()->json([
            'items' => DashboardPost::orderBy('id')->get()->map(fn ($post) => $this->present($post)),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $this->validated($request, imageRequired: true);
        $validated['image_path'] = $this->storeImage($request);

        $post = DashboardPost::create($validated);

        return response()->json([
            'message' => "Post \"{$post->title}\" created.",
            'post' => $this->present($post),
        ], Response::HTTP_CREATED);
    }

    public function update(Request $request, DashboardPost $dashboardPost): JsonResponse
    {
        $validated = $this->validated($request, imageRequired: false);

        if ($request->hasFile('image')) {
            $oldPath = $dashboardPost->image_path;
            $validated['image_path'] = $this->storeImage($request);
            if ($oldPath && file_exists(public_path($oldPath))) {
                @unlink(public_path($oldPath));
            }
        }

        $dashboardPost->update($validated);

        return response()->json([
            'message' => "Post \"{$dashboardPost->title}\" updated.",
            'post' => $this->present($dashboardPost->fresh()),
        ]);
    }

    public function destroy(DashboardPost $dashboardPost): JsonResponse
    {
        $title = $dashboardPost->title;
        if ($dashboardPost->image_path && file_exists(public_path($dashboardPost->image_path))) {
            @unlink(public_path($dashboardPost->image_path));
        }
        $dashboardPost->delete();

        return response()->json([
            'message' => "Post \"{$title}\" deleted.",
        ]);
    }

    private function validated(Request $request, bool $imageRequired): array
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:150'],
            'description' => ['required', 'string', 'max:500'],
            'cta_label' => ['nullable', 'string', 'max:50'],
            'cta_url' => ['nullable', 'string', 'max:2048'],
            'is_video_style' => ['sometimes'],
            'image' => [$imageRequired ? 'required' : 'nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $validated['cta_label'] = $validated['cta_label'] ?: 'Read more';
        $validated['is_video_style'] = filter_var($request->input('is_video_style', false), FILTER_VALIDATE_BOOLEAN);
        unset($validated['image']);

        return $validated;
    }

    private function storeImage(Request $request): string
    {
        if (! is_dir(public_path(self::UPLOAD_DIR))) {
            mkdir(public_path(self::UPLOAD_DIR), 0755, true);
        }

        $file = $request->file('image');
        $filename = time() . '_' . \Illuminate\Support\Str::random(6) . '.' . $file->getClientOriginalExtension();
        $file->move(public_path(self::UPLOAD_DIR), $filename);

        return self::UPLOAD_DIR . '/' . $filename;
    }

    private function present(DashboardPost $post): array
    {
        return [
            'id' => $post->id,
            'title' => $post->title,
            'description' => $post->description,
            'image_url' => asset($post->image_path),
            'cta_label' => $post->cta_label,
            'cta_url' => $post->cta_url,
            'is_video_style' => $post->is_video_style,
        ];
    }
}
