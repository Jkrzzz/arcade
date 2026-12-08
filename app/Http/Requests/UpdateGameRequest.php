<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Validates the "edit game" form. The game file and the thumbnail are
 * optional here: leave them empty to keep the current ones.
 */
class UpdateGameRequest extends FormRequest
{
    /**
     * Only the logged-in admin may edit (the route also has "auth").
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
            'file' => ['nullable', ...StoreGameRequest::fileRules()],
            'thumbnail' => ['nullable', ...StoreGameRequest::thumbnailRules()],
            'remove_thumbnail' => ['boolean'],
            ...StoreGameRequest::categoryRules(),
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return (new StoreGameRequest)->messages();
    }
}
