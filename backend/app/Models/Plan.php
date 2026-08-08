<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Plan extends Model
{
    protected $fillable = ['name', 'slug', 'price', 'download_limit', 'image_limit', 'video_limit', 'license', 'plan_type', 'tier_group', 'tier_label', 'features', 'active', 'is_featured'];

    protected $casts = [
        'price' => 'float',
        'features' => 'array',
        'active' => 'boolean',
        'is_featured' => 'boolean',
    ];

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }
}
