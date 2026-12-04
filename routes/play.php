<?php

use App\Http\Controllers\PlayController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Play subdomain routes
|--------------------------------------------------------------------------
|
| Loaded by bootstrap/app.php with ->domain(config('arcade.play_domain'))
| and NO middleware group at all: no session, no cookies, no CSRF, no auth.
| The game HTML is served here, unchanged. Players see it inside a sandboxed
| iframe on the main domain's play page (games.play); frame-ancestors only
| allows the main site to frame it (see PlayController).
|
*/

Route::get('/{game}', PlayController::class)
    ->whereNumber('game')
    ->name('play.show');
