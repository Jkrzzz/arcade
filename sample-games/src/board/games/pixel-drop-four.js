/* @title Pixel Drop Four
 * @title_ja ピクセル四目ならべ
 * @description Drop red discs into the 7x6 grid and connect four in any direction before the computer does. Five levels, undo, and a computer that looks up to 8 moves ahead.
 * @description_ja 7x6のわくに赤いディスクを落として、コンピューターより先にどの向きでも4つならべよう。5レベル、待ったあり。コンピューターは最大8手先まで読みます。
 * @categories Strategy, Brain Teaser
 */
(function () {
  'use strict';
  const { create, history, disc, ring, frame, textS, irnd, now } = BoardShell;

  const COLS = 7, ROWS = 6, CELL = 16, BX = 4, BY = 22, W = 120, H = 124;
  const HUMAN = 1, CPU = 2;
  const WIN = 1000000, INF = 1e9;
  const CENTER_FIRST = [3, 2, 4, 1, 5, 0, 6];
  const TIME_LIMIT_MS = 1500; // safety net so a move never takes much more than 1.5 s

  /** One AI, one settings object per level. */
  const LEVELS = [
    { name: 'Beginner', info: 'Looks 1 move ahead, often careless', settings: { mistakeChance: 0.4, topN: 1, depth: 1, tactics: false, ordering: false } },
    { name: 'Easy', info: 'Looks 2 moves ahead', settings: { mistakeChance: 0.2, topN: 1, depth: 2, tactics: true, ordering: false } },
    { name: 'Normal', info: 'Looks 4 moves ahead', settings: { mistakeChance: 0.05, topN: 1, depth: 4, tactics: true, ordering: false } },
    { name: 'Hard', info: 'Looks 6 moves ahead, no mistakes', settings: { mistakeChance: 0, topN: 1, depth: 6, tactics: true, ordering: false } },
    { name: 'Expert', info: 'Looks 8 moves ahead, smart move order', settings: { mistakeChance: 0, topN: 1, depth: 8, tactics: true, ordering: true } },
  ];

  // ------------------------------------------------------------------
  // Rules. Cell index = row * 7 + col, row 0 is the BOTTOM row.
  // ------------------------------------------------------------------
  const WINDOWS = [];
  const CELL_WINDOWS = Array.from({ length: COLS * ROWS }, () => []);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        const er = r + dr * 3, ec = c + dc * 3;
        if (er < 0 || er >= ROWS || ec >= COLS) { continue; }
        const cells = [0, 1, 2, 3].map((i) => (r + dr * i) * COLS + c + dc * i);
        cells.forEach((cell) => CELL_WINDOWS[cell].push(WINDOWS.length));
        WINDOWS.push(cells);
      }
    }
  }

  const newState = () => ({ b: new Int8Array(COLS * ROWS), h: new Int8Array(COLS), count: 0 });
  const cloneState = (s) => ({ b: Int8Array.from(s.b), h: Int8Array.from(s.h), count: s.count });
  const canPlay = (s, c) => s.h[c] < ROWS;
  const legalColumns = (s) => CENTER_FIRST.filter((c) => canPlay(s, c));

  function play(s, c, who) {
    const idx = s.h[c] * COLS + c;
    s.b[idx] = who;
    s.h[c]++;
    s.count++;
    return idx;
  }

  function unplay(s, c) {
    s.h[c]--;
    s.b[s.h[c] * COLS + c] = 0;
    s.count--;
  }

  /** The winning four through `idx`, or null. */
  function winningCells(b, idx, who) {
    for (const w of CELL_WINDOWS[idx]) {
      const cells = WINDOWS[w];
      if (b[cells[0]] === who && b[cells[1]] === who && b[cells[2]] === who && b[cells[3]] === who) { return cells; }
    }
    return null;
  }

  const wins = (b, idx, who) => winningCells(b, idx, who) !== null;

  /** Column where `who` would win at once, or -1. */
  function winningColumn(s, who) {
    for (const c of CENTER_FIRST) {
      if (!canPlay(s, c)) { continue; }
      const idx = play(s, c, who);
      const won = wins(s.b, idx, who);
      unplay(s, c);
      if (won) { return c; }
    }
    return -1;
  }

  // ------------------------------------------------------------------
  // AI: minimax (negamax form) with alpha-beta, centre columns first.
  // Evaluation = 2s and 3s in open windows (windows the other side has
  // no disc in) + a small bonus for the centre column.
  // ------------------------------------------------------------------
  function evaluate(b, me) {
    const opp = 3 - me;
    let score = 0;
    for (let w = 0; w < WINDOWS.length; w++) {
      const cells = WINDOWS[w];
      let mine = 0, theirs = 0;
      for (let i = 0; i < 4; i++) {
        const v = b[cells[i]];
        if (v === me) { mine++; } else if (v === opp) { theirs++; }
      }
      if (mine && theirs) { continue; }
      if (mine === 3) { score += 50; } else if (mine === 2) { score += 10; }
      if (theirs === 3) { score -= 55; } else if (theirs === 2) { score -= 10; }
    }
    for (let r = 0; r < ROWS; r++) {
      const v = b[r * COLS + 3];
      if (v === me) { score += 6; } else if (v === opp) { score -= 6; }
    }
    return score;
  }

  /** Expert move ordering: wins, blocks, killer move, then best static score. */
  function orderedColumns(s, me, ply, ctx) {
    const opp = 3 - me;
    const list = [];
    for (const c of CENTER_FIRST) {
      if (!canPlay(s, c)) { continue; }
      let key;
      let idx = play(s, c, me);
      if (wins(s.b, idx, me)) { key = 1e7; } else { key = evaluate(s.b, me); }
      unplay(s, c);
      if (key < 1e7) {
        idx = play(s, c, opp);
        if (wins(s.b, idx, opp)) { key = 1e6; }
        unplay(s, c);
      }
      if (ctx.killers[ply] === c) { key += 500; }
      list.push([key, c]);
    }
    list.sort((a, b) => b[0] - a[0]);
    return list.map((x) => x[1]);
  }

  function negamax(s, depth, alpha, beta, me, ply, ctx) {
    if ((++ctx.nodes & 1023) === 0 && now() > ctx.deadline) { ctx.stopped = true; }
    if (ctx.stopped) { return 0; }
    if (s.count === COLS * ROWS) { return 0; }
    if (depth === 0) { return evaluate(s.b, me); }
    const opp = 3 - me;
    const order = ctx.ordering ? orderedColumns(s, me, ply, ctx) : CENTER_FIRST;
    let best = -INF;
    for (const c of order) {
      if (!canPlay(s, c)) { continue; }
      const idx = play(s, c, me);
      const score = wins(s.b, idx, me) ? WIN - ply : -negamax(s, depth - 1, -beta, -alpha, opp, ply + 1, ctx);
      unplay(s, c);
      if (ctx.stopped) { return 0; }
      if (score > best) { best = score; }
      if (best > alpha) { alpha = best; }
      if (alpha >= beta) { ctx.killers[ply] = c; break; }
    }
    return best;
  }

  /** Root search: exact scores for the best moves (ties kept exact so we can pick randomly). */
  function searchRoot(s, columns, depth, ctx, topN) {
    const results = [];
    let alpha = -INF;
    for (const c of columns) {
      const idx = play(s, c, CPU);
      const score = wins(s.b, idx, CPU) ? WIN : -negamax(s, depth - 1, -INF, topN > 1 ? INF : -(alpha - 1), HUMAN, 1, ctx);
      unplay(s, c);
      if (ctx.stopped) { break; }
      results.push({ c, score });
      if (score > alpha) { alpha = score; }
    }
    return results.sort((a, b) => b.score - a.score);
  }

  /** The one AI: returns the column the computer plays. */
  function chooseColumn(state, settings) {
    const s = cloneState(state);
    const legal = legalColumns(s);
    if (legal.length === 1) { return legal[0]; }
    if (settings.tactics) {
      const win = winningColumn(s, CPU);
      if (win >= 0) { return win; }
      const block = winningColumn(s, HUMAN);
      if (block >= 0) { return block; }
    }
    if (Math.random() < settings.mistakeChance) { return legal[irnd(legal.length)]; }

    const ctx = { nodes: 0, deadline: now() + TIME_LIMIT_MS, stopped: false, ordering: settings.ordering, killers: [] };
    let columns = legal;
    let best = null;
    for (let d = 1; d <= settings.depth; d++) {
      const results = searchRoot(s, columns, d, ctx, settings.topN);
      if (results.length) { best = results; }
      if (ctx.stopped) { break; }
      columns = results.map((x) => x.c);
      if (Math.abs(results[0].score) > WIN - 100) { break; }
    }
    const n = Math.max(1, settings.topN || 1);
    const top = best[0].score;
    const pool = n > 1 ? best.slice(0, n) : best.filter((x) => x.score === top);
    return pool[irnd(pool.length)].c;
  }

  // ------------------------------------------------------------------
  // Game flow
  // ------------------------------------------------------------------
  let shell;
  let level = LEVELS[2];
  let st = newState();
  let turn = 0; // HUMAN, CPU, or 0 while a disc falls / game over
  let over = null; // null | HUMAN | CPU | 'draw'
  let winCells = null;
  let lastIdx = -1;
  let hoverCol = -1;
  let pressed = false;
  let anim = null;
  const hist = history();

  function snapshot() {
    return { s: cloneState(st), lastIdx };
  }

  function restore(snap) {
    st = cloneState(snap.s);
    lastIdx = snap.lastIdx;
    over = null;
    winCells = null;
    anim = null;
    playerTurn(false);
  }

  function start(levelIndex) {
    level = LEVELS[levelIndex];
    st = newState();
    over = null;
    winCells = null;
    lastIdx = -1;
    anim = null;
    hist.clear();
    playerTurn(true);
  }

  function playerTurn(save) {
    turn = HUMAN;
    if (save) { hist.save(snapshot()); }
    shell.status('Your turn: tap a column', '');
  }

  function drop(c, who) {
    if (!canPlay(st, c)) { return false; }
    const r = st.h[c];
    lastIdx = play(st, c, who);
    turn = 0;
    anim = { c, r, who, y: BY - CELL + 8, vy: 0.02, t: null, targetY: BY + (ROWS - 1 - r) * CELL + 8 };
    return true;
  }

  function landed() {
    const who = anim.who;
    anim = null;
    const cells = winningCells(st.b, lastIdx, who);
    if (cells) {
      winCells = cells;
      over = who;
      shell.status(who === HUMAN ? 'You connected four!' : 'The computer connected four.', who === HUMAN ? 'good' : 'warn');
      shell.gameOver(who === HUMAN ? 'YOU WIN!' : 'YOU LOSE', who === HUMAN ? 'Four in a row - well played.' : 'The computer connected four.', 1200);
    } else if (st.count === COLS * ROWS) {
      over = 'draw';
      shell.status('The board is full: draw.', '');
      shell.gameOver('DRAW', 'The board is full.', 900);
    } else if (who === HUMAN) {
      turn = CPU;
      shell.think(() => chooseColumn(st, level.settings), (c) => drop(c, CPU));
    } else {
      playerTurn(true);
    }
    shell.invalidate();
  }

  function humanDrop(c) {
    if (turn !== HUMAN || over || anim || c < 0) { return; }
    if (!canPlay(st, c)) { shell.status('That column is full.', 'warn'); return; }
    drop(c, HUMAN);
  }

  const live = () => !over && turn === HUMAN && !anim;

  function canUndo() {
    return hist.canUndo(live());
  }

  function undo() {
    const snap = hist.undo(live());
    if (snap) { restore(snap); }
  }

  const colAt = (x, y) => (y < 0 || x < BX || x >= BX + COLS * CELL ? -1 : Math.floor((x - BX) / CELL));

  function pointer(kind, x, y, type) {
    const c = colAt(x, y);
    if (kind === 'leave') { hoverCol = -1; pressed = false; return; }
    if (kind === 'down') { pressed = true; hoverCol = c; return; }
    if (kind === 'move') { if (type === 'mouse' || pressed) { hoverCol = c; } return; }
    if (kind === 'up' && pressed) {
      pressed = false;
      humanDrop(c);
      if (type !== 'mouse') { hoverCol = -1; }
    }
  }

  function key(k) {
    if (k === 'ArrowLeft') { hoverCol = hoverCol <= 0 ? 0 : hoverCol - 1; return true; }
    if (k === 'ArrowRight') { hoverCol = hoverCol < 0 ? 3 : Math.min(COLS - 1, hoverCol + 1); return true; }
    if (k === 'Enter' || k === ' ' || k === 'ArrowDown') { humanDrop(hoverCol < 0 ? 3 : hoverCol); return true; }
    if (k >= '1' && k <= '7') { hoverCol = Number(k) - 1; humanDrop(hoverCol); return true; }
    return false;
  }

  // ------------------------------------------------------------------
  // Drawing (8-bit style, fillRect only)
  // ------------------------------------------------------------------
  const COLORS = {
    [HUMAN]: { rim: '#a81000', body: '#f83800', shine: '#fca044' },
    [CPU]: { rim: '#ac7c00', body: '#f8b800', shine: '#fce0a8' },
  };

  function drawDisc(ctx, cx, cy, who, alpha) {
    const c = COLORS[who];
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    disc(ctx, cx, cy, 7, c.rim);
    disc(ctx, cx, cy, 6, c.body);
    ctx.fillStyle = c.shine;
    ctx.fillRect(cx - 4, cy - 4, 2, 2);
    ctx.fillRect(cx - 2, cy - 5, 2, 1);
    ctx.globalAlpha = 1;
  }

  const cellX = (c) => BX + c * CELL + 8;
  const cellY = (r) => BY + (ROWS - 1 - r) * CELL + 8;

  function drawBoard(ctx, b, opts) {
    ctx.fillStyle = '#000028';
    ctx.fillRect(0, 0, W, H);
    // preview row
    if (opts.preview >= 0) {
      drawDisc(ctx, cellX(opts.preview), BY - 10, HUMAN);
    }
    // falling disc (behind the board front)
    if (opts.anim) { drawDisc(ctx, cellX(opts.anim.c), Math.round(opts.anim.y), opts.anim.who); }
    // board
    ctx.fillStyle = '#0058f8';
    ctx.fillRect(BX - 2, BY - 2, COLS * CELL + 4, ROWS * CELL + 4);
    ctx.fillStyle = '#3cbcfc';
    ctx.fillRect(BX - 2, BY - 2, COLS * CELL + 4, 1);
    ctx.fillStyle = '#0000bc';
    ctx.fillRect(BX - 2, BY + ROWS * CELL + 1, COLS * CELL + 4, 1);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const idx = r * COLS + c;
        const v = b[idx];
        const hidden = opts.anim && opts.anim.c === c && opts.anim.r === r;
        if (v && !hidden) {
          drawDisc(ctx, cellX(c), cellY(r), v);
        } else {
          disc(ctx, cellX(c), cellY(r), 6, '#000028');
          if (opts.ghost === idx) { drawDisc(ctx, cellX(c), cellY(r), HUMAN, 0.35); }
        }
        if (idx === opts.last && v && !hidden) {
          ctx.fillStyle = '#fcfcfc';
          ctx.fillRect(cellX(c) - 1, cellY(r) - 1, 2, 2);
        }
      }
    }
    if (opts.win && opts.blink) {
      opts.win.forEach((idx) => {
        const c = idx % COLS, r = (idx / COLS) | 0;
        ring(ctx, cellX(c), cellY(r), 8, '#fcfcfc');
        ring(ctx, cellX(c), cellY(r), 7, '#fcfcfc');
      });
    }
    frame(ctx, 0, 0, W, H, '#0000bc');
  }

  function draw(ctx, t) {
    if (anim) {
      if (anim.t === null) { anim.t = t; }
      const dt = Math.min(50, t - anim.t);
      anim.t = t;
      anim.vy += 0.0009 * dt;
      anim.y += anim.vy * dt;
      if (anim.y >= anim.targetY) { anim.y = anim.targetY; landed(); }
    }
    const ghostCol = turn === HUMAN && !over && hoverCol >= 0 && canPlay(st, hoverCol) ? hoverCol : -1;
    drawBoard(ctx, st.b, {
      preview: ghostCol,
      ghost: ghostCol >= 0 ? st.h[ghostCol] * COLS + ghostCol : -1,
      anim,
      last: lastIdx,
      win: winCells,
      blink: Math.floor(t / 300) % 2 === 0,
    });
  }

  function thumbnail(ctx) {
    const b = new Int8Array(COLS * ROWS);
    const demo = [[3, 1], [3, 2], [2, 1], [4, 2], [4, 1], [2, 2], [5, 1], [1, 2], [3, 1], [4, 2], [5, 2], [5, 1], [5, 1], [6, 2], [4, 1]];
    const h = new Int8Array(COLS);
    demo.forEach(([c, who]) => { b[h[c] * COLS + c] = who; h[c]++; });
    drawBoard(ctx, b, { preview: 1, ghost: h[1] * COLS + 1, anim: null, last: -1, win: null, blink: false });
    ctx.fillStyle = '#000028';
    textS(ctx, 'PIXEL DROP', W / 2 + 8, 4, '#f8b800', 1, 'center', '#a81000');
    textS(ctx, 'FOUR', W / 2 + 8, 11, '#fcfcfc', 1, 'center', '#a81000');
  }

  shell = create({
    // Japanese texts (see shell.js tr())
    ja: {
      'Looks 4 moves ahead': '4手先まで読む',
      'Looks 6 moves ahead, no mistakes': '6手先まで読む。ミスしない',
      'Looks 8 moves ahead, smart move order': '8手先まで読む。読む順番もかしこい',
      'You are red and go first. Connect four in any direction!': 'あなたは赤で先手です。どの向きでも4つならべよう！',
      'Your turn: tap a column': 'あなたの番です: 列をタップ',
      'You connected four!': '4つならびました！',
      'The computer connected four.': 'コンピューターが4つならべました。',
      'Four in a row - well played.': '4つならび。おみごと！',
      'That column is full.': 'その列はいっぱいです。',
    },
    title: 'Pixel Drop Four',
    tagline: 'You are red and go first. Connect four in any direction!',
    width: W,
    height: H,
    levels: LEVELS,
    start,
    draw,
    thumbnail,
    pointer,
    key,
    undo,
    canUndo,
    animating: () => !!anim || !!winCells,
  });

  // Hooks for the node tests (no effect in the browser)
  window.PixelGame = {
    LEVELS, newState, play, unplay, wins, chooseColumn, evaluate, legalColumns,
    state: () => ({ st, turn, over, winCells, anim, hist }),
    humanDrop,
  };
})();
