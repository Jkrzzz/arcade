<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use RuntimeException;
use Tests\TestCase;

class ErrorPageTest extends TestCase
{
    use RefreshDatabase;

    /** How the Error page component appears in the HTML of a full page load. */
    private const ERROR_PAGE = '&quot;component&quot;:&quot;Error&quot;';

    public function test_unknown_page_shows_the_error_page_in_japanese(): void
    {
        $this->get('/no-such-page')
            ->assertNotFound()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Error')
                ->where('status', 404)
                ->where('locale', 'ja')
                ->where('translations.Page not found', 'ページが見つかりません'));
    }

    public function test_error_page_uses_the_chosen_language(): void
    {
        // Missing game (a route matched) and unknown URL (no route, no middleware)
        foreach (['/games/999', '/no-such-page'] as $url) {
            $this->withUnencryptedCookie('locale', 'en')
                ->get($url)
                ->assertNotFound()
                ->assertSee('<html lang="en"', false)
                ->assertInertia(fn (Assert $page) => $page
                    ->component('Error')
                    ->where('status', 404)
                    ->where('locale', 'en')
                    ->where('translations', []));
        }
    }

    public function test_admin_pages_without_login_still_redirect_to_login(): void
    {
        $this->get('/admin/games')->assertRedirect('/login');
    }

    public function test_server_error_shows_the_error_page_only_without_debug(): void
    {
        Route::middleware('web')->get('/test-boom', fn () => throw new RuntimeException('boom'));

        config(['app.debug' => false]);
        $this->get('/test-boom')
            ->assertStatus(500)
            ->assertSee(self::ERROR_PAGE, false)
            ->assertInertia(fn (Assert $page) => $page
                ->component('Error')
                ->where('status', 500));

        config(['app.debug' => true]);
        $this->get('/test-boom')
            ->assertStatus(500)
            ->assertDontSee(self::ERROR_PAGE, false);
    }

    public function test_json_requests_and_the_play_domain_keep_plain_errors(): void
    {
        $this->getJson('/games/999')
            ->assertNotFound()
            ->assertJsonStructure(['message']);

        $this->get('http://play.localhost/999')
            ->assertNotFound()
            ->assertDontSee(self::ERROR_PAGE, false);
    }
}
