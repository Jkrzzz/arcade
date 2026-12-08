<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Controllers\GameController as PublicGameController;
use App\Http\Requests\StoreGameRequest;
use App\Http\Requests\UpdateGameRequest;
use App\Models\Category;
use App\Models\Game;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Admin CRUD for games. All routes are behind the "auth" middleware.
 */
class GameController extends Controller
{
    /**
     * Admin list with Edit and Delete buttons.
     */
    public function index(): Response
    {
        $games = Game::query()
            ->with('categories')
            ->latest()
            ->get()
            ->map(fn (Game $game) => PublicGameController::present($game));

        return Inertia::render('Admin/Games/Index', [
            'games' => $games,
        ]);
    }

    /**
     * Upload form.
     */
    public function create(): Response
    {
        return Inertia::render('Admin/Games/Create', [
            ...self::limits(),
            'categories' => self::categoryOptions(),
        ]);
    }

    /**
     * Save a new game: file goes to storage/app/private/games/<ulid>.html,
     * the optional screenshot to storage/app/private/thumbnails/<ulid>.<ext>.
     */
    public function store(StoreGameRequest $request): RedirectResponse
    {
        $game = Game::create([
            ...self::texts($request->validated()),
            'file_path' => Game::storeGameFile($request->file('file')),
            'thumbnail_path' => $request->hasFile('thumbnail')
                ? Game::storeThumbnail($request->file('thumbnail'))
                : null,
        ]);

        $game->categories()->sync($request->validated('categories', []));

        return redirect()
            ->route('admin.games.index')
            ->with('success', __('Game uploaded.'));
    }

    /**
     * Edit form.
     */
    public function edit(Game $game): Response
    {
        return Inertia::render('Admin/Games/Edit', [
            'game' => PublicGameController::present($game),
            // The form edits both languages, so it gets the stored texts as they are.
            'texts' => $game->only(['title', 'title_ja', 'description', 'description_ja']),
            'sourceUrl' => route('admin.games.source', $game),
            ...self::limits(),
            'categories' => self::categoryOptions(),
        ]);
    }

    /**
     * Update title/description, and optionally replace the game file and/or
     * replace or remove the thumbnail. New files are saved first; old files
     * are deleted only after the row is saved.
     */
    public function update(UpdateGameRequest $request, Game $game): RedirectResponse
    {
        $oldFiles = [];

        $game->fill(self::texts($request->validated()));

        if ($request->hasFile('file')) {
            $oldFiles[] = $game->file_path;
            $game->file_path = Game::storeGameFile($request->file('file'));
        }

        if ($request->hasFile('thumbnail')) {
            $oldFiles[] = $game->thumbnail_path;
            $game->thumbnail_path = Game::storeThumbnail($request->file('thumbnail'));
        } elseif ($request->boolean('remove_thumbnail')) {
            $oldFiles[] = $game->thumbnail_path;
            $game->thumbnail_path = null;
        }

        $game->save();
        $game->categories()->sync($request->validated('categories', []));

        foreach ($oldFiles as $path) {
            Game::deleteStoredFile($path);
        }

        return redirect()
            ->route('admin.games.index')
            ->with('success', __('Game updated.'));
    }

    /**
     * Delete the files (game + thumbnail) AND the database row.
     */
    public function destroy(Game $game): RedirectResponse
    {
        $game->deleteFiles();
        $game->delete();

        return redirect()
            ->route('admin.games.index')
            ->with('success', __('Game deleted.'));
    }

    /**
     * The game's HTML as PLAIN TEXT (never rendered here). The edit page loads
     * it into a sandboxed preview to auto-capture a thumbnail.
     */
    public function source(Game $game): HttpResponse
    {
        $disk = Storage::disk('local');

        abort_unless($disk->exists($game->file_path), 404);

        return response($disk->get($game->file_path), 200, [
            'Content-Type' => 'text/plain; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; sandbox; frame-ancestors 'none'",
            'Cache-Control' => 'no-store',
        ]);
    }

    /**
     * Replace only the thumbnail (JSON). Used by the bulk "Auto thumbnails" tool.
     */
    public function storeThumbnail(Request $request, Game $game): JsonResponse
    {
        $request->validate(
            ['thumbnail' => ['required', ...StoreGameRequest::thumbnailRules()]],
            (new StoreGameRequest)->messages(),
        );

        $oldPath = $game->thumbnail_path;
        $game->thumbnail_path = Game::storeThumbnail($request->file('thumbnail'));
        $game->save();
        Game::deleteStoredFile($oldPath);

        return response()->json([
            'thumbnail_url' => PublicGameController::present($game)['thumbnail_url'],
        ]);
    }

    /**
     * All categories for the checkboxes.
     *
     * @return array<int, array{id: int, name: string, slug: string}>
     */
    private static function categoryOptions(): array
    {
        return Category::query()
            ->orderBy('name')
            ->get(['id', 'name', 'slug'])
            ->map(fn (Category $category) => $category->only(['id', 'name', 'slug']))
            ->all();
    }

    /**
     * Title and description in both languages from the validated form
     * (an empty Japanese field is stored as null).
     *
     * @param  array<string, mixed>  $validated
     * @return array{title: string, title_ja: string|null, description: string|null, description_ja: string|null}
     */
    private static function texts(array $validated): array
    {
        return [
            'title' => $validated['title'],
            'title_ja' => $validated['title_ja'] ?? null,
            'description' => $validated['description'] ?? null,
            'description_ja' => $validated['description_ja'] ?? null,
        ];
    }

    /**
     * Upload limits shown in the forms.
     *
     * @return array{maxUploadKb: int, maxThumbnailKb: int}
     */
    private static function limits(): array
    {
        return [
            'maxUploadKb' => config('arcade.max_upload_kb'),
            'maxThumbnailKb' => config('arcade.max_thumbnail_kb'),
        ];
    }
}
