import { useTrans } from '@/lib/i18n';
import CategoryBadges from '@/Components/CategoryBadges';
import GameThumbnail from '@/Components/GameThumbnail';
import PlayButton from '@/Components/PlayButton';
import ArcadeLayout from '@/Layouts/ArcadeLayout';
import { Game } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import BulkThumbnails from '@/Components/BulkThumbnails';

/**
 * Admin list: every game with Edit and Delete buttons.
 */
export default function Index({ games }: { games: Game[] }) {
    const [bulkOpen, setBulkOpen] = useState(false);
    const { t } = useTrans();

    // Ask first, then send DELETE /admin/games/{id}
    const destroy = (game: Game) => {
        if (confirm(t('Delete ":title"? This also deletes the file.', { title: game.title }))) {
            router.delete(route('admin.games.destroy', game.id), {
                preserveScroll: true,
            });
        }
    };

    return (
        <ArcadeLayout>
            <Head title={t('Admin - Games')} />

            <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <h1 className="font-pixel text-lg">{t('ADMIN: GAMES')}</h1>
                <div className="flex flex-wrap gap-3">
                    {games.length > 0 && (
                        <button
                            type="button"
                            className="btn-blue"
                            onClick={() => setBulkOpen(true)}
                        >
                            ⚙ {t('Auto thumbnails')}
                        </button>
                    )}
                    <Link href={route('admin.games.create')} className="btn-primary">
                        + {t('Upload game')}
                    </Link>
                </div>
            </div>

            {bulkOpen && (
                <BulkThumbnails games={games} onClose={() => setBulkOpen(false)} />
            )}

            {games.length === 0 ? (
                <div className="pixel-box p-10 text-center">
                    <p className="font-pixel text-sm text-nes-muted">
                        {t('No games yet')}
                    </p>
                </div>
            ) : (
                <ul className="space-y-4">
                    {games.map((game) => (
                        <li
                            key={game.id}
                            className="pixel-box flex flex-col gap-4 p-4 sm:flex-row sm:items-center"
                        >
                            <GameThumbnail
                                title={game.title}
                                src={game.thumbnail_url}
                                className="w-full shrink-0 sm:w-32"
                            />

                            <div className="min-w-0 flex-1">
                                <p className="font-pixel text-xs leading-relaxed text-nes-blue">
                                    #{game.id} {game.title}
                                </p>
                                <p className="mt-1 truncate text-sm text-nes-muted">
                                    {game.description || t('No description.')}
                                </p>
                                <CategoryBadges
                                    categories={game.categories}
                                    className="mt-2"
                                />
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <PlayButton href={game.page_url} title={game.title} />
                                <Link
                                    href={route('admin.games.edit', game.id)}
                                    className="btn-blue"
                                >
                                    {t('Edit')}
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => destroy(game)}
                                    className="btn-danger"
                                >
                                    {t('Delete')}
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </ArcadeLayout>
    );
}
