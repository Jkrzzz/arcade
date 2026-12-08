import { useTrans } from '@/lib/i18n';
import ArcadeLayout from '@/Layouts/ArcadeLayout';
import { Category } from '@/types';
import { Head, Link, router } from '@inertiajs/react';

/**
 * Admin list of categories with game counts, Edit and Delete.
 */
export default function Index({ categories }: { categories: Category[] }) {
    const { t } = useTrans();
    const destroy = (category: Category) => {
        const usedBy = category.games_count
            ? ' ' + t(':count game(s) will lose this category (the games are kept).', { count: category.games_count })
            : '';
        if (confirm(t('Delete category ":name"?', { name: category.name }) + usedBy)) {
            router.delete(route('admin.categories.destroy', category.id), {
                preserveScroll: true,
            });
        }
    };

    return (
        <ArcadeLayout>
            <Head title={t('Admin - Categories')} />

            <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <h1 className="font-pixel text-lg">{t('ADMIN: CATEGORIES')}</h1>
                <Link
                    href={route('admin.categories.create')}
                    className="btn-primary"
                >
                    + {t('New category')}
                </Link>
            </div>

            {categories.length === 0 ? (
                <div className="pixel-box p-10 text-center">
                    <p className="font-pixel text-sm text-nes-muted">
                        {t('No categories yet')}
                    </p>
                </div>
            ) : (
                <ul className="space-y-3">
                    {categories.map((category) => (
                        <li
                            key={category.id}
                            className="pixel-box flex flex-wrap items-center gap-4 p-4"
                        >
                            <div className="min-w-0 flex-1">
                                <p className="font-pixel text-xs text-nes-blue">
                                    {category.name}
                                </p>
                                <p className="mt-1 text-xs text-nes-muted">
                                    /?category={category.slug} ·{' '}
                                    {t(':count game(s)', { count: category.games_count ?? 0 })}
                                </p>
                            </div>
                            <div className="flex gap-2">
                                <Link
                                    href={route('admin.categories.edit', category.id)}
                                    className="btn-blue"
                                >
                                    {t('Edit')}
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => destroy(category)}
                                    className="btn-danger"
                                >
                                    {t('Delete')}
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </ArcadeLayout>
    );
}
