import { useTrans } from '@/lib/i18n';
import { router, usePage } from '@inertiajs/react';

/**
 * 日本語 / EN switch. The choice is kept in a cookie; the page stays as
 * it is (preserveState), so a running game is not restarted: the play page
 * passes the new language to the game instead.
 */
export default function LanguageSwitch({ className = '' }: { className?: string }) {
    const { locales } = usePage().props;
    const { t, locale } = useTrans();

    const choose = (code: string) => {
        if (code !== locale) {
            router.post(
                route('locale.update'),
                { locale: code },
                { preserveScroll: true, preserveState: true },
            );
        }
    };

    return (
        <div
            className={'flex shrink-0 border-4 border-black shadow-pixel-sm ' + className}
            role="group"
            aria-label={t('Language')}
        >
            {Object.entries(locales ?? {}).map(([code, label]) => (
                <button
                    key={code}
                    type="button"
                    lang={code}
                    aria-pressed={code === locale}
                    onClick={() => choose(code)}
                    className={
                        'px-2 py-1.5 font-pixel text-[10px] leading-none ' +
                        (code === locale
                            ? 'bg-nes-yellow text-black'
                            : 'bg-nes-panel text-nes-muted hover:text-nes-text')
                    }
                >
                    {label}
                </button>
            ))}
        </div>
    );
}
