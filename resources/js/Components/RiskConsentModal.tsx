import { useTrans } from '@/lib/i18n';
import { useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'arcade_risk_agreed_v1';

/** Read one storage area safely (it can be blocked: then we ask again). */
function agreedIn(storage: () => Storage): boolean {
    try {
        return storage().getItem(STORAGE_KEY) === 'yes';
    } catch {
        return false;
    }
}

/**
 * Has the player already agreed? Either remembered on this device
 * (localStorage) or for this browser session only (sessionStorage).
 */
export function hasAgreedToRisk(): boolean {
    return agreedIn(() => window.localStorage) || agreedIn(() => window.sessionStorage);
}

/** remember = keep on this device; otherwise only until the session ends. */
function rememberAgreement(remember: boolean): void {
    try {
        (remember ? window.localStorage : window.sessionStorage).setItem(STORAGE_KEY, 'yes');
    } catch {
        // Private mode / blocked storage: we simply ask again next time.
    }
}

/**
 * "Games are made with AI. Play at your own risk." dialog.
 * The player must tick the checkbox before "Agree & Play" works.
 * "Remember my choice" keeps the agreement on this device; without it the
 * agreement only lasts for this browser session.
 */
export default function RiskConsentModal({
    gameTitle,
    onAgree,
    onCancel,
}: {
    gameTitle: string;
    onAgree: () => void;
    onCancel: () => void;
}) {
    const [checked, setChecked] = useState(false);
    const [remember, setRemember] = useState(false);
    const checkboxRef = useRef<HTMLInputElement>(null);
    const { t } = useTrans();

    // Focus the checkbox and close with Escape
    useEffect(() => {
        checkboxRef.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onCancel();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onCancel]);

    const agree = () => {
        if (!checked) {
            return;
        }
        rememberAgreement(remember);
        onAgree();
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
            onClick={onCancel}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="risk-title"
                className="pixel-box w-full max-w-md p-6 text-left"
                onClick={(e) => e.stopPropagation()}
            >
                <h2
                    id="risk-title"
                    className="font-pixel text-sm leading-relaxed text-nes-yellow"
                >
                    ⚠ {t('BEFORE YOU PLAY')}
                </h2>

                <p className="mt-4 font-pixel text-[10px] leading-relaxed text-nes-blue">
                    {gameTitle}
                </p>

                <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-nes-text">
                    <li>
                        <strong>{t('This game was made with AI.')}</strong>{' '}
                        {t('It may have bugs, odd behaviour or content we did not check.')}
                    </li>
                    <li>
                        {t('It runs on a separate, locked-down page: it cannot see your account, cookies or other tabs, and it cannot load anything from the internet.')}
                    </li>
                    <li>
                        {t('Flashing images or loud sounds are possible. Take a break if you feel unwell.')}
                    </li>
                    <li>
                        <strong>{t('Play at your own risk.')}</strong>
                    </li>
                </ul>

                <label className="mt-5 flex cursor-pointer items-start gap-3 border-2 border-nes-line p-3">
                    <input
                        ref={checkboxRef}
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => setChecked(e.target.checked)}
                        className="mt-0.5 h-5 w-5 rounded-none border-2 border-nes-line bg-nes-bg text-nes-green focus:ring-nes-yellow focus:ring-offset-nes-bg"
                    />
                    <span className="text-sm text-nes-text">
                        {t('I understand the games are AI-generated and I agree to play at my own risk.')}
                    </span>
                </label>

                <label className="mt-3 flex cursor-pointer items-center gap-3 px-3">
                    <input
                        type="checkbox"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                        className="h-4 w-4 rounded-none border-2 border-nes-line bg-nes-bg text-nes-green focus:ring-nes-yellow focus:ring-offset-nes-bg"
                    />
                    <span className="text-xs text-nes-muted">
                        {t('Remember my choice on this device (otherwise we ask again next visit)')}
                    </span>
                </label>

                <div className="mt-6 flex flex-wrap justify-end gap-3">
                    <button type="button" onClick={onCancel} className="btn-ghost">
                        {t('Cancel')}
                    </button>
                    <button
                        type="button"
                        onClick={agree}
                        disabled={!checked}
                        className="btn-primary"
                    >
                        ▶ {t('Agree & Play')}
                    </button>
                </div>
            </div>
        </div>
    );
}
