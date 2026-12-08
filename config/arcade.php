<?php

/*
|--------------------------------------------------------------------------
| Game Arcade settings
|--------------------------------------------------------------------------
|
| Always read these values with config('arcade.*'), never env() directly,
| because env() returns null once "php artisan config:cache" has run.
|
*/

return [

    /*
     | The main site (game list, admin, login). Host name only, no scheme/port.
     | Example: example.com   (local dev: localhost)
     */
    'main_domain' => env('APP_DOMAIN', 'localhost'),

    /*
     | The isolated domain that serves the raw game HTML. Host name only.
     | Example: play.example.com   (local dev: play.localhost)
     */
    'play_domain' => env('PLAY_DOMAIN', 'play.localhost'),

    /*
     | The single admin account, created by the DatabaseSeeder.
     */
    'admin_name' => env('ADMIN_NAME', 'Admin'),
    'admin_email' => env('ADMIN_EMAIL'),
    'admin_password' => env('ADMIN_PASSWORD'),

    /*
     | Folder (inside the private "local" disk => storage/app/private) for game files.
     */
    'games_folder' => 'games',

    /*
     | Folder (same private disk) for the optional screenshot thumbnails.
     */
    'thumbnails_folder' => 'thumbnails',

    /*
     | Maximum upload sizes in kilobytes.
     */
    'max_upload_kb' => 500,
    'max_thumbnail_kb' => 500,

    /*
    |--------------------------------------------------------------------------
    | Languages
    |--------------------------------------------------------------------------
    |
    | Languages of the 日本語 / EN switch (code => label). The default is
    | app.locale (APP_LOCALE, Japanese); English strings are the keys of
    | lang/ja.json, so English needs no JSON file.
    |
    */
    'locales' => [
        'ja' => '日本語',
        'en' => 'EN',
    ],

];
