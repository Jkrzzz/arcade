<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Game;
use App\Models\User;
use Database\Seeders\CategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CategoryTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::factory()->create();
    }

    // ----- Category CRUD ----------------------------------------------------

    public function test_guests_cannot_manage_categories(): void
    {
        $category = Category::factory()->create();

        $this->get('/admin/categories')->assertRedirect('/login');
        $this->post('/admin/categories', ['name' => 'Hack'])->assertRedirect('/login');
        $this->put("/admin/categories/{$category->id}", ['name' => 'Hack'])->assertRedirect('/login');
        $this->delete("/admin/categories/{$category->id}")->assertRedirect('/login');

        $this->assertDatabaseCount('categories', 1);
    }

    public function test_admin_sees_categories_with_game_counts(): void
    {
        $category = Category::factory()->create(['name' => 'Puzzle']);
        $category->games()->attach(Game::factory()->count(2)->create());

        $this->actingAs($this->admin())
            ->get('/admin/categories')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Categories/Index')
                ->where('categories.0.name', 'Puzzle')
                ->where('categories.0.games_count', 2));
    }

    public function test_admin_can_create_a_category_and_the_slug_is_generated(): void
    {
        $this->actingAs($this->admin())
            ->post('/admin/categories', ['name' => 'Brain Teaser'])
            ->assertRedirect('/admin/categories')
            ->assertSessionHasNoErrors();

        $this->assertDatabaseHas('categories', ['name' => 'Brain Teaser', 'slug' => 'brain-teaser']);
    }

    public function test_admin_can_rename_a_category_and_the_slug_follows(): void
    {
        $category = Category::factory()->create(['name' => 'Puzzel']);

        $this->actingAs($this->admin())
            ->put("/admin/categories/{$category->id}", ['name' => 'Puzzle'])
            ->assertRedirect('/admin/categories');

        $this->assertSame('puzzle', $category->refresh()->slug);
    }

    public function test_saving_a_category_with_its_own_name_is_allowed(): void
    {
        $category = Category::factory()->create(['name' => 'Arcade']);

        $this->actingAs($this->admin())
            ->put("/admin/categories/{$category->id}", ['name' => 'Arcade'])
            ->assertSessionHasNoErrors();
    }

    /**
     * @return array<string, array{0: string}>
     */
    public static function invalidNames(): array
    {
        return [
            'empty' => [''],
            'too long' => [str_repeat('a', 41)],
            'duplicate name' => ['Two Player'],
            'same slug as existing' => ['two-player'],
            'no letters or numbers' => ['!!!'],
        ];
    }

    #[DataProvider('invalidNames')]
    public function test_invalid_category_names_are_rejected(string $name): void
    {
        Category::factory()->create(['name' => 'Two Player']);

        $this->actingAs($this->admin())
            ->post('/admin/categories', ['name' => $name])
            ->assertSessionHasErrors('name');

        $this->assertDatabaseCount('categories', 1);
    }

    public function test_deleting_a_category_keeps_its_games(): void
    {
        $category = Category::factory()->create();
        $game = Game::factory()->create();
        $category->games()->attach($game);

        $this->actingAs($this->admin())
            ->delete("/admin/categories/{$category->id}")
            ->assertRedirect('/admin/categories');

        $this->assertModelMissing($category);
        $this->assertModelExists($game);
        $this->assertDatabaseCount('category_game', 0);
    }

    // ----- Categories on games (checkboxes) ---------------------------------

    public function test_admin_can_upload_a_game_with_categories(): void
    {
        Storage::fake('local');
        [$arcade, $retro] = Category::factory()->count(2)->create();

        $this->actingAs($this->admin())
            ->post('/admin/games', [
                'title' => 'Snake',
                'file' => UploadedFile::fake()->createWithContent('g.html', '<html><body>ok</body></html>'),
                'categories' => [$arcade->id, $retro->id],
            ])
            ->assertSessionHasNoErrors();

        $this->assertEqualsCanonicalizing(
            [$arcade->id, $retro->id],
            Game::query()->sole()->categories->modelKeys(),
        );
    }

    public function test_editing_a_game_replaces_its_categories(): void
    {
        [$old, $new] = Category::factory()->count(2)->create();
        $game = Game::factory()->create();
        $game->categories()->attach($old);

        $this->actingAs($this->admin())
            ->put("/admin/games/{$game->id}", ['title' => $game->title, 'categories' => [$new->id]])
            ->assertSessionHasNoErrors();

        $this->assertSame([$new->id], $game->refresh()->categories->modelKeys());
    }

    public function test_editing_a_game_without_categories_removes_them_all(): void
    {
        $category = Category::factory()->create();
        $game = Game::factory()->create();
        $game->categories()->attach($category);

        $this->actingAs($this->admin())
            ->put("/admin/games/{$game->id}", ['title' => $game->title])
            ->assertSessionHasNoErrors();

        $this->assertCount(0, $game->refresh()->categories);
    }

    public function test_unknown_category_ids_are_rejected(): void
    {
        $game = Game::factory()->create();

        $this->actingAs($this->admin())
            ->put("/admin/games/{$game->id}", ['title' => $game->title, 'categories' => [999]])
            ->assertSessionHasErrors('categories.0');
    }

    public function test_game_forms_receive_all_categories_for_the_checkboxes(): void
    {
        Category::factory()->create(['name' => 'Zeta']);
        Category::factory()->create(['name' => 'Alpha']);
        $game = Game::factory()->create();

        $this->actingAs($admin = $this->admin())
            ->get('/admin/games/create')
            ->assertInertia(fn (Assert $page) => $page
                ->where('categories.0.name', 'Alpha')
                ->where('categories.1.name', 'Zeta'));

        $this->actingAs($admin)
            ->get("/admin/games/{$game->id}/edit")
            ->assertInertia(fn (Assert $page) => $page->has('categories', 2));
    }

    // ----- Seeder -----------------------------------------------------------

    public function test_category_seeder_creates_categories_and_can_run_twice(): void
    {
        $this->seed(CategorySeeder::class);
        $this->seed(CategorySeeder::class);

        $this->assertDatabaseCount('categories', count(CategorySeeder::NAMES));
        $this->assertDatabaseHas('categories', ['name' => 'Puzzle', 'slug' => 'puzzle']);
    }
}
