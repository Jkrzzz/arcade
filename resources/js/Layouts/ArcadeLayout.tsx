import { Link, usePage } from '@inertiajs/react';
import { PropsWithChildren } from 'react';

/**
 * Main layout for every page: header with navigation, flash message,
 * page content, and the "made with AI" note in the footer.
 */
export default function ArcadeLayout({ children }: PropsWithChildren) {
    const { auth, flash } = usePage().props;

    return (
        <div className="flex min-h-screen flex-col">
            {/* Header */}
            <header className="border-b-4 border-black bg-nes-panel">
                <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4">
                    <Link
                        href={route('games.index')}
                        className="flex items-center gap-3 font-pixel text-sm text-nes-yellow drop-shadow-[2px_2px_0_#000] sm:text-base"
                    >
                        <img
                            src="/favicon.svg"
                            alt=""
                            width={32}
                            height={32}
                            className="h-8 w-8 [image-rendering:pixelated]"
                        />
                        GAME ARCADE
                    </Link>

                    <nav className="flex flex-wrap items-center gap-3">
                        <Link href={route('games.index')} className="btn-ghost">
                            Games
                        </Link>

                        {auth.user ? (
                            <>
                                <Link
                                    href={route('admin.games.index')}
                                    className="btn-blue"
                                >
                                    Admin
                                </Link>
                                <Link
                                    href={route('admin.categories.index')}
                                    className="btn-blue"
                                >
                                    Categories
                                </Link>
                                <Link
                                    href={route('logout')}
                                    method="post"
                                    as="button"
                                    className="btn-ghost"
                                >
                                    Logout
                                </Link>
                            </>
                        ) : (
                            <Link href={route('login')} className="btn-ghost">
                                Login
                            </Link>
                        )}
                    </nav>
                </div>
            </header>

            {/* Flash message after create / update / delete */}
            {flash.success && (
                <div className="mx-auto mt-6 w-full max-w-5xl px-4">
                    <p className="border-4 border-black bg-nes-green px-4 py-3 font-pixel text-[10px] text-black shadow-pixel">
                        ▶ {flash.success}
                    </p>
                </div>
            )}

            {/* Page content */}
            <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
                {children}
            </main>

            {/* Footer with the safety note */}
            <footer className="border-t-4 border-black bg-nes-panel">
                <p className="mx-auto max-w-5xl px-4 py-4 text-center text-xs text-nes-muted">
                    ⚠ Games are made with AI. Play at your own risk.
                </p>
            </footer>
        </div>
    );
}
