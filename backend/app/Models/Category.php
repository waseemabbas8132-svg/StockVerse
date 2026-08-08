<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Category extends Model
{
    protected $fillable = ['name', 'content_type', 'sub_categories', 'color', 'blurb'];

    protected $casts = [
        'sub_categories' => 'array',
    ];
}
