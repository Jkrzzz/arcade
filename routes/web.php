<?php

use App\Http\Controllers\Admin\CategoryController;
use App\Http\Controllers\Admin\GameController as AdminGameController;
use App\Http\Controllers\GameController;
use App\Http\Controllers\LocaleController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Main domain routes
|--------------------------------------------------------------------------
|
| This file is loaded by bootstrap/app.php inside a group that has the
| "web" middleware AND ->domain(config('arcade.main_domain')), so none of
| these routes answer on the play subdomain.
|
*/

// Public pages (visitors, no login needed)
Route::get('/', [GameController::class, 'index'])->name('games.index');
Route::get('/games/{game}', [GameController::class, 'show'])
    ->whereNumber('game')
    ->name('games.show');
// Play page: our top bar (HOME, full screen) + the game in a sandboxed iframe
Route::get('/games/{game}/play', [GameController::class, 'play'])
    ->whereNumber('game')
    ->name('games.play');
Route::get('/games/{game}/thumbnail', [GameController::class, 'thumbnail'])
    ->whereNumber('game')
    ->name('games.thumbnail');

// 日本語 / EN switch in the header (remembered in the session)
Route::post('/locale', LocaleController::class)->name('locale.update');

// Admin pages (only the logged-in admin)
Route::middleware('auth')
    ->prefix('admin')
    ->name('admin.')
    ->group(function () {
        Route::resource('games', AdminGameController::class)->except(['show']);
        Route::resource('categories', CategoryController::class)->except(['show']);

        // Raw game HTML as plain text, so the edit page can auto-capture a thumbnail.
        Route::get('games/{game}/source', [AdminGameController::class, 'source'])
            ->whereNumber('game')
            ->name('games.source');

        // Save one auto-generated thumbnail (used by the "Auto thumbnails" tool).
        Route::post('games/{game}/thumbnail', [AdminGameController::class, 'storeThumbnail'])
            ->whereNumber('game')
            ->name('games.thumbnail');
    });

require __DIR__.'/auth.php';
