import { useTrans } from '@/lib/i18n';
import { captureGameplay, loadGame } from '@/lib/thumbnailCapture';
import { Game } from '@/types';
import { router } from '@inertiajs/react';
import { useRef, useState } from 'react';

type Row = { id: number; title: string; status: 'waiting' | 'working' | 'done' | 'skipped'; note?: string };

const REASONS: Record<string, string> = {
    'no-canvas': 'no <canvas> in this game',
    blank: 'screen stayed empty',
    timeout: 'game did not answer',
    failed: 'capture failed',
};

/** Laravel's CSRF cookie, sent back as a header for fetch() requests. */
function xsrfToken(): string {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}

/**
 * "Auto thumbnails" tool: plays every game for ~3 s in a sandboxed preview,
 * snapshots it and saves the picture as the game's thumbnail.
 * The preview must stay visible: browsers pause hidden game frames.
 */
export default function BulkThumbnails({
    games,
    onClose,
}: {
    games: Game[];
    onClose: () => void;
}) {
    const frameRef = useRef<HTMLIFrameElement>(null);
    const stopRef = useRef(false);
    const [onlyMissing, setOnlyMissing] = useState(true);
    const [running, setRunning] = useState(false);
    const [finished, setFinished] = useState(false);
    const [rows, setRows] = useState<Row[]>([]);
    const { t } = useTrans();

    const queue = games.filter((g) => !onlyMissing || !g.thumbnail_url);

    const update = (id: number, change: Partial<Row>) =>
        setRows((list) => list.map((r) => (r.id === id ? { ...r, ...change } : r)));

    async function processGame(game: Game, frame: HTMLIFrameElement) {
        update(game.id, { status: 'working' });
        try {
            const source = await fetch(route('admin.games.source', game.id), {
                credentials: 'same-origin',
                headers: { Accept: 'text/plain' },
            });
            if (!source.ok) {
                throw new Error(t('could not load the game'));
            }
            await loadGame(frame, await source.text());
            const result = await captureGameplay(frame);
            if ('error' in result) {
                update(game.id, { status: 'skipped', note: t(REASONS[result.error]) });
                return;
            }
            const form = new FormData();
            form.append('thumbnail', result.file);
            const saved = await fetch(route('admin.games.thumbnail', game.id), {
                method: 'POST',
                body: form,
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-XSRF-TOKEN': xsrfToken(),
                },
            });
            if (!saved.ok) {
                throw new Error(t('save failed (:status)', { status: saved.status }));
            }
            update(game.id, { status: 'done' });
        } catch (e) {
            update(game.id, { status: 'skipped', note: e instanceof Error ? e.message : t('error') });
        }
    }

    async function start() {
        const frame = frameRef.current;
        if (!frame || !queue.length) {
            return;
        }
        stopRef.current = false;
        setRunning(true);
        setFinished(false);
        setRows(queue.map((g) => ({ id: g.id, title: g.title, status: 'waiting' })));
        for (const game of queue) {
            if (stopRef.current) {
                break;
            }
            await processGame(game, frame);
        }
        frame.srcdoc = '';
        setRunning(false);
        setFinished(true);
        router.reload({ only: ['games'] });
    }

    const done = rows.filter((r) => r.status === 'done').length;
    const handled = rows.filter((r) => r.status === 'done' || r.status === 'skipped').length;
    const current = rows.find((r) => r.status === 'working');

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="bulk-title"
                className="pixel-box flex max-h-full w-full max-w-2xl flex-col overflow-hidden p-5"
            >
                <h2 id="bulk-title" className="font-pixel text-sm text-nes-yellow">
                    {t('AUTO THUMBNAILS')}
                </h2>
                <p className="mt-3 text-sm text-nes-muted">
                    {t('Each game is started in the preview below, plays for about 3 seconds and is snapshotted. Keep this window open and visible until it finishes (about 4 seconds per game).')}
                </p>

                {!running && !finished && (
                    <div className="mt-4 space-y-2 text-sm">
                        <label className="flex items-center gap-2">
                            <input
                                type="radio"
                                checked={onlyMissing}
                                onChange={() => setOnlyMissing(true)}
                            />
                            {t('Only games without a thumbnail (:count)', { count: games.filter((g) => !g.thumbnail_url).length })}
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="radio"
                                checked={!onlyMissing}
                                onChange={() => setOnlyMissing(false)}
                            />
                            {t('All games, replace existing thumbnails (:count)', { count: games.length })}
                        </label>
                    </div>
                )}

                <div className="mt-4 aspect-video w-full max-w-md self-center overflow-hidden border-4 border-black bg-black">
                    <iframe
                        ref={frameRef}
                        sandbox="allow-scripts"
                        referrerPolicy="no-referrer"
                        title={t('Game preview for thumbnails')}
                        className="h-full w-full"
                    />
                </div>

                {rows.length > 0 && (
                    <>
                        <p className="mt-3 font-pixel text-[10px] text-nes-text">
                            {t(':done/:total DONE', { done: handled, total: rows.length })}
                            {current ? ' · ' + current.title.toUpperCase() : ''}
                        </p>
                        <div className="mt-2 h-2 w-full bg-nes-bg">
                            <div
                                className="h-full bg-nes-green transition-all"
                                style={{ width: `${(handled / rows.length) * 100}%` }}
                            />
                        </div>
                        <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto text-xs">
                            {rows.map((r) => (
                                <li key={r.id} className="flex justify-between gap-3">
                                    <span className="truncate text-nes-text">{r.title}</span>
                                    <span
                                        className={
                                            r.status === 'done'
                                                ? 'text-nes-green'
                                                : r.status === 'skipped'
                                                  ? 'text-nes-yellow'
                                                  : r.status === 'working'
                                                    ? 'animate-pulse text-nes-blue'
                                                    : 'text-nes-muted'
                                        }
                                    >
                                        {r.status === 'done' ? '✔ ' + t('saved') : r.status === 'skipped' ? '✖ ' + (r.note ?? t('skipped')) : r.status === 'working' ? t('capturing…') : t('waiting')}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </>
                )}

                {finished && (
                    <p className="mt-3 text-sm text-nes-green">
                        {t('Finished: :count thumbnail(s) saved.', { count: done })}
                    </p>
                )}

                <div className="mt-5 flex justify-end gap-3">
                    {running ? (
                        <button
                            type="button"
                            className="btn-danger"
                            onClick={() => { stopRef.current = true; }}
                        >
                            {t('Stop after this game')}
                        </button>
                    ) : (
                        <>
                            <button type="button" className="btn-ghost" onClick={onClose}>
                                {t('Close')}
                            </button>
                            {!finished && (
                                <button
                                    type="button"
                                    className="btn-primary"
                                    disabled={!queue.length}
                                    onClick={start}
                                >
                                    ▶ {t('Start (:count)', { count: queue.length })}
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
