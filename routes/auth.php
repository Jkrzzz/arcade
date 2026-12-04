<?php

use App\Http\Controllers\Auth\AuthenticatedSessionController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Auth routes (main domain only)
|--------------------------------------------------------------------------
|
| Only login and logout exist. Registration, password reset, email
| verification and password confirmation were removed on purpose:
| there is exactly one admin, created by the DatabaseSeeder.
|
*/

Route::middleware('guest')->group(function () {
    Route::get('login', [AuthenticatedSessionController::class, 'create'])
        ->name('login');

    // Max 5 login attempts per minute per IP (on top of the per-email
    // lockout that LoginRequest already does).
    Route::post('login', [AuthenticatedSessionController::class, 'store'])
        ->middleware('throttle:5,1');
});

Route::middleware('auth')->group(function () {
    Route::post('logout', [AuthenticatedSessionController::class, 'destroy'])
        ->name('logout');
});
