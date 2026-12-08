<?php

namespace App\Http\Requests;

use App\Rules\SafeGameHtml;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Validates the "upload new game" form.
 */
class StoreGameRequest extends FormRequest
{
    /**
     * Only the logged-in admin may upload (the route also has "auth").
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:80'],
            'title_ja' => ['nullable', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:300'],
            'description_ja' => ['nullable', 'string', 'max:300'],
            'file' => ['required', ...self::fileRules()],
            'thumbnail' => ['nullable', ...self::thumbnailRules()],
            ...self::categoryRules(),
        ];
    }

    /**
     * Optional list of category IDs (the checkboxes).
     *
     * @return array<string, array<int, string>>
     */
    public static function categoryRules(): array
    {
        return [
            'categories' => ['nullable', 'array', 'max:20'],
            'categories.*' => ['integer', 'distinct', 'exists:categories,id'],
        ];
    }

    /**
     * Rules shared by create and edit:
     * .html / .htm only, HTML or plain-text content, max 500 KB, no dangerous tags.
     *
     * @return array<int, ValidationRule|string>
     */
    public static function fileRules(): array
    {
        return [
            'file',
            'extensions:html,htm',
            'mimetypes:text/html,text/plain',
            'max:'.config('arcade.max_upload_kb'),
            new SafeGameHtml,
        ];
    }

    /**
     * Optional screenshot: real PNG / JPG / WebP only (checked by content).
     * SVG is NOT allowed because it can contain scripts.
     *
     * @return array<int, string>
     */
    public static function thumbnailRules(): array
    {
        return [
            'file',
            'extensions:png,jpg,jpeg,webp',
            'mimetypes:image/png,image/jpeg,image/webp',
            'max:'.config('arcade.max_thumbnail_kb'),
            'dimensions:max_width=2000,max_height=2000',
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'file.extensions' => __('Only .html or .htm files are allowed.'),
            'file.mimetypes' => __('The file must be an HTML text file.'),
            'file.max' => __('The file may not be larger than :max KB.'),
            'thumbnail.extensions' => __('The thumbnail must be a PNG, JPG or WebP image.'),
            'thumbnail.mimetypes' => __('The thumbnail must be a PNG, JPG or WebP image.'),
            'thumbnail.max' => __('The thumbnail may not be larger than :max KB.'),
            'thumbnail.dimensions' => __('The thumbnail may be at most 2000 x 2000 pixels.'),
        ];
    }
}
