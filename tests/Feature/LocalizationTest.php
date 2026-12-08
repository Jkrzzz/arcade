<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class LocalizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_pages_are_in_japanese_by_default(): void
    {
        $this->get('/')
            ->assertOk()
            ->assertSee('<html lang="ja"', false)
            ->assertInertia(fn (Assert $page) => $page
                ->where('locale', 'ja')
                ->where('locales', ['ja' => '日本語', 'en' => 'EN'])
                ->where('translations.Games', 'ゲーム'));
    }

    public function test_the_language_switch_remembers_english_in_a_cookie(): void
    {
        $this->from('/games/1')
            ->post('/locale', ['locale' => 'en'])
            ->assertRedirect('/games/1')
            ->assertPlainCookie('locale', 'en');

        $this->withUnencryptedCookie('locale', 'en')
            ->get('/')
            ->assertSee('<html lang="en"', false)
            ->assertInertia(fn (Assert $page) => $page
                ->where('locale', 'en')
                ->where('translations', []));
    }

    public function test_the_language_switch_rejects_unknown_languages(): void
    {
        $this->post('/locale', ['locale' => 'fr'])
            ->assertSessionHasErrors('locale')
            ->assertCookieMissing('locale');
    }

    public function test_an_unknown_language_cookie_falls_back_to_japanese(): void
    {
        $this->withUnencryptedCookie('locale', 'fr')
            ->get('/')
            ->assertInertia(fn (Assert $page) => $page->where('locale', 'ja'));
    }

    public function test_server_messages_follow_the_chosen_language(): void
    {
        $admin = User::factory()->create();

        $this->actingAs($admin)
            ->post('/admin/categories', ['name' => ''])
            ->assertSessionHasErrors(['name' => '名前は必須です。']);

        $this->actingAs($admin)
            ->post('/admin/categories', ['name' => 'Puzzle'])
            ->assertSessionHas('success', 'カテゴリーを作成しました。');

        $this->actingAs($admin)
            ->withUnencryptedCookie('locale', 'en')
            ->post('/admin/categories', ['name' => ''])
            ->assertSessionHasErrors(['name' => 'The name field is required.']);
    }
}
