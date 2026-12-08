<?php

namespace App\Models;

use Database\Factories\GameFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * One uploaded single-file HTML game.
 *
 * @property int $id
 * @property string $title
 * @property string|null $title_ja Japanese title (optional)
 * @property string|null $description
 * @property string|null $description_ja Japanese description (optional)
 * @property string $file_path Path inside the private "local" disk, e.g. games/01J....html
 * @property string|null $thumbnail_path Optional screenshot, e.g. thumbnails/01J....png
 */
#[Fillable(['title', 'title_ja', 'description', 'description_ja', 'file_path', 'thumbnail_path'])]
#[Hidden(['file_path', 'thumbnail_path'])]
class Game extends Model
{
    /** @use HasFactory<GameFactory> */
    use HasFactory;

    /**
     * Title in the current language: the Japanese one on the Japanese
     * site when it is set, otherwise the English one.
     */
    public function localizedTitle(): string
    {
        return app()->getLocale() === 'ja' && filled($this->title_ja) ? $this->title_ja : $this->title;
    }

    /**
     * Description in the current language (same rule as the title).
     */
    public function localizedDescription(): ?string
    {
        return app()->getLocale() === 'ja' && filled($this->description_ja) ? $this->description_ja : $this->description;
    }

    /**
     * @return BelongsToMany<Category, $this>
     */
    public function categories(): BelongsToMany
    {
        return $this->belongsToMany(Category::class)->orderBy('name');
    }

    /**
     * Save an uploaded game on the PRIVATE disk (storage/app/private/games)
     * under a random ULID name, and return the stored path.
     * The original file name is never used.
     */
    public static function storeGameFile(UploadedFile $file): string
    {
        $fileName = Str::lower((string) Str::ulid()).'.html';

        return $file->storeAs(config('arcade.games_folder'), $fileName, 'local');
    }

    /**
     * Save an uploaded screenshot on the PRIVATE disk
     * (storage/app/private/thumbnails) under a random ULID name.
     * The extension comes from the file CONTENT (png/jpg/webp), not the client.
     */
    public static function storeThumbnail(UploadedFile $file): string
    {
        $fileName = Str::lower((string) Str::ulid()).'.'.$file->guessExtension();

        return $file->storeAs(config('arcade.thumbnails_folder'), $fileName, 'local');
    }

    /**
     * Delete one file from the private disk (ignores empty / missing paths).
     */
    public static function deleteStoredFile(?string $path): void
    {
        if (filled($path) && Storage::disk('local')->exists($path)) {
            Storage::disk('local')->delete($path);
        }
    }

    /**
     * Delete the game file and the thumbnail of this game.
     */
    public function deleteFiles(): void
    {
        self::deleteStoredFile($this->file_path);
        self::deleteStoredFile($this->thumbnail_path);
    }
}
