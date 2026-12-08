<?php

use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\SecurityHeaders;
use App\Http\Middleware\SetLocale;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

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
            SetLocale::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
            SecurityHeaders::class,
        ]);

        // The language cookie holds only "ja" or "en" (checked on read), and
        // the error page must read it without the cookie middleware.
        $middleware->encryptCookies(except: [SetLocale::COOKIE]);

        // Language before route-model binding, so a 404 for a missing game
        // is already shown in the visitor's language.
        $middleware->prependToPriorityList(before: SubstituteBindings::class, prepend: SetLocale::class);

        // Logged-in admin visiting /login is sent to the admin list.
        $middleware->redirectUsersTo(fn () => route('admin.games.index'));
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // Arcade-style error page (in the visitor's language) on the main
        // domain. 500 keeps Laravel's debug page while APP_DEBUG is on.
        // The play domain and JSON requests keep their plain responses.
        $exceptions->respond(function (Response $response, Throwable $exception, Request $request): Response {
            $status = $response->getStatusCode();
            $shown = in_array($status, [403, 404, 419, 429, 503], true)
                || ($status === 500 && ! config('app.debug'));

            if (! $shown || $request->expectsJson() || $request->getHost() === config('arcade.play_domain')) {
                return $response;
            }

            try {
                // A URL that matches no route ran no middleware: apply the
                // visitor's language here.
                SetLocale::apply($request);

                return Inertia::render('Error', [
                    'status' => $status,
                    ...HandleInertiaRequests::localeProps(),
                ])->toResponse($request)->setStatusCode($status);
            } catch (Throwable) {
                // e.g. the frontend build is missing: keep Laravel's page
                return $response;
            }
        });
    })->create();
