/* @title Pixel Chess
 * @title_ja ピクセルチェス
 * @description Full chess against the computer: castling, en passant, promotion, checkmate, stalemate and every draw rule. Five levels from Beginner to Expert, with undo.
 * @description_ja コンピューターと本格チェス。キャスリング、アンパッサン、プロモーション、チェックメイト、ステイルメイト、すべての引き分けルールに対応。入門から達人まで5レベル、待ったもできます。
 * @categories Strategy, Brain Teaser
 */
(function () {
  'use strict';
  const { create, history, text, textS, frame, irnd, now } = BoardShell;

  // ==================================================================
  // RULES (0x88 board: square = rank * 16 + file, rank 0 = white side)
  // ==================================================================
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const WHITE = 1, BLACK = -1;
  const F_EP = 1, F_CASTLE = 2, F_DOUBLE = 3;
  const KNIGHT = [33, 31, 18, 14, -33, -31, -18, -14];
  const KING = [1, -1, 16, -16, 15, 17, -15, -17];
  const DIAG = [15, 17, -15, -17];
  const ORTHO = [1, -1, 16, -16];
  const VALUE = [0, 100, 320, 330, 500, 900, 0];

  const encode = (from, to, promo, flag) => from | (to << 7) | (promo << 14) | (flag << 17);
  const mFrom = (m) => m & 127;
  const mTo = (m) => (m >> 7) & 127;
  const mPromo = (m) => (m >> 14) & 7;
  const mFlag = (m) => m >> 17;
  const off = (sq) => (sq & 0x88) !== 0;
  const kingIndex = (side) => (side > 0 ? 0 : 1);

  // Castling rights: 1 = white king side, 2 = white queen side, 4 / 8 = black
  const CASTLE_MASK = new Int8Array(128).fill(15);
  CASTLE_MASK[0] = 13; CASTLE_MASK[4] = 12; CASTLE_MASK[7] = 14;
  CASTLE_MASK[112] = 7; CASTLE_MASK[116] = 3; CASTLE_MASK[119] = 11;

  // Zobrist hashing (for repetition checks inside the search)
  let seed = 0x2f6b9a1d;
  const rand32 = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const Z_PIECE = Int32Array.from({ length: 13 * 128 }, rand32);
  const Z_CASTLE = Int32Array.from({ length: 16 }, rand32);
  const Z_EP = Int32Array.from({ length: 128 }, rand32);
  const Z_SIDE = rand32();
  const zp = (piece, sq) => Z_PIECE[(piece + 6) * 128 + sq];

  function computeHash(p) {
    let h = 0;
    for (let sq = 0; sq < 128; sq++) { if (!off(sq) && p.b[sq]) { h ^= zp(p.b[sq], sq); } }
    if (p.side === BLACK) { h ^= Z_SIDE; }
    h ^= Z_CASTLE[p.castle];
    if (p.ep >= 0) { h ^= Z_EP[p.ep]; }
    return h;
  }

  /** Position from FEN (also used for the start position and tests). */
  function fromFen(fen) {
    const [placement, side, castle, ep, half, full] = fen.split(/\s+/);
    const p = { b: new Int8Array(128), side: side === 'b' ? BLACK : WHITE, castle: 0, ep: -1, half: Number(half) || 0, full: Number(full) || 1, k: [-1, -1], hash: 0, stack: [], hist: [] };
    const types = { p: P, n: N, b: B, r: R, q: Q, k: K };
    placement.split('/').forEach((row, i) => {
      let file = 0;
      for (const ch of row) {
        if (ch >= '1' && ch <= '8') { file += Number(ch); continue; }
        const sq = (7 - i) * 16 + file;
        const piece = types[ch.toLowerCase()] * (ch === ch.toLowerCase() ? BLACK : WHITE);
        p.b[sq] = piece;
        if (Math.abs(piece) === K) { p.k[kingIndex(piece)] = sq; }
        file++;
      }
    });
    for (const ch of castle || '') { p.castle |= { K: 1, Q: 2, k: 4, q: 8 }[ch] || 0; }
    if (ep && ep !== '-') { p.ep = (Number(ep[1]) - 1) * 16 + ep.charCodeAt(0) - 97; }
    p.hash = computeHash(p);
    p.hist.push(p.hash);
    return p;
  }

  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  function clonePos(p) {
    return { b: Int8Array.from(p.b), side: p.side, castle: p.castle, ep: p.ep, half: p.half, full: p.full, k: p.k.slice(), hash: p.hash, stack: [], hist: p.hist.slice() };
  }

  /** Is `sq` attacked by side `by`? */
  function attacked(b, sq, by) {
    if (by === WHITE) {
      if (!off(sq - 15) && b[sq - 15] === P) { return true; }
      if (!off(sq - 17) && b[sq - 17] === P) { return true; }
    } else {
      if (!off(sq + 15) && b[sq + 15] === -P) { return true; }
      if (!off(sq + 17) && b[sq + 17] === -P) { return true; }
    }
    const knight = N * by, king = K * by, bishop = B * by, rook = R * by, queen = Q * by;
    for (let i = 0; i < 8; i++) {
      let s = sq + KNIGHT[i];
      if (!off(s) && b[s] === knight) { return true; }
      s = sq + KING[i];
      if (!off(s) && b[s] === king) { return true; }
    }
    for (let i = 0; i < 4; i++) {
      let d = DIAG[i], s = sq + d;
      while (!off(s)) {
        const pc = b[s];
        if (pc) { if (pc === bishop || pc === queen) { return true; } break; }
        s += d;
      }
      d = ORTHO[i];
      s = sq + d;
      while (!off(s)) {
        const pc = b[s];
        if (pc) { if (pc === rook || pc === queen) { return true; } break; }
        s += d;
      }
    }
    return false;
  }

  const inCheck = (p) => attacked(p.b, p.k[kingIndex(p.side)], -p.side);

  function pushPawnMove(list, from, to, promoting, flag) {
    if (promoting) {
      list.push(encode(from, to, Q, 0), encode(from, to, R, 0), encode(from, to, B, 0), encode(from, to, N, 0));
    } else {
      list.push(encode(from, to, 0, flag));
    }
  }

  /** MOVE GENERATOR: pseudo-legal moves (may leave the own king in check). */
  function genMoves(p, list, capturesOnly) {
    const b = p.b, side = p.side;
    for (let sq = 0; sq < 120; sq++) {
      if (off(sq)) { sq += 7; continue; }
      const pc = b[sq];
      if (pc === 0 || (pc > 0) !== (side > 0)) { continue; }
      const type = pc > 0 ? pc : -pc;
      if (type === P) {
        const dir = 16 * side;
        const rank = sq >> 4;
        const promoting = rank === (side > 0 ? 6 : 1);
        const to = sq + dir;
        if (b[to] === 0 && (!capturesOnly || promoting)) {
          pushPawnMove(list, sq, to, promoting, 0);
          if (!capturesOnly && rank === (side > 0 ? 1 : 6) && b[to + dir] === 0) { list.push(encode(sq, to + dir, 0, F_DOUBLE)); }
        }
        for (const t of [to - 1, to + 1]) {
          if (off(t)) { continue; }
          const target = b[t];
          if (target !== 0 && (target > 0) !== (side > 0)) {
            pushPawnMove(list, sq, t, promoting, 0);
          } else if (t === p.ep) {
            list.push(encode(sq, t, 0, F_EP));
          }
        }
        continue;
      }
      if (type === N || type === K) {
        const steps = type === N ? KNIGHT : KING;
        for (let i = 0; i < 8; i++) {
          const t = sq + steps[i];
          if (off(t)) { continue; }
          const target = b[t];
          if (target === 0) { if (!capturesOnly) { list.push(encode(sq, t, 0, 0)); } } else if ((target > 0) !== (side > 0)) { list.push(encode(sq, t, 0, 0)); }
        }
        continue;
      }
      const dirs = type === B ? DIAG : type === R ? ORTHO : KING;
      for (let i = 0; i < dirs.length; i++) {
        const d = dirs[i];
        let t = sq + d;
        while (!off(t)) {
          const target = b[t];
          if (target === 0) {
            if (!capturesOnly) { list.push(encode(sq, t, 0, 0)); }
          } else {
            if ((target > 0) !== (side > 0)) { list.push(encode(sq, t, 0, 0)); }
            break;
          }
          t += d;
        }
      }
    }
    if (capturesOnly) { return list; }
    // Castling: king and rook unmoved, squares between empty, king not in / through / into check
    const enemy = -side;
    if (side === WHITE && b[4] === K) {
      if ((p.castle & 1) && b[7] === R && !b[5] && !b[6] && !attacked(b, 4, enemy) && !attacked(b, 5, enemy) && !attacked(b, 6, enemy)) { list.push(encode(4, 6, 0, F_CASTLE)); }
      if ((p.castle & 2) && b[0] === R && !b[1] && !b[2] && !b[3] && !attacked(b, 4, enemy) && !attacked(b, 3, enemy) && !attacked(b, 2, enemy)) { list.push(encode(4, 2, 0, F_CASTLE)); }
    } else if (side === BLACK && b[116] === -K) {
      if ((p.castle & 4) && b[119] === -R && !b[117] && !b[118] && !attacked(b, 116, enemy) && !attacked(b, 117, enemy) && !attacked(b, 118, enemy)) { list.push(encode(116, 118, 0, F_CASTLE)); }
      if ((p.castle & 8) && b[112] === -R && !b[113] && !b[114] && !b[115] && !attacked(b, 116, enemy) && !attacked(b, 115, enemy) && !attacked(b, 114, enemy)) { list.push(encode(116, 114, 0, F_CASTLE)); }
    }
    return list;
  }

  function makeMove(p, m) {
    const b = p.b, from = mFrom(m), to = mTo(m), promo = mPromo(m), flag = mFlag(m), side = p.side;
    const piece = b[from], captured = b[to];
    p.stack.push(m, captured, p.castle, p.ep, p.half, p.hash);
    let h = p.hash ^ Z_SIDE ^ zp(piece, from) ^ Z_CASTLE[p.castle];
    if (p.ep >= 0) { h ^= Z_EP[p.ep]; }
    if (captured) { h ^= zp(captured, to); }
    const placed = promo ? promo * side : piece;
    b[from] = 0;
    b[to] = placed;
    h ^= zp(placed, to);
    if (flag === F_EP) {
      const cs = to - 16 * side;
      h ^= zp(b[cs], cs);
      b[cs] = 0;
    } else if (flag === F_CASTLE) {
      const rf = to > from ? from + 3 : from - 4, rt = to > from ? from + 1 : from - 1;
      const rook = b[rf];
      b[rf] = 0;
      b[rt] = rook;
      h ^= zp(rook, rf) ^ zp(rook, rt);
    }
    if (piece === K * side) { p.k[kingIndex(side)] = to; }
    p.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
    h ^= Z_CASTLE[p.castle];
    p.ep = -1;
    if (flag === F_DOUBLE) {
      // Only remember the en-passant square if an enemy pawn could use it
      const enemyPawn = -P * side;
      if ((!off(to - 1) && b[to - 1] === enemyPawn) || (!off(to + 1) && b[to + 1] === enemyPawn)) {
        p.ep = from + 16 * side;
        h ^= Z_EP[p.ep];
      }
    }
    p.half = piece === P * side || captured ? 0 : p.half + 1;
    if (side === BLACK) { p.full++; }
    p.side = -side;
    p.hash = h;
    p.hist.push(h);
  }

  function unmakeMove(p) {
    const st = p.stack;
    const hash = st.pop(), half = st.pop(), ep = st.pop(), castle = st.pop(), captured = st.pop(), m = st.pop();
    const from = mFrom(m), to = mTo(m), promo = mPromo(m), flag = mFlag(m);
    const side = -p.side, b = p.b;
    const moved = promo ? P * side : b[to];
    b[from] = moved;
    b[to] = captured;
    if (flag === F_EP) {
      b[to - 16 * side] = -P * side;
    } else if (flag === F_CASTLE) {
      const rf = to > from ? from + 3 : from - 4, rt = to > from ? from + 1 : from - 1;
      b[rf] = b[rt];
      b[rt] = 0;
    }
    if (moved === K * side) { p.k[kingIndex(side)] = from; }
    if (side === BLACK) { p.full--; }
    p.hist.pop();
    p.side = side; p.castle = castle; p.ep = ep; p.half = half; p.hash = hash;
  }

  /** LEGALITY CHECK: a move is legal if the mover's king is not attacked afterwards. */
  function isLegalAfterMake(p) {
    const mover = -p.side;
    return !attacked(p.b, p.k[kingIndex(mover)], p.side);
  }

  function legalMoves(p) {
    const out = [];
    for (const m of genMoves(p, [], false)) {
      makeMove(p, m);
      if (isLegalAfterMake(p)) { out.push(m); }
      unmakeMove(p);
    }
    return out;
  }

  function perft(p, depth) {
    if (depth === 0) { return 1; }
    let n = 0;
    for (const m of genMoves(p, [], false)) {
      makeMove(p, m);
      if (isLegalAfterMake(p)) { n += perft(p, depth - 1); }
      unmakeMove(p);
    }
    return n;
  }

  /** Exact key for threefold repetition (board, side, castling, en passant). */
  function positionKey(p) {
    let key = '';
    for (let sq = 0; sq < 120; sq++) { if (!off(sq)) { key += String.fromCharCode(p.b[sq] + 72); } }
    return key + p.side + ',' + p.castle + ',' + p.ep;
  }

  /** Not enough material for anyone to checkmate. */
  function insufficientMaterial(b) {
    const minors = [];
    for (let sq = 0; sq < 120; sq++) {
      if (off(sq) || !b[sq]) { continue; }
      const t = Math.abs(b[sq]);
      if (t === P || t === R || t === Q) { return false; }
      if (t === N || t === B) { minors.push({ t, color: ((sq >> 4) + (sq & 7)) & 1 }); }
    }
    if (minors.length <= 1) { return true; }
    return minors.every((x) => x.t === B && x.color === minors[0].color);
  }

  // ==================================================================
  // EVALUATION: material + piece-square tables (white's view, a8 first)
  // ==================================================================
  const PST = [
    null,
    [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  ];
  const KING_MID = [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20];
  const KING_END = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];

  /** Score from the side to move's point of view. */
  function evaluate(p) {
    const b = p.b;
    let score = 0, heavy = 0, wBishops = 0, bBishops = 0;
    for (let sq = 0; sq < 120; sq++) {
      if (off(sq)) { sq += 7; continue; }
      const pc = b[sq];
      if (!pc) { continue; }
      const rank = sq >> 4, file = sq & 7;
      if (pc > 0) {
        if (pc === K) { continue; }
        score += VALUE[pc] + PST[pc][(7 - rank) * 8 + file];
        if (pc !== P) { heavy += VALUE[pc]; }
        if (pc === B) { wBishops++; }
      } else {
        const t = -pc;
        if (t === K) { continue; }
        score -= VALUE[t] + PST[t][rank * 8 + file];
        if (t !== P) { heavy += VALUE[t]; }
        if (t === B) { bBishops++; }
      }
    }
    const kingTable = heavy <= 1600 ? KING_END : KING_MID;
    const wk = p.k[0], bk = p.k[1];
    score += kingTable[(7 - (wk >> 4)) * 8 + (wk & 7)] - kingTable[(bk >> 4) * 8 + (bk & 7)];
    if (wBishops >= 2) { score += 30; }
    if (bBishops >= 2) { score -= 30; }
    return score * p.side;
  }

  // ==================================================================
  // AI: minimax (negamax) + alpha-beta, iterative deepening,
  // move ordering (previous best, captures by MVV-LVA, promotions, killers),
  // optional quiescence search, time limit.
  // ==================================================================
  const MATE = 100000, INF = 1e9;
  const SAFETY_MS = 1500; // every level stops after this (Expert's limit is 1.5 s too)

  const LEVELS = [
    { name: 'Beginner', info: 'Looks 1 move ahead, often blunders', settings: { mistakeChance: 0.4, topN: 1, depth: 1, quiescence: false, timeLimit: null } },
    { name: 'Easy', info: 'Looks 2 moves ahead', settings: { mistakeChance: 0.2, topN: 1, depth: 2, quiescence: false, timeLimit: null } },
    { name: 'Normal', info: 'Looks 3 moves ahead', settings: { mistakeChance: 0.05, topN: 1, depth: 3, quiescence: false, timeLimit: null } },
    { name: 'Hard', info: '3 moves ahead + follows every capture', settings: { mistakeChance: 0, topN: 1, depth: 3, quiescence: true, timeLimit: null } },
    { name: 'Expert', info: '4 moves ahead + captures, 1.5 s per move', settings: { mistakeChance: 0, topN: 1, depth: 4, quiescence: true, timeLimit: 1500 } },
  ];

  function isRepeat(p) {
    const hist = p.hist, last = hist.length - 1;
    for (let i = last - 2; i >= 0 && i >= last - p.half; i -= 2) {
      if (hist[i] === p.hash) { return true; }
    }
    return false;
  }

  function scoreMoves(p, moves, pvMove, killer) {
    const scores = new Int32Array(moves.length);
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const victim = mFlag(m) === F_EP ? P : Math.abs(p.b[mTo(m)]);
      if (m === pvMove) { scores[i] = 1e7; } else if (victim) { scores[i] = 1e6 + VALUE[victim] * 10 - VALUE[Math.abs(p.b[mFrom(m)])] / 10; } else if (mPromo(m)) { scores[i] = 9e5 + VALUE[mPromo(m)]; } else if (m === killer) { scores[i] = 8e5; }
    }
    return scores;
  }

  /** Move the best-scored remaining move to index i (selection sort, lazy). */
  function pickNext(moves, scores, i) {
    let best = i;
    for (let j = i + 1; j < moves.length; j++) { if (scores[j] > scores[best]) { best = j; } }
    if (best !== i) {
      const m = moves[i]; moves[i] = moves[best]; moves[best] = m;
      const s = scores[i]; scores[i] = scores[best]; scores[best] = s;
    }
    return moves[i];
  }

  function timeUp(ctx) {
    if ((++ctx.nodes & 1023) === 0 && now() > ctx.deadline) { ctx.stopped = true; }
    return ctx.stopped;
  }

  function quiesce(p, alpha, beta, ctx, qdepth) {
    if (timeUp(ctx)) { return 0; }
    const stand = evaluate(p);
    if (stand >= beta || qdepth > 8) { return stand; }
    if (stand > alpha) { alpha = stand; }
    const moves = genMoves(p, [], true);
    const scores = scoreMoves(p, moves, 0, 0);
    for (let i = 0; i < moves.length; i++) {
      const m = pickNext(moves, scores, i);
      makeMove(p, m);
      if (!isLegalAfterMake(p)) { unmakeMove(p); continue; }
      const score = -quiesce(p, -beta, -alpha, ctx, qdepth + 1);
      unmakeMove(p);
      if (ctx.stopped) { return 0; }
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) { break; }
      }
    }
    return alpha;
  }

  function negamax(p, depth, alpha, beta, ply, ctx) {
    if (timeUp(ctx)) { return 0; }
    if (p.half >= 100 || isRepeat(p)) { return 0; }
    if (depth <= 0) { return ctx.quiescence ? quiesce(p, alpha, beta, ctx, 0) : evaluate(p); }
    const moves = genMoves(p, [], false);
    const scores = scoreMoves(p, moves, 0, ctx.killers[ply]);
    let legal = 0, best = -INF;
    for (let i = 0; i < moves.length; i++) {
      const m = pickNext(moves, scores, i);
      makeMove(p, m);
      if (!isLegalAfterMake(p)) { unmakeMove(p); continue; }
      legal++;
      const score = -negamax(p, depth - 1, -beta, -alpha, ply + 1, ctx);
      unmakeMove(p);
      if (ctx.stopped) { return 0; }
      if (score > best) { best = score; }
      if (best > alpha) { alpha = best; }
      if (alpha >= beta) {
        if (!p.b[mTo(m)] && !mPromo(m)) { ctx.killers[ply] = m; }
        break;
      }
    }
    if (!legal) { return inCheck(p) ? -MATE + ply : 0; }
    return best;
  }

  /** The one AI: returns the move the computer plays in position `pos`. */
  function chooseMove(pos, settings) {
    const p = clonePos(pos);
    const legal = legalMoves(p);
    if (legal.length <= 1) { return legal[0] || 0; }
    if (Math.random() < settings.mistakeChance) { return legal[irnd(legal.length)]; }

    const ctx = { nodes: 0, deadline: now() + (settings.timeLimit || SAFETY_MS), stopped: false, quiescence: settings.quiescence, killers: [] };
    const topN = Math.max(1, settings.topN || 1);
    let order = legal.slice();
    const first = scoreMoves(p, order, 0, 0);
    order = order.map((m, i) => [m, first[i]]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    let best = null;
    for (let depth = 1; depth <= settings.depth; depth++) {
      const results = [];
      let alpha = -INF;
      for (const m of order) {
        makeMove(p, m);
        // window starts at alpha - 1 so equal scores stay exact (random pick among ties)
        const score = -negamax(p, depth - 1, -INF, topN > 1 ? INF : -(alpha - 1), 1, ctx);
        unmakeMove(p);
        if (ctx.stopped) { break; }
        results.push({ m, score });
        if (score > alpha) { alpha = score; }
      }
      results.sort((a, b) => b.score - a.score);
      // A stopped search still counts: its first move was the previous best,
      // so its best result is at least as good ("use the best move found").
      if (results.length) { best = results; }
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
  const SQ = 16, BX = 6, BY = 17, W = 140, H = 168;
  const PLAYER = WHITE;
  let shell;
  let level = LEVELS[2];
  let pos = fromFen(START_FEN);
  let legal = [];
  let selected = -1;
  let lastMove = 0;
  let captured = { [WHITE]: [], [BLACK]: [] }; // pieces taken BY that side
  let reps = new Map();
  let over = null; // { result: 'win' | 'loss' | 'draw', reason }
  let busy = false; // AI turn pending
  const hist = history();

  function snapshot() {
    return { pos: clonePos(pos), lastMove, captured: { [WHITE]: captured[WHITE].slice(), [BLACK]: captured[BLACK].slice() }, reps: new Map(reps) };
  }

  function restore(s) {
    pos = clonePos(s.pos);
    lastMove = s.lastMove;
    captured = { [WHITE]: s.captured[WHITE].slice(), [BLACK]: s.captured[BLACK].slice() };
    reps = new Map(s.reps);
    over = null;
    busy = false;
    playerTurn(false);
  }

  function start(levelIndex) {
    level = LEVELS[levelIndex];
    pos = fromFen(START_FEN);
    captured = { [WHITE]: [], [BLACK]: [] };
    reps = new Map([[positionKey(pos), 1]]);
    lastMove = 0;
    over = null;
    busy = false;
    hist.clear();
    playerTurn(true);
  }

  function playerTurn(save) {
    selected = -1;
    legal = legalMoves(pos);
    if (save) { hist.save(snapshot()); }
    shell.status(inCheck(pos) ? 'Check! Your move' : 'Your move (white)', inCheck(pos) ? 'warn' : '');
  }

  /** Play a move in the real game and look for the end of the game. */
  function doMove(m) {
    const from = mFrom(m), to = mTo(m);
    const mover = pos.side;
    const victim = mFlag(m) === F_EP ? P : Math.abs(pos.b[to]);
    if (victim) { captured[mover].push(victim); }
    makeMove(pos, m);
    pos.stack.length = 0;
    lastMove = m;
    const key = positionKey(pos);
    reps.set(key, (reps.get(key) || 0) + 1);
    const replies = legalMoves(pos);
    const moverWins = mover === PLAYER ? 'win' : 'loss';
    if (!replies.length) {
      over = inCheck(pos) ? { result: moverWins, reason: 'Checkmate' } : { result: 'draw', reason: 'Stalemate' };
    } else if (pos.half >= 100) {
      over = { result: 'draw', reason: '50-move rule' };
    } else if (reps.get(key) >= 3) {
      over = { result: 'draw', reason: 'Threefold repetition' };
    } else if (insufficientMaterial(pos.b)) {
      over = { result: 'draw', reason: 'Insufficient material' };
    }
    selected = -1;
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

  // ---------------- input ----------------
  function squareAt(x, y) {
    const f = Math.floor((x - BX) / SQ), r = 7 - Math.floor((y - BY) / SQ);
    if (f < 0 || f > 7 || r < 0 || r > 7 || x < BX || y < BY) { return -1; }
    return r * 16 + f;
  }

  const movesFrom = (sq) => legal.filter((m) => mFrom(m) === sq);

  function tapSquare(sq) {
    if (!live() || sq < 0) { return; }
    const pc = pos.b[sq];
    if (selected >= 0) {
      const options = movesFrom(selected).filter((m) => mTo(m) === sq);
      if (options.length === 1) { playerMove(options[0]); return; }
      if (options.length > 1) {
        // promotion: choose a piece
        shell.ask('Promote to', [Q, R, B, N].map((t) => ({
          label: ['', '', 'Knight', 'Bishop', 'Rook', 'Queen'][t],
          value: t,
          icon: (c) => drawPiece(c, t * PLAYER, 1, 1),
        })), (choice) => {
          if (choice && live()) { playerMove(options.find((m) => mPromo(m) === choice)); }
        }, true);
        return;
      }
    }
    if (pc * PLAYER > 0 && movesFrom(sq).length) {
      selected = sq === selected ? -1 : sq;
    } else {
      selected = -1;
    }
  }

  function pointer(kind, x, y) {
    if (kind === 'up') { tapSquare(squareAt(x, y)); }
  }

  // ==================================================================
  // DRAWING: pixel-art pieces from 12x12 silhouettes with auto outline
  // ==================================================================
  const SHAPES = {
    [P]: ['............', '............', '.....xx.....', '....xxxx....', '....xxxx....', '.....xx.....', '....xxxx....', '.....xx.....', '.....xx.....', '....xxxx....', '...xxxxxx...', '...xxxxxx...'],
    [N]: ['............', '.....x.x....', '....xxxxx...', '...xxdxxxx..', '..xxxxxxxx..', '.xxxxxxxxx..', '.xxd..xxxx..', '......xxxx..', '.....xxxxx..', '....xxxxxx..', '...xxxxxxxx.', '...xxxxxxxx.'],
    [B]: ['.....xx.....', '....xxxx....', '...xxxdxx...', '...xxdxxx...', '...xxxxxx...', '....xxxx....', '.....xx.....', '....xxxx....', '.....xx.....', '....xxxx....', '..xxxxxxxx..', '..xxxxxxxx..'],
    [R]: ['............', '..xx.xx.xx..', '..xxxxxxxx..', '..xxxxxxxx..', '...xxxxxx...', '...xxdxxx...', '...xxdxxx...', '...xxxxxx...', '...xxxxxx...', '..xxxxxxxx..', '.xxxxxxxxxx.', '.xxxxxxxxxx.'],
    [Q]: ['.x..x..x..x.', '.x..x..x..x.', '.xx.xxxx.xx.', '.xxxxxxxxxx.', '..xxxxxxxx..', '..xxdxxdxx..', '...xxxxxx...', '...xxxxxx...', '....xxxx....', '...xxxxxx...', '..xxxxxxxx..', '..xxxxxxxx..'],
    [K]: ['.....xx.....', '....xxxx....', '.....xx.....', '.xxx.xx.xxx.', 'xxxxxxxxxxxx', 'xxxxxdxxxxxx', '.xxxxdxxxxx.', '..xxxxxxxx..', '...xxxxxx...', '...xxxxxx...', '..xxxxxxxx..', '..xxxxxxxx..'],
  };

  /** Precomputed rectangles per piece type: [x, y, w, kind] (kind 0 outline, 1 body, 2 detail). */
  const SPRITES = {};
  Object.keys(SHAPES).forEach((t) => {
    const rows = SHAPES[t];
    const grid = [];
    for (let y = 0; y < 14; y++) {
      grid.push([]);
      for (let x = 0; x < 14; x++) {
        const ch = (rows[y - 1] || '')[x - 1] || '.';
        grid[y].push(ch === 'x' ? 1 : ch === 'd' ? 2 : -1);
      }
    }
    for (let y = 0; y < 14; y++) {
      for (let x = 0; x < 14; x++) {
        if (grid[y][x] !== -1) { continue; }
        let near = false;
        for (let dy = -1; dy <= 1; dy++) { for (let dx = -1; dx <= 1; dx++) { if (grid[y + dy] && grid[y + dy][x + dx] > 0) { near = true; } } }
        if (near) { grid[y][x] = 0; }
      }
    }
    const rects = [];
    for (let y = 0; y < 14; y++) {
      let x = 0;
      while (x < 14) {
        const k = grid[y][x];
        let w = 1;
        while (x + w < 14 && grid[y][x + w] === k) { w++; }
        if (k >= 0) { rects.push([x, y, w, k]); }
        x += w;
      }
    }
    SPRITES[t] = rects;
  });

  const PIECE_COLORS = {
    [WHITE]: ['#000000', '#fcfcfc', '#7c7c7c'],
    [BLACK]: ['#000000', '#383838', '#bcbcbc'],
  };

  function drawPiece(ctx, piece, x, y) {
    const colors = PIECE_COLORS[piece > 0 ? WHITE : BLACK];
    for (const [rx, ry, w, k] of SPRITES[Math.abs(piece)]) {
      ctx.fillStyle = colors[k];
      ctx.fillRect(x + rx, y + ry, w, 1);
    }
    if (piece > 0) {
      // a little shading on white pieces
      ctx.fillStyle = '#bcbcbc';
      ctx.fillRect(x + 4, y + 11, 6, 1);
    }
  }

  const LIGHT = '#e4c084', DARK = '#a0683c';
  const sqX = (sq) => BX + (sq & 7) * SQ;
  const sqY = (sq) => BY + (7 - (sq >> 4)) * SQ;

  function tint(ctx, sq, color, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(sqX(sq), sqY(sq), SQ, SQ);
    ctx.globalAlpha = 1;
  }

  function drawCaptured(ctx, list, y, color, lead) {
    const sorted = list.slice().sort((a, b) => VALUE[b] - VALUE[a] || b - a);
    sorted.forEach((t, i) => drawPiece(ctx, t * color, BX + i * 7 - 1, y));
    if (lead > 0) { text(ctx, '+' + Math.round(lead / 100), W - 4, y + 5, '#b8f818', 1, 'right'); }
  }

  function drawBoard(ctx, p, opts) {
    ctx.fillStyle = '#202020';
    ctx.fillRect(0, 0, W, H);
    frame(ctx, BX - 2, BY - 2, 8 * SQ + 4, 8 * SQ + 4, '#503000', 2);
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        ctx.fillStyle = (r + f) % 2 ? LIGHT : DARK;
        ctx.fillRect(BX + f * SQ, BY + (7 - r) * SQ, SQ, SQ);
      }
    }
    if (opts.lastMove) {
      tint(ctx, mFrom(opts.lastMove), '#f8f858', 0.45);
      tint(ctx, mTo(opts.lastMove), '#f8f858', 0.55);
    }
    if (opts.selected >= 0) { tint(ctx, opts.selected, '#3cbcfc', 0.6); }
    if (opts.check >= 0) { tint(ctx, opts.check, '#f83800', 0.75); }
    for (let sq = 0; sq < 120; sq++) {
      if (off(sq)) { sq += 7; continue; }
      if (p.b[sq]) { drawPiece(ctx, p.b[sq], sqX(sq) + 1, sqY(sq) + 1); }
    }
    // legal targets: dot for a quiet move, corners for a capture
    (opts.targets || []).forEach((m) => {
      const to = mTo(m), x = sqX(to), y = sqY(to);
      ctx.fillStyle = '#005800';
      if (p.b[to] || mFlag(m) === F_EP) {
        ctx.fillRect(x, y, 4, 2); ctx.fillRect(x, y, 2, 4);
        ctx.fillRect(x + 12, y, 4, 2); ctx.fillRect(x + 14, y, 2, 4);
        ctx.fillRect(x, y + 14, 4, 2); ctx.fillRect(x, y + 12, 2, 4);
        ctx.fillRect(x + 12, y + 14, 4, 2); ctx.fillRect(x + 14, y + 12, 2, 4);
      } else {
        ctx.fillRect(x + 6, y + 6, 4, 4);
      }
    });
    const material = (side) => opts.captured[side].reduce((s, t) => s + VALUE[t], 0);
    const lead = material(WHITE) - material(BLACK);
    drawCaptured(ctx, opts.captured[BLACK], 1, WHITE, -lead);
    drawCaptured(ctx, opts.captured[WHITE], BY + 8 * SQ + 3, BLACK, lead);
  }

  function draw(ctx) {
    const targets = selected >= 0 ? movesFrom(selected).filter((m) => !mPromo(m) || mPromo(m) === Q) : [];
    drawBoard(ctx, pos, {
      lastMove,
      selected,
      check: inCheck(pos) ? pos.k[kingIndex(pos.side)] : -1,
      targets,
      captured,
    });
  }

  function thumbnail(ctx) {
    const p = fromFen('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 1');
    const from = 3 * 16 + 2, to = 6 * 16 + 5; // the c4 bishop eyes f7
    drawBoard(ctx, p, { lastMove: encode(1 * 16 + 3, 2 * 16 + 3, 0, 0), selected: from, check: -1, targets: [encode(from, to, 0, 0), encode(from, 5 * 16 + 4, 0, 0), encode(from, 4 * 16 + 1, 0, 0)], captured: { [WHITE]: [], [BLACK]: [] } });
    ctx.fillStyle = '#202020';
    ctx.fillRect(0, 0, W, BY - 2);
    textS(ctx, 'PIXEL CHESS', W / 2, 4, '#f8b800', 1, 'center', '#a81000');
  }

  shell = create({
    // Japanese texts (see shell.js tr())
    ja: {
      'You play white. Tap a piece, then tap where it should go.': 'あなたは白です。駒をタップしてから、動かす先をタップします。',
      'Looks 1 move ahead, often blunders': '1手先まで読む。よく悪手を指す',
      '3 moves ahead + follows every capture': '3手先＋駒の取り合いを最後まで読む',
      '4 moves ahead + captures, 1.5 s per move': '4手先＋取り合いを読む。1手1.5秒',
      'Your move (white)': 'あなたの番です（白）',
      'Stalemate': 'ステイルメイト',
      '50-move rule': '50手ルール',
      'Threefold repetition': '同じ局面が3回',
      'Insufficient material': '駒が足りない',
      'Promote to': '昇格する駒',
      'Knight': 'ナイト',
      'Bishop': 'ビショップ',
      'Rook': 'ルーク',
      'Queen': 'クイーン',
    },
    title: 'Pixel Chess',
    tagline: 'You play white. Tap a piece, then tap where it should go.',
    width: W,
    height: H,
    levels: LEVELS,
    start,
    draw,
    thumbnail,
    pointer,
    undo,
    canUndo,
  });

  // Hooks for the node tests (no effect in the browser)
  window.PixelGame = {
    LEVELS, START_FEN, fromFen, legalMoves, perft, chooseMove, evaluate, inCheck, makeMove, insufficientMaterial,
    mFrom, mTo, mPromo, positionKey,
    state: () => ({ pos, over, busy, legal, captured, reps }),
    tapSquare, playerMove,
    sq: (name) => (Number(name[1]) - 1) * 16 + name.charCodeAt(0) - 97,
  };
})();
