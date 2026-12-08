<?php

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that is loaded on the first page visit.
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determine the current asset version.
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'auth' => [
                // Only send what the UI needs.
                'user' => $user ? ['id' => $user->id, 'name' => $user->name] : null,
            ],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
            ],
            ...self::localeProps(),
        ];
    }

    /**
     * Current language, the languages of the switch, and the UI strings
     * for the current language (English text => translation). Also used
     * by the error page, which can render without this middleware.
     *
     * @return array{locale: string, locales: array<string, string>, translations: array<string, string>}
     */
    public static function localeProps(): array
    {
        $locale = app()->getLocale();

        return [
            'locale' => $locale,
            'locales' => config('arcade.locales'),
            'translations' => self::translations($locale),
        ];
    }

    /**
     * Strings of lang/{locale}.json. English needs none: the English text
     * is the key, and the UI shows the key when there is no translation.
     *
     * @return array<string, string>
     */
    public static function translations(string $locale): array
    {
        static $cache = [];

        if (! isset($cache[$locale])) {
            $path = lang_path($locale.'.json');
            $cache[$locale] = is_file($path)
                ? (array) json_decode((string) file_get_contents($path), true, flags: JSON_THROW_ON_ERROR)
                : [];
        }

        return $cache[$locale];
    }
}
