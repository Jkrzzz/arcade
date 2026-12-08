<?php

namespace App\Http\Requests;

use App\Models\Category;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Validates creating and renaming a category.
 */
class CategoryRequest extends FormRequest
{
    /**
     * Only the logged-in admin (the route also has "auth").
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
        /** @var Category|null $category */
        $category = $this->route('category');

        return [
            'name' => [
                'required',
                'string',
                'max:40',
                Rule::unique('categories', 'name')->ignore($category?->id),
            ],
        ];
    }

    /**
     * The slug (used in ?category=...) must not be empty or taken either,
     * e.g. "Two Player" and "two-player" would both become "two-player".
     *
     * @return array<int, callable>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->has('name')) {
                    return;
                }

                /** @var Category|null $category */
                $category = $this->route('category');
                $slug = Str::slug((string) $this->input('name'));

                if ($slug === '') {
                    $validator->errors()->add('name', __('The name must contain letters or numbers (A-Z, 0-9).'));

                    return;
                }

                $taken = Category::query()
                    ->where('slug', $slug)
                    ->when($category, fn ($query) => $query->whereKeyNot($category->id))
                    ->exists();

                if ($taken) {
                    $validator->errors()->add('name', __('A category with a very similar name already exists.'));
                }
            },
        ];
    }
}
