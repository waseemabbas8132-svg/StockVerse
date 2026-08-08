<?php

use App\Http\Controllers\AuthController;
use Illuminate\Support\Facades\Route;

Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login']);
Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
Route::post('/resend-otp', [AuthController::class, 'resendOtp']);
Route::post('/verify-otp', [AuthController::class, 'verifyOtp']);
Route::post('/reset-password', [AuthController::class, 'resetPassword']);
Route::post('/logout', [AuthController::class, 'logout']);
Route::get('/email/verify/{id}/{hash}', [AuthController::class, 'verify'])->name('verification.verify');
Route::middleware('auth:sanctum')->post('/email/verification-notification', [AuthController::class, 'resendVerificationNotification']);
Route::middleware('auth:sanctum')->get('/user', [AuthController::class, 'user']);

// Gateway server-to-server callback: public (no session/auth), verified by hash.
Route::post('/payment/easypaisa/callback', [\App\Http\Controllers\PaymentWebhookController::class, 'easypaisa']);
// Stripe: public (no session/auth), verified by Stripe-Signature header.
Route::post('/payment/stripe/webhook', [\App\Http\Controllers\PaymentWebhookController::class, 'stripe']);

// Public marketplace preview — powers the guest landing page, no auth.
Route::get('/public/marketplace-preview', [\App\Http\Controllers\PublicMarketplaceController::class, 'preview']);
Route::get('/public/search', [\App\Http\Controllers\PublicMarketplaceController::class, 'search']);
Route::get('/public/photos/{upload}', [\App\Http\Controllers\PublicMarketplaceController::class, 'show']);
Route::get('/public/plans', [\App\Http\Controllers\PublicMarketplaceController::class, 'plans']);
// The live (admin-managed) category taxonomy — contributor metadata forms
// load their Category/Category 2 dropdowns from here. Returns every content
// type in one call (image/video/illustration/vector); the frontend groups
// by content_type client-side rather than needing 4 round trips.
Route::get('/public/categories', fn () => response()->json([
    'items' => \App\Models\Category::orderBy('content_type')->orderBy('name')
        ->get(['id', 'name', 'content_type', 'sub_categories', 'color', 'blurb']),
]));
Route::get('/public/category-counts', [\App\Http\Controllers\PublicMarketplaceController::class, 'categoryCounts']);
// Contributor dashboard hero section (admin-managed) — no role gate needed,
// same non-sensitive announcement content for every viewer.
Route::get('/public/dashboard-posts', [\App\Http\Controllers\PublicMarketplaceController::class, 'dashboardPosts']);
Route::get('/public/contributors/{user}', [\App\Http\Controllers\PublicMarketplaceController::class, 'contributor']);
Route::get('/public/contributors/{user}/uploads', [\App\Http\Controllers\PublicMarketplaceController::class, 'contributorUploads']);
// throttle:30,1 — this can trigger a real FFmpeg watermark encode on a cache
// miss (up to 300s for a large video); it's public/unauthenticated, so it
// needs its own abuse guard independent of the other public routes above.
Route::get('/public/photos/{upload}/try', [\App\Http\Controllers\PublicMarketplaceController::class, 'tryDownload'])
    ->middleware('throttle:30,1');

// Signed temporary download link (integrity + expiry enforced by signature).
Route::get('/orders/{order}/download', [\App\Http\Controllers\OrderController::class, 'download'])
    ->name('orders.download')
    ->middleware('signed');

Route::middleware(['auth:sanctum', 'verified'])->group(function () {
    Route::get('/notifications', [\App\Http\Controllers\NotificationController::class, 'index']);
    Route::post('/notifications/{id}/read', [\App\Http\Controllers\NotificationController::class, 'markRead']);
    Route::post('/notifications/read-all', [\App\Http\Controllers\NotificationController::class, 'markAllRead']);

    Route::get('/profile/settings', [\App\Http\Controllers\ProfileController::class, 'show']);
    Route::put('/profile/settings', [\App\Http\Controllers\ProfileController::class, 'update']);
    Route::post('/profile/onboarding', [\App\Http\Controllers\ProfileController::class, 'completeOnboarding']);
    Route::put('/profile/public-profile', [\App\Http\Controllers\ProfileController::class, 'updatePublicProfile']);
    Route::put('/profile/tax-profile', [\App\Http\Controllers\ProfileController::class, 'updateTaxProfile']);
    Route::post('/profile/avatar', [\App\Http\Controllers\ProfileController::class, 'uploadAvatar']);
    Route::put('/profile/email', [\App\Http\Controllers\ProfileController::class, 'updateEmail']);
    Route::post('/profile/password/send-otp', [\App\Http\Controllers\ProfileController::class, 'sendPasswordOtp']);
    Route::post('/profile/password/verify-otp', [\App\Http\Controllers\ProfileController::class, 'verifyPasswordOtp']);
    Route::put('/profile/password', [\App\Http\Controllers\ProfileController::class, 'updatePassword']);
    Route::delete('/profile', [\App\Http\Controllers\ProfileController::class, 'destroy']);

    Route::get('/customer/dashboard', [AuthController::class, 'customerDashboard'])->middleware('role:customer');
    Route::get('/customer/images', [\App\Http\Controllers\CustomerImageController::class, 'index'])->middleware('role:customer');
    Route::get('/customer/images/{upload}', [\App\Http\Controllers\CustomerImageController::class, 'show'])->middleware('role:customer');
    Route::get('/customer/contributors/{user}', [\App\Http\Controllers\CustomerContributorController::class, 'show'])->middleware('role:customer');
    Route::get('/customer/contributors/{user}/uploads', [\App\Http\Controllers\CustomerContributorController::class, 'uploads'])->middleware('role:customer');
    Route::get('/plans', [\App\Http\Controllers\OrderController::class, 'plans'])->middleware('role:customer');
    Route::get('/customer/free-quota', [\App\Http\Controllers\OrderController::class, 'freeQuota'])->middleware('role:customer');
    Route::post('/customer/orders/free', [\App\Http\Controllers\OrderController::class, 'storeFree'])->middleware(['role:customer', 'not_restricted']);
    Route::get('/customer/plan-quota', [\App\Http\Controllers\OrderController::class, 'planQuota'])->middleware('role:customer');
    Route::post('/customer/orders/plan-download', [\App\Http\Controllers\OrderController::class, 'storePlanDownload'])->middleware(['role:customer', 'not_restricted']);
    Route::post('/customer/orders', [\App\Http\Controllers\OrderController::class, 'store'])->middleware(['role:customer', 'not_restricted']);
    Route::get('/customer/orders', [\App\Http\Controllers\OrderController::class, 'index'])->middleware('role:customer');
    Route::get('/customer/images/{upload}/order', [\App\Http\Controllers\OrderController::class, 'myOrderFor'])->middleware('role:customer');
    Route::get('/customer/orders/{order}', [\App\Http\Controllers\OrderController::class, 'show'])->middleware('role:customer');
    Route::post('/customer/orders/{order}/download-link', [\App\Http\Controllers\OrderController::class, 'downloadLink'])->middleware('role:customer');
    Route::post('/customer/orders/{order}/stripe/confirm', [\App\Http\Controllers\OrderController::class, 'confirmStripeSession'])->middleware('role:customer');
    Route::get('/contributor/dashboard', [AuthController::class, 'contributorDashboard'])->middleware('role:contributor');
    Route::get('/contributor/earnings', [\App\Http\Controllers\ContributorEarningController::class, 'index'])->middleware('role:contributor');
    Route::get('/contributor/earnings/day', [\App\Http\Controllers\ContributorEarningController::class, 'day'])->middleware('role:contributor');
    Route::get('/contributor/level', [\App\Http\Controllers\ContributorLevelController::class, 'index'])->middleware('role:contributor');
    Route::post('/contributor/level/welcome-seen', [\App\Http\Controllers\ContributorLevelController::class, 'markWelcomeSeen'])->middleware('role:contributor');
    // throttle:20,1 — max 20 upload requests per minute per user (abuse guard).
    Route::post('/contributor/upload', [AuthController::class, 'uploadAsset'])->middleware(['role:contributor', 'not_restricted', 'upload_quota', 'throttle:20,1']);
    Route::get('/contributor/videos', [\App\Http\Controllers\ContributorVideoController::class, 'index'])->middleware('role:contributor');
    Route::get('/contributor/videos/{upload}', [\App\Http\Controllers\ContributorVideoController::class, 'show'])->middleware('role:contributor');
    Route::get('/contributor/videos/{upload}/progress', [\App\Http\Controllers\ContributorVideoController::class, 'progress'])->middleware('role:contributor');
    Route::post('/contributor/videos/{upload}/retry-review', [\App\Http\Controllers\ContributorVideoController::class, 'retryReview'])->middleware('role:contributor');
    Route::get('/contributor/uploads', [AuthController::class, 'listUploads'])->middleware('role:contributor');
    Route::get('/contributor/uploads/{upload}', [AuthController::class, 'showUpload'])->middleware('role:contributor');
    Route::patch('/contributor/uploads/{upload}', [AuthController::class, 'updateUpload'])->middleware('role:contributor');
    Route::post('/contributor/uploads/{upload}/suggest', [AuthController::class, 'suggestMetadata'])->middleware('role:contributor');
    Route::post('/contributor/uploads/{upload}/replace', [AuthController::class, 'replaceUpload'])->middleware(['role:contributor', 'not_restricted']);
    Route::delete('/contributor/uploads/bulk-delete', [AuthController::class, 'bulkDeleteUploads'])->middleware('role:contributor');
    Route::delete('/contributor/uploads/{upload}', [AuthController::class, 'deleteUpload'])->middleware('role:contributor');
    Route::get('/contributor/images', [AuthController::class, 'listImages'])->middleware('role:contributor');
    Route::get('/contributor/images/{upload}', [AuthController::class, 'showImage'])->middleware('role:contributor');
    Route::post('/contributor/content/{upload}/submit', [AuthController::class, 'submitContent'])->middleware(['role:contributor', 'not_restricted']);
    Route::get('/contributor/catalog', [\App\Http\Controllers\CatalogManagerController::class, 'index'])->middleware('role:contributor');
    Route::post('/contributor/catalog/bulk-update', [\App\Http\Controllers\CatalogManagerController::class, 'bulkUpdate'])->middleware(['role:contributor', 'not_restricted']);

    Route::get('/contributor/releases', [\App\Http\Controllers\ReleaseController::class, 'index'])->middleware('role:contributor');
    Route::get('/contributor/releases/{release}', [\App\Http\Controllers\ReleaseController::class, 'show'])->middleware('role:contributor');
    Route::post('/contributor/releases', [\App\Http\Controllers\ReleaseController::class, 'store'])->middleware(['role:contributor', 'not_restricted']);
    Route::patch('/contributor/releases/{release}', [\App\Http\Controllers\ReleaseController::class, 'update'])->middleware('role:contributor');
    Route::delete('/contributor/releases/{release}', [\App\Http\Controllers\ReleaseController::class, 'destroy'])->middleware('role:contributor');
    Route::post('/contributor/releases/{release}/attach', [\App\Http\Controllers\ReleaseController::class, 'attachUploads'])->middleware('role:contributor');
    Route::delete('/contributor/releases/{release}/uploads/{upload}', [\App\Http\Controllers\ReleaseController::class, 'detachUpload'])->middleware('role:contributor');

    Route::get('/contributor/collections', [\App\Http\Controllers\CollectionController::class, 'index'])->middleware('role:contributor');
    Route::get('/contributor/collections/{collection}', [\App\Http\Controllers\CollectionController::class, 'show'])->middleware('role:contributor');
    Route::post('/contributor/collections', [\App\Http\Controllers\CollectionController::class, 'store'])->middleware(['role:contributor', 'not_restricted']);
    Route::patch('/contributor/collections/{collection}', [\App\Http\Controllers\CollectionController::class, 'update'])->middleware('role:contributor');
    Route::delete('/contributor/collections/{collection}', [\App\Http\Controllers\CollectionController::class, 'destroy'])->middleware('role:contributor');
    Route::post('/contributor/collections/{collection}/uploads', [\App\Http\Controllers\CollectionController::class, 'addUploads'])->middleware('role:contributor');
    Route::delete('/contributor/collections/{collection}/uploads/{upload}', [\App\Http\Controllers\CollectionController::class, 'removeUpload'])->middleware('role:contributor');
});

Route::middleware('admin.auth')->group(function () {
    Route::get('/admin/dashboard', [AuthController::class, 'adminDashboard']);
    Route::get('/admin/orders', [\App\Http\Controllers\AdminOrderController::class, 'index']);
    Route::get('/admin/content', [\App\Http\Controllers\AdminContentController::class, 'index']);
    Route::get('/admin/content/{upload}', [\App\Http\Controllers\AdminContentController::class, 'show']);
    Route::post('/admin/content/{upload}/approve', [\App\Http\Controllers\AdminContentController::class, 'approve']);
    Route::post('/admin/content/{upload}/reject', [\App\Http\Controllers\AdminContentController::class, 'reject']);
    Route::post('/admin/content/{upload}/remove', [\App\Http\Controllers\AdminContentController::class, 'remove']);
    Route::post('/admin/content/{upload}/retry-review', [\App\Http\Controllers\AdminContentController::class, 'retryReview']);
    Route::get('/admin/users/search', [\App\Http\Controllers\AdminNotificationController::class, 'searchUsers']);
    Route::post('/admin/notifications/send', [\App\Http\Controllers\AdminNotificationController::class, 'send']);
    Route::get('/admin/notifications/sent', [\App\Http\Controllers\AdminNotificationController::class, 'sent']);
    Route::get('/admin/all-users', [\App\Http\Controllers\AdminUserController::class, 'index']);
    Route::get('/admin/all-users/{user}', [\App\Http\Controllers\AdminUserController::class, 'show']);
    Route::post('/admin/all-users/{user}/restrict', [\App\Http\Controllers\AdminUserController::class, 'restrict']);
    Route::post('/admin/all-users/{user}/ban', [\App\Http\Controllers\AdminUserController::class, 'ban']);
    Route::post('/admin/all-users/{user}/reactivate', [\App\Http\Controllers\AdminUserController::class, 'reactivate']);
    Route::post('/admin/all-users/{user}/recover', [\App\Http\Controllers\AdminUserController::class, 'recover']);
    Route::put('/admin/all-users/{user}/upload-limits', [\App\Http\Controllers\AdminUserController::class, 'updateUploadLimits']);
    Route::post('/admin/all-users/{user}/payouts', [\App\Http\Controllers\AdminUserController::class, 'recordPayout']);
    Route::get('/admin/alerts', [\App\Http\Controllers\AdminAlertController::class, 'index']);
    Route::post('/admin/alerts/{id}/read', [\App\Http\Controllers\AdminAlertController::class, 'markRead']);
    Route::post('/admin/alerts/read-all', [\App\Http\Controllers\AdminAlertController::class, 'markAllRead']);
    Route::get('/admin/plans', [\App\Http\Controllers\AdminPlanController::class, 'index']);
    Route::post('/admin/plans', [\App\Http\Controllers\AdminPlanController::class, 'store']);
    Route::put('/admin/plans/{plan}', [\App\Http\Controllers\AdminPlanController::class, 'update']);
    Route::post('/admin/plans/{plan}/toggle', [\App\Http\Controllers\AdminPlanController::class, 'toggle']);
    Route::delete('/admin/plans/{plan}', [\App\Http\Controllers\AdminPlanController::class, 'destroy']);
    Route::get('/admin/settings', [\App\Http\Controllers\AdminSettingController::class, 'index']);
    Route::put('/admin/settings', [\App\Http\Controllers\AdminSettingController::class, 'update']);
    Route::get('/admin/contributor-levels', [\App\Http\Controllers\AdminContributorLevelController::class, 'index']);
    Route::post('/admin/contributor-levels', [\App\Http\Controllers\AdminContributorLevelController::class, 'store']);
    Route::put('/admin/contributor-levels/{contributorLevel}', [\App\Http\Controllers\AdminContributorLevelController::class, 'update']);
    Route::delete('/admin/contributor-levels/{contributorLevel}', [\App\Http\Controllers\AdminContributorLevelController::class, 'destroy']);
    Route::get('/admin/categories', [\App\Http\Controllers\AdminCategoryController::class, 'index']);
    Route::post('/admin/categories', [\App\Http\Controllers\AdminCategoryController::class, 'store']);
    Route::put('/admin/categories/{category}', [\App\Http\Controllers\AdminCategoryController::class, 'update']);
    Route::delete('/admin/categories/{category}', [\App\Http\Controllers\AdminCategoryController::class, 'destroy']);
    Route::get('/admin/dashboard-posts', [\App\Http\Controllers\AdminDashboardPostController::class, 'index']);
    Route::post('/admin/dashboard-posts', [\App\Http\Controllers\AdminDashboardPostController::class, 'store']);
    // POST (not PUT) — the image field is optional multipart form data on
    // edit, same reasoning as /contributor/uploads/{upload}/replace above.
    Route::post('/admin/dashboard-posts/{dashboardPost}', [\App\Http\Controllers\AdminDashboardPostController::class, 'update']);
    Route::delete('/admin/dashboard-posts/{dashboardPost}', [\App\Http\Controllers\AdminDashboardPostController::class, 'destroy']);
});
