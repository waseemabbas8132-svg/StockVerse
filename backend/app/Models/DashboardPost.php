<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DashboardPost extends Model
{
    protected $fillable = ['title', 'description', 'image_path', 'cta_label', 'cta_url', 'is_video_style'];

    protected $casts = [
        'is_video_style' => 'boolean',
    ];
}
