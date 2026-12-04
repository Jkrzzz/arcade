import CategoryBadges from '@/Components/CategoryBadges';
import GameThumbnail from '@/Components/GameThumbnail';
import PlayButton from '@/Components/PlayButton';
import ArcadeLayout from '@/Layouts/ArcadeLayout';
import { Game } from '@/types';
import { Head, Link } from '@inertiajs/react';

/**
 * Public game detail page with a big Play button.
 */
export default function Show({ game }: { game: Game }) {
    return (
        <ArcadeLayout>
            <Head title={game.title} />

            <Link
                href={route('games.index')}
                className="mb-6 inline-block font-pixel text-[10px] text-nes-muted hover:text-nes-yellow"
            >
                ◀ BACK
            </Link>

            <article className="pixel-box p-6 sm:p-10">
                <GameThumbnail
                    title={game.title}
                    src={game.thumbnail_url}
                    className="mb-6 max-w-md"
                />

                <h1 className="font-pixel text-base leading-relaxed text-nes-blue sm:text-lg">
                    {game.title}
                </h1>

                {game.created_at && (
                    <p className="mt-2 text-xs text-nes-muted">
                        Added {game.created_at}
                    </p>
                )}

                <CategoryBadges
                    categories={game.categories}
                    linked
                    className="mt-4"
                />

                <p className="mt-6 whitespace-pre-line break-words text-nes-text">
                    {game.description || 'No description.'}
                </p>

                <div className="mt-8">
                    <PlayButton
                        href={game.page_url}
                        title={game.title}
                        className="text-xs"
                    />
                    <p className="mt-3 text-xs text-nes-muted">
                        Tip: FULL gives a bigger screen, ◀ HOME brings you back.
                    </p>
                </div>
            </article>
        </ArcadeLayout>
    );
}
