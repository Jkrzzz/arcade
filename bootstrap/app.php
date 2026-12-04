<?php

use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        commands: __DIR__.'/../routes/console.php',
        // We register the HTTP routes ourselves so each file is bound to
        // exactly one domain.
        using: function () {
            // 1) Play subdomain: NO middleware (no session / cookies / auth).
            Route::domain(config('arcade.play_domain'))
                ->group(base_path('routes/play.php'));

            // 2) Main domain: normal "web" stack (session, CSRF, Inertia...).
            Route::domain(config('arcade.main_domain'))
                ->middleware('web')
                ->group(base_path('routes/web.php'));

            // Health check for uptime monitors (main domain only).
            Route::domain(config('arcade.main_domain'))
                ->get('/up', fn () => response('OK'));
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Main-domain stack. SecurityHeaders adds
        // "Content-Security-Policy: frame-ancestors 'none'" and "X-Frame-Options: DENY".
        $middleware->web(append: [
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
            SecurityHeaders::class,
        ]);

        // Logged-in admin visiting /login is sent to the admin list.
        $middleware->redirectUsersTo(fn () => route('admin.games.index'));
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
