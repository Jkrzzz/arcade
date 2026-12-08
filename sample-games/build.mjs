// Builds every sample game into ONE self-contained HTML file.
//
//   node sample-games/build.mjs
//
// Arcade games: sample-games/src/engine.js, engine.css, games/<slug>.js
// Board games (turn-based, vs computer): src/board/shell.js, shell.css,
//   board/games/<slug>.js
// Every game also gets a thumbnail rendered without a browser: dist/<slug>.png
// Output: sample-games/dist/<slug>.html + dist/games.json (used by the seeder)
//
// Each game file starts with a comment block:
//   /* @title Star Dodger
//    * @title_ja スターよけ
//    * @description Short text (max 300 chars)
//    * @description_ja 日本語の説明 (max 300 chars)
//    * @categories Action, Arcade
//    */
// The game page gets window.ARCADE_META = { title, title_ja } for its title screen.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderThumbnail } from './thumbnail.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const outDir = join(root, 'dist');

const KINDS = {
  arcade: {
    dir: join(root, 'src', 'games'),
    js: readFileSync(join(root, 'src', 'engine.js'), 'utf8'),
    css: readFileSync(join(root, 'src', 'engine.css'), 'utf8'),
    body: (title) => `<canvas id="screen" width="256" height="240" aria-label="${escapeHtml(title)}"></canvas>
<div id="pad"></div>
<div id="hint"></div>`,
  },
  board: {
    dir: join(root, 'src', 'board', 'games'),
    js: readFileSync(join(root, 'src', 'board', 'shell.js'), 'utf8'),
    css: readFileSync(join(root, 'src', 'board', 'shell.css'), 'utf8'),
    body: () => '<div id="app"></div>',
  },
};

// Same checks as the upload form (App\Rules\SafeGameHtml)
const FORBIDDEN_TAG = /<\s*(iframe|object|embed)\b/i;
const EXTERNAL_URL = /\b(src|href)\s*=\s*["']?\s*https?:\/\//i;
const MAX_BYTES = 500 * 1024;

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function meta(source, name, file) {
  const match = source.match(new RegExp('@' + name + '\\s+(.+)'));
  if (!match) { throw new Error(`${file}: missing @${name}`); }
  return match[1].trim();
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const manifest = [];

for (const [kind, shell] of Object.entries(KINDS)) {
  const files = readdirSync(shell.dir).filter((f) => f.endsWith('.js')).sort();

  for (const file of files) {
    const slug = file.replace(/\.js$/, '');
    const source = readFileSync(join(shell.dir, file), 'utf8');
    const title = meta(source, 'title', file);
    const description = meta(source, 'description', file);
    const titleJa = meta(source, 'title_ja', file);
    const descriptionJa = meta(source, 'description_ja', file);
    const categories = meta(source, 'categories', file).split(',').map((c) => c.trim()).filter(Boolean);

    if (manifest.some((g) => g.slug === slug)) { throw new Error(`${file}: duplicate slug`); }
    if (title.length > 80) { throw new Error(`${file}: title longer than 80`); }
    if (description.length > 300) { throw new Error(`${file}: description longer than 300`); }
    if (titleJa.length > 80) { throw new Error(`${file}: title_ja longer than 80`); }
    if (descriptionJa.length > 300) { throw new Error(`${file}: description_ja longer than 300`); }
    // "<" escaped so the JSON can never close the script tag
    const metaJson = JSON.stringify({ title, title_ja: titleJa }).replace(/</g, '\\u003c');
    if (/<\/script/i.test(source) || /<\/script/i.test(shell.js)) { throw new Error(`${file}: contains </script`); }

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#000000">
<title>${escapeHtml(title)}</title>
<style>
${shell.css}
</style>
</head>
<body>
${shell.body(title)}
<script>
window.ARCADE_META = ${metaJson};
</script>
<script>
${shell.js}
</script>
<script>
${source}
</script>
</body>
</html>
`;

    if (FORBIDDEN_TAG.test(html)) { throw new Error(`${file}: contains iframe/object/embed`); }
    if (EXTERNAL_URL.test(html)) { throw new Error(`${file}: contains an external http(s) src/href`); }
    if (Buffer.byteLength(html) > MAX_BYTES) { throw new Error(`${file}: larger than 500 KB`); }

    writeFileSync(join(outDir, `${slug}.html`), html);
    const entry = { slug, file: `${slug}.html`, title, title_ja: titleJa, description, description_ja: descriptionJa, categories };

    if (kind === 'board') { entry.kind = 'board'; }
    writeFileSync(join(outDir, `${slug}.png`), renderThumbnail(html, kind));
    entry.thumbnail = `${slug}.png`;
    manifest.push(entry);
  }
}

manifest.sort((a, b) => a.slug.localeCompare(b.slug));
writeFileSync(join(outDir, 'games.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Built ${manifest.length} games into ${outDir}`);
