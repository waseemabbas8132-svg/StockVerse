<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class UploadMetadata extends Model
{
    use HasFactory;

    protected $fillable = [
        'upload_id',
        'title',
        'description',
        'keywords',
        'category',
        'sub_category',
        'location',
        'language',
        'image_type',
        'commercial',
        'editorial',
        'ai_generated',
        'people_visible',
        'property_release',
        'model_release',
        'license',
        'price',
        'notes',
    ];

    public function upload()
    {
        return $this->belongsTo(Upload::class);
    }
}
