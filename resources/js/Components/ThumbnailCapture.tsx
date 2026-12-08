import { useTrans } from '@/lib/i18n';
import {
    captureFrom,
    captureGameplay,
    CaptureResult,
    loadGame,
} from '@/lib/thumbnailCapture';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Game preview on the upload / edit form. Shortly after the game loads it
 * presses START, lets it play ~3 s and takes a snapshot automatically.
 * The admin can also play in the preview and press "Capture now".
 *
 * Games that draw with HTML elements instead of a <canvas> cannot be
 * captured: then the admin can upload a screenshot by hand.
 */

type Status = 'loading' | 'running' | 'capturing' | 'captured' | 'no-canvas' | 'blank' | 'failed' | 'timeout';

const STATUS_TEXT: Record<Status, string> = {
    loading: 'Loading game…',
    running: 'Running. Click the game to play, then press Capture now.',
    capturing: 'Starting the game and taking a snapshot…',
    captured: '✔ Snapshot taken. Press Capture now again for a different moment.',
    'no-canvas':
        "This game has no <canvas>, so it can't be captured. Upload a screenshot instead (or the pixel sprite is used).",
    blank: 'The screen is still empty. Start the game, then press Capture now.',
    failed: 'Capture failed. Try again, or upload a screenshot instead.',
    timeout: 'The game did not answer. Try Capture now, or upload a screenshot.',
};

export default function ThumbnailCapture({
    html,
    autoCapture,
    onCapture,
}: {
    /** The game's HTML source */
    html: string;
    /** Take a snapshot automatically after the game loads */
    autoCapture: boolean;
    onCapture: (file: File) => void;
}) {
    const frameRef = useRef<HTMLIFrameElement>(null);
    const onCaptureRef = useRef(onCapture);
    const autoCaptureRef = useRef(autoCapture);
    const [status, setStatus] = useState<Status>('loading');
    const { t } = useTrans();

    onCaptureRef.current = onCapture;
    autoCaptureRef.current = autoCapture;

    const handleResult = useCallback((result: CaptureResult) => {
        if ('file' in result) {
            onCaptureRef.current(result.file);
            setStatus('captured');
        } else {
            setStatus(result.error);
        }
    }, []);

    // (Re)load the game whenever the HTML changes, then auto-capture
    useEffect(() => {
        const frame = frameRef.current;
        if (!frame) {
            return;
        }
        let cancelled = false;
        setStatus('loading');
        loadGame(frame, html).then(async () => {
            if (cancelled) {
                return;
            }
            if (!autoCaptureRef.current) {
                setStatus('running');
                return;
            }
            setStatus('capturing');
            const result = await captureGameplay(frame);
            if (!cancelled) {
                handleResult(result);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [html, handleResult]);

    const captureNow = async () => {
        const frame = frameRef.current;
        if (!frame) {
            return;
        }
        setStatus('capturing');
        handleResult(await captureFrom(frame));
    };

    const isWarning = ['no-canvas', 'failed', 'blank', 'timeout'].includes(status);

    return (
        <div className="space-y-3">
            <div className="aspect-video w-full overflow-hidden border-4 border-black bg-black">
                <iframe
                    ref={frameRef}
                    sandbox="allow-scripts"
                    referrerPolicy="no-referrer"
                    title={t('Game preview for thumbnail capture')}
                    className="h-full w-full"
                />
            </div>

            <div className="flex flex-wrap items-center gap-3">
                <button
                    type="button"
                    onClick={captureNow}
                    className="btn-blue"
                    disabled={status === 'loading' || status === 'capturing'}
                >
                    📸 {t('Capture now')}
                </button>
                <p
                    className={
                        'flex-1 text-xs ' +
                        (status === 'captured'
                            ? 'text-nes-green'
                            : isWarning
                              ? 'text-nes-yellow'
                              : 'text-nes-muted')
                    }
                    role="status"
                >
                    {t(STATUS_TEXT[status])}
                </p>
            </div>
        </div>
    );
}
