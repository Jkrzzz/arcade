<?php

namespace Tests\Feature;

use App\Http\Controllers\GameController;
use App\Models\Category;
use App\Models\Game;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class GamePaginationTest extends TestCase
{
    use RefreshDatabase;

    public function test_home_page_shows_the_first_page_and_says_there_is_more(): void
    {
        Game::factory()->count(GameController::PER_PAGE + 5)->create();

        $this->get('/')->assertInertia(fn (Assert $page) => $page
            ->has('games', GameController::PER_PAGE)
            ->where('page', 1)
            ->where('hasMore', true)
            ->where('total', GameController::PER_PAGE + 5));
    }

    public function test_show_more_returns_all_pages_up_to_the_requested_one(): void
    {
        Game::factory()->count(GameController::PER_PAGE + 5)->create();

        $this->get('/?page=2')->assertInertia(fn (Assert $page) => $page
            ->has('games', GameController::PER_PAGE + 5)
            ->where('page', 2)
            ->where('hasMore', false));
    }

    public function test_pages_keep_a_stable_order_without_duplicates(): void
    {
        // Same timestamp for every game, like the default games seeder creates
        Game::factory()->count(30)->create(['created_at' => now(), 'updated_at' => now()]);

        $ids = [];
        $this->get('/?page=3')->assertInertia(function (Assert $page) use (&$ids) {
            $ids = array_column($page->toArray()['props']['games'], 'id');
        });

        $this->assertCount(30, $ids);
        $this->assertSame($ids, array_values(array_unique($ids)));
        $this->assertSame(Game::query()->orderByDesc('id')->pluck('id')->all(), $ids);
    }

    public function test_pagination_counts_only_the_filtered_games(): void
    {
        $puzzle = Category::factory()->create(['name' => 'Puzzle']);
        $puzzle->games()->attach(Game::factory()->count(3)->create());
        Game::factory()->count(20)->create();

        $this->get('/?category=puzzle')->assertInertia(fn (Assert $page) => $page
            ->has('games', 3)
            ->where('total', 3)
            ->where('hasMore', false));
    }

    public function test_silly_page_numbers_are_clamped(): void
    {
        Game::factory()->count(2)->create();

        $this->get('/?page=-5')->assertInertia(fn (Assert $page) => $page->where('page', 1)->has('games', 2));
        $this->get('/?page=abc')->assertInertia(fn (Assert $page) => $page->where('page', 1));
    }
}
