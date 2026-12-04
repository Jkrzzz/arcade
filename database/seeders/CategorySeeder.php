<?php

namespace Database\Seeders;

use App\Models\Category;
use Illuminate\Database\Seeder;

class CategorySeeder extends Seeder
{
    /**
     * Common categories for small browser games.
     * Safe to run again: existing categories are kept, missing ones added.
     */
    public const NAMES = [
        'Action',
        'Arcade',
        'Puzzle',
        'Shooter',
        'Platformer',
        'Racing',
        'Sports',
        'Strategy',
        'Casual',
        'Retro',
        'Brain Teaser',
        'Two Player',
    ];

    public function run(): void
    {
        foreach (self::NAMES as $name) {
            Category::query()->firstOrCreate(['name' => $name]);
        }
    }
}
