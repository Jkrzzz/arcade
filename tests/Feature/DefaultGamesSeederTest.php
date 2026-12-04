<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Game;
use App\Rules\SafeGameHtml;
use Database\Seeders\CategorySeeder;
use Database\Seeders\DefaultGamesSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DefaultGamesSeederTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<int, array{slug: string, file: string, title: string, description: string, categories: array<int, string>, kind?: string, thumbnail?: string}>
     */
    private function manifest(): array
    {
        return json_decode(file_get_contents(base_path('sample-games/dist/games.json')), true);
    }

    public function test_built_games_exist_and_pass_the_upload_checks(): void
    {
        $manifest = $this->manifest();

        $this->assertGreaterThanOrEqual(30, count($manifest));
        foreach ($manifest as $entry) {
            $html = file_get_contents(base_path('sample-games/dist/'.$entry['file']));
            $this->assertNull(SafeGameHtml::problem($html), $entry['title']);
            $this->assertLessThanOrEqual(500 * 1024, strlen($html), $entry['title']);
            $this->assertLessThanOrEqual(80, strlen($entry['title']));
            $this->assertLessThanOrEqual(300, strlen($entry['description']));
            $this->assertNotEmpty($entry['categories'], $entry['title']);
        }
    }

    public function test_seeder_installs_every_game_with_its_file_and_categories(): void
    {
        Storage::fake('local');
        $this->seed(CategorySeeder::class);

        $this->seed(DefaultGamesSeeder::class);

        $manifest = $this->manifest();
        $this->assertSame(count($manifest), Game::count());

        $starDodger = Game::query()->where('title', 'Star Dodger')->sole();
        Storage::disk('local')->assertExists($starDodger->file_path);
        $this->assertStringStartsWith('games/', $starDodger->file_path);
        $this->assertContains('Action', $starDodger->categories->pluck('name')->all());
    }

    public function test_every_game_gets_its_built_thumbnail_and_keeps_it_when_seeded_again(): void
    {
        Storage::fake('local');

        $this->seed(DefaultGamesSeeder::class);

        $this->assertSame(0, Game::query()->whereNull('thumbnail_path')->count());
        foreach (['Pixel Chess', 'Star Dodger'] as $title) {
            $game = Game::query()->where('title', $title)->sole();
            $this->assertMatchesRegularExpression('#^thumbnails/[0-9a-z]{26}\.png$#', (string) $game->thumbnail_path);
            $this->assertStringStartsWith("\x89PNG", Storage::disk('local')->get($game->thumbnail_path));
        }

        // A thumbnail the admin chose is never replaced by the built one
        $chess = Game::query()->where('title', 'Pixel Chess')->sole();
        $chess->update(['thumbnail_path' => 'thumbnails/my-own.png']);
        $this->seed(DefaultGamesSeeder::class);

        $this->assertSame('thumbnails/my-own.png', $chess->refresh()->thumbnail_path);
        $this->assertCount(count($this->manifest()), Storage::disk('local')->files('thumbnails'));
    }

    public function test_seeding_twice_updates_games_instead_of_duplicating_them(): void
    {
        Storage::fake('local');
        $this->seed(DefaultGamesSeeder::class);
        $game = Game::query()->where('title', 'Pixel Serpent')->sole();
        $oldPath = $game->file_path;
        $extra = Category::factory()->create(['name' => 'Favourites']);
        $game->categories()->attach($extra);

        $this->seed(DefaultGamesSeeder::class);

        $this->assertSame(count($this->manifest()), Game::count());
        $game->refresh();
        $this->assertNotSame($oldPath, $game->file_path);
        Storage::disk('local')->assertMissing($oldPath);
        Storage::disk('local')->assertExists($game->file_path);
        $this->assertContains('Favourites', $game->categories->pluck('name')->all());
    }
}
