<?php

namespace App\Http\Controllers;

use App\Models\Game;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Serves the raw game HTML on the PLAY subdomain only.
 *
 * This route runs with NO middleware (no session, no cookies, no auth),
 * so route-model binding is not available and we look the game up by hand.
 *
 * The real protection is the CSP "sandbox" below: the game runs in an
 * opaque origin, cannot read cookies or storage of our domains, cannot
 * make network requests, submit forms, open popups or embed frames.
 * NEVER add "allow-same-origin" to the sandbox.
 *
 * Players see the game inside an iframe on the main domain's play page
 * (games.play), so frame-ancestors allows exactly the main site's origin.
 */
class PlayController extends Controller
{
    /**
     * The Content-Security-Policy sent with every game (frame-ancestors is added per request).
     */
    private const GAME_CSP = 'sandbox allow-scripts; '
        ."default-src 'none'; "
        ."script-src 'unsafe-inline'; "
        ."style-src 'unsafe-inline'; "
        .'img-src data: blob:; '
        .'media-src data: blob:; '
        .'font-src data:; '
        ."connect-src 'none'; "
        ."frame-src 'none'; "
        ."child-src 'none'; "
        ."object-src 'none'; "
        ."form-action 'none'; "
        ."base-uri 'none'; ";

    /**
     * Return the game file, unchanged, as its own HTML page.
     */
    public function __invoke(string $game): BinaryFileResponse
    {
        $model = Game::query()->findOrFail((int) $game);

        $disk = Storage::disk('local');

        abort_unless($disk->exists($model->file_path), 404);

        $response = response()->file($disk->path($model->file_path), [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Content-Security-Policy' => self::GAME_CSP.'frame-ancestors '.(self::mainOrigin() ?? "'none'"),
            'X-Content-Type-Options' => 'nosniff',
            'Referrer-Policy' => 'no-referrer',
        ]);

        // BinaryFileResponse marks itself "public" in its constructor,
        // so Cache-Control must be set after the response is created.
        $response->headers->set('Cache-Control', 'private, max-age=0');

        return $response;
    }

    /**
     * The main site's origin, e.g. "https://example.com" or "http://localhost:8000":
     * the scheme and port of APP_URL with the host of APP_DOMAIN.
     * Null when the config is unusable (then nobody may frame the game).
     */
    public static function mainOrigin(): ?string
    {
        $host = config('arcade.main_domain');
        $url = parse_url((string) config('app.url'));

        if (! is_string($host) || ! preg_match('/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i', $host) || ! is_array($url)) {
            return null;
        }

        $scheme = ($url['scheme'] ?? 'https') === 'http' ? 'http' : 'https';
        $port = isset($url['port']) ? ':'.$url['port'] : '';

        return $scheme.'://'.strtolower($host).$port;
    }
}
