<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Game;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class GameSearchTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<int, string>
     */
    private function titlesOn(string $url): array
    {
        $titles = [];
        $this->get($url)
            ->assertOk()
            ->assertInertia(function (Assert $page) use (&$titles) {
                $titles = array_column($page->toArray()['props']['games'], 'title');
            });
        sort($titles);

        return $titles;
    }

    public function test_search_matches_title_or_description_case_insensitively(): void
    {
        Game::factory()->create(['title' => 'Star Dodger', 'description' => 'Avoid rocks']);
        Game::factory()->create(['title' => 'Brick Blaster', 'description' => 'Break all the STARS']);
        Game::factory()->create(['title' => 'Pixel Serpent', 'description' => 'Eat apples']);

        $this->assertSame(['Brick Blaster', 'Star Dodger'], $this->titlesOn('/?q=star'));
        $this->assertSame(['Pixel Serpent'], $this->titlesOn('/?q=APPLE'));
        $this->assertSame([], $this->titlesOn('/?q=nothing-like-this'));
    }

    public function test_category_filter_shows_only_games_in_that_category(): void
    {
        $puzzle = Category::factory()->create(['name' => 'Puzzle']);
        $puzzle->games()->attach(Game::factory()->create(['title' => 'Blocks']));
        Game::factory()->create(['title' => 'Racer']);

        $this->assertSame(['Blocks'], $this->titlesOn('/?category=puzzle'));
        $this->assertSame([], $this->titlesOn('/?category=does-not-exist'));
    }

    public function test_search_and_category_filter_combine(): void
    {
        $arcade = Category::factory()->create(['name' => 'Arcade']);
        $arcade->games()->attach(Game::factory()->create(['title' => 'Star Dodger']));
        $arcade->games()->attach(Game::factory()->create(['title' => 'Pixel Serpent']));
        Game::factory()->create(['title' => 'Star Puzzle']);

        $this->assertSame(['Star Dodger'], $this->titlesOn('/?q=star&category=arcade'));
    }

    public function test_home_page_returns_filters_and_only_categories_that_have_games(): void
    {
        $used = Category::factory()->create(['name' => 'Arcade']);
        Category::factory()->create(['name' => 'Empty']);
        $used->games()->attach(Game::factory()->create());

        $this->get('/?q=hello&category=arcade')
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.q', 'hello')
                ->where('filters.category', 'arcade')
                ->has('categories', 1)
                ->where('categories.0.name', 'Arcade')
                ->where('categories.0.games_count', 1));
    }

    public function test_games_include_their_categories(): void
    {
        $category = Category::factory()->create(['name' => 'Retro']);
        $game = Game::factory()->create();
        $game->categories()->attach($category);

        $this->get('/')->assertInertia(fn (Assert $page) => $page
            ->where('games.0.categories.0.name', 'Retro')
            ->where('games.0.categories.0.slug', 'retro'));

        $this->get("/games/{$game->id}")->assertInertia(fn (Assert $page) => $page
            ->where('game.categories.0.name', 'Retro'));
    }
}
