import ArcadeLayout from '@/Layouts/ArcadeLayout';
import { useTrans } from '@/lib/i18n';
import { Head, Link } from '@inertiajs/react';

/** Arcade-style text per HTTP status (English keys, translated with t()). */
const MESSAGES: Record<number, { tagline: string; title: string; description: string }> = {
    403: {
        tagline: 'NO ENTRY',
        title: 'Access denied',
        description: 'You do not have permission to open this page.',
    },
    404: {
        tagline: 'STAGE NOT FOUND',
        title: 'Page not found',
        description: 'This page does not exist. It may have been moved or deleted.',
    },
    419: {
        tagline: 'TIME UP',
        title: 'Page expired',
        description: 'The page was open for too long. Reload it and try again.',
    },
    429: {
        tagline: 'SLOW DOWN',
        title: 'Too many requests',
        description: 'Please wait a moment, then try again.',
    },
    500: {
        tagline: 'GAME OVER',
        title: 'Server error',
        description: 'Something went wrong on our side. Please try again later.',
    },
    503: {
        tagline: 'PLEASE WAIT',
        title: 'Under maintenance',
        description: 'The arcade is being serviced. Please come back soon.',
    },
};

/**
 * Error page for 403 / 404 / 419 / 429 / 500 / 503, rendered by the
 * exception handler in bootstrap/app.php (in the visitor's language).
 */
export default function ErrorPage({ status }: { status: number }) {
    const { t } = useTrans();
    const message = MESSAGES[status] ?? MESSAGES[500];
    const canRetry = status === 419 || status === 429 || status === 500 || status === 503;

    return (
        <ArcadeLayout>
            <Head title={`${status} ${t(message.title)}`} />

            <section className="pixel-box mx-auto max-w-xl p-8 text-center sm:p-12">
                <p
                    className="font-pixel text-5xl text-nes-yellow drop-shadow-[4px_4px_0_#000] sm:text-6xl"
                    aria-hidden="true"
                >
                    {status}
                </p>

                <p className="mt-6 font-pixel text-xs text-nes-red">
                    {t(message.tagline)}
                </p>

                <h1 className="mt-6 font-pixel text-sm leading-relaxed text-nes-text sm:text-base">
                    {t(message.title)}
                </h1>

                <p className="mt-4 text-sm text-nes-muted">
                    {t(message.description)}
                </p>

                <p className="mt-8 animate-pulse font-pixel text-[10px] text-nes-yellow">
                    {t('CONTINUE?')}
                </p>

                <div className="mt-4 flex flex-wrap justify-center gap-3">
                    <Link href={route('games.index')} className="btn-primary">
                        ◀ {t('Back to games')}
                    </Link>
                    {canRetry && (
                        <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => window.location.reload()}
                        >
                            ↻ {t('Try again')}
                        </button>
                    )}
                </div>
            </section>
        </ArcadeLayout>
    );
}
