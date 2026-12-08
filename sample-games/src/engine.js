/* =====================================================================
 * Arcade mini-engine - shared by every sample game (inlined at build).
 *
 *  - 256 x 240 pixel screen (classic 8-bit console size), 60 fps
 *  - keyboard + on-screen touch gamepad (D-pad, A, B, START)
 *  - chip-tune sound effects (Web Audio, no files)
 *  - title / pause / level / game-over screens, lives, best score
 *
 * A game calls Arcade.run({ title, pad, help, init, startLevel, update, draw }).
 * ===================================================================== */
(function () {
  'use strict';

  const W = 256;
  const H = 240;
  const STEP = 1000 / 60;

  // 8-bit style palette
  const C = {
    black: '#000000', white: '#fcfcfc', lgray: '#bcbcbc', gray: '#7c7c7c', dgray: '#383838',
    red: '#f83800', dred: '#a81000', pink: '#f878f8', orange: '#f87858', yellow: '#f8b800',
    cream: '#fce0a8', lgreen: '#b8f818', green: '#00b800', dgreen: '#005800', cyan: '#00e8d8',
    lblue: '#3cbcfc', blue: '#0058f8', dblue: '#0000bc', navy: '#000040', purple: '#6844fc',
    brown: '#ac7c00', dbrown: '#503000', sky: '#a4e4fc', teal: '#008888',
  };

  // 3 x 5 pixel font: 15 bits per glyph, row by row ('@' = heart)
  const FONT = {
    0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111',
    4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001001010010',
    8: '111101111101111', 9: '111101111001111',
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110',
    E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
    I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
    M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100',
    Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
    U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
    Y: '101101010010010', Z: '111001010100111',
    '.': '000000000000010', ',': '000000000010100', ':': '000010000010000', '!': '010010010000010',
    '?': '111001010000010', '-': '000000111000000', '+': '000010111010000', '/': '001001010100100',
    "'": '010010000000000', '(': '001010010010001', ')': '100010010010100', '*': '000101010101000',
    '=': '000111000111000', '%': '101001010100101', '>': '100010001010100', '<': '001010100010001',
    '#': '101111101111101', '_': '000000000000111', '@': '101111111010000', '$': '011110010011110',
  };

  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d');
  const padEl = document.getElementById('pad');
  const hintEl = document.getElementById('hint');
  const IS_TOUCH = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  // ------------------------------------------------------------------
  // Small helpers
  // ------------------------------------------------------------------
  const rnd = (a, b) => a + Math.random() * (b - a);
  const irnd = (n) => Math.floor(Math.random() * n);
  const pick = (list) => list[irnd(list.length)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = irnd(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };

  // ------------------------------------------------------------------
  // Drawing
  // ------------------------------------------------------------------
  function clear(color) {
    ctx.fillStyle = color || C.black;
    ctx.fillRect(0, 0, W, H);
  }

  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function box(x, y, w, h, color) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h);
    ctx.fillRect(x + w - 1, y, 1, h);
  }

  // Text the pixel font can't draw (Japanese, etc.) uses a system font:
  // 10 px at scale 1, 8 px per scale above that, centred on the 5-pixel line.
  const WIDE_FONT = '"Hiragino Kaku Gothic ProN","Yu Gothic UI","Meiryo","MS Gothic","Noto Sans JP",sans-serif';
  const isWide = (str) => /[^\x00-\x7f]/.test(str);
  const wideSize = (scale) => (scale === 1 ? 10 : scale * 8);

  function textWidth(str, scale) {
    str = String(str);
    scale = scale || 1;
    if (isWide(str)) {
      ctx.font = 'bold ' + wideSize(scale) + 'px ' + WIDE_FONT;
      return Math.ceil(Number(ctx.measureText(str).width)) || 0;
    }
    return str.length * 4 * scale - scale;
  }

  function text(str, x, y, color, scale, align) {
    str = String(str).toUpperCase();
    scale = scale || 1;
    const width = textWidth(str, scale);
    if (align === 'center') { x -= Math.floor(width / 2); } else if (align === 'right') { x -= width; }
    x = Math.round(x); y = Math.round(y);
    ctx.fillStyle = color || C.white;
    if (isWide(str)) {
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(str, x, y - Math.round((wideSize(scale) - 5 * scale) / 2));
      return;
    }
    for (let i = 0; i < str.length; i++) {
      const glyph = FONT[str[i]];
      if (!glyph) { continue; }
      for (let p = 0; p < 15; p++) {
        if (glyph.charCodeAt(p) === 49) {
          ctx.fillRect(x + i * 4 * scale + (p % 3) * scale, y + ((p / 3) | 0) * scale, scale, scale);
        }
      }
    }
  }

  // Text with a black drop shadow (readable on busy backgrounds)
  function textS(str, x, y, color, scale, align) {
    text(str, x + (scale || 1), y + (scale || 1), C.black, scale, align);
    text(str, x, y, color, scale, align);
  }

  function circle(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(Math.round(x), Math.round(y), Math.max(0.5, r), 0, Math.PI * 2);
    ctx.fill();
  }

  function ring(x, y, r, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.max(0.5, r), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Pixel-perfect line (Bresenham)
  function line(x0, y0, x1, y1, color) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    ctx.fillStyle = color;
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let n = 0; n < 2000; n++) {
      ctx.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) { break; }
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function poly(points, color) {
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      line(a[0], a[1], b[0], b[1], color);
    }
  }

  function fill(points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    ctx.fill();
  }

  // Sprites: rows of characters, '0'-'9'/'a'-'z' = index into colors, '.' = transparent.
  // Each (sprite, colors, scale, flip) combination is drawn once and cached.
  const spriteCache = new Map();
  function spr(rows, x, y, colors, scale, flip) {
    scale = scale || 1;
    const key = rows.join('/') + '|' + colors.join(',') + '|' + scale + (flip ? 'f' : '');
    let image = spriteCache.get(key);
    if (!image) {
      image = document.createElement('canvas');
      const w = rows[0].length, h = rows.length;
      image.width = w * scale;
      image.height = h * scale;
      const c = image.getContext('2d');
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
          const index = parseInt(rows[j][flip ? w - 1 - i : i], 36);
          if (!isNaN(index) && colors[index]) {
            c.fillStyle = colors[index];
            c.fillRect(i * scale, j * scale, scale, scale);
          }
        }
      }
      spriteCache.set(key, image);
    }
    ctx.drawImage(image, Math.round(x), Math.round(y));
  }

  // Standard top bar: score, level, lives
  function hud(g, background) {
    rect(0, 0, W, 9, background || C.black);
    text('SCORE ' + g.score, 2, 2, C.white);
    text('LV ' + g.level, W / 2, 2, C.yellow, 1, 'center');
    if (g.lives !== null && g.lives !== undefined) {
      text('@'.repeat(clamp(g.lives, 0, 9)), W - 2, 2, C.red, 1, 'right');
    }
  }

  const D = { W, H, C, ctx, clear, rect, box, text, textS, textWidth, circle, ring, line, poly, fill, spr, hud };

  // ------------------------------------------------------------------
  // Sound (tiny chip-tune synth)
  // ------------------------------------------------------------------
  let audio = null;
  let muted = false;

  function audioContext() {
    if (!audio) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) { audio = new AudioCtx(); }
      } catch (e) { audio = null; }
    }
    if (audio && audio.state === 'suspended') {
      try { audio.resume(); } catch (e) { /* ignore */ }
    }
    return audio;
  }

  function tone(freq, dur, type, vol, slide, delay) {
    if (muted) { return; }
    const a = audioContext();
    if (!a) { return; }
    try {
      const t = a.currentTime + (delay || 0);
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, t);
      if (slide) { osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur); }
      gain.gain.setValueAtTime(vol || 0.04, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(a.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (e) { /* ignore */ }
  }

  function noise(dur, vol) {
    if (muted) { return; }
    const a = audioContext();
    if (!a) { return; }
    try {
      const length = Math.max(1, Math.floor(a.sampleRate * (dur || 0.2)));
      const buffer = a.createBuffer(1, length, a.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) { data[i] = (Math.random() * 2 - 1) * (1 - i / length); }
      const source = a.createBufferSource();
      const gain = a.createGain();
      source.buffer = buffer;
      gain.gain.value = vol || 0.06;
      source.connect(gain);
      gain.connect(a.destination);
      source.start();
    } catch (e) { /* ignore */ }
  }

  const SOUNDS = {
    select: () => tone(660, 0.05),
    move: () => tone(220, 0.03, 'triangle', 0.03),
    coin: () => { tone(988, 0.06); tone(1319, 0.12, 'square', 0.04, 0, 0.06); },
    jump: () => tone(260, 0.16, 'square', 0.035, 420),
    shoot: () => tone(900, 0.08, 'square', 0.025, -650),
    hit: () => tone(200, 0.12, 'sawtooth', 0.05, -120),
    bump: () => tone(110, 0.06, 'triangle', 0.06),
    drop: () => tone(140, 0.07, 'triangle', 0.05),
    explode: () => noise(0.35, 0.08),
    power: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.08, 'square', 0.035, 0, i * 0.06)),
    level: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.1, 'square', 0.035, 0, i * 0.08)),
    die: () => tone(440, 0.6, 'triangle', 0.07, -380),
    win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.12, 'square', 0.035, 0, i * 0.1)),
  };

  function sfx(name) {
    const sound = SOUNDS[name];
    if (sound) { sound(); }
  }

  function buzz(ms) {
    try { if (navigator.vibrate) { navigator.vibrate(ms); } } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------------
  // Input: keyboard + touch gamepad -> held / press (pressed this frame)
  // ------------------------------------------------------------------
  const BUTTONS = ['left', 'right', 'up', 'down', 'a', 'b', 'start'];
  const KEYS = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    KeyZ: 'a', KeyJ: 'a', Space: 'a', KeyX: 'b', KeyK: 'b',
    Enter: 'start', KeyP: 'start', Escape: 'start',
  };
  const keysDown = {};
  const touchHeld = {};
  const latch = {};      // pressed and released between two frames still counts
  const previous = {};
  const holdFrames = {};
  // held = button is down, press = went down this frame,
  // repeat = like a keyboard: once on press, then again every 5 frames while held
  const input = { held: {}, press: {}, repeat: {} };
  const pointers = new Map();
  let padMode = 'all';
  let padButtons = [];

  function readInput() {
    for (const b of BUTTONS) {
      let held = !!touchHeld[b];
      if (!held) {
        for (const code in keysDown) {
          if (KEYS[code] === b) { held = true; break; }
        }
      }
      input.press[b] = (held && !previous[b]) || !!latch[b];
      input.held[b] = held;
      holdFrames[b] = held ? (holdFrames[b] || 0) + 1 : 0;
      input.repeat[b] = input.press[b] || (holdFrames[b] > 16 && (holdFrames[b] - 16) % 5 === 0);
      previous[b] = held;
      latch[b] = false;
    }
  }

  // Sound on/off. Inside the arcade's play page (an iframe) the page's
  // Mute button sends { arcade: 'sound', muted } and we answer with
  // { arcadeSound: 1, muted } - also after "M" - so its button stays in step.
  function reportSound() {
    if (window.parent === window) { return; }
    try { window.parent.postMessage({ arcadeSound: 1, muted }, '*'); } catch (e) { /* no parent */ }
  }

  function setMuted(value) {
    muted = !!value;
    padEl.querySelectorAll('[data-btn="mute"]').forEach((el) => { el.textContent = muted ? 'MUTED' : 'SOUND'; });
    reportSound();
  }

  function toggleMute() {
    setMuted(!muted);
    if (!muted) { sfx('select'); }
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || !e.data || e.data.arcade !== 'sound') { return; }
    setMuted(e.data.muted);
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM') { toggleMute(); return; }
    const b = KEYS[e.code];
    if (!b) { return; }
    e.preventDefault();
    audioContext();
    if (!keysDown[e.code]) { latch[b] = true; }
    keysDown[e.code] = true;
  });
  window.addEventListener('keyup', (e) => { delete keysDown[e.code]; });
  window.addEventListener('blur', () => { for (const k in keysDown) { delete keysDown[k]; } });

  function escapeHtml(str) {
    return String(str).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  }

  function buildPad(config) {
    const p = Object.assign({ dpad: 'all', a: 'A', b: false }, config.pad || {});
    padMode = p.dpad;
    const directions = { all: ['up', 'left', 'right', 'down'], h: ['left', 'right'], v: ['up', 'down'] };
    let html = '';
    if (p.dpad) {
      html += '<div class="dpad dpad-' + p.dpad + '" data-btn="dpad">'
        + directions[p.dpad].map((d) => '<i class="arr ' + d + '" data-show="' + d + '"></i>').join('')
        + '</div>';
    } else {
      html += '<div class="dpad-space"></div>';
    }
    html += '<div class="meta"><b class="small" data-btn="start" data-show="start">START</b>'
      + '<b class="small" data-btn="mute">SOUND</b></div>';
    html += '<div class="btns">'
      + (p.b ? '<b class="btn" data-btn="b" data-show="b">' + escapeHtml(tr(p.b)) + '</b>' : '')
      + (p.a ? '<b class="btn" data-btn="a" data-show="a">' + escapeHtml(tr(p.a)) + '</b>' : '')
      + '</div>';
    padEl.innerHTML = html;
    padButtons = Array.from(padEl.querySelectorAll('[data-show]'));
  }

  function buttonsAt(x, y) {
    const el = document.elementFromPoint(x, y);
    const target = el && el.closest ? el.closest('[data-btn]') : null;
    if (!target) { return []; }
    const name = target.dataset.btn;
    if (name === 'mute') { return []; }
    if (name !== 'dpad') { return [name]; }
    const r = target.getBoundingClientRect();
    const dx = (x - r.left - r.width / 2) / (r.width / 2);
    const dy = (y - r.top - r.height / 2) / (r.height / 2);
    const horizontal = padMode !== 'v', vertical = padMode !== 'h', both = horizontal && vertical;
    const out = [];
    const dead = 0.2;
    if (horizontal && Math.abs(dx) > dead && (!both || Math.abs(dx) >= Math.abs(dy) * 0.45)) { out.push(dx < 0 ? 'left' : 'right'); }
    if (vertical && Math.abs(dy) > dead && (!both || Math.abs(dy) >= Math.abs(dx) * 0.45)) { out.push(dy < 0 ? 'up' : 'down'); }
    return out;
  }

  function recomputeTouch() {
    const old = Object.assign({}, touchHeld);
    for (const b of BUTTONS) { touchHeld[b] = false; }
    pointers.forEach((list) => list.forEach((b) => { touchHeld[b] = true; }));
    for (const b of BUTTONS) {
      if (touchHeld[b] && !old[b]) { latch[b] = true; buzz(6); }
    }
    padButtons.forEach((el) => el.classList.toggle('on', !!touchHeld[el.dataset.show]));
  }

  padEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audioContext();
    const target = e.target.closest ? e.target.closest('[data-btn]') : null;
    if (target && target.dataset.btn === 'mute') {
      toggleMute();
      return;
    }
    try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    pointers.set(e.pointerId, buttonsAt(e.clientX, e.clientY));
    recomputeTouch();
  });
  padEl.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId, buttonsAt(e.clientX, e.clientY));
      recomputeTouch();
    }
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((name) => {
    padEl.addEventListener(name, (e) => {
      if (pointers.delete(e.pointerId)) { recomputeTouch(); }
    });
  });

  // Tapping the screen starts / resumes / restarts
  canvas.addEventListener('pointerdown', () => {
    audioContext();
    if (state !== 'play') { latch.start = true; }
  });

  // Phones: no scrolling, no long-press menu
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ------------------------------------------------------------------
  // Language. The arcade's play page opens the game as ...#lang=ja or
  // #lang=en and changes the hash when the visitor switches language, so
  // the game follows without reloading. Japanese is the default.
  //
  // Texts are English in the game code. In Japanese, tr() looks them up:
  // engine phrases below + config.ja (the game's own phrases). A key may
  // hold {placeholders}: 'BONUS +{n}' matches 'BONUS +500'; each matched
  // part is translated too when it can be. A game can also override the
  // engine texts with config.texts(lang).
  // ------------------------------------------------------------------
  const META = window.ARCADE_META || {};
  let lang = langFromHash() || 'ja';
  const missing = new Set(); // English texts without a Japanese version (tests)

  function langFromHash() {
    try {
      const m = /(?:^#|[#&])lang=(ja|en)\b/.exec(window.location.hash || '');
      return m ? m[1] : null;
    } catch (e) { return null; }
  }

  const TEXTS = {
    pushStart: 'PUSH START', tapStart: 'TAP START', best: 'BEST ', score: 'SCORE ',
    paused: 'PAUSED', tapGoOn: 'TAP TO GO ON', gameOver: 'GAME OVER', tapAgain: 'TAP TO PLAY AGAIN',
    level: 'LEVEL ', ready: 'READY!', getReady: 'GET READY',
    moveAll: 'ARROWS/WASD: MOVE', moveH: 'LEFT/RIGHT OR A/D: MOVE', moveV: 'UP/DOWN OR W/S: MOVE',
    keyA: 'Z/SPACE: ', keyB: 'X: ', pauseKeys: 'ENTER: PAUSE  M: SOUND',
  };
  const TEXTS_JA = {
    pushStart: 'START をおしてね', tapStart: 'タップでスタート', best: 'ベスト ', score: 'スコア ',
    paused: 'ポーズ', tapGoOn: 'タップでつづける', gameOver: 'ゲームオーバー', tapAgain: 'タップでもういちど',
    level: 'レベル ', ready: 'じゅんびOK!', getReady: 'つぎへ!',
    moveAll: '矢印/WASD: いどう', moveH: '左右/A・D: いどう', moveV: '上下/W・S: いどう',
    keyA: 'Z/スペース: ', keyB: 'X: ', pauseKeys: 'ENTER: ポーズ  M: サウンド',
  };

  // Phrases many games share (button labels and messages)
  const PHRASES_JA = {
    'YOU WIN!': 'かち!', 'ALL CLEAR!': 'オールクリア!', 'STAGE CLEAR': 'ステージクリア', 'STAGE CLEAR +{n}': 'ステージクリア +{n}',
    'BONUS +{n}': 'ボーナス +{n}', 'TIME BONUS +{n}': 'タイムボーナス +{n}', 'TIME UP': 'タイムアップ', 'FASTER!': 'スピードアップ!',
    'LIVES LEFT {n}': 'のこり {n}', 'OUCH!': 'いたっ!', 'CRASH!': 'クラッシュ!', 'CRASHED!': 'クラッシュ!',
    'SMARTER COMPUTER': 'コンピューターが強くなった', 'SOLVED IN {n} MOVES': '{n}手でクリア',
    FIRE: 'うつ', JUMP: 'ジャンプ', DROP: 'おとす', TURN: 'まわす', UP: 'のぼる', STOP: 'ストップ', OPEN: 'ひらく',
    FLAG: 'はた', PLACE: 'おく', MARK: 'マーク', FLIP: 'めくる', BOMB: 'ばくだん', GO: 'スタート', UNDO: 'もどす',
    RESET: 'やりなおし', GAS: 'アクセル', BRAKE: 'ブレーキ', WARP: 'ワープ', SWING: 'うつ', BONK: 'たたく', DASH: 'ダッシュ',
  };

  let phrases = null; // exact phrases, then the ones with {placeholders}
  function compilePhrases() {
    const all = Object.assign({}, PHRASES_JA, (cfg && cfg.ja) || {});
    const patterns = [];
    for (const key in all) {
      if (key.indexOf('{') < 0) { continue; }
      const names = [];
      const source = key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, (m, name) => { names.push(name); return '(.+?)'; });
      patterns.push({ re: new RegExp('^' + source + '$'), names, out: all[key] });
    }
    phrases = { all, patterns };
  }

  /** The text in the current language (English stays as it is). */
  function tr(str) {
    if (lang !== 'ja' || typeof str !== 'string' || str === '') { return str; }
    if (!phrases) { compilePhrases(); }
    if (Object.prototype.hasOwnProperty.call(phrases.all, str) && str.indexOf('{') < 0) { return phrases.all[str]; }
    for (const p of phrases.patterns) {
      const m = p.re.exec(str);
      if (m) {
        let out = p.out;
        p.names.forEach((name, i) => { out = out.split('{' + name + '}').join(trPart(m[i + 1])); });
        return out;
      }
    }
    // (text that already holds Japanese, e.g. from config.texts, is fine)
    if (/[A-Z]{2}/.test(str) && !/[^\x00-\x7f]/.test(str)) { missing.add(str); }
    return str;
  }

  /** A matched part: a number stays, words are translated when possible. */
  function trPart(part) {
    if (!/[A-Z]{2}/.test(part)) { return part; }
    if (!phrases) { compilePhrases(); }
    return Object.prototype.hasOwnProperty.call(phrases.all, part) ? phrases.all[part] : tr(part);
  }

  function T(key) {
    const own = cfg && cfg.texts ? cfg.texts(lang) : null;
    if (own && own[key] !== undefined) { return own[key]; }
    return lang === 'ja' && TEXTS_JA[key] !== undefined ? TEXTS_JA[key] : TEXTS[key];
  }

  /** Switch language (also from inside a game, e.g. Ember Keeper's B button). */
  function setLang(value) {
    if ((value !== 'ja' && value !== 'en') || value === lang) { return; }
    lang = value;
    if (cfg) { buildPad(cfg); refreshHint(); }
  }

  window.addEventListener('hashchange', () => { const l = langFromHash(); if (l) { setLang(l); } });
  window.addEventListener('message', (e) => {
    if (e.source === window.parent && e.data && e.data.arcade === 'lang') { setLang(e.data.lang); }
  });

  // ------------------------------------------------------------------
  // Game flow: title -> play (levels, banners) <-> pause -> over
  // ------------------------------------------------------------------
  let cfg = null;
  let state = 'title';
  let g = null;
  let best = 0;
  let storageKey = '';
  let bannerTime = 0, bannerText = '', bannerSub = '';
  let overText = '', overTime = 0, overWon = false;
  let shakeTime = 0;
  let clock = 0;

  function loadBest() {
    try { best = Number(window.localStorage.getItem(storageKey)) || 0; } catch (e) { best = 0; }
  }

  function saveBest() {
    try { window.localStorage.setItem(storageKey, String(best)); } catch (e) { /* sandboxed */ }
  }

  function banner(title, sub, frames) {
    bannerText = tr(title);
    bannerSub = tr(sub || '');
    bannerTime = frames || 90;
  }

  function newGame() {
    g = { score: 0, level: 1, lives: cfg.lives === undefined ? 3 : cfg.lives, frame: 0 };
    cfg.init(g);
    if (cfg.startLevel) { cfg.startLevel(g); }
    state = 'play';
    overText = '';
    if (cfg.startBanner !== false) { banner(T('level') + '1', cfg.readyText || T('ready'), 75); }
    sfx('select');
  }

  // End the game. won = true shows the message in green with a fanfare.
  function over(message, won) {
    if (state !== 'play') { return; }
    state = 'over';
    overText = tr(message || T('gameOver'));
    overWon = !!won;
    overTime = 0;
    if (g.score > best) { best = g.score; saveBest(); }
    sfx(won ? 'win' : 'die');
    if (!won) { buzz([80, 40, 140]); }
  }

  function levelUp(sub) {
    g.level++;
    if (cfg.startLevel) { cfg.startLevel(g); }
    banner(T('level') + g.level, sub || T('getReady'), 100);
    sfx('level');
  }

  function step() {
    readInput();
    clock++;
    if (state === 'title') {
      if (cfg.titleInput) { cfg.titleInput(input); }
      if (input.press.start || input.press.a) { newGame(); }
      return;
    }
    if (state === 'over') {
      overTime++;
      if (overTime > 45 && (input.press.start || input.press.a)) { newGame(); }
      return;
    }
    if (state === 'pause') {
      if (input.press.start) { state = 'play'; }
      return;
    }
    if (input.press.start) { state = 'pause'; return; }
    if (shakeTime > 0) { shakeTime--; }
    if (bannerTime > 0) { bannerTime--; return; }
    g.frame++;
    cfg.update(g, input);
  }

  function overlay(alpha) {
    ctx.fillStyle = 'rgba(0,0,0,' + alpha + ')';
    ctx.fillRect(0, 0, W, H);
  }

  function blink(rate) {
    return Math.floor(clock / (rate || 30)) % 2 === 0;
  }

  function keyboardHelp() {
    const move = { all: T('moveAll'), h: T('moveH'), v: T('moveV') };
    const p = Object.assign({ dpad: 'all', a: 'A', b: false }, cfg.pad || {});
    const lines = [];
    if (p.dpad) { lines.push(move[p.dpad]); }
    let keys = '';
    if (p.a) { keys += T('keyA') + (T('btnA') || tr(p.a)); }
    if (p.b) { keys += '  ' + T('keyB') + (T('btnB') || tr(p.b)); }
    if (keys) { lines.push(keys); }
    lines.push(T('pauseKeys'));
    return lines;
  }

  function drawTitle() {
    clear(cfg.titleColor || C.navy);
    if (cfg.drawTitle) { cfg.drawTitle(D, clock); }
    const title = (T('title') || (lang === 'ja' && META.title_ja) || cfg.title).toUpperCase();
    const scale = textWidth(title, 3) <= 244 ? 3 : 2;
    textS(title, W / 2, 46, C.yellow, scale, 'center');
    if (blink(30)) { textS(IS_TOUCH ? T('tapStart') : T('pushStart'), W / 2, 120, C.white, 1, 'center'); }
    text(T('best') + best, W / 2, 136, C.lgray, 1, 'center');
    const help = typeof cfg.help === 'function' ? cfg.help() : cfg.help;
    const lines = (help || []).map(tr).concat(IS_TOUCH ? [] : keyboardHelp());
    const gap = lines.some(isWide) ? 11 : 9;
    const top = Math.min(166, 236 - lines.length * gap);
    lines.forEach((l, i) => textS(l, W / 2, top + i * gap, C.lgray, 1, 'center'));
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (shakeTime > 0) { ctx.translate(irnd(5) - 2, irnd(5) - 2); }
    if (state === 'title') { drawTitle(); return; }
    cfg.draw(g, D);
    if (bannerTime > 0 && state === 'play') {
      rect(0, 96, W, 40, 'rgba(0,0,0,0.75)');
      textS(bannerText, W / 2, 102, C.yellow, 2, 'center');
      if (bannerSub) { textS(bannerSub, W / 2, 122, C.white, 1, 'center'); }
    }
    if (state === 'pause') {
      overlay(0.6);
      textS(T('paused'), W / 2, 100, C.yellow, 2, 'center');
      if (blink(30)) { textS(IS_TOUCH ? T('tapGoOn') : T('pushStart'), W / 2, 124, C.white, 1, 'center'); }
    }
    if (state === 'over') {
      overlay(0.65);
      textS(overText, W / 2, 84, overWon ? C.lgreen : C.red, 2, 'center');
      textS(T('score') + g.score, W / 2, 112, C.white, 1, 'center');
      textS(T('best') + best, W / 2, 124, C.lgray, 1, 'center');
      if (overTime > 45 && blink(30)) { textS(IS_TOUCH ? T('tapAgain') : T('pushStart'), W / 2, 148, C.white, 1, 'center'); }
    }
  }

  let last = 0;
  let accumulator = 0;
  function frame(t) {
    if (!last) { last = t; }
    accumulator += Math.min(t - last, 200);
    last = t;
    let steps = 0;
    while (accumulator >= STEP && steps < 8) {
      step();
      accumulator -= STEP;
      steps++;
    }
    render();
    window.requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (state === 'play') { state = 'pause'; }
      pointers.clear();
      recomputeTouch();
      for (const k in keysDown) { delete keysDown[k]; }
    }
  });

  function run(config) {
    cfg = config;
    storageKey = 'arcade_best_' + config.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    loadBest();
    buildPad(config);
    refreshHint();
    window.requestAnimationFrame(frame);
  }

  // The line of help under the screen (call again after a language change)
  function refreshHint() {
    if (!hintEl || !cfg) { return; }
    const help = typeof cfg.help === 'function' ? cfg.help() : cfg.help;
    hintEl.textContent = keyboardHelp().concat((help || []).map(tr)).join('  |  ');
  }

  window.Arcade = {
    run, refreshHint, tr, setLang, lang: () => lang, W, H, C, D, sfx, tone, noise, buzz, over, levelUp, banner,
    shake: (frames) => { shakeTime = frames; },
    rnd, irnd, pick, clamp, dist, hit, shuffle,
    touch: IS_TOUCH,
    debug: () => ({ state, g, bannerTime, config: cfg, lang, missing: Array.from(missing) }),
  };
})();
