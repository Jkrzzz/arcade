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

class ThumbnailTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
    }

    private function gameFile(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('game.html', '<!DOCTYPE html><html><body>ok</body></html>');
    }

    private function admin(): User
    {
        return User::factory()->create();
    }

    public function test_admin_can_upload_a_game_with_a_screenshot(): void
    {
        $this->actingAs($this->admin())
            ->post('/admin/games', [
                'title' => 'Star Dodger',
                'file' => $this->gameFile(),
                'thumbnail' => UploadedFile::fake()->image('My Screenshot.png', 640, 360),
            ])
            ->assertSessionHasNoErrors();

        $game = Game::query()->sole();

        $this->assertMatchesRegularExpression('#^thumbnails/[0-9a-z]{26}\.png$#', $game->thumbnail_path);
        Storage::disk('local')->assertExists($game->thumbnail_path);
    }

    public function test_game_without_screenshot_has_no_thumbnail_url(): void
    {
        Game::factory()->create();

        $this->get('/')->assertInertia(fn (Assert $page) => $page
            ->where('games.0.thumbnail_url', null)
            ->missing('games.0.thumbnail_path'));
    }

    public function test_thumbnail_is_served_as_an_image_with_safe_headers(): void
    {
        $this->actingAs($this->admin())->post('/admin/games', [
            'title' => 'Snake',
            'file' => $this->gameFile(),
            'thumbnail' => UploadedFile::fake()->image('shot.jpg', 320, 180),
        ]);
        $game = Game::query()->sole();

        $thumbnailUrl = null;
        $this->get('/')->assertInertia(function (Assert $page) use (&$thumbnailUrl) {
            $thumbnailUrl = $page->toArray()['props']['games'][0]['thumbnail_url'];
        });

        $this->assertStringContainsString("/games/{$game->id}/thumbnail?v=", $thumbnailUrl);

        $response = $this->get("/games/{$game->id}/thumbnail");

        $response->assertOk()
            ->assertHeader('Content-Type', 'image/jpeg')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('X-Frame-Options', 'DENY');
        $this->assertStringContainsString('sandbox', $response->headers->get('Content-Security-Policy'));
    }

    public function test_thumbnail_route_returns_404_when_the_game_has_none(): void
    {
        $game = Game::factory()->create();

        $this->get("/games/{$game->id}/thumbnail")->assertNotFound();
    }

    /**
     * @return array<string, array{0: UploadedFile}>
     */
    public static function rejectedThumbnails(): array
    {
        return [
            'svg (can contain scripts)' => [UploadedFile::fake()->createWithContent('x.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
            'html renamed to png' => [UploadedFile::fake()->createWithContent('x.png', '<html><script>alert(1)</script></html>')],
            'gif' => [UploadedFile::fake()->image('x.gif')],
            'too large' => [UploadedFile::fake()->image('x.png')->size(501)],
        ];
    }

    #[DataProvider('rejectedThumbnails')]
    public function test_unsafe_or_wrong_thumbnails_are_rejected(UploadedFile $thumbnail): void
    {
        $this->actingAs($this->admin())
            ->post('/admin/games', [
                'title' => 'Bad',
                'file' => $this->gameFile(),
                'thumbnail' => $thumbnail,
            ])
            ->assertSessionHasErrors('thumbnail');

        $this->assertDatabaseCount('games', 0);
    }

    public function test_replacing_the_thumbnail_deletes_the_old_one(): void
    {
        Storage::disk('local')->put('thumbnails/old.png', 'old');
        $game = Game::factory()->create(['thumbnail_path' => 'thumbnails/old.png']);

        $this->actingAs($this->admin())
            ->put("/admin/games/{$game->id}", [
                'title' => $game->title,
                'thumbnail' => UploadedFile::fake()->image('new.webp', 320, 180),
            ])
            ->assertSessionHasNoErrors();

        $game->refresh();
        $this->assertStringEndsWith('.webp', $game->thumbnail_path);
        Storage::disk('local')->assertMissing('thumbnails/old.png');
        Storage::disk('local')->assertExists($game->thumbnail_path);
    }

    public function test_admin_can_remove_the_thumbnail(): void
    {
        Storage::disk('local')->put('thumbnails/old.png', 'old');
        $game = Game::factory()->create(['thumbnail_path' => 'thumbnails/old.png']);

        $this->actingAs($this->admin())
            ->put("/admin/games/{$game->id}", [
                'title' => $game->title,
                'remove_thumbnail' => '1',
            ])
            ->assertSessionHasNoErrors();

        $this->assertNull($game->refresh()->thumbnail_path);
        Storage::disk('local')->assertMissing('thumbnails/old.png');
    }

    public function test_admin_can_read_game_source_as_plain_text_for_auto_capture(): void
    {
        Storage::disk('local')->put('games/g.html', '<html><body>GAME</body></html>');
        $game = Game::factory()->create(['file_path' => 'games/g.html']);

        $response = $this->actingAs($this->admin())->get("/admin/games/{$game->id}/source");

        $response->assertOk()
            ->assertHeader('Content-Type', 'text/plain; charset=UTF-8')
            ->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertSame('<html><body>GAME</body></html>', $response->getContent());
        $this->assertStringContainsString('sandbox', $response->headers->get('Content-Security-Policy'));
    }

    public function test_guests_cannot_read_game_source(): void
    {
        Storage::disk('local')->put('games/g.html', 'secret');
        $game = Game::factory()->create(['file_path' => 'games/g.html']);

        $this->get("/admin/games/{$game->id}/source")->assertRedirect('/login');
        $this->get("http://play.localhost/admin/games/{$game->id}/source")->assertNotFound();
    }

    public function test_auto_thumbnail_endpoint_replaces_the_thumbnail_and_returns_its_url(): void
    {
        Storage::disk('local')->put('thumbnails/old.png', 'old');
        $game = Game::factory()->create(['thumbnail_path' => 'thumbnails/old.png']);

        $response = $this->actingAs($this->admin())
            ->postJson("/admin/games/{$game->id}/thumbnail", [
                'thumbnail' => UploadedFile::fake()->image('auto-thumbnail.webp', 640, 360),
            ]);

        $response->assertOk()->assertJsonPath('thumbnail_url', fn (string $url) => str_contains($url, "/games/{$game->id}/thumbnail?v="));
        $game->refresh();
        $this->assertStringEndsWith('.webp', $game->thumbnail_path);
        Storage::disk('local')->assertMissing('thumbnails/old.png');
        Storage::disk('local')->assertExists($game->thumbnail_path);
    }

    public function test_auto_thumbnail_endpoint_rejects_guests_and_bad_files(): void
    {
        $game = Game::factory()->create();

        $this->postJson("/admin/games/{$game->id}/thumbnail", [
            'thumbnail' => UploadedFile::fake()->image('x.png'),
        ])->assertUnauthorized();

        $this->actingAs($this->admin())
            ->postJson("/admin/games/{$game->id}/thumbnail", [
                'thumbnail' => UploadedFile::fake()->createWithContent('x.svg', '<svg><script>alert(1)</script></svg>'),
            ])->assertUnprocessable();

        $this->assertNull($game->refresh()->thumbnail_path);
    }

    public function test_deleting_a_game_also_deletes_its_thumbnail(): void
    {
        Storage::disk('local')->put('games/g.html', 'g');
        Storage::disk('local')->put('thumbnails/t.png', 't');
        $game = Game::factory()->create(['file_path' => 'games/g.html', 'thumbnail_path' => 'thumbnails/t.png']);

        $this->actingAs($this->admin())->delete("/admin/games/{$game->id}");

        $this->assertModelMissing($game);
        Storage::disk('local')->assertMissing('games/g.html');
        Storage::disk('local')->assertMissing('thumbnails/t.png');
    }
}
