import '../css/app.css';

import { createInertiaApp, router } from '@inertiajs/react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { createRoot } from 'react-dom/client';

const appName = import.meta.env.VITE_APP_NAME || 'Game Arcade';

// Client-side rendering only (SSR is OFF: no Node process on the server).
createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    resolve: (name) =>
        resolvePageComponent(
            `./Pages/${name}.tsx`,
            import.meta.glob('./Pages/**/*.tsx'),
        ),
    setup({ el, App, props }) {
        const root = createRoot(el);

        root.render(<App {...props} />);
    },
    progress: {
        color: '#f8b800',
    },
});

// Keep <html lang> in step after the 日本語 / EN switch (the server only
// sets it on the first page load). Fonts and line breaks depend on it.
router.on('navigate', (event) => {
    const locale = event.detail.page.props.locale;
    if (typeof locale === 'string' && locale) {
        document.documentElement.lang = locale;
    }
});
