import { useTrans } from '@/lib/i18n';
import CategoryBadges from '@/Components/CategoryBadges';
import GameThumbnail from '@/Components/GameThumbnail';
import PlayButton from '@/Components/PlayButton';
import ArcadeLayout from '@/Layouts/ArcadeLayout';
import { Category, Game } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

interface Filters {
    q: string;
    category: string;
}

/**
 * Public home page: search box, category filter and game cards.
 * Filters live in the URL (?q=...&category=...), so results can be shared.
 */
export default function Index({
    games,
    categories,
    filters,
    page,
    hasMore,
    total,
}: {
    games: Game[];
    categories: Category[];
    filters: Filters;
    page: number;
    hasMore: boolean;
    total: number;
}) {
    const [search, setSearch] = useState(filters.q);
    const [loading, setLoading] = useState<'filter' | 'more' | null>(null);
    const firstRender = useRef(true);
    const { t } = useTrans();

    // Reload the list (empty values are left out of the URL).
    // Only the game list is fetched again, not the whole page.
    const visit = (next: Filters, nextPage: number, kind: 'filter' | 'more') => {
        router.get(
            route('games.index'),
            {
                q: next.q.trim() || undefined,
                category: next.category || undefined,
                page: nextPage > 1 ? nextPage : undefined,
            },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                only: ['games', 'filters', 'page', 'hasMore', 'total'],
                onStart: () => setLoading(kind),
                onFinish: () => setLoading(null),
            },
        );
    };

    const applyFilters = (next: Filters) => visit(next, 1, 'filter');
    const showMore = () => visit({ q: search, category: filters.category }, page + 1, 'more');

    // Search while typing, 300 ms after the last key
    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;
            return;
        }
        const timer = window.setTimeout(
            () => applyFilters({ q: search, category: filters.category }),
            300,
        );
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const chooseCategory = (slug: string) =>
        applyFilters({ q: search, category: slug });

    const isFiltered = filters.q !== '' || filters.category !== '';

    const chipClass = (active: boolean) =>
        'border-4 border-black px-3 py-2 font-pixel text-[9px] uppercase shadow-pixel-sm ' +
        (active
            ? 'bg-nes-yellow text-black'
            : 'bg-nes-panel text-nes-text hover:bg-nes-line');

    return (
        <ArcadeLayout>
            <Head title={t('Games')} />

            <h1 className="mb-6 font-pixel text-lg text-nes-text sm:text-xl">
                {t('SELECT GAME')}
            </h1>

            {/* Search */}
            <div className="mb-4">
                <label htmlFor="search" className="sr-only">
                    {t('Search games')}
                </label>
                <input
                    id="search"
                    type="search"
                    value={search}
                    maxLength={80}
                    placeholder={t('Search games…')}
                    className="pixel-input"
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>

            {/* Category filter */}
            {categories.length > 0 && (
                <div
                    className="mb-8 flex flex-wrap gap-2"
                    role="group"
                    aria-label={t('Filter by category')}
                >
                    <button
                        type="button"
                        className={chipClass(filters.category === '')}
                        aria-pressed={filters.category === ''}
                        onClick={() => chooseCategory('')}
                    >
                        {t('All')}
                    </button>
                    {categories.map((category) => (
                        <button
                            key={category.id}
                            type="button"
                            className={chipClass(filters.category === category.slug)}
                            aria-pressed={filters.category === category.slug}
                            onClick={() => chooseCategory(category.slug)}
                        >
                            {t(category.name)}
                            <span className="ml-1 opacity-60">
                                {category.games_count}
                            </span>
                        </button>
                    ))}
                </div>
            )}

            {games.length === 0 ? (
                // Empty states
                <div className="pixel-box p-10 text-center">
                    {isFiltered ? (
                        <>
                            <p className="font-pixel text-sm text-nes-muted">
                                {t('No games found')}
                            </p>
                            <button
                                type="button"
                                className="btn-ghost mt-6"
                                onClick={() => {
                                    setSearch('');
                                    applyFilters({ q: '', category: '' });
                                }}
                            >
                                {t('Clear filters')}
                            </button>
                        </>
                    ) : (
                        <>
                            <p className="font-pixel text-sm text-nes-muted">
                                {t('No games yet')}
                            </p>
                            <p className="mt-4 animate-pulse font-pixel text-[10px] text-nes-yellow">
                                {t('INSERT COIN')}
                            </p>
                        </>
                    )}
                </div>
            ) : (
                <>
                <p className="mb-4 text-xs text-nes-muted" aria-live="polite">
                    {loading === 'filter' ? (
                        <span className="animate-pulse text-nes-yellow">{t('LOADING…')}</span>
                    ) : (
                        t('Showing :shown of :total games', { shown: games.length, total })
                    )}
                </p>
                <ul
                    className={
                        'grid gap-6 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ' +
                        (loading === 'filter' ? 'opacity-50' : '')
                    }
                >
                    {games.map((game) => (
                        <li
                            key={game.id}
                            className="pixel-box flex flex-col p-5"
                        >
                            <Link
                                href={route('games.show', game.id)}
                                className="mb-4 block transition-transform hover:-translate-y-1"
                                tabIndex={-1}
                            >
                                <GameThumbnail
                                    title={game.title}
                                    src={game.thumbnail_url}
                                />
                            </Link>

                            <Link
                                href={route('games.show', game.id)}
                                className="font-pixel text-xs leading-relaxed text-nes-blue hover:text-nes-yellow"
                            >
                                {game.title}
                            </Link>

                            <CategoryBadges
                                categories={game.categories}
                                className="mt-2"
                            />

                            <p className="mt-3 flex-1 break-words text-sm text-nes-muted">
                                {game.description || t('No description.')}
                            </p>

                            <div className="mt-5 flex gap-3">
                                <PlayButton href={game.page_url} title={game.title} />
                                <Link
                                    href={route('games.show', game.id)}
                                    className="btn-ghost"
                                >
                                    {t('Info')}
                                </Link>
                            </div>
                        </li>
                    ))}

                    {/* Placeholder cards while the next games load */}
                    {loading === 'more' &&
                        Array.from({ length: 3 }, (_, i) => (
                            <li
                                key={'skeleton-' + i}
                                className="pixel-box flex animate-pulse flex-col p-5"
                                aria-hidden="true"
                            >
                                <div className="aspect-video w-full border-4 border-black bg-nes-line" />
                                <div className="mt-4 h-3 w-2/3 bg-nes-line" />
                                <div className="mt-3 h-2 w-full bg-nes-line" />
                                <div className="mt-2 h-2 w-4/5 bg-nes-line" />
                                <div className="mt-5 h-8 w-24 bg-nes-line" />
                            </li>
                        ))}
                </ul>

                {hasMore && (
                    <div className="mt-8 flex flex-col items-center gap-2">
                        <button
                            type="button"
                            className="btn-blue"
                            onClick={showMore}
                            disabled={loading !== null}
                        >
                            {loading === 'more' ? (
                                <span className="animate-pulse">{t('LOADING…')}</span>
                            ) : (
                                <>▼ {t('Show more')}</>
                            )}
                        </button>
                        <p className="text-xs text-nes-muted">
                            {t(':count more game(s)', { count: total - games.length })}
                        </p>
                    </div>
                )}
                </>
            )}
        </ArcadeLayout>
    );
}
