/* =====================================================================
 * Board-game shell - shared by the turn-based "vs computer" games
 * (inlined at build, so every game is still ONE self-contained file).
 *
 *  - page layout: title, level badge, crisp pixel canvas, status line, buttons
 *  - level selector (+ extra options), New Game, Undo, game-over screen
 *  - "Computer is thinking" while the AI runs inside setTimeout
 *  - undo history (snapshots taken when a player turn starts)
 *  - pixel drawing helpers (pixel disc, 3x5 font)
 *
 * A game calls BoardShell.create({ title, width, height, levels, options,
 *   tools, start, draw, pointer, key, undo, canUndo, animating, thumbnail, ja }).
 *
 * Language: like the arcade engine, the page is opened as ...#lang=ja|en
 * (Japanese by default) and follows hash changes. All UI text is English
 * in the code; in Japanese, tr() looks it up in SHELL_JA + game.ja.
 * Keys may hold {placeholders}: 'Promote {k}' matches 'Promote と'.
 * Drawing must stay on fillRect / fillStyle / globalAlpha / transforms
 * (plus fillText) so the build can render a thumbnail without a browser.
 * ===================================================================== */
(function () {
  'use strict';

  // ---------------- language -----------------------------------------
  const META = window.ARCADE_META || {};
  let lang = langFromHash() || 'ja';
  let onLangChange = null;
  const missing = new Set(); // English texts without a Japanese version (tests)

  function langFromHash() {
    try {
      const m = /(?:^#|[#&])lang=(ja|en)\b/.exec(window.location.hash || '');
      return m ? m[1] : null;
    } catch (e) { return null; }
  }

  // Texts every board game shares
  const SHELL_JA = {
    'New Game': '新しいゲーム', Undo: '待った', 'Choose a level': 'レベルをえらぶ', Start: 'スタート',
    'Back to game': 'ゲームにもどる', 'View board': '盤面を見る', Cancel: 'キャンセル',
    'Computer is thinking': 'コンピューターが考え中…', 'YOU WIN!': 'あなたの勝ち!', 'YOU LOSE': 'あなたの負け', DRAW: '引き分け',
    Beginner: '入門', Easy: 'やさしい', Normal: 'ふつう', Hard: 'むずかしい', Expert: '達人',
    'Looks 2 moves ahead': '2手先まで読む', 'Looks 3 moves ahead': '3手先まで読む',
    'Looks 1 move ahead, often careless': '1手先まで読む。よくミスする',
    'Looks 2 moves ahead, no mistakes': '2手先まで読む。ミスしない',
    'Looks 4 moves ahead, no mistakes': '4手先まで読む。ミスしない',
    'The board is full.': '盤がうまりました。', 'The board is full: draw.': '盤がうまりました。引き分けです。',
    'Check! Your move': '王手! あなたの番です', 'Your move': 'あなたの番です', Checkmate: '詰み',
    '{reason}: you win!': '{reason}。あなたの勝ち!', '{reason}: computer wins': '{reason}。コンピューターの勝ち',
    '{reason}: draw': '{reason}。引き分け', '{reason}.': '{reason}。',
  };

  let phrases = { all: SHELL_JA, patterns: [] };
  function compilePhrases(extra) {
    const all = Object.assign({}, SHELL_JA, extra || {});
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
    if (Object.prototype.hasOwnProperty.call(phrases.all, str) && str.indexOf('{') < 0) { return phrases.all[str]; }
    for (const p of phrases.patterns) {
      const m = p.re.exec(str);
      if (m) {
        let out = p.out;
        p.names.forEach((name, i) => { out = out.split('{' + name + '}').join(tr(m[i + 1])); });
        return out;
      }
    }
    if (/[A-Za-z]{2}/.test(str) && !/[^\x00-\x7f]/.test(str)) { missing.add(str); }
    return str;
  }

  function setLang(value) {
    if ((value !== 'ja' && value !== 'en') || value === lang) { return; }
    lang = value;
    if (onLangChange) { onLangChange(); }
  }

  window.addEventListener('hashchange', () => { const l = langFromHash(); if (l) { setLang(l); } });
  window.addEventListener('message', (e) => {
    if (e.source === window.parent && e.data && e.data.arcade === 'lang') { setLang(e.data.lang); }
  });

  const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  // 3 x 5 pixel font: 15 bits per glyph, row by row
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
    '.': '000000000000010', ':': '000010000010000', '!': '010010010000010', '-': '000000111000000',
    '+': '000010111010000', '/': '001001010100100', "'": '010010000000000', 'x': '000101010101000',
  };

  function textWidth(str, scale) {
    return String(str).length * 4 * (scale || 1) - (scale || 1);
  }

  /** Pixel text with the 3x5 font. align: 'left' | 'center' | 'right'. */
  function text(ctx, str, x, y, color, scale, align) {
    str = String(str).toUpperCase();
    scale = scale || 1;
    const width = textWidth(str, scale);
    if (align === 'center') { x -= Math.floor(width / 2); } else if (align === 'right') { x -= width; }
    ctx.fillStyle = color;
    for (let i = 0; i < str.length; i++) {
      const glyph = FONT[str[i]] || (str[i] === 'X' ? FONT.X : null);
      if (!glyph) { continue; }
      for (let p = 0; p < 15; p++) {
        if (glyph.charCodeAt(p) === 49) {
          ctx.fillRect(x + i * 4 * scale + (p % 3) * scale, y + ((p / 3) | 0) * scale, scale, scale);
        }
      }
    }
  }

  /** Text with a 1-step drop shadow. */
  function textS(ctx, str, x, y, color, scale, align, shadow) {
    text(ctx, str, x + (scale || 1), y + (scale || 1), shadow || '#000', scale, align);
    text(ctx, str, x, y, color, scale, align);
  }

  /** Filled pixel circle with diameter 2r, centred on the pixel corner (cx, cy). */
  function disc(ctx, cx, cy, r, color) {
    ctx.fillStyle = color;
    for (let dy = -r; dy < r; dy++) {
      const y = dy + 0.5;
      const half = Math.round(Math.sqrt(r * r - y * y));
      if (half > 0) { ctx.fillRect(cx - half, cy + dy, half * 2, 1); }
    }
  }

  /** One-pixel pixel-circle outline (same shape as disc). */
  function ring(ctx, cx, cy, r, color) {
    ctx.fillStyle = color;
    let prev = 0;
    for (let dy = -r; dy < 0; dy++) {
      const y = dy + 0.5;
      const half = Math.round(Math.sqrt(r * r - y * y));
      const w = Math.max(1, half - prev);
      ctx.fillRect(cx - half, cy + dy, w, 1);
      ctx.fillRect(cx + half - w, cy + dy, w, 1);
      ctx.fillRect(cx - half, cy - dy - 1, w, 1);
      ctx.fillRect(cx + half - w, cy - dy - 1, w, 1);
      prev = half;
    }
  }

  /** Outline of a rectangle, `t` pixels thick. */
  function frame(ctx, x, y, w, h, color, t) {
    t = t || 1;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, t);
    ctx.fillRect(x, y + h - t, w, t);
    ctx.fillRect(x, y, t, h);
    ctx.fillRect(x + w - t, y, t, h);
  }

  /** Random item / random index helpers. */
  const irnd = (n) => Math.floor(Math.random() * n);

  /**
   * Undo history. save() is called each time a PLAYER turn starts.
   * "live" = it is the player's turn right now (the newest snapshot is the
   * current position), so undo has to go one snapshot further back.
   */
  function history() {
    let list = [];
    return {
      clear() { list = []; },
      save(snapshot) { list.push(snapshot); },
      canUndo(live) { return list.length >= (live ? 2 : 1); },
      undo(live) {
        if (live && list.length >= 2) { list.pop(); }
        return list[list.length - 1];
      },
    };
  }

  function el(tag, className, content) {
    const node = document.createElement(tag);
    if (className) { node.className = className; }
    if (content !== undefined && content !== null) { node.textContent = content; }
    return node;
  }

  function button(label, className) {
    const b = el('button', className || 'btn', label);
    b.type = 'button';
    return b;
  }

  let current = null;

  function create(game) {
    const W = game.width, H = game.height;
    const app = document.getElementById('app');
    compilePhrases(game.ja);
    const displayTitle = () => (lang === 'ja' && META.title_ja) || game.title;
    const toolLabel = (tool) => tr(typeof tool.label === 'function' ? tool.label() : tool.label);

    const top = el('header', 'top');
    const badge = el('span', 'badge', tr('Choose a level'));
    const titleEl = el('h1', null, displayTitle());
    top.append(titleEl, badge);
    const stage = el('div', 'stage');
    const canvas = el('canvas', 'board');
    canvas.width = W;
    canvas.height = H;
    canvas.setAttribute('aria-label', game.title + ' board');
    stage.append(canvas);

    const statusEl = el('div', 'status', '');
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-live', 'polite');

    const bar = el('nav', 'bar');
    const newBtn = button(tr('New Game'), 'btn primary');
    const undoBtn = button(tr('Undo'));
    bar.append(newBtn, undoBtn);
    const toolButtons = {};
    (game.tools || []).forEach((tool) => {
      const b = button(toolLabel(tool));
      b.addEventListener('click', () => { tool.onClick(b); b.textContent = toolLabel(tool); invalidate(); });
      bar.append(b);
      toolButtons[tool.id] = b;
    });

    const layer = el('div', 'layer');
    layer.hidden = true;
    app.append(top, stage, statusEl, bar, layer);

    const ctx = canvas.getContext('2d');
    let scale = 1;
    let dirty = true;
    let thinking = false;
    let token = 0; // bumped to cancel a pending AI move or game-over screen
    let started = false;
    let layerClosable = false;
    let redrawLayer = null; // rebuilds the open card (after a language change)
    let lastStatus = ['', ''];
    let levelIndex = game.defaultLevel === undefined ? 2 : game.defaultLevel;
    const options = {};
    (game.options || []).forEach((o) => { options[o.id] = o.value; });

    // ---------------- canvas size: whole device pixels per board pixel --
    function fit() {
      const dpr = window.devicePixelRatio || 1;
      const availW = stage.clientWidth || (window.innerWidth || 360) - 16;
      const availH = stage.clientHeight || (window.innerHeight || 640) - 160;
      const cssFit = Math.max(0.5, Math.min(availW / W, availH / H));
      scale = Math.max(1, Math.floor(cssFit * dpr));
      canvas.width = W * scale;
      canvas.height = H * scale;
      canvas.style.width = (W * scale) / dpr + 'px';
      canvas.style.height = (H * scale) / dpr + 'px';
      dirty = true;
    }

    function paint() {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 1;
      if (started) { game.draw(ctx, now()); } else { game.thumbnail(ctx); }
    }

    function loop() {
      requestAnimationFrame(loop);
      const animating = started && game.animating && game.animating();
      if (!dirty && !animating) { return; }
      dirty = false;
      paint();
    }

    function invalidate() {
      dirty = true;
      undoBtn.disabled = !started || !game.canUndo();
    }

    // ---------------- status line ---------------------------------------
    function status(message, kind) {
      lastStatus = [message, kind];
      statusEl.textContent = tr(message || '');
      statusEl.className = 'status' + (kind ? ' ' + kind : '');
    }

    // ---------------- AI turn --------------------------------------------
    /**
     * Show "Computer is thinking", then run compute() inside setTimeout so the
     * message is painted first. apply(result) is skipped if the game was
     * changed meanwhile (Undo / New Game).
     */
    function think(compute, apply) {
      const mine = ++token;
      thinking = true;
      status('Computer is thinking', 'think');
      invalidate();
      setTimeout(() => {
        if (mine !== token) { return; }
        const result = compute();
        if (mine !== token) { return; }
        thinking = false;
        apply(result);
        invalidate();
      }, 60);
    }

    function cancel() {
      token++;
      thinking = false;
    }

    // ---------------- layers (setup, game over, questions) ----------------
    function showLayer(card, closable, redraw) {
      redrawLayer = redraw || null;
      layer.textContent = '';
      layer.append(card);
      layer.hidden = false;
      layerClosable = !!closable;
      const first = card.querySelector('.on') || card.querySelector('button');
      if (first && first.focus) { try { first.focus({ preventScroll: true }); } catch (e) { /* old browsers */ } }
    }

    function hideLayer() {
      layer.hidden = true;
      layer.textContent = '';
    }

    function openSetup() {
      const card = el('div', 'card');
      card.append(el('h2', null, displayTitle()));
      if (game.tagline) { card.append(el('p', null, tr(game.tagline))); }
      card.append(el('p', 'label', tr('Choose a level')));
      const list = el('div', 'levels');
      const levelButtons = game.levels.map((level, i) => {
        const b = button('', 'btn lvl');
        b.append(el('b', null, i + 1 + '. ' + tr(level.name)), el('small', null, tr(level.info || '')));
        b.addEventListener('click', () => { levelIndex = i; mark(); });
        list.append(b);
        return b;
      });
      const mark = () => levelButtons.forEach((b, i) => b.classList.toggle('on', i === levelIndex));
      mark();
      card.append(list);

      (game.options || []).forEach((option) => {
        const box = el('div', 'opt');
        box.append(el('p', 'label', tr(option.label)));
        const seg = el('div', 'seg');
        const choiceButtons = option.choices.map((choice) => {
          const b = button(tr(choice.label));
          b.addEventListener('click', () => {
            options[option.id] = choice.value;
            choiceButtons.forEach((x, j) => x.classList.toggle('on', option.choices[j].value === choice.value));
          });
          b.classList.toggle('on', options[option.id] === choice.value);
          seg.append(b);
          return b;
        });
        box.append(seg);
        card.append(box);
      });

      const row = el('div', 'row');
      const startBtn = button(tr('Start'), 'btn primary');
      startBtn.addEventListener('click', startGame);
      row.append(startBtn);
      if (started) {
        const back = button(tr('Back to game'));
        back.addEventListener('click', hideLayer);
        row.append(back);
      }
      card.append(row);
      showLayer(card, started, openSetup);
    }

    function startGame() {
      hideLayer();
      cancel();
      started = true;
      badge.textContent = badgeText();
      game.start(levelIndex, Object.assign({}, options));
      invalidate();
    }

    function badgeText() {
      return started ? 'LV' + (levelIndex + 1) + ' ' + tr(game.levels[levelIndex].name) : tr('Choose a level');
    }

    /** Game-over screen, shown after `delay` ms (so the final move is seen). */
    function gameOver(title, detail, delay) {
      const mine = token;
      setTimeout(() => {
        if (mine !== token) { return; }
        showGameOver(title, detail);
      }, delay === undefined ? 700 : delay);
    }

    function showGameOver(title, detail) {
      const card = el('div', 'card');
      card.append(el('h2', 'big', tr(title)));
      if (detail) { card.append(el('p', null, tr(detail))); }
      const row = el('div', 'row');
      const again = button(tr('New Game'), 'btn primary');
      again.addEventListener('click', openSetup);
      row.append(again);
      if (game.canUndo()) {
        const undo = button(tr('Undo'));
        undo.addEventListener('click', doUndo);
        row.append(undo);
      }
      const view = button(tr('View board'));
      view.addEventListener('click', hideLayer);
      row.append(view);
      card.append(row);
      showLayer(card, true, () => showGameOver(title, detail));
    }

    /**
     * Ask a question with picture buttons, e.g. a promotion piece.
     * choices: [{ label, value, icon(ctx) on a 16x16 grid }]. done(value | null).
     */
    function ask(title, choices, done, cancellable) {
      const card = el('div', 'card');
      card.append(el('h2', null, tr(title)));
      const box = el('div', 'choices');
      choices.forEach((choice) => {
        const b = button('');
        if (choice.icon) {
          const c = el('canvas');
          c.width = 48;
          c.height = 48;
          c.style.width = '48px';
          c.style.height = '48px';
          const cx = c.getContext('2d');
          cx.setTransform(3, 0, 0, 3, 0, 0);
          cx.imageSmoothingEnabled = false;
          choice.icon(cx);
          b.append(c);
        }
        b.append(el('span', null, tr(choice.label)));
        b.addEventListener('click', () => { hideLayer(); done(choice.value); invalidate(); });
        box.append(b);
      });
      card.append(box);
      if (cancellable) {
        const row = el('div', 'row');
        const no = button(tr('Cancel'));
        no.addEventListener('click', () => { hideLayer(); done(null); invalidate(); });
        row.append(no);
        card.append(row);
      }
      showLayer(card, false, () => ask(title, choices, done, cancellable));
    }

    function doUndo() {
      if (!started || !game.canUndo()) { return; }
      cancel();
      hideLayer();
      game.undo();
      invalidate();
    }

    // ---------------- input -------------------------------------------------
    function toBoard(e) {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) * W) / (r.width || 1), y: ((e.clientY - r.top) * H) / (r.height || 1) };
    }

    function pointer(kind) {
      return (e) => {
        if (!started || !layer.hidden || !game.pointer) { return; }
        if (kind === 'down' && e.preventDefault) { e.preventDefault(); }
        const p = kind === 'leave' ? { x: -1, y: -1 } : toBoard(e);
        game.pointer(kind, p.x, p.y, e.pointerType || 'mouse', e.buttons || 0);
        invalidate();
      };
    }

    canvas.addEventListener('pointerdown', pointer('down'));
    canvas.addEventListener('pointermove', pointer('move'));
    canvas.addEventListener('pointerup', pointer('up'));
    canvas.addEventListener('pointerleave', pointer('leave'));
    canvas.addEventListener('pointercancel', pointer('leave'));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    newBtn.addEventListener('click', openSetup);
    undoBtn.addEventListener('click', doUndo);

    window.addEventListener('keydown', (e) => {
      if (!layer.hidden) {
        if (e.key === 'Escape' && layerClosable) { hideLayer(); }
        return;
      }
      if (!started) { return; }
      if (e.key === 'u' || e.key === 'U' || e.key === 'Backspace') { e.preventDefault(); doUndo(); return; }
      if (e.key === 'n' || e.key === 'N') { openSetup(); return; }
      if (game.key && game.key(e.key)) { e.preventDefault(); invalidate(); }
    });

    window.addEventListener('resize', fit);

    // Language changed: rewrite every label, and the open card if any
    onLangChange = () => {
      titleEl.textContent = displayTitle();
      badge.textContent = badgeText();
      newBtn.textContent = tr('New Game');
      undoBtn.textContent = tr('Undo');
      (game.tools || []).forEach((tool) => { toolButtons[tool.id].textContent = toolLabel(tool); });
      status(lastStatus[0], lastStatus[1]);
      if (!layer.hidden && redrawLayer) { redrawLayer(); }
    };

    const api = {
      status,
      think,
      cancel,
      gameOver,
      ask,
      invalidate,
      openSetup,
      isThinking: () => thinking,
      isStarted: () => started,
      tool: (id) => toolButtons[id],
      tr,
      // used by the build (thumbnail) and the node tests
      renderThumbnail: (target) => game.thumbnail(target),
      drawAt: (target, t) => game.draw(target, t),
      size: { width: W, height: H },
      startLevel: (i, opts) => { levelIndex = i; Object.assign(options, opts || {}); startGame(); },
      undo: doUndo,
    };
    current = api;

    fit();
    openSetup();
    requestAnimationFrame(loop);
    return api;
  }

  window.BoardShell = {
    create, history, tr, setLang, lang: () => lang, missing: () => Array.from(missing), text, textS, textWidth, disc, ring, frame, irnd, now,
    current: () => current,
  };
})();
