<?php

namespace App\Models;

use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use App\Models\Upload;
use App\Notifications\VerifyEmailNotification;

class User extends Authenticatable implements MustVerifyEmail
{
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * The attributes that are mass assignable.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'role',
        'email_verified_at',
        'status',
        'suspended_until',
        'suspension_reason',
        'display_name',
        'level_of_expertise',
        'profile_onboarded_at',
        'avatar_path',
        'portfolio_slug',
        'website',
        'tagline',
        'public_location',
        'contributor_type',
        'styles',
        'subjects',
        'equipment',
        'biography',
        'social_facebook',
        'social_instagram',
        'social_linkedin',
        'social_twitter',
        'mailing_address',
        'mailing_address_line2',
        'mailing_city',
        'mailing_postal_code',
        'mailing_country',
        'mailing_province',
        'residential_same_as_mailing',
        'residential_address',
        'residential_address_line2',
        'residential_city',
        'residential_postal_code',
        'residential_country',
        'residential_province',
        'phone',
        'tax_us_person',
        'tax_entity_type',
        'payee_name',
        'payout_method',
        'payout_email',
        'minimum_payout',
        'payout_currency',
        'license_image',
        'license_video',
        'license_image_data',
        'license_video_data',
        'deletion_requested_at',
        'scheduled_deletion_at',
        'free_images_used',
        'free_videos_used',
        'plan_images_remaining',
        'plan_videos_remaining',
        'daily_upload_limit_override',
        'weekly_upload_limit_override',
    ];

    // Fallback defaults — the live values admins tune are stored in
    // `settings` (see Setting::get()) and used everywhere below instead.
    public const FREE_IMAGE_LIMIT = 3;
    public const FREE_VIDEO_LIMIT = 1;
    public const DAILY_UPLOAD_LIMIT = 20;
    public const WEEKLY_UPLOAD_LIMIT = 100;

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var array<int, string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * The attributes that should be cast.
     *
     * @var array<string, string>
     */
    protected $casts = [
        'email_verified_at' => 'datetime',
        'password' => 'hashed',
        'suspended_until' => 'datetime',
        'profile_onboarded_at' => 'datetime',
        'residential_same_as_mailing' => 'boolean',
        'tax_us_person' => 'boolean',
        'minimum_payout' => 'float',
        'license_image' => 'boolean',
        'license_video' => 'boolean',
        'license_image_data' => 'boolean',
        'license_video_data' => 'boolean',
        'deletion_requested_at' => 'datetime',
        'scheduled_deletion_at' => 'datetime',
        'daily_upload_limit_override' => 'integer',
        'weekly_upload_limit_override' => 'integer',
    ];

    /** A temporary restriction/ban whose expiry has passed is no longer in effect. */
    private function suspensionActive(): bool
    {
        return $this->suspended_until === null || $this->suspended_until->isFuture();
    }

    public function isBanned(): bool
    {
        return $this->status === 'banned' && $this->suspensionActive();
    }

    public function isRestricted(): bool
    {
        return $this->status === 'restricted' && $this->suspensionActive();
    }

    /** Account was self-deleted and is within its recovery window — login is blocked until an admin recovers it or the grace period lapses and it's purged. */
    public function isPendingDeletion(): bool
    {
        return $this->status === 'pending_deletion';
    }

    public static function freeImageLimit(): int
    {
        return (int) Setting::get('free_image_limit', self::FREE_IMAGE_LIMIT);
    }

    public static function freeVideoLimit(): int
    {
        return (int) Setting::get('free_video_limit', self::FREE_VIDEO_LIMIT);
    }

    public function freeImagesRemaining(): int
    {
        return max(0, self::freeImageLimit() - $this->free_images_used);
    }

    public function freeVideosRemaining(): int
    {
        return max(0, self::freeVideoLimit() - $this->free_videos_used);
    }

    /**
     * Shared plan-download pool — separate from the free-trial quota above.
     * Null means unlimited (granted by a plan whose own image_limit/
     * video_limit was null); a finite number is the live remaining balance.
     */
    public function planImagesRemaining(): ?int
    {
        return $this->plan_images_remaining;
    }

    public function planVideosRemaining(): ?int
    {
        return $this->plan_videos_remaining;
    }

    public function hasPlanCapacityFor(string $contentType): bool
    {
        $remaining = $contentType === 'video' ? $this->plan_videos_remaining : $this->plan_images_remaining;

        return $remaining === null || $remaining > 0;
    }

    /**
     * Add a newly-purchased plan's limits onto the existing pool (multiple
     * purchases stack) rather than replacing it. Unlimited (null) always
     * wins and is never downgraded back to a finite number by a later,
     * smaller plan.
     */
    public function creditPlanPool(?int $imageLimit, ?int $videoLimit): void
    {
        if ($imageLimit !== null) {
            $this->plan_images_remaining = $this->plan_images_remaining === null
                ? null
                : $this->plan_images_remaining + $imageLimit;
        } else {
            $this->plan_images_remaining = null;
        }

        if ($videoLimit !== null) {
            $this->plan_videos_remaining = $this->plan_videos_remaining === null
                ? null
                : $this->plan_videos_remaining + $videoLimit;
        } else {
            $this->plan_videos_remaining = null;
        }

        $this->save();
    }

    /** Atomically consume one credit; returns false (no-op) if none available. */
    public function consumePlanCredit(string $contentType): bool
    {
        if (! $this->hasPlanCapacityFor($contentType)) {
            return false;
        }

        $column = $contentType === 'video' ? 'plan_videos_remaining' : 'plan_images_remaining';

        if ($this->{$column} !== null) {
            $this->decrement($column);
        }

        return true;
    }

    /** 'active' once a temporary restriction/ban's expiry has passed, even if the column wasn't written back yet. */
    public function effectiveStatus(): string
    {
        if (in_array($this->status, ['banned', 'restricted'], true) && ! $this->suspensionActive()) {
            return 'active';
        }

        return $this->status ?? 'active';
    }

    public function sendEmailVerificationNotification(): void
    {
        $this->notify(new VerifyEmailNotification);
    }

    public function uploads()
    {
        return $this->hasMany(Upload::class);
    }

    public static function dailyUploadLimit(): int
    {
        return (int) Setting::get('contributor_daily_upload_limit', self::DAILY_UPLOAD_LIMIT);
    }

    public static function weeklyUploadLimit(): int
    {
        return (int) Setting::get('contributor_weekly_upload_limit', self::WEEKLY_UPLOAD_LIMIT);
    }

    /** This contributor's own cap if an admin set one, otherwise the site-wide default. */
    public function effectiveDailyUploadLimit(): int
    {
        return $this->daily_upload_limit_override ?? self::dailyUploadLimit();
    }

    public function effectiveWeeklyUploadLimit(): int
    {
        return $this->weekly_upload_limit_override ?? self::weeklyUploadLimit();
    }

    public function uploadCountSince(\DateTimeInterface $since): int
    {
        return $this->uploads()->where('created_at', '>=', $since)->count();
    }
}
