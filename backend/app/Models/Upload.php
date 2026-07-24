<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

class Upload extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'original_name',
        'file_path',
        'mime_type',
        'content_type',
        'size',
        'duration',
        'fps',
        'width',
        'height',
        'codec',
        'bitrate',
        'frame_count',
        'aspect_ratio',
        'orientation',
        'has_audio',
        'thumbnail',
        'preview',
        'thumbnail_blur',
        'preview_image',
        'processing_status',
        'status',
        'review_status',
        'overall_score',
        'technical_score',
        'confidence',
        'review_json',
        'ai_suggestions',
        'error_message',
        'phash',
        'detected_objects',
        'review_started_at',
        'review_completed_at',
        'published_at',
        'embedding',
    ];

    protected $casts = [
        'review_json' => 'array',
        'ai_suggestions' => 'array',
        'detected_objects' => 'array',
        'embedding' => 'array',
        'overall_score' => 'integer',
        'technical_score' => 'integer',
        'confidence' => 'float',
        'duration' => 'float',
        'fps' => 'float',
        'width' => 'integer',
        'height' => 'integer',
        'bitrate' => 'integer',
        'frame_count' => 'integer',
        'has_audio' => 'boolean',
        'review_started_at' => 'datetime',
        'review_completed_at' => 'datetime',
        'published_at' => 'datetime',
    ];

    public function isVideo(): bool
    {
        return $this->content_type === 'video';
    }

    public function isIllustration(): bool
    {
        return $this->content_type === 'illustration';
    }

    public function isVector(): bool
    {
        return $this->content_type === 'vector';
    }

    /** Illustration/Vector skip the AI review pipeline entirely — see UploadObserver. */
    public function skipsAiReview(): bool
    {
        return $this->isIllustration() || $this->isVector();
    }

    public function scopeVideos($query)
    {
        return $query->where('content_type', 'video');
    }

    public function scopeImages($query)
    {
        return $query->where('content_type', '!=', 'video');
    }

    public function scopeIllustrations($query)
    {
        return $query->where('content_type', 'illustration');
    }

    public function scopeVectors($query)
    {
        return $query->where('content_type', 'vector');
    }

    /**
     * Orders results so higher-level contributors' content shows first —
     * "level" (Silver/Gold/Platinum) is never stored, it's a monotonic
     * function of paid-download count (see ContributorLevelService), so
     * sorting by the raw count directly produces the exact same relative
     * ordering as sorting by level, just with finer-grained tiebreaking
     * between two contributors who happen to share a level. A left join
     * against a pre-aggregated subquery (not a correlated per-row
     * subquery) keeps this a single indexed GROUP BY rather than N lookups.
     * Call this BEFORE any other orderBy so it becomes the primary sort key.
     */
    public function scopeOrderByContributorRank($query)
    {
        return $query
            ->select('uploads.*')
            ->leftJoinSub(
                DB::table('earnings')->selectRaw('contributor_id, COUNT(*) as paid_downloads')->groupBy('contributor_id'),
                'contributor_ranks',
                'contributor_ranks.contributor_id',
                '=',
                'uploads.user_id',
            )
            ->orderByDesc(DB::raw('COALESCE(contributor_ranks.paid_downloads, 0)'));
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function metadata()
    {
        return $this->hasOne(UploadMetadata::class);
    }

    public function releases()
    {
        return $this->belongsToMany(Release::class, 'release_upload')->withTimestamps();
    }

    public function collections()
    {
        return $this->belongsToMany(Collection::class, 'collection_upload')->withTimestamps();
    }
}
