<?php

namespace App\Http\Controllers;

use App\Mail\PasswordOtpMail;
use App\Models\PasswordResetToken;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Self-service account settings (Shutterstock-contributor-style): profile +
 * address + payout + licensing preferences, plus the sensitive flows (email
 * change, password change, account deletion) that need their own guardrails
 * rather than living in the general-fields update.
 */
class ProfileController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return response()->json(['user' => $this->summary($request->user())]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'display_name' => ['nullable', 'string', 'max:100'],
            'level_of_expertise' => ['nullable', 'string', 'max:50'],

            'mailing_address' => ['nullable', 'string', 'max:255'],
            'mailing_address_line2' => ['nullable', 'string', 'max:255'],
            'mailing_city' => ['nullable', 'string', 'max:100'],
            'mailing_postal_code' => ['nullable', 'string', 'max:20'],
            'mailing_country' => ['nullable', 'string', 'max:100'],
            'mailing_province' => ['nullable', 'string', 'max:100'],

            'residential_same_as_mailing' => ['required', 'boolean'],
            'residential_address' => ['nullable', 'string', 'max:255'],
            'residential_address_line2' => ['nullable', 'string', 'max:255'],
            'residential_city' => ['nullable', 'string', 'max:100'],
            'residential_postal_code' => ['nullable', 'string', 'max:20'],
            'residential_country' => ['nullable', 'string', 'max:100'],
            'residential_province' => ['nullable', 'string', 'max:100'],
            'phone' => ['nullable', 'string', 'max:30'],

            'payee_name' => ['nullable', 'string', 'max:100'],
            'payout_method' => ['nullable', 'string', 'max:50'],
            'payout_email' => ['nullable', 'email', 'max:255'],
            'minimum_payout' => ['nullable', 'numeric', 'min:1'],
            'payout_currency' => ['nullable', 'string', 'max:8'],

            'license_image' => ['sometimes', 'boolean'],
            'license_video' => ['sometimes', 'boolean'],
            'license_image_data' => ['sometimes', 'boolean'],
            'license_video_data' => ['sometimes', 'boolean'],
        ]);

        // Residential fields only matter when the addresses differ — clear
        // them rather than storing stale data that no longer applies.
        if ($validated['residential_same_as_mailing']) {
            $validated['residential_address'] = null;
            $validated['residential_address_line2'] = null;
            $validated['residential_city'] = null;
            $validated['residential_postal_code'] = null;
            $validated['residential_country'] = null;
            $validated['residential_province'] = null;
        }

        $user->update($validated);

        return response()->json([
            'message' => 'Account settings updated.',
            'user' => $this->summary($user->fresh()),
        ]);
    }

    /** The public-facing contributor profile page — separate Save action from the private account settings above. */
    public function updatePublicProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'display_name' => ['nullable', 'string', 'max:100'],
            'portfolio_slug' => [
                'nullable', 'string', 'max:100', 'alpha_dash',
                Rule::unique('users', 'portfolio_slug')->ignore($user->id),
            ],
            'website' => ['nullable', 'string', 'max:255'],
            'tagline' => ['nullable', 'string', 'max:150'],
            'public_location' => ['nullable', 'string', 'max:100'],
            'contributor_type' => ['nullable', 'string', 'max:100'],
            'styles' => ['nullable', 'string', 'max:500'],
            'subjects' => ['nullable', 'string', 'max:500'],
            'equipment' => ['nullable', 'string', 'max:255'],
            'biography' => ['nullable', 'string', 'max:2000'],
            'social_facebook' => ['nullable', 'string', 'max:255'],
            'social_instagram' => ['nullable', 'string', 'max:255'],
            'social_linkedin' => ['nullable', 'string', 'max:255'],
            'social_twitter' => ['nullable', 'string', 'max:255'],
        ]);

        $user->update($validated);

        return response()->json([
            'message' => 'Public profile updated.',
            'user' => $this->summary($user->fresh()),
        ]);
    }

    /** Tax center's two editable questions — the address block on that page just mirrors the account settings address (read-only there). */
    public function updateTaxProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'tax_us_person' => ['nullable', 'boolean'],
            'tax_entity_type' => ['nullable', 'string', 'in:individual,business'],
        ]);

        $user->update($validated);

        return response()->json([
            'message' => 'Tax profile updated.',
            'user' => $this->summary($user->fresh()),
        ]);
    }

    public function uploadAvatar(Request $request): JsonResponse
    {
        $user = $request->user();

        $request->validate([
            'avatar' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $directory = 'uploads/avatars';
        if (! is_dir(public_path($directory))) {
            mkdir(public_path($directory), 0755, true);
        }

        $file = $request->file('avatar');
        $relativePath = "{$directory}/{$user->id}." . $file->getClientOriginalExtension();
        $file->move(public_path($directory), basename($relativePath));

        $user->update(['avatar_path' => $relativePath]);

        return response()->json([
            'message' => 'Profile picture updated.',
            'avatar_url' => asset($relativePath) . '?v=' . time(),
        ]);
    }

    /**
     * First-login-only onboarding: a lean subset of the full settings form
     * (User details, Contact information, Licensing options — payout info
     * and the residential-differs-from-mailing branch are left for the full
     * settings page later). Fields are all optional so the "Skip" action can
     * hit this same endpoint with an empty body and still mark onboarding done.
     */
    public function completeOnboarding(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'display_name' => ['sometimes', 'nullable', 'string', 'max:100'],
            'level_of_expertise' => ['sometimes', 'nullable', 'string', 'max:50'],
            'mailing_address' => ['sometimes', 'nullable', 'string', 'max:255'],
            'mailing_address_line2' => ['sometimes', 'nullable', 'string', 'max:255'],
            'mailing_city' => ['sometimes', 'nullable', 'string', 'max:100'],
            'mailing_postal_code' => ['sometimes', 'nullable', 'string', 'max:20'],
            'mailing_country' => ['sometimes', 'nullable', 'string', 'max:100'],
            'mailing_province' => ['sometimes', 'nullable', 'string', 'max:100'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:30'],
            'license_image' => ['sometimes', 'boolean'],
            'license_video' => ['sometimes', 'boolean'],
            'license_image_data' => ['sometimes', 'boolean'],
            'license_video_data' => ['sometimes', 'boolean'],
        ]);

        $user->update([...$validated, 'profile_onboarded_at' => now()]);

        return response()->json([
            'message' => 'Profile setup complete.',
            'user' => $this->summary($user->fresh()),
        ]);
    }

    public function updateEmail(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['required', 'string'],
        ]);

        if (! Hash::check($validated['password'], $user->password)) {
            throw ValidationException::withMessages(['password' => 'Incorrect password.']);
        }

        $user->update(['email' => $validated['email'], 'email_verified_at' => null]);
        $user->sendEmailVerificationNotification();

        return response()->json([
            'message' => 'Email updated. Please verify your new address — we just sent a verification link.',
            'user' => $this->summary($user->fresh()),
        ]);
    }

    /**
     * Step 1 of the change-password flow: send an OTP to the account's own
     * email (reuses the same PasswordResetToken/OTP-mail plumbing as the
     * logged-out "forgot password" flow) so the user proves ownership of the
     * inbox before a new password is accepted.
     */
    public function sendPasswordOtp(Request $request): JsonResponse
    {
        $user = $request->user();
        $email = strtolower($user->email);

        $existing = PasswordResetToken::where('email', $email)->latest()->first();
        if ($existing && $existing->created_at->diffInSeconds(now()) < 60) {
            return response()->json([
                'message' => 'You can request a new OTP after 60 seconds.',
                'retry_after' => 60 - $existing->created_at->diffInSeconds(now()),
            ], 429);
        }

        PasswordResetToken::where('email', $email)->delete();

        $otp = rand(100000, 999999);
        $expiresAt = Carbon::now()->addMinutes(2);

        PasswordResetToken::create([
            'user_id' => $user->id,
            'email' => $email,
            'otp' => Hash::make($otp),
            'expires_at' => $expiresAt,
        ]);

        try {
            Mail::to($email)->send(new PasswordOtpMail($user, $otp, $expiresAt));
        } catch (\Throwable $exception) {
            return response()->json(['message' => 'Unable to send OTP email. Please try again later.'], 500);
        }

        return response()->json([
            'message' => 'OTP sent to your email address.',
            'expires_at' => $expiresAt->toDateTimeString(),
        ]);
    }

    /** Step 2: verify the OTP, unlocking the actual password change for a short window. */
    public function verifyPasswordOtp(Request $request): JsonResponse
    {
        $user = $request->user();
        $email = strtolower($user->email);

        $request->validate(['otp' => ['required', 'digits:6']]);

        $resetToken = PasswordResetToken::where('email', $email)->whereNull('used_at')->latest()->first();

        if (! $resetToken) {
            return response()->json(['message' => 'OTP not found or already used.'], 404);
        }

        if (Carbon::now()->greaterThan($resetToken->expires_at)) {
            $resetToken->delete();
            return response()->json(['message' => 'OTP has expired. Please request a new one.'], 422);
        }

        if ($resetToken->attempts >= 5) {
            return response()->json(['message' => 'Too many invalid attempts. Please request a new OTP.'], 429);
        }

        if (! Hash::check($request->otp, $resetToken->otp)) {
            $resetToken->increment('attempts');
            return response()->json(['message' => 'The provided OTP is invalid.'], 422);
        }

        $resetToken->update(['used_at' => now()]);

        return response()->json(['message' => 'OTP verified.']);
    }

    /** Step 3: the actual change — only allowed within a short window after a verified OTP. */
    public function updatePassword(Request $request): JsonResponse
    {
        $user = $request->user();
        $email = strtolower($user->email);

        $validated = $request->validate([
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $resetToken = PasswordResetToken::where('email', $email)
            ->whereNotNull('used_at')
            ->where('used_at', '>=', now()->subMinutes(10))
            ->latest()
            ->first();

        if (! $resetToken) {
            return response()->json(['message' => 'OTP verification required before changing your password.'], 403);
        }

        $user->update(['password' => $validated['password']]);
        $resetToken->delete();

        return response()->json(['message' => 'Password updated.']);
    }

    /**
     * Not an immediate hard delete — schedules permanent deletion after a
     * 30-day recovery window (matches the ban/restrict "soft suspension"
     * pattern), during which an admin can recover the account on request.
     */
    public function destroy(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'password' => ['required', 'string'],
        ]);

        if (! Hash::check($validated['password'], $user->password)) {
            throw ValidationException::withMessages(['password' => 'Incorrect password.']);
        }

        $graceDays = (int) config('marketplace.account_deletion_grace_days');
        $scheduledDeletionAt = now()->addDays($graceDays);

        $user->update([
            'status' => 'pending_deletion',
            'deletion_requested_at' => now(),
            'scheduled_deletion_at' => $scheduledDeletionAt,
        ]);
        $user->tokens()->delete();
        $user->notify(new \App\Notifications\AccountDeletionNotification('requested', $scheduledDeletionAt));

        return response()->json([
            'message' => 'Your account is scheduled for permanent deletion.',
            'scheduled_deletion_at' => $scheduledDeletionAt->toIso8601String(),
            'admin_contact_email' => config('marketplace.admin_contact_email'),
        ]);
    }

    private function summary(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
            'email_verified' => $user->email_verified_at !== null,
            'profile_onboarded' => $user->profile_onboarded_at !== null,
            'display_name' => $user->display_name,
            'level_of_expertise' => $user->level_of_expertise,

            'mailing_address' => $user->mailing_address,
            'mailing_address_line2' => $user->mailing_address_line2,
            'mailing_city' => $user->mailing_city,
            'mailing_postal_code' => $user->mailing_postal_code,
            'mailing_country' => $user->mailing_country,
            'mailing_province' => $user->mailing_province,

            'residential_same_as_mailing' => $user->residential_same_as_mailing,
            'residential_address' => $user->residential_address,
            'residential_address_line2' => $user->residential_address_line2,
            'residential_city' => $user->residential_city,
            'residential_postal_code' => $user->residential_postal_code,
            'residential_country' => $user->residential_country,
            'residential_province' => $user->residential_province,
            'phone' => $user->phone,

            'payee_name' => $user->payee_name,
            'payout_method' => $user->payout_method,
            'payout_email' => $user->payout_email,
            'minimum_payout' => $user->minimum_payout,
            'payout_currency' => $user->payout_currency,

            'license_image' => $user->license_image,
            'license_video' => $user->license_video,
            'license_image_data' => $user->license_image_data,
            'license_video_data' => $user->license_video_data,

            'avatar_url' => $user->avatar_path ? asset($user->avatar_path) : null,
            'portfolio_slug' => $user->portfolio_slug,
            'website' => $user->website,
            'tagline' => $user->tagline,
            'public_location' => $user->public_location,
            'contributor_type' => $user->contributor_type,
            'styles' => $user->styles,
            'subjects' => $user->subjects,
            'equipment' => $user->equipment,
            'biography' => $user->biography,
            'social_facebook' => $user->social_facebook,
            'social_instagram' => $user->social_instagram,
            'social_linkedin' => $user->social_linkedin,
            'social_twitter' => $user->social_twitter,

            'tax_us_person' => $user->tax_us_person,
            'tax_entity_type' => $user->tax_entity_type,
        ];
    }
}
