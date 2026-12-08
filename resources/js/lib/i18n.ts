import { usePage } from '@inertiajs/react';

/** Values for ":name" placeholders, e.g. t('Showing :count games', { count: 5 }) */
export type Replacements = Record<string, string | number>;

/**
 * Look up the English text in the translations of the current language
 * (lang/ja.json, shared by HandleInertiaRequests) and fill in ":name"
 * placeholders like Laravel's __(). Without a translation (e.g. English),
 * the English text itself is shown.
 */
export function translate(
    translations: Record<string, string> | undefined,
    key: string,
    replacements: Replacements = {},
): string {
    let text = translations?.[key] ?? key;
    // Longest names first, so ":count" never eats the start of ":countAll"
    const names = Object.keys(replacements).sort((a, b) => b.length - a.length);
    for (const name of names) {
        text = text.split(':' + name).join(String(replacements[name]));
    }
    return text;
}

/**
 * Translation helper for components:
 *   const { t, locale } = useTrans();
 *   t('Games')  →  'ゲーム' (Japanese) or 'Games' (English)
 */
export function useTrans() {
    const { translations, locale } = usePage().props;

    return {
        locale,
        t: (key: string, replacements?: Replacements) =>
            translate(translations, key, replacements),
    };
}
