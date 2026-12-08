<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Http\UploadedFile;
use Illuminate\Translation\PotentiallyTranslatedString;

/**
 * Quick content check for uploaded game HTML.
 *
 * This is only a HELPER that catches obvious mistakes. The real protection
 * is the Content-Security-Policy sandbox sent by PlayController.
 *
 * Rejects the file if it contains:
 *  - <iframe>, <object> or <embed> tags
 *  - http:// or https:// inside a src="" or href="" attribute
 */
class SafeGameHtml implements ValidationRule
{
    /**
     * Run the validation rule.
     *
     * @param  Closure(string, ?string=): PotentiallyTranslatedString  $fail
     */
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! $value instanceof UploadedFile) {
            return;
        }

        $problem = self::problem((string) file_get_contents($value->getRealPath()));

        if ($problem !== null) {
            $fail($problem);
        }
    }

    /**
     * Describe what is wrong with the HTML, or null when it looks fine.
     * Also used by the DefaultGamesSeeder.
     */
    public static function problem(string $html): ?string
    {
        // <iframe ...>, <object ...>, <embed ...> (any case)
        if (preg_match('/<\s*(iframe|object|embed)\b/i', $html, $match)) {
            return __('The game must not contain <:tag> tags.', ['tag' => strtolower($match[1])]);
        }

        // src="http..."  href='https...'  src=http...  (any case, any spacing)
        if (preg_match('/\b(src|href)\s*=\s*["\']?\s*https?:\/\//i', $html)) {
            return __('The game must not load anything from http:// or https:// (src/href). Inline everything.');
        }

        return null;
    }
}
