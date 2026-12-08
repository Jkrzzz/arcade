/* @title Reversi
 * @title_ja リバーシ
 * @description Trap the computer's discs between yours to flip them. Own the most discs when the board is full. The computer gets smarter each level.
 * @description_ja コンピューターの石を自分の石ではさんでひっくり返そう。盤がうまったとき、石が多いほうが勝ち。レベルごとにコンピューターがかしこくなるよ。
 * @categories Strategy, Brain Teaser
 */
(function () {
  const { C, sfx, irnd } = Arcade;
  const N = 8, CELL = 24, OX = 32, OY = 32;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const WEIGHTS = [
    100, -20, 10, 5, 5, 10, -20, 100,
    -20, -40, -2, -2, -2, -2, -40, -20,
    10, -2, 1, 1, 1, 1, -2, 10,
    5, -2, 1, 0, 0, 1, -2, 5,
    5, -2, 1, 0, 0, 1, -2, 5,
    10, -2, 1, 1, 1, 1, -2, 10,
    -20, -40, -2, -2, -2, -2, -40, -20,
    100, -20, 10, 5, 5, 10, -20, 100,
  ];

  let board, cursor, turn, cpuDelay, result, resultTimer, passNote;

  function flips(b, x, y, who) {
    if (b[y * N + x]) { return []; }
    const all = [];
    for (const [dx, dy] of DIRS) {
      const line = [];
      let cx = x + dx, cy = y + dy;
      while (cx >= 0 && cy >= 0 && cx < N && cy < N && b[cy * N + cx] === 3 - who) { line.push(cy * N + cx); cx += dx; cy += dy; }
      if (line.length && cx >= 0 && cy >= 0 && cx < N && cy < N && b[cy * N + cx] === who) { all.push(...line); }
    }
    return all;
  }

  function validMoves(b, who) {
    const list = [];
    for (let i = 0; i < N * N; i++) {
      const f = flips(b, i % N, Math.floor(i / N), who);
      if (f.length) { list.push({ i, f }); }
    }
    return list;
  }

  function play(b, move, who) {
    b[move.i] = who;
    move.f.forEach((i) => { b[i] = who; });
  }

  function evaluate(b) {
    let score = 0;
    for (let i = 0; i < N * N; i++) { if (b[i] === 2) { score += WEIGHTS[i]; } else if (b[i] === 1) { score -= WEIGHTS[i]; } }
    return score + (validMoves(b, 2).length - validMoves(b, 1).length) * 3;
  }

  function search(b, depth, who) {
    const moves = validMoves(b, who);
    if (depth === 0 || !moves.length) { return evaluate(b); }
    let best = who === 2 ? -Infinity : Infinity;
    for (const m of moves) {
      const copy = b.slice();
      play(copy, m, who);
      const v = search(copy, depth - 1, 3 - who);
      best = who === 2 ? Math.max(best, v) : Math.min(best, v);
    }
    return best;
  }

  function cpuPick(g, moves) {
    if (g.level === 1) {
      return moves.reduce((a, m) => (m.f.length + Math.random() * 3 > a.f.length ? m : a), moves[irnd(moves.length)]);
    }
    const depth = g.level >= 5 ? 3 : g.level >= 3 ? 2 : 1;
    let best = moves[0], bestValue = -Infinity;
    for (const m of moves) {
      const copy = board.slice();
      play(copy, m, 2);
      const v = search(copy, depth - 1, 1) + Math.random();
      if (v > bestValue) { bestValue = v; best = m; }
    }
    return best;
  }

  const count = (who) => board.filter((v) => v === who).length;

  function endGame() {
    const you = count(1), cpu = count(2);
    result = you > cpu ? 'win' : you < cpu ? 'lose' : 'draw';
    resultTimer = 120;
    sfx(result === 'win' ? 'win' : result === 'lose' ? 'hit' : 'bump');
  }

  function nextTurn() {
    const other = 3 - turn;
    if (validMoves(board, other).length) { turn = other; passNote = ''; }
    else if (validMoves(board, turn).length) { passNote = (other === 1 ? 'YOU' : 'COMPUTER') + ' MUST PASS'; }
    else { endGame(); }
    cpuDelay = 30;
  }

  function newGame() {
    board = Array(N * N).fill(0);
    board[27] = 2; board[28] = 1; board[35] = 1; board[36] = 2;
    cursor = 19; turn = 1; result = null; passNote = ''; cpuDelay = 30;
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'COMPUTER WINS': 'コンピューターの勝ち',
      'YOUR TURN': 'あなたの番',
      'THINKING...': '考え中…',
      'YOU MUST PASS': 'あなたはパス',
      'COMPUTER MUST PASS': 'コンピューターはパス',
      'YOU ARE BLACK, A: PLACE': 'あなたは黒 A: 石をおく',
      'DOTS SHOW LEGAL MOVES': '点はおける場所',
      'DRAW': 'ひきわけ',
    },
    title: 'Reversi',
    pad: { dpad: 'all', a: 'PLACE' },
    help: ['YOU ARE BLACK, A: PLACE', 'DOTS SHOW LEGAL MOVES'],
    titleColor: C.dgreen,
    startBanner: false,

    init(g) { g.lives = 3; },

    startLevel() { newGame(); },

    update(g, k) {
      if (result) {
        if (--resultTimer > 0) { return; }
        if (result === 'win') { g.score += (count(1) - count(2)) * 20 * g.level + 300; Arcade.levelUp('SMARTER COMPUTER'); return; }
        if (result === 'lose') {
          g.lives--;
          if (g.lives <= 0) { Arcade.over(); return; }
        }
        newGame();
        return;
      }
      if (turn === 1) {
        const r = k.repeat;
        if (r.left && cursor % N > 0) { cursor--; }
        if (r.right && cursor % N < N - 1) { cursor++; }
        if (r.up && cursor >= N) { cursor -= N; }
        if (r.down && cursor < N * (N - 1)) { cursor += N; }
        if (k.press.a) {
          const f = flips(board, cursor % N, Math.floor(cursor / N), 1);
          if (!f.length) { sfx('bump'); return; }
          play(board, { i: cursor, f }, 1);
          g.score += f.length * 10;
          sfx('select');
          nextTurn();
        }
      } else if (--cpuDelay <= 0) {
        const moves = validMoves(board, 2);
        if (moves.length) { play(board, cpuPick(g, moves), 2); sfx('drop'); }
        nextTurn();
      }
    },

    draw(g, d) {
      d.clear(C.black);
      d.rect(OX - 4, OY - 4, N * CELL + 8, N * CELL + 8, C.dbrown);
      d.rect(OX, OY, N * CELL, N * CELL, C.green);
      for (let i = 0; i <= N; i++) {
        d.rect(OX + i * CELL, OY, 1, N * CELL, C.dgreen);
        d.rect(OX, OY + i * CELL, N * CELL, 1, C.dgreen);
      }
      const hints = turn === 1 && !result ? new Set(validMoves(board, 1).map((m) => m.i)) : new Set();
      for (let i = 0; i < N * N; i++) {
        const cx = OX + (i % N) * CELL + CELL / 2, cy = OY + Math.floor(i / N) * CELL + CELL / 2;
        if (board[i]) {
          d.circle(cx, cy + 1, 9, C.dgray);
          d.circle(cx, cy, 9, board[i] === 1 ? C.black : C.white);
        } else if (hints.has(i)) {
          d.rect(cx - 1, cy - 1, 3, 3, C.dgreen);
        }
      }
      if (turn === 1 && !result && (g.frame >> 3) % 3) {
        d.box(OX + (cursor % N) * CELL + 1, OY + Math.floor(cursor / N) * CELL + 1, CELL - 1, CELL - 1, C.yellow);
      }
      d.text('YOU ' + count(1), 4, 14, C.white);
      d.text('CPU ' + count(2), 252, 14, C.white, 1, 'right');
      const msg = result === 'win' ? 'YOU WIN!' : result === 'lose' ? 'COMPUTER WINS' : result === 'draw' ? 'DRAW' : passNote || (turn === 1 ? 'YOUR TURN' : 'THINKING...');
      d.textS(Arcade.tr(msg), 128, 232, result === 'win' ? C.lgreen : result === 'lose' ? C.red : C.white, 1, 'center');
      d.hud(g);
    },
  });
})();
