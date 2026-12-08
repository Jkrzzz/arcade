import { useTrans } from '@/lib/i18n';
import { Category } from '@/types';
import { Link } from '@inertiajs/react';

/**
 * Small category labels. With `linked`, each one opens the home page
 * filtered by that category.
 */
export default function CategoryBadges({
    categories,
    linked = false,
    className = '',
}: {
    categories: Category[];
    linked?: boolean;
    className?: string;
}) {
    const { t } = useTrans();
    if (categories.length === 0) {
        return null;
    }

    const badgeClass =
        'border-2 border-nes-line bg-nes-bg px-2 py-0.5 text-[11px] uppercase tracking-wide text-nes-muted';

    return (
        <ul className={'flex flex-wrap gap-1.5 ' + className}>
            {categories.map((category) => (
                <li key={category.id}>
                    {linked ? (
                        <Link
                            href={route('games.index', { category: category.slug })}
                            className={badgeClass + ' block hover:border-nes-yellow hover:text-nes-yellow'}
                        >
                            {t(category.name)}
                        </Link>
                    ) : (
                        <span className={badgeClass + ' block'}>
                            {t(category.name)}
                        </span>
                    )}
                </li>
            ))}
        </ul>
    );
}
