<?php

namespace Tests\Feature;

use App\Models\Game;
use App\Models\User;
use Database\Seeders\DefaultGamesSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class GameJapaneseTextTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
    }

    public function test_games_show_the_japanese_text_in_japanese_and_the_english_text_in_english(): void
    {
        $game = Game::factory()->create([
            'title' => 'Snake',
            'title_ja' => 'ヘビ',
            'description' => 'Eat the apples.',
            'description_ja' => 'リンゴを食べよう。',
        ]);

        $this->get("/games/{$game->id}")
            ->assertInertia(fn (Assert $page) => $page
                ->where('game.title', 'ヘビ')
                ->where('game.description', 'リンゴを食べよう。'));

        $this->withUnencryptedCookie('locale', 'en')
            ->get("/games/{$game->id}")
            ->assertInertia(fn (Assert $page) => $page
                ->where('game.title', 'Snake')
                ->where('game.description', 'Eat the apples.'));
    }

    public function test_games_without_japanese_text_show_the_english_text_in_japanese(): void
    {
        $game = Game::factory()->create([
            'title' => 'Snake',
            'title_ja' => null,
            'description' => 'Eat the apples.',
            'description_ja' => null,
        ]);

        $this->get("/games/{$game->id}")
            ->assertInertia(fn (Assert $page) => $page
                ->where('game.title', 'Snake')
                ->where('game.description', 'Eat the apples.'));
    }

    public function test_search_finds_games_by_their_japanese_title_and_description(): void
    {
        Game::factory()->create(['title' => 'Snake', 'title_ja' => 'ヘビ', 'description_ja' => null]);
        Game::factory()->create(['title' => 'Chess', 'title_ja' => null, 'description_ja' => '王様を守ろう']);
        Game::factory()->create(['title' => 'Pong', 'title_ja' => 'ポン', 'description_ja' => null]);

        $this->get('/?q='.urlencode('ヘビ'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('games', 1)
                ->where('games.0.title', 'ヘビ'));

        $this->get('/?q='.urlencode('王様'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('games', 1)
                ->where('games.0.title', 'Chess'));
    }

    public function test_admin_saves_and_edits_both_languages(): void
    {
        $admin = User::factory()->create();

        $this->actingAs($admin)
            ->post('/admin/games', [
                'title' => 'Snake',
                'title_ja' => 'ヘビ',
                'description' => 'Eat the apples.',
                'description_ja' => 'リンゴを食べよう。',
                'file' => UploadedFile::fake()->createWithContent('snake.html', '<!DOCTYPE html><html><body></body></html>'),
            ])
            ->assertSessionHasNoErrors();

        $game = Game::query()->sole();
        $this->assertSame('ヘビ', $game->title_ja);
        $this->assertSame('リンゴを食べよう。', $game->description_ja);

        $this->actingAs($admin)
            ->get("/admin/games/{$game->id}/edit")
            ->assertInertia(fn (Assert $page) => $page
                ->where('texts.title', 'Snake')
                ->where('texts.title_ja', 'ヘビ'));

        $this->actingAs($admin)
            ->put("/admin/games/{$game->id}", ['title' => 'Snake', 'title_ja' => '', 'description_ja' => 'ヘビを育てよう。'])
            ->assertSessionHasNoErrors();

        $game->refresh();
        $this->assertNull($game->title_ja);
        $this->assertSame('ヘビを育てよう。', $game->description_ja);
    }

    public function test_japanese_texts_have_length_limits(): void
    {
        $game = Game::factory()->create();

        $this->actingAs(User::factory()->create())
            ->put("/admin/games/{$game->id}", [
                'title' => 'Snake',
                'title_ja' => str_repeat('あ', 81),
                'description_ja' => str_repeat('あ', 301),
            ])
            ->assertSessionHasErrors(['title_ja', 'description_ja']);
    }

    public function test_seeder_installs_the_japanese_texts_of_the_built_in_games(): void
    {
        $this->seed(DefaultGamesSeeder::class);

        $this->assertSame(0, Game::query()->whereNull('title_ja')->orWhereNull('description_ja')->count());
        $this->assertSame('ともしびの番人', Game::query()->where('title', 'Ember Keeper')->sole()->title_ja);
    }
}
