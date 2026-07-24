<?php

namespace Database\Seeders;

use App\Models\Plan;
use Illuminate\Database\Seeder;

class PlanSeeder extends Seeder
{
    public function run(): void
    {
        $plans = [
            [
                'name' => 'Basic',
                'slug' => 'basic',
                'price' => 500.00,
                'download_limit' => 1,
                'license' => 'Standard',
                'features' => ['1 download', 'Standard license', 'Personal & web use', 'JPEG format'],
            ],
            [
                'name' => 'Professional',
                'slug' => 'professional',
                'price' => 1500.00,
                'download_limit' => 5,
                'license' => 'Standard',
                'features' => ['5 downloads', 'Standard license', 'Commercial use', 'Full resolution', 'Email support'],
            ],
            [
                'name' => 'Extended',
                'slug' => 'extended',
                'price' => 5000.00,
                'download_limit' => null,
                'license' => 'Extended',
                'features' => ['Unlimited downloads', 'Extended license', 'Resale & merchandise rights', 'Full resolution', 'Priority support'],
            ],
        ];

        foreach ($plans as $plan) {
            Plan::updateOrCreate(['slug' => $plan['slug']], $plan);
        }
    }
}
