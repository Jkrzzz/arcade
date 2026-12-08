// Tests for the board games (no browser needed).
//
//   node sample-games/test-board.mjs [slug]
//
// Loads every built board game (dist/<slug>.html, kind "board") in a fake
// browser and checks rules (perft counts for chess / shogi), the AI's
// tactics, the AI's thinking time per level, undo, and full games played
// through the real UI code from level selector to game over.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createRasterContext, fakeWindow } from './thumbnail.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const distDir = join(root, 'dist');
const only = process.argv[2];
const manifest = JSON.parse(readFileSync(join(distDir, 'games.json'), 'utf8'));
const PHONE_FACTOR = 4; // a phone is roughly this many times slower than node on a PC
const MAX_PHONE_MS = 2000;

function assert(condition, message) {
  if (!condition) { throw new Error('assertion failed: ' + message); }
}

// Every booted game window, to check for missing Japanese texts afterwards
const booted = [];

/** Boot a built game. Returns its window plus helpers to run timers and frames. */
function boot(slug) {
  const html = readFileSync(join(distDir, slug + '.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const { win, timers } = fakeWindow();
  vm.createContext(win);
  scripts.forEach((code) => vm.runInContext(code, win));
  const shell = win.BoardShell.current();
  booted.push(win);
  const { ctx } = createRasterContext(8, 8);
  let clock = 0;
  return {
    win,
    shell,
    game: win.PixelGame,
    /** Run every pending setTimeout (AI moves, game-over screens). */
    flushTimers() {
      let guard = 0;
      while (timers.length) {
        const t = timers.shift();
        t.fn();
        if (++guard > 1000) { throw new Error('timer loop'); }
      }
    },
    /** Draw frames for `ms` of game time (runs animations). */
    frames(ms) {
      for (let t = 0; t < ms; t += 16) { clock += 16; shell.drawAt(ctx, clock); }
    },
  };
}

/** Run fn() and measure how long it takes. */
function timed(fn) {
  const t0 = performance.now();
  const value = fn();
  return { value, ms: performance.now() - t0 };
}

function checkTime(label, ms) {
  const phone = ms * PHONE_FACTOR;
  assert(phone < MAX_PHONE_MS || ms < 1600, `${label}: ${ms.toFixed(0)} ms in node (about ${phone.toFixed(0)} ms on a phone)`);
}

// ---------------------------------------------------------------------
// Pixel Drop Four
// ---------------------------------------------------------------------
function testFour() {
  const t = boot('pixel-drop-four');
  const G = t.game;
  const notes = [];

  // Tactics: take a win, block a win (all levels except Beginner)
  for (let lv = 1; lv < 5; lv++) {
    const s = G.newState();
    [[0, 2], [0, 2], [0, 2], [6, 1], [5, 1], [3, 1]].forEach(([c, who]) => G.play(s, c, who));
    for (let i = 0; i < 20; i++) { assert(G.chooseColumn(s, G.LEVELS[lv].settings) === 0, `level ${lv + 1} takes the win`); }
    const s2 = G.newState();
    [[1, 1], [2, 1], [3, 1], [6, 2], [6, 2]].forEach(([c, who]) => G.play(s2, c, who));
    for (let i = 0; i < 20; i++) {
      const c = G.chooseColumn(s2, G.LEVELS[lv].settings);
      assert(c === 0 || c === 4, `level ${lv + 1} blocks an open three (got ${c})`);
    }
  }

  // Thinking time: empty board and a busy middle game, every level
  for (let lv = 0; lv < 5; lv++) {
    let worst = 0;
    const positions = [G.newState()];
    const mid = G.newState();
    [3, 3, 2, 4, 2, 2, 4, 1].forEach((c, i) => G.play(mid, c, (i % 2) + 1));
    positions.push(mid);
    for (const s of positions) {
      for (let i = 0; i < 3; i++) { worst = Math.max(worst, timed(() => G.chooseColumn(s, G.LEVELS[lv].settings)).ms); }
    }
    checkTime(`four level ${lv + 1}`, worst);
    notes.push(`L${lv + 1} ${worst.toFixed(0)}ms`);
  }

  // Full games through the UI: random player vs every level, with undo
  let results = { 1: 0, 2: 0, draw: 0 };
  for (let lv = 0; lv < 5; lv++) {
    for (let game = 0; game < 4; game++) {
      t.shell.startLevel(lv);
      let moves = 0;
      let undone = false;
      while (!G.state().over) {
        const s = G.state();
        if (s.turn === 1) {
          if (!undone && moves === 6) {
            const before = s.st.count;
            t.shell.undo();
            assert(G.state().st.count === before - 2, 'undo removes player move + AI reply');
            undone = true;
          }
          const cols = G.legalColumns(G.state().st);
          G.humanDrop(cols[Math.floor(Math.random() * cols.length)]);
          moves++;
        }
        t.frames(1500);
        t.flushTimers();
        t.frames(1500);
        assert(moves < 60, 'game ends');
      }
      const s = G.state();
      results[s.over]++;
      if (s.over !== 'draw') { assert(s.winCells && s.winCells.length === 4, 'winning four is highlighted'); }
      // undo after game over goes back to a playable position
      t.shell.undo();
      assert(!G.state().over && G.state().turn === 1, 'undo after game over');
    }
  }
  notes.push(`random player vs AI: won ${results[1]}, lost ${results[2]}, draw ${results.draw}`);
  assert(results[2] >= 15, 'the AI beats a random player most of the time');
  return notes.join(', ');
}

// ---------------------------------------------------------------------
// Pixel Chess
// ---------------------------------------------------------------------
function testChess() {
  const t = boot('pixel-chess');
  const G = t.game;
  const notes = [];

  // Perft: exact move counts of well-known test positions (castling, en passant, promotion, pins)
  const PERFT = [
    [G.START_FEN, [20, 400, 8902, 197281]],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ];
  for (const [fen, counts] of PERFT) {
    counts.forEach((expected, i) => {
      const got = G.perft(G.fromFen(fen), i + 1);
      assert(got === expected, `perft ${i + 1} of ${fen}: ${got} != ${expected}`);
    });
  }

  // Mate in one is found by every level from Easy up (no mistakes at Hard/Expert)
  for (let lv = 1; lv < 5; lv++) {
    const p = G.fromFen('k7/8/1K6/8/8/8/8/7R w - - 0 1');
    const settings = { ...G.LEVELS[lv].settings, mistakeChance: 0 };
    const m = G.chooseMove(p, settings);
    assert(G.mTo(m) === G.sq('h8'), `level ${lv + 1} finds Rh8#`);
  }
  // Hard/Expert see that a defended piece should not be grabbed (quiescence)
  for (let lv = 3; lv < 5; lv++) {
    const p = G.fromFen('4k3/8/3p4/4p3/8/8/8/4KQ2 w - - 0 1');
    const m = G.chooseMove(p, G.LEVELS[lv].settings);
    assert(G.mTo(m) !== G.sq('e5'), `level ${lv + 1} does not play Qxe5?? (defended)`);
  }

  // Draw rules
  assert(G.legalMoves(G.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).length === 0 && !G.inCheck(G.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), 'stalemate');
  assert(G.insufficientMaterial(G.fromFen('8/8/4k3/8/8/2B5/4K3/8 w - - 0 1').b), 'K+B vs K is a draw');
  assert(!G.insufficientMaterial(G.fromFen('8/8/4k3/8/8/2P5/4K3/8 w - - 0 1').b), 'a pawn can still mate');

  // Thinking time, start position and a sharp middle game
  const fens = [G.START_FEN, 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R b KQkq - 0 1', 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP1B1PPP/R2QKB1R w KQ - 0 8'];
  for (let lv = 0; lv < 5; lv++) {
    let worst = 0;
    for (const fen of fens) {
      const settings = { ...G.LEVELS[lv].settings, mistakeChance: 0 };
      worst = Math.max(worst, timed(() => G.chooseMove(G.fromFen(fen), settings)).ms);
    }
    checkTime(`chess level ${lv + 1}`, worst);
    notes.push(`L${lv + 1} ${worst.toFixed(0)}ms`);
  }

  // Full games through the UI: a random player against Beginner and Expert
  const results = {};
  for (const lv of [0, 0, 1, 4]) {
    t.shell.startLevel(lv);
    let plies = 0;
    let undone = false;
    while (!G.state().over && plies < 400) {
      const s = G.state();
      if (!s.busy && s.pos.side === 1) {
        if (!undone && plies === 10) {
          const before = s.pos.hist.length;
          t.shell.undo();
          assert(G.state().pos.hist.length === before - 2, 'chess undo removes two plies');
          undone = true;
        }
        const legal = G.state().legal;
        const m = legal[Math.floor(Math.random() * legal.length)];
        if (G.mPromo(m)) {
          G.playerMove(m);
        } else {
          G.tapSquare(G.mFrom(m));
          G.tapSquare(G.mTo(m));
        }
        plies++;
      }
      t.flushTimers();
    }
    const over = G.state().over;
    const key = over ? over.result + ' (' + over.reason + ')' : 'unfinished';
    results[key] = (results[key] || 0) + 1;
  }
  notes.push('games: ' + Object.entries(results).map(([k, v]) => `${v}x ${k}`).join(', '));
  return notes.join(', ');
}

// ---------------------------------------------------------------------
// Pixel Shogi Mini
// ---------------------------------------------------------------------
function testShogi() {
  const t = boot('pixel-shogi-mini');
  const G = t.game;
  const notes = [];

  // Perft from the standard minishogi start position
  [14, 181, 2512, 35401].forEach((expected, i) => {
    const got = G.perft(G.newPosition(), i + 1);
    assert(got === expected, `shogi perft ${i + 1}: ${got} != ${expected}`);
  });

  // Pawn-drop checkmate (uchifuzume) is illegal; a gold drop mate is fine
  const matePos = () => G.fromRows(['k....', '.....', 'G....', '.....', '.R..K'], 1, { P: 1, G: 1 });
  const drops = G.legalMoves(matePos()).filter((m) => G.mDrop(m) && G.mTo(m) === 5);
  assert(drops.length === 1 && G.mDrop(drops[0]) === 3, 'pawn-drop mate is illegal, gold drop is legal');
  const notMate = G.fromRows(['k....', '.....', 'G....', '.....', '....K'], 1, { P: 1 });
  assert(G.legalMoves(notMate).some((m) => G.mDrop(m) === 1 && G.mTo(m) === 5), 'pawn-drop check that is not mate is legal');
  // Nifu and no pawn drop on the last rank
  const nifu = G.fromRows(['k....', '.....', '.....', 'P....', '....K'], 1, { P: 1 });
  const pawnDrops = G.legalMoves(nifu).filter((m) => G.mDrop(m) === 1);
  assert(pawnDrops.every((m) => G.mTo(m) % 5 !== 0), 'no second pawn in a file');
  assert(pawnDrops.every((m) => G.mTo(m) >= 5), 'no pawn drop on the last rank');
  // Forced pawn promotion; silver may choose
  const promo = G.fromRows(['k....', '...P.', '..S..', '.....', '....K'], 1, {});
  const pawnMoves = G.legalMoves(promo).filter((m) => !G.mDrop(m) && G.mFrom(m) === 8);
  assert(pawnMoves.length === 1 && G.mPromo(pawnMoves[0]), 'pawn must promote on the last rank');
  const silver = G.legalMoves(promo).filter((m) => !G.mDrop(m) && G.mFrom(m) === 12 && G.mTo(m) === 7);
  assert(silver.length === 1, 'silver into row 1 is not a promotion');
  const silverIn = G.fromRows(['k....', '..S..', '.....', '.....', '....K'], 1, {});
  assert(G.legalMoves(silverIn).filter((m) => G.mFrom(m) === 7 && G.mTo(m) === 2).length === 2, 'silver may promote or not on the last rank');

  // Mate in one is found by Easy and up
  for (let lv = 1; lv < 5; lv++) {
    const p = matePos();
    const m = G.chooseMove(p, { ...G.LEVELS[lv].settings, mistakeChance: 0 });
    G.makeMove(p, m);
    assert(G.legalMoves(p).length === 0, `level ${lv + 1} finds the mate`);
  }

  // Thinking time
  const positions = [
    () => G.newPosition(),
    () => G.fromRows(['r.k.b', '..gs.', '.p.P.', '.SG..', 'B.K.R'], -1, { p: 0, P: 0 }),
    () => G.fromRows(['..k..', '.g.s.', 'P....', '..G..', 'R.K..'], -1, { b: 1, S: 1, r: 1, p: 1 }),
  ];
  for (let lv = 0; lv < 5; lv++) {
    let worst = 0;
    for (const make of positions) {
      worst = Math.max(worst, timed(() => G.chooseMove(make(), { ...G.LEVELS[lv].settings, mistakeChance: 0 })).ms);
    }
    checkTime(`shogi level ${lv + 1}`, worst);
    notes.push(`L${lv + 1} ${worst.toFixed(0)}ms`);
  }

  // Full games through the UI (board taps, hand taps)
  const results = {};
  for (const lv of [0, 0, 1, 2]) {
    t.shell.startLevel(lv);
    let plies = 0;
    let undone = false;
    while (!G.state().over && plies < 200) {
      const s = G.state();
      if (!s.busy && s.pos.side === 1) {
        if (!undone && plies === 6) {
          const before = s.pos.hist.length;
          t.shell.undo();
          assert(G.state().pos.hist.length === before - 2, 'shogi undo removes two plies');
          undone = true;
        }
        const legal = G.state().legal;
        const m = legal[Math.floor(Math.random() * legal.length)];
        const sameTarget = legal.filter((x) => G.mTo(x) === G.mTo(m) && G.mDrop(x) === G.mDrop(m) && (G.mDrop(m) || G.mFrom(x) === G.mFrom(m)));
        if (sameTarget.length > 1) {
          G.playerMove(m); // promotion question
        } else {
          if (G.mDrop(m)) { G.tapHand(G.mDrop(m)); } else { G.tapSquare(G.mFrom(m)); }
          G.tapSquare(G.mTo(m));
          assert(G.state().pos.side === -1 || G.state().over, 'tap move was played');
        }
        plies++;
      }
      t.flushTimers();
    }
    const over = G.state().over;
    const key = over ? over.result + ' (' + over.reason + ')' : 'unfinished';
    results[key] = (results[key] || 0) + 1;
  }
  notes.push('games: ' + Object.entries(results).map(([k, v]) => `${v}x ${k}`).join(', '));
  return notes.join(', ');
}

// ---------------------------------------------------------------------
// Pixel Gomoku
// ---------------------------------------------------------------------
function testGomoku() {
  const t = boot('pixel-gomoku');
  const G = t.game;
  const { BLACK, WHITE, N, SHAPES } = G;
  const notes = [];
  const boardOf = (stones) => {
    const b = new Int8Array(N * N);
    stones.forEach(([c, r, p]) => { b[r * N + c] = p; });
    return b;
  };
  const at = (c, r) => r * N + c;

  // Pattern recognition
  let b = boardOf([[5, 7, BLACK], [6, 7, BLACK], [7, 7, BLACK]]);
  assert(G.shapesAt(b, at(8, 7), BLACK)[0] === SHAPES.OPEN_FOUR, 'open four');
  assert(G.shapesAt(b, at(4, 7), BLACK)[0] === SHAPES.OPEN_FOUR, 'open four (left)');
  b = boardOf([[5, 7, BLACK], [6, 7, BLACK]]);
  assert(G.shapesAt(b, at(7, 7), BLACK)[0] === SHAPES.OPEN_THREE, 'open three');
  b = boardOf([[4, 7, WHITE], [5, 7, BLACK], [6, 7, BLACK]]);
  assert(G.shapesAt(b, at(7, 7), BLACK)[0] === SHAPES.THREE, 'closed three');
  b = boardOf([[4, 7, WHITE], [5, 7, BLACK], [6, 7, BLACK], [7, 7, BLACK]]);
  assert(G.shapesAt(b, at(8, 7), BLACK)[0] === SHAPES.FOUR, 'closed four');
  b = boardOf([[5, 7, BLACK], [6, 7, BLACK], [8, 7, BLACK], [9, 7, BLACK]]);
  assert(G.shapesAt(b, at(7, 7), BLACK)[0] === SHAPES.FIVE, 'five with a gap filled');
  b = boardOf([[2, 7, BLACK], [3, 7, BLACK], [4, 7, BLACK], [6, 7, BLACK], [7, 7, BLACK]]);
  assert(G.winningLine((b[at(5, 7)] = BLACK, b), at(5, 7), BLACK).length === 6, 'six in a row also wins (free-style)');

  // Every level except Beginner completes its own four and blocks the opponent's four
  for (let lv = 1; lv < 5; lv++) {
    for (let i = 0; i < 15; i++) {
      // computer = white with a closed four; player black also has a four
      let board = boardOf([[3, 3, WHITE], [4, 3, WHITE], [5, 3, WHITE], [6, 3, WHITE], [2, 3, BLACK], [7, 9, BLACK], [8, 9, BLACK], [9, 9, BLACK], [10, 9, BLACK], [6, 9, WHITE]]);
      assert(G.chooseMove(board, WHITE, G.LEVELS[lv].settings) === at(7, 3), `level ${lv + 1} completes its four`);
      board = boardOf([[7, 9, BLACK], [8, 9, BLACK], [9, 9, BLACK], [10, 9, BLACK], [6, 9, WHITE], [3, 3, WHITE], [4, 4, WHITE]]);
      assert(G.chooseMove(board, WHITE, G.LEVELS[lv].settings) === at(11, 9), `level ${lv + 1} blocks the four`);
    }
  }
  // Normal and up block an open three
  for (let lv = 2; lv < 5; lv++) {
    const board = boardOf([[6, 7, BLACK], [7, 7, BLACK], [8, 7, BLACK], [7, 8, WHITE], [8, 8, WHITE]]);
    const m = G.chooseMove(board, WHITE, G.LEVELS[lv].settings);
    assert([at(5, 7), at(9, 7), at(4, 7), at(10, 7)].includes(m), `level ${lv + 1} blocks the open three (got ${m % N},${(m / N) | 0})`);
  }

  // Thinking time on a busy board
  const busyBoard = boardOf([[7, 7, 1], [8, 8, 2], [6, 8, 1], [8, 6, 2], [7, 9, 1], [9, 7, 2], [5, 9, 1], [6, 6, 2], [8, 10, 1], [10, 6, 2], [4, 10, 1], [9, 9, 2], [6, 10, 1], [5, 5, 2], [9, 11, 1], [10, 8, 2]]);
  for (let lv = 0; lv < 5; lv++) {
    let worst = 0;
    for (const board of [boardOf([[7, 7, BLACK]]), busyBoard]) {
      worst = Math.max(worst, timed(() => G.chooseMove(board, WHITE, G.LEVELS[lv].settings)).ms);
    }
    checkTime(`gomoku level ${lv + 1}`, worst);
    notes.push(`L${lv + 1} ${worst.toFixed(0)}ms`);
  }

  // Full games through the UI: random-ish player, both colours, undo, touch double-tap
  const results = { win: 0, loss: 0, draw: 0 };
  for (const lv of [0, 2, 3, 4]) {
    for (const color of [BLACK, WHITE]) {
      t.shell.startLevel(lv, { color });
      t.flushTimers();
      let moves = 0;
      let undone = false;
      while (!G.state().over && moves < 120) {
        const s = G.state();
        assert(s.turn === s.human && !s.busy, 'player turn');
        if (!undone && moves === 4) {
          const before = s.stones;
          t.shell.undo();
          assert(G.state().stones === before - 2, 'gomoku undo removes two stones');
          undone = true;
        }
        const list = G.candidates(G.state().board);
        const idx = list[Math.floor(Math.random() * list.length)];
        const x = 8 + (idx % N) * 12, y = 8 + Math.floor(idx / N) * 12;
        if (moves % 2) {
          G.pointer('up', x, y, 'touch');
          assert(G.state().board[idx] === 0, 'first tap only shows the cursor');
          G.pointer('up', x, y, 'touch');
        } else {
          G.pointer('up', x, y, 'mouse');
        }
        assert(G.state().board[idx] === s.human, 'stone placed');
        moves++;
        t.flushTimers();
      }
      const s = G.state();
      results[s.over || 'draw']++;
      if (s.over === 'win' || s.over === 'loss') { assert(s.winLine.length >= 5, 'winning line highlighted'); }
    }
  }
  notes.push(`random player: won ${results.win}, lost ${results.loss}`);
  assert(results.loss >= 6, 'AI beats a random player');
  return notes.join(', ');
}

const TESTS = {
  'pixel-drop-four': testFour,
  'pixel-chess': testChess,
  'pixel-shogi-mini': testShogi,
  'pixel-gomoku': testGomoku,
};

let failed = 0;
for (const entry of manifest.filter((g) => g.kind === 'board' && (!only || g.slug === only))) {
  const test = TESTS[entry.slug];
  try {
    if (!test) { throw new Error('no test for this game'); }
    booted.length = 0;
    const note = test();
    // The games run in Japanese (the default): every text shown must have a translation
    const missing = [...new Set(booted.flatMap((w) => w.BoardShell.missing()))];
    if (missing.length) { throw new Error('no Japanese for: ' + JSON.stringify(missing)); }
    console.log(`ok   ${entry.slug.padEnd(18)} ${note}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${entry.slug}: ${e.stack || e}`);
  }
}
console.log(failed ? `\n${failed} game(s) failed` : '\nAll board games passed');
process.exit(failed ? 1 : 0);
