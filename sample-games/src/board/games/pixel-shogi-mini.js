/* @title Pixel Shogi Mini
 * @title_ja ピクセル5五将棋
 * @description Minishogi (5x5 Japanese chess) against the computer. Capture pieces and drop them back as your own, promote on the last rank. Kanji or simple icons, five levels, undo.
 * @description_ja コンピューターと5五将棋（5x5の将棋）。取った駒は自分の駒として打てて、最後の段で成れます。漢字かかんたんなアイコンで表示、5レベル、待ったあり。
 * @categories Strategy, Brain Teaser
 */
(function () {
  'use strict';
  const { create, history, text, textS, frame, irnd, now } = BoardShell;

  // ==================================================================
  // RULES. Square = row * 5 + col, row 0 = computer's back rank (top).
  // Pieces: + = player (sente, moves first, bottom), - = computer (gote).
  // ==================================================================
  const P = 1, S = 2, G = 3, Bi = 4, Ro = 5, K = 6, TO = 7, NS = 8, HO = 9, DR = 10;
  const SENTE = 1, GOTE = -1;
  const PROMOTE = [0, TO, NS, 0, HO, DR, 0, 0, 0, 0, 0];
  const DEMOTE = [0, P, S, G, Bi, Ro, K, P, S, Bi, Ro];
  const KANJI = ['', '歩', '銀', '金', '角', '飛', '玉', 'と', '全', '馬', '龍'];
  const NAMES = ['', 'Pawn', 'Silver', 'Gold', 'Bishop', 'Rook', 'King', 'Tokin', 'Pro. silver', 'Horse', 'Dragon'];
  const HAND_TYPES = [Ro, Bi, G, S, P]; // display order

  // Moves in the PLAYER's frame (dy = -1 is forward)
  const GOLD = [[0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0], [0, 1]];
  const KING8 = [[0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1]];
  const DIAGS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const ORTHOS = [[0, -1], [-1, 0], [1, 0], [0, 1]];
  const STEP_DIRS = { [P]: [[0, -1]], [S]: [[0, -1], [-1, -1], [1, -1], [-1, 1], [1, 1]], [G]: GOLD, [K]: KING8, [TO]: GOLD, [NS]: GOLD, [HO]: ORTHOS, [DR]: DIAGS, [Bi]: [], [Ro]: [] };
  const SLIDE_DIRS = { [Bi]: DIAGS, [Ro]: ORTHOS, [HO]: DIAGS, [DR]: ORTHOS };

  const sideIndex = (side) => (side > 0 ? 0 : 1);
  const inBoard = (c, r) => c >= 0 && c < 5 && r >= 0 && r < 5;

  // Precomputed targets: STEPS[sideIndex][type][sq] (array) and STEP_MASK (bitmask),
  // RAYS[type][sq] = list of rays (each a list of squares)
  const STEPS = [[], []], STEP_MASK = [[], []], RAYS = [];
  for (let t = 1; t <= 10; t++) {
    RAYS[t] = [];
    for (let si = 0; si < 2; si++) { STEPS[si][t] = []; STEP_MASK[si][t] = new Int32Array(25); }
    for (let sq = 0; sq < 25; sq++) {
      const c = sq % 5, r = (sq / 5) | 0;
      for (let si = 0; si < 2; si++) {
        const flip = si === 0 ? 1 : -1;
        STEPS[si][t][sq] = [];
        for (const [dx, dy] of STEP_DIRS[t]) {
          const nc = c + dx * flip, nr = r + dy * flip;
          if (inBoard(nc, nr)) { STEPS[si][t][sq].push(nr * 5 + nc); STEP_MASK[si][t][sq] |= 1 << (nr * 5 + nc); }
        }
      }
      RAYS[t][sq] = (SLIDE_DIRS[t] || []).map(([dx, dy]) => {
        const ray = [];
        for (let nc = c + dx, nr = r + dy; inBoard(nc, nr); nc += dx, nr += dy) { ray.push(nr * 5 + nc); }
        return ray;
      }).filter((ray) => ray.length);
    }
  }

  const inZone = (side, sq) => (side > 0 ? sq < 5 : sq >= 20); // promotion zone = last rank only
  const canPromote = (t) => t === P || t === S || t === Bi || t === Ro;

  // Move = from | to << 5 | promote << 10 | dropType << 11   (from = 31 for a drop)
  const encode = (from, to, promo, drop) => from | (to << 5) | (promo << 10) | (drop << 11);
  const mFrom = (m) => m & 31;
  const mTo = (m) => (m >> 5) & 31;
  const mPromo = (m) => (m >> 10) & 1;
  const mDrop = (m) => m >> 11;

  // Zobrist hashing
  let seed = 0x51f15e3d;
  const rand32 = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const Z_PIECE = Int32Array.from({ length: 21 * 25 }, rand32);
  const Z_HAND = Int32Array.from({ length: 12 * 4 }, rand32);
  const Z_SIDE = rand32();
  const zp = (pc, sq) => Z_PIECE[(pc + 10) * 25 + sq];
  const zh = (i, count) => Z_HAND[i * 4 + Math.min(3, count)];

  function newPosition() {
    const p = { b: new Int8Array(25), side: SENTE, hand: new Int8Array(12), k: [24, 0], hash: 0, stack: [], hist: [] };
    // player (bottom) from the left: R B S G K, pawn in front of the king
    [Ro, Bi, S, G, K].forEach((t, c) => { p.b[20 + c] = t; p.b[4 - c] = -t; });
    p.b[19] = P;
    p.b[5] = -P;
    p.hash = computeHash(p);
    p.hist.push(p.hash);
    return p;
  }

  function computeHash(p) {
    let h = p.side === GOTE ? Z_SIDE : 0;
    for (let sq = 0; sq < 25; sq++) { if (p.b[sq]) { h ^= zp(p.b[sq], sq); } }
    for (let i = 0; i < 12; i++) { h ^= zh(i, p.hand[i]); }
    return h;
  }

  function clonePos(p) {
    return { b: Int8Array.from(p.b), side: p.side, hand: Int8Array.from(p.hand), k: p.k.slice(), hash: p.hash, stack: [], hist: p.hist.slice() };
  }

  /** Is square `sq` attacked by side `by`? */
  function attacked(p, sq, by) {
    const b = p.b, bi = sideIndex(by), bit = 1 << sq;
    for (let s = 0; s < 25; s++) {
      const pc = b[s];
      if (pc * by <= 0) { continue; }
      const t = pc > 0 ? pc : -pc;
      if (STEP_MASK[bi][t][s] & bit) { return true; }
      const rays = RAYS[t][s];
      for (let i = 0; i < rays.length; i++) {
        const ray = rays[i];
        for (let j = 0; j < ray.length; j++) {
          if (ray[j] === sq) { return true; }
          if (b[ray[j]]) { break; }
        }
      }
    }
    return false;
  }

  const inCheck = (p) => attacked(p, p.k[sideIndex(p.side)], -p.side);

  /**
   * MOVE GENERATOR: pseudo-legal moves (self-check and pawn-drop mate are
   * filtered by the legality check). `forSearch` skips never-useful moves
   * (not promoting a bishop or rook) to keep the AI fast.
   */
  function genMoves(p, list, forSearch) {
    const b = p.b, side = p.side, si = sideIndex(side);
    for (let sq = 0; sq < 25; sq++) {
      const pc = b[sq];
      if (pc * side <= 0) { continue; }
      const t = pc > 0 ? pc : -pc;
      const promotable = canPromote(t);
      const add = (to) => {
        if (promotable && (inZone(side, sq) || inZone(side, to))) {
          list.push(encode(sq, to, 1, 0));
          // a pawn on the last rank could never move again: promotion is forced
          if (t !== P && !(forSearch && (t === Bi || t === Ro))) { list.push(encode(sq, to, 0, 0)); }
        } else {
          list.push(encode(sq, to, 0, 0));
        }
      };
      const steps = STEPS[si][t][sq];
      for (let i = 0; i < steps.length; i++) { if (b[steps[i]] * side <= 0) { add(steps[i]); } }
      const rays = RAYS[t][sq];
      for (let i = 0; i < rays.length; i++) {
        const ray = rays[i];
        for (let j = 0; j < ray.length; j++) {
          const target = b[ray[j]];
          if (target * side > 0) { break; }
          add(ray[j]);
          if (target) { break; }
        }
      }
    }
    // Drops
    let pawnFiles = 0;
    for (let sq = 0; sq < 25; sq++) { if (b[sq] === P * side) { pawnFiles |= 1 << (sq % 5); } }
    for (let t = 1; t <= 5; t++) {
      if (!p.hand[si * 6 + t]) { continue; }
      for (let to = 0; to < 25; to++) {
        if (b[to]) { continue; }
        if (t === P && (inZone(side, to) || (pawnFiles & (1 << (to % 5))))) { continue; } // last rank / nifu
        list.push(encode(31, to, 0, t));
      }
    }
    return list;
  }

  function makeMove(p, m) {
    const b = p.b, side = p.side, si = sideIndex(side), to = mTo(m), drop = mDrop(m);
    let h = p.hash ^ Z_SIDE;
    if (drop) {
      const i = si * 6 + drop;
      h ^= zh(i, p.hand[i]) ^ zh(i, p.hand[i] - 1);
      p.hand[i]--;
      b[to] = drop * side;
      h ^= zp(b[to], to);
      p.stack.push(m, 0, p.hash);
    } else {
      const from = mFrom(m), pc = b[from], captured = b[to];
      if (captured) {
        h ^= zp(captured, to);
        const i = si * 6 + DEMOTE[captured > 0 ? captured : -captured];
        h ^= zh(i, p.hand[i]) ^ zh(i, p.hand[i] + 1);
        p.hand[i]++;
      }
      const placed = mPromo(m) ? PROMOTE[pc > 0 ? pc : -pc] * side : pc;
      b[from] = 0;
      b[to] = placed;
      h ^= zp(pc, from) ^ zp(placed, to);
      if (pc === K * side) { p.k[si] = to; }
      p.stack.push(m, captured, p.hash);
    }
    p.side = -side;
    p.hash = h;
    p.hist.push(h);
  }

  function unmakeMove(p) {
    const hash = p.stack.pop(), captured = p.stack.pop(), m = p.stack.pop();
    const side = -p.side, si = sideIndex(side), b = p.b, to = mTo(m), drop = mDrop(m);
    if (drop) {
      b[to] = 0;
      p.hand[si * 6 + drop]++;
    } else {
      const from = mFrom(m);
      const placed = b[to];
      const original = mPromo(m) ? DEMOTE[placed > 0 ? placed : -placed] * side : placed;
      b[from] = original;
      b[to] = captured;
      if (captured) { p.hand[si * 6 + DEMOTE[captured > 0 ? captured : -captured]]--; }
      if (original === K * side) { p.k[si] = from; }
    }
    p.side = side;
    p.hash = hash;
    p.hist.pop();
  }

  /**
   * LEGALITY CHECK (call right after makeMove):
   *  - the mover's king must not be attacked
   *  - a pawn drop must not give checkmate (uchifuzume)
   */
  function isLegalAfterMake(p, m, depth) {
    const mover = -p.side;
    if (attacked(p, p.k[sideIndex(mover)], p.side)) { return false; }
    if (mDrop(m) === P) {
      const kingSq = p.k[sideIndex(p.side)];
      if (mTo(m) - 5 * mover === kingSq && !hasLegalMove(p, (depth || 0) + 1)) { return false; }
    }
    return true;
  }

  function hasLegalMove(p, depth) {
    if (depth > 3) { return true; }
    for (const m of genMoves(p, [], true)) {
      makeMove(p, m);
      const ok = isLegalAfterMake(p, m, depth);
      unmakeMove(p);
      if (ok) { return true; }
    }
    return false;
  }

  function legalMoves(p, forSearch) {
    const out = [];
    for (const m of genMoves(p, [], !!forSearch)) {
      makeMove(p, m);
      if (isLegalAfterMake(p, m, 0)) { out.push(m); }
      unmakeMove(p);
    }
    return out;
  }

  function perft(p, depth) {
    if (depth === 0) { return 1; }
    let n = 0;
    for (const m of genMoves(p, [], false)) {
      makeMove(p, m);
      if (isLegalAfterMake(p, m, 0)) { n += perft(p, depth - 1); }
      unmakeMove(p);
    }
    return n;
  }

  const positionKey = (p) => Array.from(p.b).join(',') + '|' + Array.from(p.hand).join('') + '|' + p.side;

  // ==================================================================
  // EVALUATION: piece values + hand bonus + mobility (side to move's view)
  // ==================================================================
  const VALUE = [0, 100, 420, 480, 560, 660, 0, 470, 470, 800, 900];
  const HAND_VALUE = [0, 130, 470, 530, 620, 730]; // a piece in hand is worth a bit more (it can drop anywhere)
  const MOBILITY = 4;

  function mobility(p, side) {
    const b = p.b, si = sideIndex(side);
    let n = 0;
    for (let sq = 0; sq < 25; sq++) {
      const pc = b[sq];
      if (pc * side <= 0) { continue; }
      const t = pc > 0 ? pc : -pc;
      const steps = STEPS[si][t][sq];
      for (let i = 0; i < steps.length; i++) { if (b[steps[i]] * side <= 0) { n++; } }
      const rays = RAYS[t][sq];
      for (let i = 0; i < rays.length; i++) {
        const ray = rays[i];
        for (let j = 0; j < ray.length; j++) {
          const target = b[ray[j]];
          if (target * side > 0) { break; }
          n++;
          if (target) { break; }
        }
      }
    }
    return n;
  }

  function evaluate(p) {
    let score = 0;
    for (let sq = 0; sq < 25; sq++) {
      const pc = p.b[sq];
      if (pc > 0) { score += VALUE[pc]; } else if (pc < 0) { score -= VALUE[-pc]; }
    }
    for (let t = 1; t <= 5; t++) { score += (p.hand[t] - p.hand[6 + t]) * HAND_VALUE[t]; }
    score += (mobility(p, SENTE) - mobility(p, GOTE)) * MOBILITY;
    return score * p.side;
  }

  // ==================================================================
  // AI: minimax (negamax) + alpha-beta, iterative deepening, move ordering
  // (captures first by MVV-LVA, then promotions, killer, quiet, drops).
  // ==================================================================
  const MATE = 100000, INF = 1e9;
  const SAFETY_MS = 1500;

  const LEVELS = [
    { name: 'Beginner', info: 'Looks 1 move ahead, often careless', settings: { mistakeChance: 0.4, topN: 1, depth: 1, timeLimit: null } },
    { name: 'Easy', info: 'Looks 2 moves ahead', settings: { mistakeChance: 0.2, topN: 1, depth: 2, timeLimit: null } },
    { name: 'Normal', info: 'Looks 3 moves ahead', settings: { mistakeChance: 0.05, topN: 1, depth: 3, timeLimit: null } },
    { name: 'Hard', info: 'Looks 4 moves ahead, no mistakes', settings: { mistakeChance: 0, topN: 1, depth: 4, timeLimit: null } },
    { name: 'Expert', info: 'Up to 5 moves ahead, 1.5 s per move', settings: { mistakeChance: 0, topN: 1, depth: 5, timeLimit: 1500 } },
  ];

  function isRepeat(p) {
    const hist = p.hist, last = hist.length - 1;
    for (let i = last - 4; i >= 0 && i >= last - 40; i -= 2) { if (hist[i] === p.hash) { return true; } }
    return false;
  }

  function scoreMoves(p, moves, killer) {
    const scores = new Int32Array(moves.length);
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      if (mDrop(m)) { scores[i] = m === killer ? 8e5 : -1000; continue; }
      const victim = Math.abs(p.b[mTo(m)]);
      if (victim) { scores[i] = 1e6 + VALUE[victim] * 10 - VALUE[Math.abs(p.b[mFrom(m)])] / 10; } else if (mPromo(m)) { scores[i] = 9e5; } else if (m === killer) { scores[i] = 8e5; }
    }
    return scores;
  }

  function pickNext(moves, scores, i) {
    let best = i;
    for (let j = i + 1; j < moves.length; j++) { if (scores[j] > scores[best]) { best = j; } }
    if (best !== i) {
      const m = moves[i]; moves[i] = moves[best]; moves[best] = m;
      const s = scores[i]; scores[i] = scores[best]; scores[best] = s;
    }
    return moves[i];
  }

  function negamax(p, depth, alpha, beta, ply, ctx) {
    if ((++ctx.nodes & 511) === 0 && now() > ctx.deadline) { ctx.stopped = true; }
    if (ctx.stopped) { return 0; }
    if (isRepeat(p)) { return 0; }
    if (depth <= 0) { return evaluate(p); }
    const moves = genMoves(p, [], true);
    const scores = scoreMoves(p, moves, ctx.killers[ply]);
    let legal = 0, best = -INF;
    for (let i = 0; i < moves.length; i++) {
      const m = pickNext(moves, scores, i);
      makeMove(p, m);
      if (!isLegalAfterMake(p, m, 0)) { unmakeMove(p); continue; }
      legal++;
      const score = -negamax(p, depth - 1, -beta, -alpha, ply + 1, ctx);
      unmakeMove(p);
      if (ctx.stopped) { return 0; }
      if (score > best) { best = score; }
      if (best > alpha) { alpha = best; }
      if (alpha >= beta) {
        if (mDrop(m) || !p.b[mTo(m)]) { ctx.killers[ply] = m; }
        break;
      }
    }
    // no legal move = lost (checkmate, or no move at all - also a loss in shogi)
    if (!legal) { return -MATE + ply; }
    return best;
  }

  /** The one AI: returns the move the computer plays. */
  function chooseMove(pos, settings) {
    const p = clonePos(pos);
    const legal = legalMoves(p, true);
    if (legal.length <= 1) { return legal[0] || legalMoves(p, false)[0] || 0; }
    if (Math.random() < settings.mistakeChance) { return legal[irnd(legal.length)]; }

    const ctx = { nodes: 0, deadline: now() + (settings.timeLimit || SAFETY_MS), stopped: false, killers: [] };
    const topN = Math.max(1, settings.topN || 1);
    const first = scoreMoves(p, legal, 0);
    let order = legal.map((m, i) => [m, first[i]]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    let best = null;
    for (let depth = 1; depth <= settings.depth; depth++) {
      const results = [];
      let alpha = -INF;
      for (const m of order) {
        makeMove(p, m);
        const score = -negamax(p, depth - 1, -INF, topN > 1 ? INF : -(alpha - 1), 1, ctx);
        unmakeMove(p);
        if (ctx.stopped) { break; }
        results.push({ m, score });
        if (score > alpha) { alpha = score; }
      }
      results.sort((a, b) => b.score - a.score);
      if (results.length) { best = results; } // stopped early: still the best move found
      if (ctx.stopped) { break; }
      order = results.map((x) => x.m);
      if (Math.abs(results[0].score) > MATE - 200) { break; }
    }
    const pool = topN > 1 ? best.slice(0, topN) : best.filter((x) => x.score === best[0].score);
    return pool[irnd(pool.length)].m;
  }

  // ==================================================================
  // GAME FLOW
  // ==================================================================
  const CELL = 30, BX = 8, BY = 36, W = 166, H = 228;
  const HAND_TOP_Y = 2, HAND_BOTTOM_Y = BY + 5 * CELL + 6;
  const PLAYER = SENTE;
  let shell;
  let level = LEVELS[2];
  let pos = newPosition();
  let legal = [];
  let selected = -1; // board square
  let selectedHand = 0; // piece type in the player's hand
  let lastMove = 0;
  let reps = new Map();
  let over = null;
  let busy = false;
  let icons = false;
  const hist = history();

  function snapshot() {
    return { pos: clonePos(pos), lastMove, reps: new Map(reps) };
  }

  function restore(s) {
    pos = clonePos(s.pos);
    lastMove = s.lastMove;
    reps = new Map(s.reps);
    over = null;
    busy = false;
    playerTurn(false);
  }

  function start(levelIndex) {
    level = LEVELS[levelIndex];
    pos = newPosition();
    reps = new Map([[positionKey(pos), 1]]);
    lastMove = 0;
    over = null;
    busy = false;
    hist.clear();
    playerTurn(true);
  }

  function playerTurn(save) {
    selected = -1;
    selectedHand = 0;
    legal = legalMoves(pos, false);
    if (save) { hist.save(snapshot()); }
    shell.status(inCheck(pos) ? 'Check! Your move' : 'Your move', inCheck(pos) ? 'warn' : '');
  }

  function doMove(m) {
    const mover = pos.side;
    makeMove(pos, m);
    pos.stack.length = 0;
    lastMove = m;
    const key = positionKey(pos);
    reps.set(key, (reps.get(key) || 0) + 1);
    selected = -1;
    selectedHand = 0;
    if (!legalMoves(pos, false).length) {
      over = { result: mover === PLAYER ? 'win' : 'loss', reason: inCheck(pos) ? 'Checkmate' : 'No legal moves left' };
    } else if (reps.get(key) >= 4) {
      over = { result: 'draw', reason: 'Fourfold repetition (sennichite)' };
    }
    if (over) {
      const title = over.result === 'win' ? 'YOU WIN!' : over.result === 'loss' ? 'YOU LOSE' : 'DRAW';
      shell.status(over.reason + (over.result === 'draw' ? ': draw' : over.result === 'win' ? ': you win!' : ': computer wins'), over.result === 'win' ? 'good' : 'warn');
      shell.gameOver(title, over.reason + '.');
    }
  }

  function aiTurn() {
    busy = true;
    shell.think(() => chooseMove(pos, level.settings), (m) => {
      busy = false;
      doMove(m);
      if (!over) { playerTurn(true); }
    });
  }

  function playerMove(m) {
    doMove(m);
    if (!over) { aiTurn(); }
  }

  const live = () => !over && !busy && pos.side === PLAYER;
  const canUndo = () => hist.canUndo(live());

  function undo() {
    const s = hist.undo(live());
    if (s) { restore(s); }
  }

  const selectedMoves = () => legal.filter((m) => (selectedHand ? mDrop(m) === selectedHand : selected >= 0 && !mDrop(m) && mFrom(m) === selected));

  function tapSquare(sq) {
    if (!live()) { return; }
    const options = selectedMoves().filter((m) => mTo(m) === sq);
    if (options.length === 1) { playerMove(options[0]); return; }
    if (options.length === 2) {
      const t = Math.abs(pos.b[selected]);
      const yes = options.find((m) => mPromo(m)), no = options.find((m) => !mPromo(m));
      shell.ask('Promote?', [
        { label: 'Promote ' + KANJI[PROMOTE[t]], value: yes, icon: (c) => iconPiece(c, PROMOTE[t]) },
        { label: 'Keep ' + KANJI[t], value: no, icon: (c) => iconPiece(c, t) },
      ], (m) => { if (m && live()) { playerMove(m); } }, true);
      return;
    }
    selectedHand = 0;
    if (pos.b[sq] * PLAYER > 0 && sq !== selected) { selected = sq; } else { selected = -1; }
  }

  function tapHand(t) {
    if (!live()) { return; }
    selected = -1;
    selectedHand = t && pos.hand[t] && selectedHand !== t ? t : 0;
  }

  function pointer(kind, x, y) {
    if (kind !== 'up') { return; }
    if (x >= BX && x < BX + 5 * CELL && y >= BY && y < BY + 5 * CELL) {
      tapSquare(Math.floor((y - BY) / CELL) * 5 + Math.floor((x - BX) / CELL));
    } else if (y >= HAND_BOTTOM_Y && y < HAND_BOTTOM_Y + CELL && x >= BX && x < BX + 5 * CELL) {
      tapHand(HAND_TYPES[Math.floor((x - BX) / CELL)]);
    } else {
      selected = -1;
      selectedHand = 0;
    }
  }

  // ==================================================================
  // DRAWING
  // ==================================================================
  const WOOD = '#e8b868', LINE = '#503000';

  /** Pentagon piece shape, 26 wide x 28 high, pointing up (player) or down (computer). */
  function pieceShape(ctx, x, y, owner, fill, edge) {
    for (let row = 0; row < 28; row++) {
      const yy = owner > 0 ? row : 27 - row;
      const half = row < 8 ? 4 + row : 12 + Math.min(1, Math.floor((row - 8) / 10));
      ctx.fillStyle = edge;
      ctx.fillRect(x + 15 - half - 1, y + yy, half * 2 + 2, 1);
    }
    for (let row = 1; row < 27; row++) {
      const yy = owner > 0 ? row : 27 - row;
      const half = row < 8 ? 3 + row : 11 + Math.min(1, Math.floor((row - 8) / 10));
      ctx.fillStyle = fill;
      ctx.fillRect(x + 15 - half, y + yy, half * 2, 1);
    }
  }

  /** Simple icon: dots for one-step moves, lines for sliding moves. */
  function drawMoveIcon(ctx, t, cx, cy, owner, color) {
    const flip = owner > 0 ? 1 : -1;
    ctx.fillStyle = color;
    ctx.fillRect(cx - 2, cy - 2, 4, 4);
    for (const [dx, dy] of STEP_DIRS[t]) { ctx.fillRect(cx + dx * 7 - 2, cy + dy * 7 * flip - 2, 4, 4); }
    for (const [dx, dy] of SLIDE_DIRS[t] || []) {
      for (let k = 1; k <= 4; k++) { ctx.fillRect(cx + dx * (2 + k * 2) - 1, cy + dy * (2 + k * 2) * flip - 1, 2, 2); }
    }
    if (t === K) { ctx.fillRect(cx - 4, cy - 1, 8, 2); ctx.fillRect(cx - 1, cy - 4, 2, 8); }
  }

  function drawPiece(ctx, piece, x, y, useIcons) {
    const owner = piece > 0 ? 1 : -1, t = Math.abs(piece);
    const promoted = t >= TO;
    pieceShape(ctx, x, y, owner, '#f8d890', LINE);
    const color = promoted ? '#c80000' : '#181818';
    const cx = x + 15, cy = y + (owner > 0 ? 16 : 12);
    if (useIcons) {
      drawMoveIcon(ctx, t, cx, cy, owner, color);
      return;
    }
    ctx.save();
    ctx.translate(cx, cy);
    if (owner < 0) { ctx.rotate(Math.PI); }
    ctx.fillStyle = color;
    ctx.font = 'bold 17px "Yu Mincho", "Hiragino Mincho ProN", "MS Mincho", "Noto Serif CJK JP", "Noto Sans CJK JP", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(KANJI[t], 0, 1);
    ctx.restore();
  }

  function iconPiece(ctx, t) {
    ctx.save();
    ctx.scale(0.5, 0.5);
    drawPiece(ctx, t, 1, 2, icons);
    ctx.restore();
  }

  function tint(ctx, sq, color, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(BX + (sq % 5) * CELL, BY + ((sq / 5) | 0) * CELL, CELL, CELL);
    ctx.globalAlpha = 1;
  }

  function drawHand(ctx, p, side, y, selectedType, useIcons) {
    const si = sideIndex(side);
    ctx.fillStyle = side > 0 ? '#3a2410' : '#2a1a0c';
    ctx.fillRect(BX, y, 5 * CELL, CELL);
    HAND_TYPES.forEach((t, i) => {
      const count = p.hand[si * 6 + t];
      const x = BX + i * CELL;
      if (selectedType === t) { ctx.fillStyle = '#3cbcfc'; ctx.fillRect(x, y, CELL, CELL); }
      if (!count) { return; }
      drawPiece(ctx, t * side, x, y + 1, useIcons);
      if (count > 1) { textS(ctx, 'x' + count, x + CELL - 2, y + (side > 0 ? 22 : 2), '#fcfcfc', 1, 'right'); }
    });
    frame(ctx, BX - 1, y - 1, 5 * CELL + 2, CELL + 2, LINE);
  }

  function drawBoard(ctx, p, opts) {
    ctx.fillStyle = '#1c1008';
    ctx.fillRect(0, 0, W, H);
    drawHand(ctx, p, GOTE, HAND_TOP_Y, 0, opts.icons);
    drawHand(ctx, p, SENTE, HAND_BOTTOM_Y, opts.selectedHand, opts.icons);
    ctx.fillStyle = WOOD;
    ctx.fillRect(BX, BY, 5 * CELL, 5 * CELL);
    if (opts.lastMove) {
      if (!mDrop(opts.lastMove)) { tint(ctx, mFrom(opts.lastMove), '#f8f858', 0.45); }
      tint(ctx, mTo(opts.lastMove), '#f8f858', 0.6);
    }
    if (opts.selected >= 0) { tint(ctx, opts.selected, '#3cbcfc', 0.6); }
    if (opts.check >= 0) { tint(ctx, opts.check, '#f83800', 0.7); }
    ctx.fillStyle = LINE;
    for (let i = 0; i <= 5; i++) {
      ctx.fillRect(BX + i * CELL - (i === 5 ? 1 : 0), BY, 1, 5 * CELL);
      ctx.fillRect(BX, BY + i * CELL - (i === 5 ? 1 : 0), 5 * CELL, 1);
    }
    frame(ctx, BX - 2, BY - 2, 5 * CELL + 4, 5 * CELL + 4, LINE, 2);
    for (let sq = 0; sq < 25; sq++) {
      if (p.b[sq]) { drawPiece(ctx, p.b[sq], BX + (sq % 5) * CELL, BY + ((sq / 5) | 0) * CELL + 1, opts.icons); }
    }
    (opts.targets || []).forEach((sq) => {
      const x = BX + (sq % 5) * CELL, y = BY + ((sq / 5) | 0) * CELL;
      ctx.fillStyle = '#005800';
      if (p.b[sq]) {
        ctx.fillRect(x + 1, y + 1, 5, 2); ctx.fillRect(x + 1, y + 1, 2, 5);
        ctx.fillRect(x + 24, y + 1, 5, 2); ctx.fillRect(x + 27, y + 1, 2, 5);
        ctx.fillRect(x + 1, y + 27, 5, 2); ctx.fillRect(x + 1, y + 24, 2, 5);
        ctx.fillRect(x + 24, y + 27, 5, 2); ctx.fillRect(x + 27, y + 24, 2, 5);
      } else {
        ctx.fillRect(x + 12, y + 12, 6, 6);
      }
    });
  }

  function draw(ctx) {
    const targets = [...new Set(selectedMoves().map(mTo))];
    drawBoard(ctx, pos, {
      icons,
      lastMove,
      selected,
      selectedHand,
      check: inCheck(pos) ? pos.k[sideIndex(pos.side)] : -1,
      targets,
    });
  }

  function thumbnail(ctx) {
    const p = newPosition();
    // a little opening: both sides have traded a pawn
    p.b[19] = 0; p.b[5] = 0; p.b[14] = 0; p.b[23] = 0; p.b[13] = S; p.b[2] = 0; p.b[7] = -S;
    p.hand[P] = 1; p.hand[6 + P] = 1;
    drawBoard(ctx, p, { icons: true, lastMove: encode(23, 13, 0, 0), selected: -1, selectedHand: P, check: -1, targets: [10, 11, 12, 15, 16, 17, 18, 20, 23] });
    ctx.fillStyle = '#1c1008';
    ctx.fillRect(0, HAND_TOP_Y - 2, W, CELL + 4);
    textS(ctx, 'PIXEL SHOGI', W / 2, 8, '#f8b800', 2, 'center', '#a81000');
    textS(ctx, 'MINI 5X5', W / 2, 22, '#fcfcfc', 1, 'center', '#a81000');
  }

  shell = create({
    // Japanese texts (see shell.js tr())
    ja: {
      'You are at the bottom and move first. Captured pieces join your hand: tap one, then an empty square, to drop it.': 'あなたは下側で先手です。取った駒は持ち駒になります。持ち駒をタップしてから空いたマスをタップすると打てます。',
      'Up to 5 moves ahead, 1.5 s per move': '最大5手先まで読む。1手1.5秒',
      'No legal moves left': '指せる手がない',
      'Fourfold repetition (sennichite)': '千日手',
      'Promote?': '成りますか？',
      'Promote {k}': '成る（{k}）',
      'Keep {k}': '成らない（{k}）',
      'Icons': 'アイコン',
      'Kanji': '漢字',
    },
    title: 'Pixel Shogi Mini',
    tagline: 'You are at the bottom and move first. Captured pieces join your hand: tap one, then an empty square, to drop it.',
    width: W,
    height: H,
    levels: LEVELS,
    tools: [{ id: 'icons', label: () => (icons ? 'Kanji' : 'Icons'), onClick: () => { icons = !icons; } }],
    start,
    draw,
    thumbnail,
    pointer,
    undo,
    canUndo,
  });

  // Hooks for the node tests (no effect in the browser)
  window.PixelGame = {
    LEVELS, newPosition, legalMoves, perft, chooseMove, evaluate, inCheck, makeMove, positionKey, clonePos,
    mFrom, mTo, mPromo, mDrop, encode,
    state: () => ({ pos, over, busy, legal, reps }),
    tapSquare, tapHand, playerMove,
    fromRows(rows, side, hand) {
      // rows: 5 strings of 5 chars; upper = player, lower = computer; '.' empty
      const types = { p: P, s: S, g: G, b: Bi, r: Ro, k: K, t: TO, n: NS, h: HO, d: DR };
      const p = newPosition();
      p.b.fill(0);
      rows.forEach((row, r) => [...row].forEach((ch, c) => {
        if (ch === '.') { return; }
        const v = types[ch.toLowerCase()] * (ch === ch.toUpperCase() ? 1 : -1);
        p.b[r * 5 + c] = v;
        if (Math.abs(v) === K) { p.k[v > 0 ? 0 : 1] = r * 5 + c; }
      }));
      p.side = side;
      p.hand.fill(0);
      Object.entries(hand || {}).forEach(([k, n]) => { p.hand[(k === k.toUpperCase() ? 0 : 6) + types[k.toLowerCase()]] = n; });
      p.hash = computeHash(p);
      p.hist = [p.hash];
      return p;
    },
  };
})();
