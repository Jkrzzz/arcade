<?php

namespace Tests\Feature;

use App\Http\Controllers\PlayController;
use App\Models\Game;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PlayTest extends TestCase
{
    use RefreshDatabase;

    private const PLAY = 'http://play.localhost';

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
    }

    private function gameWithFile(): Game
    {
        Storage::disk('local')->put('games/abc.html', '<html><body>GAME</body></html>');

        return Game::factory()->create(['file_path' => 'games/abc.html']);
    }

    public function test_play_domain_serves_the_game_with_the_sandbox_csp_and_no_cookies(): void
    {
        $game = $this->gameWithFile();

        $response = $this->get(self::PLAY."/{$game->id}");

        $response->assertOk()
            ->assertHeader('Content-Type', 'text/html; charset=UTF-8')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Referrer-Policy', 'no-referrer')
            ->assertHeader('Cache-Control', 'max-age=0, private');

        $csp = $response->headers->get('Content-Security-Policy');
        $this->assertStringStartsWith('sandbox allow-scripts;', $csp);
        $this->assertStringNotContainsString('allow-same-origin', $csp);
        $this->assertStringContainsString("connect-src 'none'", $csp);
        // Only the main site may frame the game (the play page's iframe)
        $this->assertStringEndsWith('frame-ancestors '.PlayController::mainOrigin(), $csp);
        $this->assertStringNotContainsString('*', $csp);

        // No session / XSRF cookies on the play domain.
        $this->assertSame([], $response->headers->getCookies());

        // The game file is served unchanged
        $this->assertSame('<html><body>GAME</body></html>', $response->baseResponse->getFile()->getContent());
    }

    public function test_main_origin_uses_the_app_url_scheme_and_port_with_the_main_domain(): void
    {
        config(['app.url' => 'http://localhost:8000', 'arcade.main_domain' => 'localhost']);
        $this->assertSame('http://localhost:8000', PlayController::mainOrigin());

        config(['app.url' => 'https://example.com', 'arcade.main_domain' => 'Example.com']);
        $this->assertSame('https://example.com', PlayController::mainOrigin());
    }

    public function test_nobody_may_frame_the_game_when_the_main_domain_is_unusable(): void
    {
        $game = $this->gameWithFile();

        foreach (['', '*', 'evil.com; script-src *', "'self'"] as $domain) {
            config(['arcade.main_domain' => $domain]);
            $this->assertNull(PlayController::mainOrigin(), $domain);
        }

        $csp = $this->get(self::PLAY."/{$game->id}")->headers->get('Content-Security-Policy');
        $this->assertStringEndsWith("frame-ancestors 'none'", $csp);
    }

    public function test_play_domain_returns_404_for_unknown_games(): void
    {
        $this->get(self::PLAY.'/999')->assertNotFound();
    }

    public function test_play_route_does_not_work_on_the_main_domain(): void
    {
        $game = $this->gameWithFile();

        $this->get("/{$game->id}")->assertNotFound();
    }

    public function test_main_pages_and_admin_are_not_reachable_on_the_play_domain(): void
    {
        $this->get(self::PLAY.'/')->assertNotFound();
        $this->get(self::PLAY.'/games/1')->assertNotFound();
        $this->get(self::PLAY.'/login')->assertNotFound();
        $this->post(self::PLAY.'/login')->assertNotFound();
        $this->get(self::PLAY.'/admin/games')->assertNotFound();
        $this->get(self::PLAY.'/admin/games/create')->assertNotFound();
    }
}
