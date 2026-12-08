import defaultTheme from 'tailwindcss/defaultTheme';
import forms from '@tailwindcss/forms';

/** @type {import('tailwindcss').Config} */
export default {
    content: [
        './vendor/laravel/framework/src/Illuminate/Pagination/resources/views/*.blade.php',
        './storage/framework/views/*.php',
        './resources/views/**/*.blade.php',
        './resources/js/**/*.tsx',
    ],

    theme: {
        extend: {
            fontFamily: {
                // Blocky 8-bit font for headings and buttons
                // (Press Start 2P has no Japanese: DotGothic16 draws those glyphs)
                pixel: ['"Press Start 2P"', '"DotGothic16"', ...defaultTheme.fontFamily.mono],
                // Readable mono font for body text
                sans: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
            },
            colors: {
                // Small NES-inspired palette on a dark background
                nes: {
                    bg: '#0b0b14',
                    panel: '#1a1a2e',
                    line: '#3a3a5c',
                    text: '#e8e8f0',
                    muted: '#9a9ab8',
                    red: '#e4004f',
                    blue: '#3cbcfc',
                    green: '#58d854',
                    yellow: '#f8b800',
                },
            },
            boxShadow: {
                // Hard "pixel" drop shadow (no blur)
                pixel: '4px 4px 0 0 #000',
                'pixel-sm': '2px 2px 0 0 #000',
            },
        },
    },

    plugins: [forms],
};
