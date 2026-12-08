// Smoke test for the built games (no browser needed).
//
//   node sample-games/test.mjs [slug]
//
// Runs every dist/<slug>.html in a fake browser for ~6 minutes of game
// time with random input (desktop in Japanese, touch in English), forcing
// level-ups along the way. Fails on any exception, NaN score, if the game
// never starts, or if a text it showed in Japanese has no translation.
// Also proves that every Crate Pusher level can be solved.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = dirname(fileURLToPath(import.meta.url));
const distDir = join(root, 'dist');
const only = process.argv[2];

// An object that accepts any property / call (stands in for canvas & audio).
const ANY = new Proxy(function () {}, {
  get: (t, p) => (p === Symbol.toPrimitive ? () => 0 : p === 'then' ? undefined : ANY),
  apply: () => ANY,
  construct: () => ANY,
  set: () => true,
});

function fakeElement() {
  return {
    style: {}, dataset: {}, textContent: '', innerHTML: '', width: 0, height: 0,
    classList: { toggle() {}, add() {}, remove() {} },
    addEventListener() {}, setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    querySelectorAll: () => [], closest: () => null,
    getContext: () => ANY,
  };
}

function runGame(html, { touch, frames, lang }) {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const listeners = {};
  const on = (type, fn) => { (listeners[type] ||= []).push(fn); };
  let rafCallback = null;
  const elements = {};

  const sandbox = {
    console, Math, JSON, Date,
    addEventListener: on,
    matchMedia: () => ({ matches: touch }),
    requestAnimationFrame: (fn) => { rafCallback = fn; },
    AudioContext: function () { return ANY; },
    navigator: { vibrate() {} },
    location: { hash: '#lang=' + lang },
    document: {
      hidden: false,
      getElementById: (id) => (elements[id] ||= fakeElement()),
      createElement: () => fakeElement(),
      addEventListener: () => {},
      elementFromPoint: () => null,
    },
  };
  // Like the real play page: storage is blocked by the sandbox
  Object.defineProperty(sandbox, 'localStorage', { get() { throw new Error('SecurityError'); } });
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  scripts.forEach((code) => vm.runInContext(code, sandbox));

  const key = (type, code) => (listeners[type] || []).forEach((fn) => fn({ code, preventDefault() {} }));
  const tap = (code) => { key('keydown', code); key('keyup', code); };
  const codes = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyX'];
  const down = new Set();
  const stats = { played: false, maxLevel: 1, maxScore: 0, games: 0 };
  let time = 0;
  let lastState = '';

  for (let f = 0; f < frames; f++) {
    const { state } = sandbox.Arcade.debug();
    if (state !== lastState && state === 'play') {
      stats.games++;
      // Jump straight to higher levels so every level generator gets run
      for (let i = 0; i < stats.games % 13; i++) { sandbox.Arcade.levelUp(); }
    }
    lastState = sandbox.Arcade.debug().state;
    if (state === 'title' || state === 'over') {
      if (f % 50 === 0) { tap('Enter'); }
      // B on the title screen: games with a language switch get played in both languages
      if (f % 50 === 25 && state === 'title') { tap('KeyX'); }
    } else if (state === 'pause') {
      tap('Enter');
    } else {
      stats.played = true;
      // Games without lives (puzzles) rarely end by themselves: advance them too
      if (f % 2000 === 1999) { sandbox.Arcade.levelUp(); }
      if (Math.random() < 0.2) {
        const code = codes[Math.floor(Math.random() * codes.length)];
        if (down.has(code)) { key('keyup', code); down.delete(code); } else { key('keydown', code); down.add(code); }
      }
    }
    time += 1000 / 60;
    rafCallback(time);
    const now = sandbox.Arcade.debug().g;
    if (now) {
      if (Number.isNaN(now.score) || typeof now.score !== 'number') { throw new Error('score is not a number: ' + now.score); }
      stats.maxLevel = Math.max(stats.maxLevel, now.level);
      stats.maxScore = Math.max(stats.maxScore, now.score);
    }
  }
  return { stats, config: sandbox.Arcade.debug().config, missing: sandbox.Arcade.debug().missing };
}

// ---------------------------------------------------------------------
// Crate Pusher solver (BFS over pushes) - proves each level is solvable
// ---------------------------------------------------------------------
function solveCrates(rows) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const wall = new Set(), goals = new Set();
  let player = 0;
  const crates = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x] || ' ';
      const i = y * w + x;
      if (ch === '#') { wall.add(i); }
      if ('.*+'.includes(ch)) { goals.add(i); }
      if ('$*'.includes(ch)) { crates.push(i); }
      if ('@+'.includes(ch)) { player = i; }
    }
  }
  if (crates.length !== goals.size) { return false; }
  const dirs = [1, -1, w, -w];
  const reach = (start, crateSet) => {
    const seen = new Set([start]);
    const stack = [start];
    while (stack.length) {
      const c = stack.pop();
      for (const d of dirs) {
        const n = c + d;
        if (!wall.has(n) && !crateSet.has(n) && !seen.has(n) && n >= 0 && n < w * h) { seen.add(n); stack.push(n); }
      }
    }
    return seen;
  };
  const keyOf = (region, list) => Math.min(...region) + ':' + [...list].sort((a, b) => a - b).join(',');
  const startSet = new Set(crates);
  const queue = [[player, crates]];
  const visited = new Set([keyOf(reach(player, startSet), crates)]);
  while (queue.length) {
    const [p, list] = queue.shift();
    const set = new Set(list);
    if (list.every((c) => goals.has(c))) { return true; }
    const region = reach(p, set);
    for (const c of list) {
      for (const d of dirs) {
        const from = c - d, to = c + d;
        if (!region.has(from) || wall.has(to) || set.has(to)) { continue; }
        const next = list.map((x) => (x === c ? to : x));
        const nextSet = new Set(next);
        const k = keyOf(reach(c, nextSet), next);
        if (!visited.has(k)) { visited.add(k); queue.push([c, next]); }
      }
    }
    if (visited.size > 400000) { return false; }
  }
  return false;
}

// ---------------------------------------------------------------------
let failed = 0;
// Board games (kind "board") have their own tests: test-board.mjs
const boardFiles = new Set(JSON.parse(readFileSync(join(distDir, 'games.json'), 'utf8')).filter((g) => g.kind === 'board').map((g) => g.file));
const files = readdirSync(distDir).filter((f) => f.endsWith('.html') && !boardFiles.has(f) && (!only || f === only + '.html')).sort();
for (const file of files) {
  const html = readFileSync(join(distDir, file), 'utf8');
  try {
    let config = null;
    for (const touch of [false, true]) {
      const lang = touch ? 'en' : 'ja';
      const { stats, config: c, missing } = runGame(html, { touch, frames: 22000, lang });
      config = c;
      if (!stats.played) { throw new Error('game never started'); }
      if (missing.length) { throw new Error('no Japanese for: ' + JSON.stringify(missing)); }
      if (!touch) {
        console.log(`ok   ${file.padEnd(22)} games:${String(stats.games).padStart(3)}  max level:${String(stats.maxLevel).padStart(3)}  max score:${stats.maxScore}`);
      }
    }
    if (config && config.levels && config.solver === 'crates') {
      config.levels.forEach((level, i) => {
        if (!solveCrates(level)) { throw new Error(`crate level ${i + 1} is NOT solvable`); }
      });
      console.log(`     all ${config.levels.length} crate levels are solvable`);
    }
  } catch (e) {
    failed++;
    console.log(`FAIL ${file}: ${e.stack || e}`);
  }
}
console.log(failed ? `\n${failed} game(s) failed` : `\nAll ${files.length} games passed`);
process.exit(failed ? 1 : 0);
