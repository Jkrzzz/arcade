<?php

namespace Tests\Feature;

use App\Models\Game;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class GameTest extends TestCase
{
    use RefreshDatabase;

    private const VALID_HTML = '<!DOCTYPE html><html><head><title>Snake</title></head>'
        .'<body><canvas id="c"></canvas><script>console.log("hi")</script></body></html>';

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
    }

    private function htmlUpload(string $content = self::VALID_HTML, string $name = 'my game.html'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, $content);
    }

    // ----- Public pages -----------------------------------------------------

    public function test_home_page_lists_games_with_play_urls_on_the_play_domain(): void
    {
        $game = Game::factory()->create(['title' => 'Snake']);

        $this->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Games/Index')
                ->has('games', 1)
                ->where('games.0.title', 'Snake')
                ->where('games.0.play_url', fn (string $url) => (bool) preg_match("#^http://play\.localhost(:\d+)?/{$game->id}$#", $url))
                ->where('games.0.page_url', fn (string $url) => (bool) preg_match("#^http://localhost(:\d+)?/games/{$game->id}/play$#", $url))
                ->missing('games.0.file_path'));
    }

    public function test_play_page_is_public_and_frames_the_game_from_the_play_domain(): void
    {
        $game = Game::factory()->create(['title' => 'Snake']);

        $this->get("/games/{$game->id}/play")
            ->assertOk()
            ->assertHeader('X-Frame-Options', 'DENY')
            ->assertInertia(fn (Assert $page) => $page
                ->component('Games/Play')
                ->where('game.title', 'Snake')
                ->where('game.play_url', fn (string $url) => str_starts_with($url, 'http://play.localhost'))
                ->missing('game.file_path'));

        $this->get('/games/999/play')->assertNotFound();
    }

    public function test_home_page_shows_empty_list_when_there_are_no_games(): void
    {
        $this->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Games/Index')
                ->has('games', 0));
    }

    public function test_game_detail_page_is_public(): void
    {
        $game = Game::factory()->create();

        $this->get("/games/{$game->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Games/Show')
                ->where('game.id', $game->id));
    }

    public function test_main_pages_send_anti_framing_headers(): void
    {
        $this->get('/')
            ->assertHeader('Content-Security-Policy', "frame-ancestors 'none'")
            ->assertHeader('X-Frame-Options', 'DENY');
    }

    // ----- Admin access -----------------------------------------------------

    public function test_guests_are_redirected_from_admin_pages(): void
    {
        $game = Game::factory()->create();

        $this->get('/admin/games')->assertRedirect('/login');
        $this->get('/admin/games/create')->assertRedirect('/login');
        $this->get("/admin/games/{$game->id}/edit")->assertRedirect('/login');
        $this->post('/admin/games', [
            'title' => 'Hack',
            'file' => $this->htmlUpload(),
        ])->assertRedirect('/login');
        $this->delete("/admin/games/{$game->id}")->assertRedirect('/login');

        $this->assertDatabaseCount('games', 1);
    }

    public function test_admin_can_see_the_admin_list(): void
    {
        Game::factory()->count(2)->create();

        $this->actingAs(User::factory()->create())
            ->get('/admin/games')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Games/Index')
                ->has('games', 2));
    }

    // ----- Upload -----------------------------------------------------------

    public function test_admin_can_upload_a_game_to_the_private_disk_with_a_random_name(): void
    {
        $this->actingAs(User::factory()->create())
            ->post('/admin/games', [
                'title' => 'Snake',
                'description' => 'Eat the apples.',
                'file' => $this->htmlUpload(),
            ])
            ->assertRedirect('/admin/games')
            ->assertSessionHasNoErrors();

        $game = Game::query()->sole();

        $this->assertSame('Snake', $game->title);
        $this->assertMatchesRegularExpression('#^games/[0-9a-z]{26}\.html$#', $game->file_path);
        $this->assertStringNotContainsString('my game', $game->file_path);
        Storage::disk('local')->assertExists($game->file_path);
        $this->assertSame(self::VALID_HTML, Storage::disk('local')->get($game->file_path));
    }

    public function test_htm_extension_is_accepted(): void
    {
        $this->actingAs(User::factory()->create())
            ->post('/admin/games', ['title' => 'Old', 'file' => $this->htmlUpload(name: 'old.htm')])
            ->assertSessionHasNoErrors();

        $this->assertDatabaseCount('games', 1);
    }

    /**
     * @return array<string, array{0: string, 1: string}>
     */
    public static function rejectedFiles(): array
    {
        return [
            'php file' => ['<?php echo 1;', 'evil.php'],
            'js file' => ['alert(1)', 'game.js'],
            'iframe tag' => ['<html><body><IFRAME src="x"></iframe></body></html>', 'game.html'],
            'object tag' => ['<html><body><object data="x"></object></body></html>', 'game.html'],
            'embed tag' => ['<html><body><embed src="x"></body></html>', 'game.html'],
            'external script' => ['<html><script src="https://cdn.example.com/x.js"></script></html>', 'game.html'],
            'external link' => ["<html><a href = 'http://evil.example'>x</a></html>", 'game.html'],
        ];
    }

    #[DataProvider('rejectedFiles')]
    public function test_unsafe_or_wrong_files_are_rejected(string $content, string $name): void
    {
        $this->actingAs(User::factory()->create())
            ->post('/admin/games', [
                'title' => 'Bad',
                'file' => $this->htmlUpload($content, $name),
            ])
            ->assertSessionHasErrors('file');

        $this->assertDatabaseCount('games', 0);
        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_files_larger_than_500_kb_are_rejected(): void
    {
        $bigFile = UploadedFile::fake()->create('big.html', 501, 'text/html');

        $this->actingAs(User::factory()->create())
            ->post('/admin/games', ['title' => 'Big', 'file' => $bigFile])
            ->assertSessionHasErrors('file');

        $this->assertDatabaseCount('games', 0);
    }

    public function test_title_and_description_lengths_are_validated(): void
    {
        $this->actingAs(User::factory()->create())
            ->post('/admin/games', [
                'title' => str_repeat('a', 81),
                'description' => str_repeat('b', 301),
                'file' => $this->htmlUpload(),
            ])
            ->assertSessionHasErrors(['title', 'description']);
    }

    // ----- Edit -------------------------------------------------------------

    public function test_admin_can_edit_without_replacing_the_file(): void
    {
        Storage::disk('local')->put('games/old.html', 'old');
        $game = Game::factory()->create(['file_path' => 'games/old.html']);

        $this->actingAs(User::factory()->create())
            ->put("/admin/games/{$game->id}", [
                'title' => 'New title',
                'description' => null,
            ])
            ->assertRedirect('/admin/games')
            ->assertSessionHasNoErrors();

        $game->refresh();
        $this->assertSame('New title', $game->title);
        $this->assertNull($game->description);
        $this->assertSame('games/old.html', $game->file_path);
        Storage::disk('local')->assertExists('games/old.html');
    }

    public function test_replacing_the_file_stores_the_new_one_and_deletes_the_old_one(): void
    {
        Storage::disk('local')->put('games/old.html', 'old');
        $game = Game::factory()->create(['file_path' => 'games/old.html']);

        $this->actingAs(User::factory()->create())
            ->put("/admin/games/{$game->id}", [
                'title' => $game->title,
                'file' => $this->htmlUpload(),
            ])
            ->assertSessionHasNoErrors();

        $game->refresh();
        $this->assertNotSame('games/old.html', $game->file_path);
        Storage::disk('local')->assertMissing('games/old.html');
        Storage::disk('local')->assertExists($game->file_path);
    }

    // ----- Delete -----------------------------------------------------------

    public function test_deleting_a_game_removes_the_row_and_the_file(): void
    {
        Storage::disk('local')->put('games/doomed.html', 'bye');
        $game = Game::factory()->create(['file_path' => 'games/doomed.html']);

        $this->actingAs(User::factory()->create())
            ->delete("/admin/games/{$game->id}")
            ->assertRedirect('/admin/games');

        $this->assertModelMissing($game);
        Storage::disk('local')->assertMissing('games/doomed.html');
    }
}
