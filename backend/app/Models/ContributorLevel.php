<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContributorLevel extends Model
{
    protected $fillable = ['name', 'min_paid_downloads'];

    protected $casts = [
        'min_paid_downloads' => 'integer',
    ];
}
