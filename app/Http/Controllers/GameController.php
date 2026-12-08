<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\Game;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Public pages: anyone can see the list and play games.
 */
class GameController extends Controller
{
    /**
     * Games per "page" on the home page (the "Show more" button loads the next one).
     */
    public const PER_PAGE = 12;

    /**
     * Allowed thumbnail types, by stored extension.
     */
    private const THUMBNAIL_TYPES = [
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'webp' => 'image/webp',
    ];

    /**
     * Home page: games as cards, with search (?q=) and category filter (?category=slug).
     */
    public function index(Request $request): Response
    {
        $search = Str::limit(trim($request->string('q')->toString()), 80, '');
        $categorySlug = Str::limit($request->string('category')->toString(), 50, '');

        $query = Game::query()
            ->with('categories')
            ->when($search !== '', function (Builder $query) use ($search): void {
                $query->where(function (Builder $query) use ($search): void {
                    $query->where('title', 'like', "%{$search}%")
                        ->orWhere('title_ja', 'like', "%{$search}%")
                        ->orWhere('description', 'like', "%{$search}%")
                        ->orWhere('description_ja', 'like', "%{$search}%");
                });
            })
            ->when($categorySlug !== '', function (Builder $query) use ($categorySlug): void {
                $query->whereHas('categories', fn (Builder $query) => $query->where('slug', $categorySlug));
            })
            ->latest()
            ->orderByDesc('id'); // stable order when games share a timestamp

        // "Show more": ?page=N shows the first N * PER_PAGE games, so a refresh
        // or a shared link shows exactly the same list. Thumbnails already
        // loaded stay in the browser cache; only a little JSON is resent.
        $page = max(1, min(100, $request->integer('page', 1)));
        $total = (clone $query)->count();

        $games = $query
            ->take($page * self::PER_PAGE)
            ->get()
            ->map(fn (Game $game) => self::present($game));

        return Inertia::render('Games/Index', [
            'games' => $games,
            'page' => $page,
            'hasMore' => $page * self::PER_PAGE < $total,
            'total' => $total,
            // Only categories that have at least one game are shown as filters.
            'categories' => Category::query()
                ->whereHas('games')
                ->withCount('games')
                ->orderBy('name')
                ->get(['id', 'name', 'slug']),
            'filters' => [
                'q' => $search,
                'category' => $categorySlug,
            ],
        ]);
    }

    /**
     * Game detail page with a Play button.
     */
    public function show(Game $game): Response
    {
        return Inertia::render('Games/Show', [
            'game' => self::present($game),
        ]);
    }

    /**
     * Play page: the arcade's top bar (HOME, full screen) with the game
     * inside a sandboxed iframe that loads it from the play subdomain.
     */
    public function play(Game $game): Response
    {
        return Inertia::render('Games/Play', [
            'game' => self::present($game),
        ]);
    }

    /**
     * Serve the optional screenshot from the private disk (images only).
     */
    public function thumbnail(Game $game): BinaryFileResponse
    {
        $disk = Storage::disk('local');
        $path = $game->thumbnail_path;
        $type = self::THUMBNAIL_TYPES[strtolower(pathinfo((string) $path, PATHINFO_EXTENSION))] ?? null;

        abort_if($path === null || $type === null || ! $disk->exists($path), 404);

        $response = response()->file($disk->path($path), [
            'Content-Type' => $type,
            'X-Content-Type-Options' => 'nosniff',
            // Even if opened directly, nothing in the image can run.
            'Content-Security-Policy' => "default-src 'none'; sandbox; frame-ancestors 'none'",
        ]);

        // The URL contains ?v=<updated_at>, so it can be cached for a long time.
        $response->headers->set('Cache-Control', 'public, max-age=604800, immutable');

        return $response;
    }

    /**
     * The fields the frontend needs. page_url is our play page (top bar +
     * iframe); play_url is the raw game on the play subdomain, e.g.
     * https://play.example.com/12, loaded inside that iframe. File paths are never sent.
     * Title and description are in the current language.
     *
     * @return array{id: int, title: string, description: string|null, categories: array<int, array{id: int, name: string, slug: string}>, page_url: string, play_url: string, thumbnail_url: string|null, created_at: string|null}
     */
    public static function present(Game $game): array
    {
        return [
            'id' => $game->id,
            'title' => $game->localizedTitle(),
            'description' => $game->localizedDescription(),
            'categories' => $game->categories
                ->map(fn (Category $category) => $category->only(['id', 'name', 'slug']))
                ->values()
                ->all(),
            'page_url' => route('games.play', ['game' => $game->id]),
            'play_url' => route('play.show', ['game' => $game->id]),
            'thumbnail_url' => $game->thumbnail_path
                ? route('games.thumbnail', ['game' => $game->id, 'v' => $game->updated_at?->timestamp])
                : null,
            'created_at' => $game->created_at?->toDateString(),
        ];
    }
}
