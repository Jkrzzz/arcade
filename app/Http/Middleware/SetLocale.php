<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Symfony\Component\HttpFoundation\Response;

/**
 * Uses the language the visitor chose with the 日本語 / EN switch, kept in
 * the plain (unencrypted) "locale" cookie. Without a choice, the app
 * default applies (Japanese).
 *
 * A cookie rather than the session, so the error page can read it too:
 * for a URL that matches no route no middleware (and no session) runs.
 */
class SetLocale
{
    public const COOKIE = 'locale';

    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        self::apply($request);

        return $next($request);
    }

    /**
     * Switch to the visitor's language when it is a supported one.
     */
    public static function apply(Request $request): void
    {
        $chosen = $request->cookies->get(self::COOKIE);

        if (is_string($chosen) && array_key_exists($chosen, config('arcade.locales'))) {
            App::setLocale($chosen);
        }
    }
}
