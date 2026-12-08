/* @title Pixel Gomoku
 * @title_ja ピクセル五目ならべ
 * @description Five in a row on a 15x15 wooden board against the computer. Play black (first) or white, get five or more in a line to win. Five levels, from a careless Beginner to a sharp Expert.
 * @description_ja 15x15の木の盤でコンピューターと五目ならべ。黒（先手）か白をえらび、5つ以上ならべたら勝ち。うっかり者の入門から、するどい達人まで5レベル。
 * @categories Strategy, Brain Teaser
 */
(function () {
  'use strict';
  const { create, history, textS, frame, disc, ring, irnd, now } = BoardShell;

  // ==================================================================
  // RULES (free-style: five OR MORE in a row wins). Cell = row * 15 + col
  // ==================================================================
  const N = 15, CELLS = N * N, CENTER = 7 * N + 7;
  const BLACK = 1, WHITE = 2;
  const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
  const inBoard = (c, r) => c >= 0 && c < N && r >= 0 && r < N;

  /** The full line of 5+ stones through `idx`, or null. */
  function winningLine(b, idx, p) {
    const c0 = idx % N, r0 = (idx / N) | 0;
    for (const [dc, dr] of DIRS) {
      const cells = [idx];
      for (const sign of [1, -1]) {
        let c = c0 + dc * sign, r = r0 + dr * sign;
        while (inBoard(c, r) && b[r * N + c] === p) { cells.push(r * N + c); c += dc * sign; r += dr * sign; }
      }
      if (cells.length >= 5) { return cells; }
    }
    return null;
  }

  // ==================================================================
  // PATTERN SCORING (open / closed fours and threes) for one move
  // ==================================================================
  const NONE = 0, TWO = 1, OPEN_TWO = 2, THREE = 3, OPEN_THREE = 4, FOUR = 5, OPEN_FOUR = 6, FIVE = 7;
  const SHAPE_SCORE = [0, 20, 120, 300, 2500, 3000, 50000, 10000000];

  // LINE[idx][dir] = the 9 cells from -4 to +4 around idx (-1 = off board)
  const LINE = [];
  for (let idx = 0; idx < CELLS; idx++) {
    const c0 = idx % N, r0 = (idx / N) | 0;
    LINE.push(DIRS.map(([dc, dr]) => {
      const cells = [];
      for (let k = -4; k <= 4; k++) { cells.push(inBoard(c0 + dc * k, r0 + dr * k) ? (r0 + dr * k) * N + c0 + dc * k : -1); }
      return cells;
    }));
  }

  const L = new Int8Array(9); // 1 = own, 0 = empty, 2 = blocked (opponent / edge)

  function runAt4() {
    let n = 1;
    for (let i = 3; i >= 0 && L[i] === 1; i--) { n++; }
    for (let i = 5; i <= 8 && L[i] === 1; i++) { n++; }
    return n;
  }

  /** How many empty points would make five through the centre. */
  function winPoints() {
    let count = 0;
    for (let e = 0; e < 9; e++) {
      if (L[e] !== 0) { continue; }
      L[e] = 1;
      if (runAt4() >= 5) { count++; }
      L[e] = 0;
    }
    return count;
  }

  function shapeOfLine() {
    if (runAt4() >= 5) { return FIVE; }
    const wp = winPoints();
    if (wp >= 2) { return OPEN_FOUR; }
    if (wp === 1) { return FOUR; }
    let best = NONE;
    for (let e = 0; e < 9; e++) {
      if (L[e] !== 0) { continue; }
      L[e] = 1;
      const w = winPoints();
      L[e] = 0;
      if (w >= 2) { return OPEN_THREE; }
      if (w === 1) { best = THREE; }
    }
    if (best) { return best; }
    for (let e = 0; e < 9; e++) {
      if (L[e] !== 0) { continue; }
      L[e] = 1;
      for (let f = 0; f < 9 && best !== OPEN_TWO; f++) {
        if (L[f] !== 0) { continue; }
        L[f] = 1;
        const w = winPoints();
        L[f] = 0;
        if (w >= 2) { best = OPEN_TWO; } else if (w === 1 && best === NONE) { best = TWO; }
      }
      L[e] = 0;
      if (best === OPEN_TWO) { break; }
    }
    return best;
  }

  /** Shapes (one per direction) that player p makes by playing on empty cell idx. */
  function shapesAt(b, idx, p) {
    const out = [0, 0, 0, 0];
    for (let d = 0; d < 4; d++) {
      const cells = LINE[idx][d];
      for (let i = 0; i < 9; i++) {
        const cell = cells[i];
        L[i] = i === 4 ? 1 : cell < 0 ? 2 : b[cell] === p ? 1 : b[cell] === 0 ? 0 : 2;
      }
      out[d] = shapeOfLine();
    }
    return out;
  }

  /** Pattern score of playing idx for p (+ bonuses for double threats). */
  function cellScore(b, idx, p, ignoreOpenThrees) {
    const shapes = shapesAt(b, idx, p);
    let score = 0, fours = 0, threes = 0;
    for (const s of shapes) {
      if (ignoreOpenThrees && s === OPEN_THREE) { score += SHAPE_SCORE[TWO]; continue; }
      score += SHAPE_SCORE[s];
      if (s === FOUR || s === OPEN_FOUR) { fours++; }
      if (s === OPEN_THREE) { threes++; }
    }
    if (fours >= 2 || (fours && threes)) { score += 40000; } else if (threes >= 2) { score += 20000; }
    const c = idx % N, r = (idx / N) | 0;
    return score + 7 - Math.max(Math.abs(c - 7), Math.abs(r - 7));
  }

  const makesFive = (b, idx, p) => { b[idx] = p; const won = winningLine(b, idx, p) !== null; b[idx] = 0; return won; };
  const makesOpenFour = (b, idx, p) => shapesAt(b, idx, p).some((s) => s === OPEN_FOUR);

  /** Two threats at once (four-four, four-three, three-three): usually wins. */
  function makesDoubleThreat(b, idx, p) {
    let fours = 0, threes = 0;
    for (const s of shapesAt(b, idx, p)) {
      if (s === FOUR || s === OPEN_FOUR) { fours++; } else if (s === OPEN_THREE) { threes++; }
    }
    return fours + threes >= 2;
  }

  /** Empty cells within 2 of a stone (the only moves worth checking). */
  function candidates(b) {
    const out = [];
    for (let idx = 0; idx < CELLS; idx++) {
      if (b[idx]) { continue; }
      const c0 = idx % N, r0 = (idx / N) | 0;
      let near = false;
      for (let dr = -2; dr <= 2 && !near; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          if (inBoard(c0 + dc, r0 + dr) && b[(r0 + dr) * N + c0 + dc]) { near = true; break; }
        }
      }
      if (near) { out.push(idx); }
    }
    return out.length ? out : b[CENTER] ? [] : [CENTER];
  }

  // ==================================================================
  // SEARCH STATE: counts per 5-cell window, updated on every stone
  // ==================================================================
  const WINDOWS = [];
  const CELL_WINDOWS = Array.from({ length: CELLS }, () => []);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      for (const [dc, dr] of DIRS) {
        if (!inBoard(c + dc * 4, r + dr * 4)) { continue; }
        const cells = [0, 1, 2, 3, 4].map((k) => (r + dr * k) * N + c + dc * k);
        cells.forEach((cell) => CELL_WINDOWS[cell].push(WINDOWS.length));
        WINDOWS.push(cells);
      }
    }
  }
  const WEIGHT = [0, 1, 12, 150, 2000, 0];

  function createSearchState(b) {
    const s = { b: Int8Array.from(b), cnt: [null, new Int8Array(WINDOWS.length), new Int8Array(WINDOWS.length)], total: [0, 0, 0], four: [0, 0, 0], five: [0, 0, 0], near: new Int16Array(CELLS) };
    const copy = Int8Array.from(b);
    s.b.fill(0);
    for (let idx = 0; idx < CELLS; idx++) { if (copy[idx]) { place(s, idx, copy[idx]); } }
    return s;
  }

  function windowChange(s, w, sign) {
    const c1 = s.cnt[1][w], c2 = s.cnt[2][w];
    if (c2 === 0) { s.total[1] += sign * WEIGHT[c1]; if (c1 === 4) { s.four[1] += sign; } if (c1 === 5) { s.five[1] += sign; } }
    if (c1 === 0) { s.total[2] += sign * WEIGHT[c2]; if (c2 === 4) { s.four[2] += sign; } if (c2 === 5) { s.five[2] += sign; } }
  }

  function nearAdd(s, idx, amount) {
    const c0 = idx % N, r0 = (idx / N) | 0;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) { if (inBoard(c0 + dc, r0 + dr)) { s.near[(r0 + dr) * N + c0 + dc] += amount; } }
    }
  }

  function place(s, idx, p) {
    const list = CELL_WINDOWS[idx];
    for (let i = 0; i < list.length; i++) { windowChange(s, list[i], -1); s.cnt[p][list[i]]++; windowChange(s, list[i], 1); }
    s.b[idx] = p;
    nearAdd(s, idx, 1);
  }

  function remove(s, idx, p) {
    const list = CELL_WINDOWS[idx];
    for (let i = 0; i < list.length; i++) { windowChange(s, list[i], -1); s.cnt[p][list[i]]--; windowChange(s, list[i], 1); }
    s.b[idx] = 0;
    nearAdd(s, idx, -1);
  }

  /** Quick move value for ordering: own gain + value of blocking the opponent. */
  function quickScore(s, idx, p) {
    const q = 3 - p, list = CELL_WINDOWS[idx];
    let score = 0;
    for (let i = 0; i < list.length; i++) {
      const mine = s.cnt[p][list[i]], theirs = s.cnt[q][list[i]];
      if (theirs === 0) { score += mine === 4 ? 1000000 : WEIGHT[mine + 1] - WEIGHT[mine]; }
      if (mine === 0) { score += theirs === 4 ? 100000 : WEIGHT[theirs]; }
    }
    return score;
  }

  /** Empty cells of the opponent's "four" windows (must be blocked now). */
  function blockingCells(s, q) {
    const p = 3 - q, out = new Set();
    for (let w = 0; w < WINDOWS.length; w++) {
      if (s.cnt[q][w] === 4 && s.cnt[p][w] === 0) { WINDOWS[w].forEach((cell) => { if (!s.b[cell]) { out.add(cell); } }); }
    }
    return [...out];
  }

  function orderedMoves(s, p, limit) {
    const list = [];
    for (let idx = 0; idx < CELLS; idx++) { if (!s.b[idx] && s.near[idx] > 0) { list.push([quickScore(s, idx, p), idx]); } }
    if (!list.length && !s.b[CENTER]) { list.push([0, CENTER]); }
    list.sort((a, b) => b[0] - a[0]);
    return (limit ? list.slice(0, limit) : list).map((x) => x[1]);
  }

  const WIN = 10000000, INF = 1e9;

  function negamax(s, depth, alpha, beta, me, ply, ctx) {
    if ((++ctx.nodes & 255) === 0 && now() > ctx.deadline) { ctx.stopped = true; }
    if (ctx.stopped) { return 0; }
    const opp = 3 - me;
    if (s.four[me] > 0) { return WIN - ply; } // I complete five next move
    if (depth === 0) {
      // an open four (two different winning points) cannot be stopped any more
      if (s.four[opp] >= 2 && blockingCells(s, opp).length >= 2) { return -(WIN - ply - 1); }
      return Math.round(s.total[me] * 1.1) - s.total[opp];
    }
    const moves = s.four[opp] > 0 ? blockingCells(s, opp) : orderedMoves(s, me, ctx.limit);
    if (!moves.length) { return 0; }
    let best = -INF;
    for (const idx of moves) {
      place(s, idx, me);
      const score = s.five[me] > 0 ? WIN - ply : -negamax(s, depth - 1, -beta, -alpha, opp, ply + 1, ctx);
      remove(s, idx, me);
      if (ctx.stopped) { return 0; }
      if (score > best) { best = score; }
      if (best > alpha) { alpha = best; }
      if (alpha >= beta) { break; }
    }
    return best;
  }

  // ==================================================================
  // AI (one AI, a settings object per level)
  // ==================================================================
  const LEVELS = [
    { name: 'Beginner', info: 'Plays loosely and ignores open threes', settings: { mistakeChance: 0.4, topN: 8, depth: 0, tactics: false, ignoreOpenThrees: true, blockOpenThrees: false, searchLimit: 0 } },
    { name: 'Easy', info: 'Always finishes or stops a four', settings: { mistakeChance: 0.2, topN: 5, depth: 0, tactics: true, ignoreOpenThrees: false, blockOpenThrees: false, searchLimit: 0 } },
    { name: 'Normal', info: 'Also stops your open threes', settings: { mistakeChance: 0.05, topN: 1, depth: 0, tactics: true, ignoreOpenThrees: false, blockOpenThrees: true, searchLimit: 0 } },
    { name: 'Hard', info: 'Looks 2 moves ahead, no mistakes', settings: { mistakeChance: 0, topN: 1, depth: 2, tactics: true, ignoreOpenThrees: false, blockOpenThrees: true, searchLimit: 0 } },
    { name: 'Expert', info: 'Looks 3 moves ahead at the 12 best moves', settings: { mistakeChance: 0, topN: 1, depth: 3, tactics: true, ignoreOpenThrees: false, blockOpenThrees: true, searchLimit: 12 } },
  ];
  const SAFETY_MS = 1500;

  function bestByScore(b, list, ai, settings) {
    const scored = list.map((idx) => ({ idx, score: cellScore(b, idx, ai, false) + 0.85 * cellScore(b, idx, 3 - ai, settings.ignoreOpenThrees) }));
    return scored.sort((a, b) => b.score - a.score);
  }

  /** Returns the cell the computer plays (ai = BLACK or WHITE). */
  function chooseMove(board, ai, settings) {
    const b = Int8Array.from(board);
    const human = 3 - ai;
    const list = candidates(b);
    if (list.length <= 1) { return list[0]; }
    if (settings.tactics) {
      const win = list.find((idx) => makesFive(b, idx, ai));
      if (win !== undefined) { return win; }
      const block = list.filter((idx) => makesFive(b, idx, human));
      if (block.length) { return bestByScore(b, block, ai, settings)[0].idx; }
    }
    if (Math.random() < settings.mistakeChance) { return list[irnd(list.length)]; }
    if (settings.blockOpenThrees) {
      const openFour = list.find((idx) => makesOpenFour(b, idx, ai));
      if (openFour !== undefined) { return openFour; }
      if (settings.depth === 0) {
        const threats = list.filter((idx) => makesOpenFour(b, idx, human));
        if (threats.length) {
          // a four of our own also forces the opponent, otherwise block the three
          return bestByScore(b, threats, ai, settings)[0].idx;
        }
      }
    }
    if (settings.depth === 0) {
      const scored = bestByScore(b, list, ai, settings);
      const pool = scored.slice(0, Math.max(1, settings.topN));
      return pool[irnd(pool.length)].idx;
    }
    // Alpha-beta search over window counts
    const s = createSearchState(b);
    const ctx = { nodes: 0, deadline: now() + SAFETY_MS, stopped: false, limit: settings.searchLimit };
    // Root moves ordered by the full pattern score (knows open threes and double threats)
    const pattern = new Map(bestByScore(b, list, ai, settings).map((x) => [x.idx, x.score]));
    // Player threatens an open four or a double threat: only defend or counter with own forcing moves
    const danger = list.filter((idx) => makesOpenFour(b, idx, human) || makesDoubleThreat(b, idx, human));
    const defence = danger.length
      ? list.filter((idx) => danger.includes(idx) || makesDoubleThreat(b, idx, ai) || shapesAt(b, idx, ai).some((x) => x >= FOUR))
      : list;
    const rootMoves = (s.four[human] > 0 ? blockingCells(s, human) : defence)
      .sort((x, y) => pattern.get(y) - pattern.get(x))
      .slice(0, settings.searchLimit || undefined);
    let results = null;
    for (let depth = 1; depth <= settings.depth; depth++) {
      const out = [];
      let alpha = -INF;
      for (const idx of results ? results.map((x) => x.idx) : rootMoves) {
        place(s, idx, ai);
        const score = s.five[ai] > 0 ? WIN : -negamax(s, depth - 1, -INF, -(alpha - 1), human, 1, ctx);
        remove(s, idx, ai);
        if (ctx.stopped) { break; }
        out.push({ idx, score });
        if (score > alpha) { alpha = score; }
      }
      out.sort((a, c) => c.score - a.score);
      if (out.length) { results = out; }
      if (ctx.stopped || Math.abs(out[0].score) > WIN - 100) { break; }
    }
    // equal search scores: the better pattern score wins
    const top = results.filter((x) => x.score === results[0].score);
    top.sort((x, y) => pattern.get(y.idx) - pattern.get(x.idx));
    return top[0].idx;
  }

  // ==================================================================
  // GAME FLOW
  // ==================================================================
  const GAP = 12, M = 8, W = M * 2 + GAP * (N - 1), H = W;
  let shell;
  let level = LEVELS[2];
  let board = new Int8Array(CELLS);
  let human = BLACK, ai = WHITE;
  let turn = 0;
  let stones = 0;
  let last = -1;
  let over = null;
  let winLine = null;
  let hover = -1; // mouse hover / touch cursor
  let cursorConfirm = -1; // touch: tap the same point again to place
  let busy = false;
  const hist = history();

  const snapshot = () => ({ board: Int8Array.from(board), stones, last });

  function restore(s) {
    board = Int8Array.from(s.board);
    stones = s.stones;
    last = s.last;
    over = null;
    winLine = null;
    busy = false;
    playerTurn(false);
  }

  function start(levelIndex, options) {
    level = LEVELS[levelIndex];
    human = options.color === WHITE ? WHITE : BLACK;
    ai = 3 - human;
    board = new Int8Array(CELLS);
    stones = 0;
    last = -1;
    over = null;
    winLine = null;
    hover = -1;
    cursorConfirm = -1;
    hist.clear();
    if (ai === BLACK) { aiTurn(); } else { playerTurn(true); }
  }

  function playerTurn(save) {
    turn = human;
    busy = false;
    cursorConfirm = -1;
    if (save) { hist.save(snapshot()); }
    shell.status('Your turn (' + (human === BLACK ? 'black' : 'white') + ')', '');
  }

  function put(idx, p) {
    board[idx] = p;
    stones++;
    last = idx;
    const line = winningLine(board, idx, p);
    if (line) {
      winLine = line;
      over = p === human ? 'win' : 'loss';
      shell.status(p === human ? 'Five in a row - you win!' : 'The computer made five in a row.', p === human ? 'good' : 'warn');
      shell.gameOver(p === human ? 'YOU WIN!' : 'YOU LOSE', p === human ? 'Five in a row!' : 'The computer made five in a row.', 1200);
    } else if (stones === CELLS) {
      over = 'draw';
      shell.status('The board is full: draw.', '');
      shell.gameOver('DRAW', 'The board is full.', 800);
    }
  }

  function aiTurn() {
    turn = ai;
    busy = true;
    shell.think(() => chooseMove(board, ai, level.settings), (idx) => {
      busy = false;
      put(idx, ai);
      if (!over) { playerTurn(true); }
    });
  }

  function humanPlace(idx) {
    if (over || busy || turn !== human || idx < 0 || board[idx]) { return; }
    put(idx, human);
    hover = -1;
    cursorConfirm = -1;
    if (!over) { aiTurn(); }
  }

  const live = () => !over && !busy && turn === human;
  const canUndo = () => hist.canUndo(live());

  function undo() {
    const s = hist.undo(live());
    if (s) { restore(s); }
  }

  function pointAt(x, y) {
    const c = Math.round((x - M) / GAP), r = Math.round((y - M) / GAP);
    return inBoard(c, r) ? r * N + c : -1;
  }

  function pointer(kind, x, y, type) {
    const idx = kind === 'leave' ? -1 : pointAt(x, y);
    if (type === 'mouse') {
      if (kind === 'move' || kind === 'leave') { hover = idx; }
      if (kind === 'up') { humanPlace(idx); }
      return;
    }
    // touch / pen: first tap shows a cursor, a second tap on it places the stone
    if (kind === 'up' && idx >= 0 && live() && !board[idx]) {
      if (cursorConfirm === idx) { humanPlace(idx); } else { hover = idx; cursorConfirm = idx; shell.status('Tap again to place your stone', ''); }
    }
  }

  function key(k) {
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (moves[k]) {
      const cur = hover < 0 ? CENTER : hover;
      const c = Math.min(N - 1, Math.max(0, (cur % N) + moves[k][0])), r = Math.min(N - 1, Math.max(0, ((cur / N) | 0) + moves[k][1]));
      hover = r * N + c;
      return true;
    }
    if ((k === 'Enter' || k === ' ') && hover >= 0) { humanPlace(hover); return true; }
    return false;
  }

  // ==================================================================
  // DRAWING
  // ==================================================================
  const px = (idx) => M + (idx % N) * GAP;
  const py = (idx) => M + ((idx / N) | 0) * GAP;

  function drawStone(ctx, x, y, p, alpha) {
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    if (p === BLACK) {
      disc(ctx, x, y, 5, '#000000');
      disc(ctx, x, y, 4, '#282828');
      ctx.fillStyle = '#7c7c7c';
      ctx.fillRect(x - 3, y - 3, 2, 1);
    } else {
      disc(ctx, x, y, 5, '#7c7c7c');
      disc(ctx, x, y, 4, '#fcfcfc');
      ctx.fillStyle = '#bcbcbc';
      ctx.fillRect(x - 1, y + 2, 3, 1);
    }
    ctx.globalAlpha = 1;
  }

  function drawBoard(ctx, b, opts) {
    ctx.fillStyle = '#d8a050';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#e4b468';
    for (let y = 3; y < H; y += 7) { ctx.fillRect(0, y, W, 1); } // wood grain
    ctx.fillStyle = '#6c4410';
    for (let i = 0; i < N; i++) {
      ctx.fillRect(M + i * GAP, M, 1, GAP * (N - 1) + 1);
      ctx.fillRect(M, M + i * GAP, GAP * (N - 1) + 1, 1);
    }
    for (const [c, r] of [[3, 3], [11, 3], [7, 7], [3, 11], [11, 11]]) { ctx.fillRect(M + c * GAP - 1, M + r * GAP - 1, 3, 3); }
    frame(ctx, 0, 0, W, H, '#6c4410', 2);
    for (let idx = 0; idx < CELLS; idx++) {
      if (b[idx]) { drawStone(ctx, px(idx) + 1, py(idx) + 1, b[idx]); }
    }
    if (opts.last >= 0 && b[opts.last]) {
      ctx.fillStyle = '#f83800';
      ctx.fillRect(px(opts.last) - 1, py(opts.last) - 1, 3, 3);
    }
    if (opts.winLine && opts.blink) {
      opts.winLine.forEach((idx) => {
        ring(ctx, px(idx) + 1, py(idx) + 1, 6, '#f83800');
        ctx.fillStyle = '#f8b800';
        ctx.fillRect(px(idx) - 1, py(idx) - 1, 4, 4);
      });
    }
    if (opts.preview >= 0 && !b[opts.preview]) {
      drawStone(ctx, px(opts.preview) + 1, py(opts.preview) + 1, opts.color, 0.5);
      if (opts.cursor) {
        const x = px(opts.preview) - 5, y = py(opts.preview) - 5;
        ctx.fillStyle = '#f83800';
        ctx.fillRect(x, y, 3, 1); ctx.fillRect(x, y, 1, 3);
        ctx.fillRect(x + 9, y, 3, 1); ctx.fillRect(x + 11, y, 1, 3);
        ctx.fillRect(x, y + 11, 3, 1); ctx.fillRect(x, y + 9, 1, 3);
        ctx.fillRect(x + 9, y + 11, 3, 1); ctx.fillRect(x + 11, y + 9, 1, 3);
      }
    }
  }

  function draw(ctx, t) {
    drawBoard(ctx, board, {
      last,
      winLine,
      blink: Math.floor(t / 300) % 2 === 0,
      preview: live() ? hover : -1,
      color: human,
      cursor: cursorConfirm >= 0,
    });
  }

  function thumbnail(ctx) {
    const b = new Int8Array(CELLS);
    const at = (c, r, p) => { b[r * N + c] = p; };
    [[5, 5], [6, 6], [7, 7], [8, 8], [9, 9]].forEach(([c, r]) => at(c, r, BLACK));
    [[6, 5], [7, 6], [8, 6], [5, 8], [8, 7], [10, 9], [6, 8]].forEach(([c, r]) => at(c, r, WHITE));
    [[7, 9], [9, 6], [4, 6]].forEach(([c, r]) => at(c, r, BLACK));
    const line = [5, 6, 7, 8, 9].map((i) => i * N + i);
    drawBoard(ctx, b, { last: 9 * N + 9, winLine: line, blink: true, preview: -1 });
    ctx.fillStyle = '#d8a050';
    ctx.fillRect(M + 3 * GAP - 4, M + 12 * GAP - 6, 9 * GAP + 8, 14);
    textS(ctx, 'PIXEL GOMOKU', W / 2, M + 12 * GAP - 4, '#fcfcfc', 2, 'center', '#6c4410');
  }

  shell = create({
    // Japanese texts (see shell.js tr())
    ja: {
      'Plays loosely and ignores open threes': 'ゆるく打ち、三を気にしない',
      'Always finishes or stops a four': '四は必ず決めるか止める',
      'Also stops your open threes': 'あなたの三も止める',
      'Looks 3 moves ahead at the 12 best moves': '良い12手を3手先まで読む',
      'Your turn ({color})': 'あなたの番です（{color}）',
      'black': '黒',
      'white': '白',
      'Five in a row - you win!': '5つならびました。あなたの勝ち！',
      'The computer made five in a row.': 'コンピューターが5つならべました。',
      'Five in a row!': '5つならんだ！',
      'Tap again to place your stone': 'もう一度タップで石をおきます',
      'Get five or more stones in a row - across, down or diagonal.': '石を5つ以上、たて・よこ・ななめにならべよう。',
      'You play': 'あなたの色',
      'Black (first)': '黒（先手）',
      'White': '白',
    },
    title: 'Pixel Gomoku',
    tagline: 'Get five or more stones in a row - across, down or diagonal.',
    width: W,
    height: H,
    levels: LEVELS,
    options: [{ id: 'color', label: 'You play', value: BLACK, choices: [{ value: BLACK, label: 'Black (first)' }, { value: WHITE, label: 'White' }] }],
    start,
    draw,
    thumbnail,
    pointer,
    key,
    undo,
    canUndo,
    animating: () => !!winLine,
  });

  // Hooks for the node tests (no effect in the browser)
  window.PixelGame = {
    LEVELS, BLACK, WHITE, N, chooseMove, candidates, winningLine, shapesAt, cellScore, makesFive, makesOpenFour,
    SHAPES: { NONE, TWO, OPEN_TWO, THREE, OPEN_THREE, FOUR, OPEN_FOUR, FIVE },
    state: () => ({ board, over, busy, turn, human, ai, winLine, stones }),
    humanPlace, pointer,
  };
})();
