import { useTrans } from '@/lib/i18n';
import LanguageSwitch from '@/Components/LanguageSwitch';
import RiskConsentModal, { hasAgreedToRisk } from '@/Components/RiskConsentModal';
import { Game } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';

const MUTED_KEY = 'arcade_muted_v1';

/** The player's sound choice in this browser (storage may be blocked: then sound is on). */
function loadMuted(): boolean {
    try {
        return window.localStorage.getItem(MUTED_KEY) === 'yes';
    } catch {
        return false;
    }
}

function saveMuted(value: boolean): void {
    try {
        window.localStorage.setItem(MUTED_KEY, value ? 'yes' : 'no');
    } catch {
        // Private mode / blocked storage: the choice lasts for this page only.
    }
}

/**
 * Play page: our top bar (HOME, INFO, RESTART, SOUND, FULL screen) with the game in an iframe.
 *
 * SOUND talks to the game with postMessage: we send { arcade: 'sound', muted }
 * and the game answers { arcadeSound: 1, muted }. The button only appears
 * once a game answers, so games without sound (or uploads that don't know
 * the message) don't get a button that does nothing.
 *
 * The game is loaded from the play subdomain into an iframe with
 * sandbox="allow-scripts" (no allow-same-origin): it runs in an opaque
 * origin and cannot touch this page, its cookies or its storage. The play
 * subdomain also sends its own CSP sandbox, and frame-ancestors only
 * allows this site to frame it.
 */
export default function Play({ game }: { game: Game }) {
    const { t, locale } = useTrans();
    // null = not known yet (localStorage is only read in the browser)
    const [agreed, setAgreed] = useState<boolean | null>(null);
    const [fullscreen, setFullscreen] = useState(false);
    const [canFullscreen, setCanFullscreen] = useState(false);
    // Bumping the key gives React a brand-new iframe = the game starts over
    const [run, setRun] = useState(0);
    const [confirmRestart, setConfirmRestart] = useState(false);
    // Sound: the button only shows once the game answers (games without sound don't)
    const [soundSupported, setSoundSupported] = useState(false);
    const [muted, setMuted] = useState(false);
    const mutedRef = useRef(false);
    const stageRef = useRef<HTMLDivElement>(null);
    const frameRef = useRef<HTMLIFrameElement>(null);

    // The game answers { arcadeSound: 1, muted } (also after its own "M" key)
    useEffect(() => {
        mutedRef.current = loadMuted();
        setMuted(mutedRef.current);
        const onMessage = (e: MessageEvent) => {
            const data = e.data as { arcadeSound?: unknown; muted?: unknown } | null;
            if (!frameRef.current || e.source !== frameRef.current.contentWindow) {
                return;
            }
            if (!data || data.arcadeSound !== 1 || typeof data.muted !== 'boolean') {
                return;
            }
            setSoundSupported(true);
            setMuted(data.muted);
            mutedRef.current = data.muted;
            saveMuted(data.muted);
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    // "Sure?" goes back to "Restart" after 3 s
    useEffect(() => {
        if (!confirmRestart) {
            return;
        }
        const timer = window.setTimeout(() => setConfirmRestart(false), 3000);
        return () => window.clearTimeout(timer);
    }, [confirmRestart]);

    useEffect(() => {
        setAgreed(hasAgreedToRisk());
        setCanFullscreen(!!document.fullscreenEnabled);
        const onChange = () => setFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', onChange);
        return () => document.removeEventListener('fullscreenchange', onChange);
    }, []);

    const cancel = useCallback(() => router.visit(route('games.show', game.id)), [game.id]);

    // Keys go to the game without clicking it first
    const focusGame = () => frameRef.current?.focus();

    // The sandboxed frame has an opaque origin, so '*' is required (the message holds no secrets)
    const sendSound = (value: boolean) =>
        frameRef.current?.contentWindow?.postMessage({ arcade: 'sound', muted: value }, '*');

    const onFrameLoad = () => {
        setSoundSupported(false);
        sendSound(mutedRef.current);
        focusGame();
    };

    const toggleSound = () => {
        const next = !mutedRef.current;
        mutedRef.current = next;
        setMuted(next);
        saveMuted(next);
        sendSound(next);
        focusGame();
    };

    /**
     * Two taps (no browser dialog, which would leave full screen):
     * the first asks "Sure?", the second reloads the game.
     */
    const restart = () => {
        if (!confirmRestart) {
            setConfirmRestart(true);
            return;
        }
        setConfirmRestart(false);
        setRun((n) => n + 1);
    };

    const toggleFullscreen = () => {
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        } else {
            stageRef.current?.requestFullscreen().then(focusGame, () => {});
        }
    };

    return (
        <div ref={stageRef} className="flex h-screen flex-col bg-black supports-[height:100dvh]:h-dvh">
            <Head title={game.title} />

            <header className="flex items-center gap-2 border-b-4 border-black bg-nes-panel px-2 py-2">
                <Link href={route('games.index')} className="btn-ghost shrink-0 !px-3">
                    ◀ {t('Home')}
                </Link>
                <h1 className="min-w-0 flex-1 truncate font-pixel text-[10px] text-nes-yellow sm:text-xs">
                    {game.title}
                </h1>
                <Link
                    href={route('games.show', game.id)}
                    className="btn-ghost hidden shrink-0 !px-3 sm:inline-flex"
                >
                    {t('Info')}
                </Link>
                {agreed && (
                    <button
                        type="button"
                        onClick={restart}
                        className={(confirmRestart ? 'btn-danger' : 'btn-ghost') + ' shrink-0 !px-3'}
                        title={t('Start the game over (progress is lost)')}
                    >
                        {confirmRestart ? (
                            t('Sure?')
                        ) : (
                            <>
                                ↻<span className="hidden sm:inline"> {t('Restart')}</span>
                            </>
                        )}
                    </button>
                )}
                {soundSupported && (
                    <button
                        type="button"
                        onClick={toggleSound}
                        className={(muted ? 'btn-danger' : 'btn-ghost') + ' shrink-0 !px-3'}
                        aria-pressed={muted}
                        title={muted ? t('Sound is off - turn it on') : t('Turn the sound off')}
                    >
                        {muted ? t('Muted') : t('Sound')}
                    </button>
                )}
                <LanguageSwitch />
                {canFullscreen && (
                    <button
                        type="button"
                        onClick={toggleFullscreen}
                        className="btn-blue shrink-0 !px-3"
                        aria-pressed={fullscreen}
                    >
                        {fullscreen ? t('Exit full') : t('Full')}
                    </button>
                )}
            </header>

            <main className="relative min-h-0 flex-1">
                {agreed && (
                    <iframe
                        key={run}
                        ref={frameRef}
                        // The game reads its language from the hash and follows
                        // changes without reloading (built-in games)
                        src={game.play_url + '#lang=' + locale}
                        title={game.title}
                        sandbox="allow-scripts"
                        allow="fullscreen; autoplay"
                        referrerPolicy="no-referrer"
                        onLoad={onFrameLoad}
                        className="absolute inset-0 h-full w-full border-0 bg-black"
                    />
                )}
            </main>

            {agreed === false && (
                <RiskConsentModal
                    gameTitle={game.title}
                    onAgree={() => setAgreed(true)}
                    onCancel={cancel}
                />
            )}
        </div>
    );
}
