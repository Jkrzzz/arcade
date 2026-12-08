import { useTrans } from '@/lib/i18n';
import { useMemo } from 'react';

/**
 * Auto-generated retro thumbnail for a game, drawn from its title.
 *
 * The title is hashed into a seed; the seed picks a colour pair and a
 * left/right-mirrored 8x8 pixel sprite (like an 8-bit character).
 * The same title always gives the same picture. No image upload needed.
 */

// Background / sprite colour pairs from the NES-style palette
const PALETTES: Array<[string, string]> = [
    ['#1a1a2e', '#58d854'],
    ['#1a1a2e', '#3cbcfc'],
    ['#1a1a2e', '#f8b800'],
    ['#1a1a2e', '#e4004f'],
    ['#2a0a1e', '#f87858'],
    ['#0a1e2a', '#b87cf8'],
    ['#14240a', '#b8f818'],
    ['#24140a', '#fce0a8'],
];

const SIZE = 8; // sprite is 8 x 8 "pixels"

/** FNV-1a: turns a string into a 32-bit number. */
function hashString(text: string): number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return hash >>> 0;
}

/** Small seeded random generator (mulberry32), returns 0..1. */
function seededRandom(seed: number): () => number {
    let state = seed;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Up to two initials, e.g. "Star Dodger" -> "SD". */
function initials(title: string): string {
    const words = title.trim().split(/\s+/).filter(Boolean);
    const letters = words.slice(0, 2).map((word) => word[0]);
    return (letters.join('') || '?').toUpperCase();
}

export default function GameThumbnail({
    title,
    src = null,
    className = '',
}: {
    title: string;
    /** Uploaded screenshot. When set it is shown instead of the sprite. */
    src?: string | null;
    className?: string;
}) {
    const { t } = useTrans();
    if (src) {
        return (
            <div
                className={
                    'aspect-video w-full overflow-hidden border-4 border-black bg-black ' +
                    className
                }
            >
                <img
                    src={src}
                    alt={t(':title screenshot', { title })}
                    loading="lazy"
                    className="h-full w-full object-cover"
                />
            </div>
        );
    }

    return <PixelSprite title={title} className={className} />;
}

/** The generated fallback picture. */
function PixelSprite({
    title,
    className,
}: {
    title: string;
    className: string;
}) {
    const { background, color, pixels } = useMemo(() => {
        const seed = hashString(title);
        const random = seededRandom(seed);
        const [bg, fg] = PALETTES[seed % PALETTES.length];

        // Fill the left half randomly and mirror it to the right half.
        const cells: Array<[number, number]> = [];
        for (let y = 0; y < SIZE; y++) {
            for (let x = 0; x < SIZE / 2; x++) {
                if (random() < 0.5) {
                    cells.push([x, y], [SIZE - 1 - x, y]);
                }
            }
        }

        return { background: bg, color: fg, pixels: cells };
    }, [title]);

    return (
        <div
            className={
                'relative aspect-video w-full overflow-hidden border-4 border-black ' +
                className
            }
            style={{ backgroundColor: background }}
            aria-hidden="true"
        >
            {/* Faint scanlines for the CRT feel */}
            <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(0,0,0,0.25)_0px,rgba(0,0,0,0.25)_1px,transparent_1px,transparent_4px)]" />

            {/* The pixel sprite */}
            <svg
                viewBox={`-1 -1 ${SIZE + 2} ${SIZE + 2}`}
                className="absolute inset-0 m-auto h-3/4 w-3/4"
                shapeRendering="crispEdges"
            >
                {pixels.map(([x, y]) => (
                    <rect
                        key={`${x}-${y}`}
                        x={x}
                        y={y}
                        width={1}
                        height={1}
                        fill={color}
                    />
                ))}
            </svg>

            {/* Initials badge */}
            <span
                className="absolute bottom-2 right-2 border-2 border-black px-1.5 py-1 font-pixel text-[10px] text-black shadow-pixel-sm"
                style={{ backgroundColor: color }}
            >
                {initials(title)}
            </span>
        </div>
    );
}
