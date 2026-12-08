<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Game;
use App\Rules\SafeGameHtml;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Installs the built-in arcade games from sample-games/dist
 * (built on the dev PC with "npm run games:build" and committed to Git).
 *
 * Every game also gets its built thumbnail (dist/<slug>.png) when it
 * has none yet.
 *
 * Safe to run again: a game whose title already exists gets the newest
 * file, description and Japanese texts, and keeps its thumbnail and extra categories.
 *
 *   php artisan db:seed --class=DefaultGamesSeeder --force
 */
class DefaultGamesSeeder extends Seeder
{
    public function run(): void
    {
        $directory = base_path('sample-games/dist');
        $manifest = json_decode(File::get($directory.'/games.json'), true, flags: JSON_THROW_ON_ERROR);

        $created = 0;
        $updated = 0;

        foreach ($manifest as $entry) {
            $html = File::get($directory.'/'.basename($entry['file']));
            $this->ensureSafe($entry['title'], $html);

            $path = config('arcade.games_folder').'/'.Str::lower((string) Str::ulid()).'.html';
            Storage::disk('local')->put($path, $html);

            $game = Game::query()->firstWhere('title', $entry['title']);
            if ($game) {
                $oldPath = $game->file_path;
                $game->update([...$this->texts($entry), 'file_path' => $path]);
                Game::deleteStoredFile($oldPath);
                $updated++;
            } else {
                $game = Game::create([
                    'title' => $entry['title'],
                    ...$this->texts($entry),
                    'file_path' => $path,
                ]);
                $created++;
            }

            $this->attachBuiltThumbnail($game, $directory, $entry);

            $categoryIds = collect($entry['categories'])
                ->map(fn (string $name) => Category::query()->firstOrCreate(['name' => $name])->id);
            $game->categories()->syncWithoutDetaching($categoryIds);
        }

        $this->command?->info("Default games: {$created} added, {$updated} updated.");
    }

    /**
     * Description, and the Japanese title and description when the game has them.
     *
     * @param  array{description: string, title_ja?: string, description_ja?: string}  $entry
     * @return array{description: string, title_ja: string|null, description_ja: string|null}
     */
    private function texts(array $entry): array
    {
        return [
            'description' => $entry['description'],
            'title_ja' => $entry['title_ja'] ?? null,
            'description_ja' => $entry['description_ja'] ?? null,
        ];
    }

    /**
     * Every built game comes with a thumbnail rendered at build time.
     * It is only used while the game has none, so a thumbnail the admin
     * captured or uploaded is never replaced.
     *
     * @param  array{thumbnail?: string}  $entry
     */
    private function attachBuiltThumbnail(Game $game, string $directory, array $entry): void
    {
        if (empty($entry['thumbnail']) || filled($game->thumbnail_path)) {
            return;
        }

        $source = $directory.'/'.basename($entry['thumbnail']);
        if (! File::exists($source)) {
            return;
        }

        $path = config('arcade.thumbnails_folder').'/'.Str::lower((string) Str::ulid()).'.png';
        Storage::disk('local')->put($path, File::get($source));
        $game->update(['thumbnail_path' => $path]);
    }

    /**
     * Built-in games must pass the same checks as an upload.
     */
    private function ensureSafe(string $title, string $html): void
    {
        $problem = SafeGameHtml::problem($html);
        if ($problem !== null) {
            throw new RuntimeException("{$title}: {$problem}");
        }
        if (strlen($html) > config('arcade.max_upload_kb') * 1024) {
            throw new RuntimeException("{$title}: larger than ".config('arcade.max_upload_kb').' KB.');
        }
    }
}
