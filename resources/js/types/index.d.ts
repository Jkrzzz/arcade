/** The logged-in admin (only the fields the server shares). */
export interface User {
    id: number;
    name: string;
}

/** A game category, e.g. { name: "Puzzle", slug: "puzzle" } */
export interface Category {
    id: number;
    name: string;
    slug: string;
    /** Number of games (only on list pages) */
    games_count?: number;
}

/** A game as sent by GameController::present(). */
export interface Game {
    id: number;
    title: string;
    description: string | null;
    categories: Category[];
    /** Our play page (top bar + game in an iframe), e.g. https://example.com/games/12/play */
    page_url: string;
    /** Raw game on the play subdomain, e.g. https://play.example.com/12 (loaded in the iframe) */
    play_url: string;
    /** Screenshot URL on the main domain, or null (then a pixel sprite is drawn) */
    thumbnail_url: string | null;
    created_at: string | null;
}

/** Props shared on every page by HandleInertiaRequests. */
export type PageProps<
    T extends Record<string, unknown> = Record<string, unknown>,
> = T & {
    /** Missing on the error page when no route matched (no session ran) */
    auth?: {
        user: User | null;
    };
    flash?: {
        success: string | null;
    };
    /** Current language, e.g. "ja" */
    locale: string;
    /** Languages of the 日本語 / EN switch: code => label */
    locales: Record<string, string>;
    /** English UI text => text in the current language (empty for English) */
    translations: Record<string, string>;
};
