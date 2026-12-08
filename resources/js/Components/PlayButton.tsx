import { useTrans } from '@/lib/i18n';
import { Link } from '@inertiajs/react';

/**
 * Opens the game's play page (top bar + game in a sandboxed iframe) in the
 * same tab, so HOME and the browser's Back button lead back here.
 * The "made with AI, play at your own risk" dialog is shown on the play
 * page itself, so direct links to it are covered too.
 */
export default function PlayButton({
    href,
    title,
    className = '',
}: {
    href: string;
    title: string;
    className?: string;
}) {
    const { t } = useTrans();
    return (
        <Link href={href} className={'btn-primary ' + className} aria-label={t('Play :title', { title })}>
            ▶ {t('Play')}
        </Link>
    );
}
