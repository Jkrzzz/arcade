<?php

namespace Database\Factories;

use App\Models\Game;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Game>
 */
class GameFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'title' => Str::limit(fake()->words(3, true), 80, ''),
            'description' => fake()->sentence(),
            'file_path' => 'games/'.Str::lower((string) Str::ulid()).'.html',
        ];
    }
}
