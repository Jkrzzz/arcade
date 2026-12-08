<?php

namespace App\Http\Controllers;

use App\Http\Middleware\SetLocale;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Validation\Rule;

/**
 * The 日本語 / EN switch in the header: remembers the choice for a year
 * (cookie) and goes back to the same page.
 */
class LocaleController extends Controller
{
    public function __invoke(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'locale' => ['required', 'string', Rule::in(array_keys(config('arcade.locales')))],
        ]);

        Cookie::queue(SetLocale::COOKIE, $validated['locale'], 60 * 24 * 365);

        return back();
    }
}
