// Renders a game's thumbnail without a browser (used by build.mjs).
//
// A small software "2D canvas" (rectangles, paths, arcs, alpha, transforms,
// drawImage from other canvases; text is skipped) runs the built game in a
// fake page:
//  - board games draw their demo screen (BoardShell thumbnail)
//  - arcade games are started and played for a few seconds with random
//    input, then a frame of real gameplay is taken
// The picture is letterboxed into 640x360 and saved as PNG (node:zlib).
import vm from 'node:vm';
import { deflateSync } from 'node:zlib';

const THUMB_W = 640;
const THUMB_H = 360;

function parseColor(value) {
  const s = String(value).trim();
  let m = s.match(/^#([0-9a-f]{3})$/i);
  if (m) { return [...m[1]].map((h) => parseInt(h + h, 16)).concat(1); }
  m = s.match(/^#([0-9a-f]{6})$/i);
  if (m) { return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1); }
  m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const parts = m[1].split(',').map((x) => parseFloat(x));
    return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
  }
  return [0, 0, 0, 1];
}

/**
 * A minimal CanvasRenderingContext2D. Pixels are premultiplied RGBA floats,
 * composited "source-over" like a browser.
 */
export function createRasterContext(width, height) {
  const pixels = new Float32Array(width * height * 4);
  let t = [1, 0, 0, 1, 0, 0]; // a b c d e f
  let path = [];
  const stack = [];
  const map = (x, y) => [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];

  function blend(x, y, r, g, b, a) {
    if (x < 0 || y < 0 || x >= width || y >= height || a <= 0) { return; }
    const i = (y * width + x) * 4;
    const k = 1 - a;
    pixels[i] = r * a + pixels[i] * k;
    pixels[i + 1] = g * a + pixels[i + 1] * k;
    pixels[i + 2] = b * a + pixels[i + 2] * k;
    pixels[i + 3] = a + pixels[i + 3] * k;
  }

  function paint() {
    const [r, g, b, a] = parseColor(ctx.fillStyle);
    return [r, g, b, Math.max(0, Math.min(1, a * ctx.globalAlpha))];
  }

  const ctx = {
    canvas: { width, height },
    fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, font: '', textAlign: 'left', textBaseline: 'alphabetic',
    imageSmoothingEnabled: false, lineWidth: 1, globalCompositeOperation: 'source-over',
    _buffer: { pixels, width, height },
    setTransform(a, b, c, d, e, f) { t = typeof a === 'object' ? [a.a, a.b, a.c, a.d, a.e, a.f] : [a, b, c, d, e, f]; },
    resetTransform() { t = [1, 0, 0, 1, 0, 0]; },
    transform(a, b, c, d, e, f) {
      const [A, B, C, D, E, F] = t;
      t = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
    },
    translate(x, y) { ctx.transform(1, 0, 0, 1, x, y); },
    scale(x, y) { ctx.transform(x, 0, 0, y, 0, 0); },
    rotate(rad) { const c = Math.cos(rad), s = Math.sin(rad); ctx.transform(c, s, -s, c, 0, 0); },
    save() { stack.push({ t, fillStyle: ctx.fillStyle, strokeStyle: ctx.strokeStyle, globalAlpha: ctx.globalAlpha, lineWidth: ctx.lineWidth }); },
    restore() { const s = stack.pop(); if (s) { t = s.t; Object.assign(ctx, { fillStyle: s.fillStyle, strokeStyle: s.strokeStyle, globalAlpha: s.globalAlpha, lineWidth: s.lineWidth }); } },
    fillRect(x, y, w, h) {
      const pts = [map(x, y), map(x + w, y), map(x, y + h), map(x + w, y + h)];
      const x0 = Math.max(0, Math.round(Math.min(...pts.map((p) => p[0]))));
      const x1 = Math.min(width, Math.round(Math.max(...pts.map((p) => p[0]))));
      const y0 = Math.max(0, Math.round(Math.min(...pts.map((p) => p[1]))));
      const y1 = Math.min(height, Math.round(Math.max(...pts.map((p) => p[1]))));
      const [r, g, b, a] = paint();
      for (let yy = y0; yy < y1; yy++) { for (let xx = x0; xx < x1; xx++) { blend(xx, yy, r, g, b, a); } }
    },
    clearRect(x, y, w, h) {
      const [x0, y0] = map(x, y), [x1, y1] = map(x + w, y + h);
      for (let yy = Math.max(0, Math.round(Math.min(y0, y1))); yy < Math.min(height, Math.round(Math.max(y0, y1))); yy++) {
        for (let xx = Math.max(0, Math.round(Math.min(x0, x1))); xx < Math.min(width, Math.round(Math.max(x0, x1))); xx++) {
          pixels.fill(0, (yy * width + xx) * 4, (yy * width + xx) * 4 + 4);
        }
      }
    },
    // ---- paths (points stored in device pixels) ----
    beginPath() { path = []; },
    moveTo(x, y) { path.push([map(x, y)]); },
    lineTo(x, y) { if (!path.length) { path.push([]); } path[path.length - 1].push(map(x, y)); },
    closePath() {},
    rect(x, y, w, h) { path.push([map(x, y), map(x + w, y), map(x + w, y + h), map(x, y + h)]); },
    arc(x, y, r, a0, a1, ccw) {
      let span = a1 - a0;
      if (ccw) { span = -((a0 - a1) % (Math.PI * 2) || Math.PI * 2); } else if (span > Math.PI * 2) { span = Math.PI * 2; }
      const n = Math.max(12, Math.ceil(Math.abs(span) * r * Math.abs(t[0] || 1) * 2));
      if (!path.length) { path.push([]); }
      const sub = path[path.length - 1];
      for (let i = 0; i <= n; i++) {
        const a = a0 + (span * i) / n;
        sub.push(map(x + Math.cos(a) * r, y + Math.sin(a) * r));
      }
    },
    fill() {
      const [r, g, b, a] = paint();
      const edges = [];
      for (const sub of path) {
        for (let i = 0; i < sub.length; i++) {
          const p = sub[i], q = sub[(i + 1) % sub.length];
          if (p[1] !== q[1]) { edges.push([p, q]); }
        }
      }
      if (!edges.length) { return; }
      const ys = edges.flatMap(([p, q]) => [p[1], q[1]]);
      for (let yy = Math.max(0, Math.floor(Math.min(...ys))); yy < Math.min(height, Math.ceil(Math.max(...ys))); yy++) {
        const yc = yy + 0.5;
        const xs = [];
        for (const [p, q] of edges) {
          if ((yc >= p[1] && yc < q[1]) || (yc >= q[1] && yc < p[1])) { xs.push(p[0] + ((yc - p[1]) * (q[0] - p[0])) / (q[1] - p[1])); }
        }
        xs.sort((u, v) => u - v);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          for (let xx = Math.max(0, Math.round(xs[i])); xx < Math.min(width, Math.round(xs[i + 1])); xx++) { blend(xx, yy, r, g, b, a); }
        }
      }
    },
    stroke() {
      const keep = ctx.fillStyle;
      ctx.fillStyle = ctx.strokeStyle;
      const [r, g, b, a] = paint();
      ctx.fillStyle = keep;
      const size = Math.max(1, Math.round(ctx.lineWidth * Math.hypot(t[0], t[1])));
      const done = new Set();
      for (const sub of path) {
        for (let i = 0; i + 1 < sub.length; i++) {
          const [x0, y0] = sub[i], [x1, y1] = sub[i + 1];
          const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3));
          for (let s = 0; s <= steps; s++) {
            const px = Math.floor(x0 + ((x1 - x0) * s) / steps - size / 2 + 0.5), py = Math.floor(y0 + ((y1 - y0) * s) / steps - size / 2 + 0.5);
            for (let dy = 0; dy < size; dy++) {
              for (let dx = 0; dx < size; dx++) {
                const key = (py + dy) * width + px + dx;
                if (!done.has(key)) { done.add(key); blend(px + dx, py + dy, r, g, b, a); }
              }
            }
          }
        }
      }
    },
    drawImage(img, ...args) {
      const source = img && img.getContext ? img.getContext('2d')._buffer : img && img._buffer;
      if (!source) { return; }
      let sx = 0, sy = 0, sw = source.width, sh = source.height, dx, dy, dw, dh;
      if (args.length >= 8) { [sx, sy, sw, sh, dx, dy, dw, dh] = args; } else { [dx, dy, dw = sw, dh = sh] = args; }
      const [X0, Y0] = map(dx, dy), [X1, Y1] = map(dx + dw, dy + dh);
      const ga = ctx.globalAlpha;
      for (let yy = Math.max(0, Math.round(Math.min(Y0, Y1))); yy < Math.min(height, Math.round(Math.max(Y0, Y1))); yy++) {
        for (let xx = Math.max(0, Math.round(Math.min(X0, X1))); xx < Math.min(width, Math.round(Math.max(X0, X1))); xx++) {
          const u = Math.floor(sx + ((xx + 0.5 - X0) / (X1 - X0)) * sw), v = Math.floor(sy + ((yy + 0.5 - Y0) / (Y1 - Y0)) * sh);
          if (u < 0 || v < 0 || u >= source.width || v >= source.height) { continue; }
          const j = (v * source.width + u) * 4;
          const a = source.pixels[j + 3] * ga;
          if (a <= 0) { continue; }
          const i = (yy * width + xx) * 4, k = 1 - a;
          pixels[i] = source.pixels[j] * ga + pixels[i] * k;
          pixels[i + 1] = source.pixels[j + 1] * ga + pixels[i + 1] * k;
          pixels[i + 2] = source.pixels[j + 2] * ga + pixels[i + 2] * k;
          pixels[i + 3] = a + pixels[i + 3] * k;
        }
      }
    },
    fillText() {}, strokeText() {}, measureText: () => ({ width: 0 }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {}, createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
    setLineDash() {},
  };
  return { ctx, pixels };
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) { c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; }
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) { c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8); }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Encode premultiplied RGBA float pixels (shown over black) as an RGB PNG. */
export function encodePng(pixels, width, height) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 3; c++) {
        raw[row + 1 + x * 3 + c] = Math.max(0, Math.min(255, Math.round(pixels[(y * width + x) * 4 + c])));
      }
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** A permissive fake page: enough for the engine and the board shell to run in node. */
export function fakeWindow() {
  const ANY = new Proxy(function () {}, {
    get: (target, prop) => (prop === Symbol.toPrimitive ? () => 0 : prop === 'then' ? undefined : ANY),
    apply: () => ANY,
    construct: () => ANY,
    set: () => true,
  });
  const element = (tag, w, h) => {
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      style: {}, dataset: {}, hidden: false, disabled: false, className: '', textContent: '', innerHTML: '',
      clientWidth: 360, clientHeight: 400, children: [],
      classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
      append(...kids) { node.children.push(...kids); }, prepend(...kids) { node.children.unshift(...kids); }, appendChild(k) { node.children.push(k); return k; },
      removeAttribute() {}, setAttribute() {}, addEventListener() {}, setPointerCapture() {}, focus() {},
      querySelector: () => null, querySelectorAll: () => [], closest: () => null,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: node.width || 100, height: node.height || 100 }),
    };
    // Canvas: resizing resets it, like a browser
    let width = w || 300, height = h || 150, raster = null;
    Object.defineProperty(node, 'width', { get: () => width, set: (v) => { width = Math.max(1, Math.floor(v) || 1); raster = null; } });
    Object.defineProperty(node, 'height', { get: () => height, set: (v) => { height = Math.max(1, Math.floor(v) || 1); raster = null; } });
    node.getContext = () => (raster ||= createRasterContext(width, height)).ctx;
    return node;
  };
  const byId = {};
  const listeners = {};
  const timers = [];
  const frames = { callback: null };
  const win = {
    console, Math, JSON, Date, Array, Object, Number, String, Int8Array, Int16Array, Int32Array, Uint8Array, Uint8ClampedArray, Uint32Array, Float32Array, Float64Array, Map, Set, Error,
    performance: { now: () => performance.now() },
    devicePixelRatio: 1, innerWidth: 360, innerHeight: 640,
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    removeEventListener() {},
    requestAnimationFrame: (fn) => { frames.callback = fn; return 1; },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    matchMedia: () => ({ matches: false }),
    navigator: { vibrate() {} },
    document: {
      hidden: false,
      getElementById: (id) => (byId[id] ||= id === 'screen' ? element('canvas', 256, 240) : element('div')),
      createElement: (tag) => element(tag),
      addEventListener() {},
      elementFromPoint: () => null,
    },
    AudioContext: function () { return ANY; },
  };
  Object.defineProperty(win, 'localStorage', { get() { throw new Error('SecurityError'); } });
  win.window = win;
  return { win, listeners, timers, frames };
}

/** Math with a seeded Math.random, so every build draws the same thumbnails. */
function seededMath(seed) {
  let state = seed >>> 0;
  const math = Object.create(Math);
  math.random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = state;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  return math;
}

function boot(html) {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const page = fakeWindow();
  page.win.Math = seededMath(20261204);
  vm.createContext(page.win);
  scripts.forEach((code) => vm.runInContext(code, page.win));
  return page;
}

/** Letterbox a draw callback (drawing a width x height picture) into a 640x360 PNG. */
function letterbox(width, height, drawInto) {
  const scale = Math.min(THUMB_W / width, THUMB_H / height) * (drawInto.fill ? 1 : 0.96);
  const { ctx, pixels } = createRasterContext(THUMB_W, THUMB_H);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, THUMB_W, THUMB_H);
  ctx.setTransform(scale, 0, 0, scale, Math.round((THUMB_W - width * scale) / 2), Math.round((THUMB_H - height * scale) / 2));
  drawInto(ctx);
  return encodePng(pixels, THUMB_W, THUMB_H);
}

/** Board game: its own demo screen. */
function renderBoard(html) {
  const { win } = boot(html);
  const game = win.BoardShell.current();
  return letterbox(game.size.width, game.size.height, (ctx) => game.renderThumbnail(ctx));
}

/**
 * Arcade game: press Start, play with random input, and keep the newest frame
 * of real play (no banner, not paused, not game over). Retries if a game
 * ends too fast, and falls back to the title screen.
 */
function renderArcade(html) {
  const { win, listeners, frames } = boot(html);
  const screen = win.document.getElementById('screen');
  const key = (type, code) => (listeners[type] || []).forEach((fn) => fn({ code, key: code, preventDefault() {} }));
  const codes = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyZ'];
  const down = new Set();
  let time = 0;
  const tick = () => { time += 1000 / 60; frames.callback(time); };

  tick();
  const title = Float32Array.from(screen.getContext('2d')._buffer.pixels);
  let best = null, bestFrames = -1;
  for (let attempt = 0; attempt < 4 && bestFrames < 150; attempt++) {
    key('keydown', 'Enter');
    tick();
    key('keyup', 'Enter');
    for (let f = 0; f < 900; f++) {
      if (win.Math.random() < 0.15) {
        const code = codes[Math.floor(win.Math.random() * codes.length)];
        if (down.has(code)) { key('keyup', code); down.delete(code); } else { key('keydown', code); down.add(code); }
      }
      tick();
      const { state, g, bannerTime } = win.Arcade.debug();
      if (state !== 'play') { break; }
      if (bannerTime === 0 && g.frame > bestFrames) {
        bestFrames = g.frame;
        best = Float32Array.from(screen.getContext('2d')._buffer.pixels);
        if (bestFrames >= 150) { break; }
      }
    }
    down.forEach((code) => key('keyup', code));
    down.clear();
    // after a game over, wait until "push start" works again
    for (let f = 0; f < 60; f++) { tick(); }
  }
  const pixels = best || title;
  const drawInto = (ctx) => ctx.drawImage({ _buffer: { pixels, width: 256, height: 240 } }, 0, 0);
  drawInto.fill = true;
  return letterbox(256, 240, drawInto);
}

/** Thumbnail PNG for a built game ('board' or 'arcade'). */
export function renderThumbnail(html, kind) {
  return kind === 'board' ? renderBoard(html) : renderArcade(html);
}
