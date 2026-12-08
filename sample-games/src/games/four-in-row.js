/* @title Four in Row
 * @title_ja よんもくならべ
 * @description Drop discs into the grid and connect four before the computer does. The computer thinks further ahead every level.
 * @description_ja ディスクを落として、コンピューターより先に4つならべよう。レベルごとにコンピューターが先まで読むようになるよ。
 * @categories Strategy, Brain Teaser
 */
(function () {
  const { C, sfx, irnd } = Arcade;
  const COLS = 7, ROWS = 6, CELL = 24, OX = (256 - COLS * CELL) / 2, OY = 60;

  let board, cursor, turn, dropping, result, resultTimer, playerStarts, cpuDelay, winCells;

  const at = (b, c, r) => b[r * COLS + c];

  function lowestRow(b, c) {
    for (let r = ROWS - 1; r >= 0; r--) { if (!at(b, c, r)) { return r; } }
    return -1;
  }

  function winnerCells(b, who) {
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        for (const [dc, dr] of dirs) {
          const cells = [];
          for (let i = 0; i < 4; i++) {
            const cc = c + dc * i, rr = r + dr * i;
            if (cc < 0 || rr < 0 || cc >= COLS || rr >= ROWS || at(b, cc, rr) !== who) { break; }
            cells.push(rr * COLS + cc);
          }
          if (cells.length === 4) { return cells; }
        }
      }
    }
    return null;
  }

  // Score a board for the computer (2) against the player (1)
  function evaluate(b) {
    let score = 0;
    for (let r = 0; r < ROWS; r++) { if (at(b, 3, r) === 2) { score += 3; } else if (at(b, 3, r) === 1) { score -= 3; } }
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        for (const [dc, dr] of dirs) {
          const endC = c + dc * 3, endR = r + dr * 3;
          if (endC < 0 || endC >= COLS || endR < 0 || endR >= ROWS) { continue; }
          let mine = 0, theirs = 0;
          for (let i = 0; i < 4; i++) {
            const v = at(b, c + dc * i, r + dr * i);
            if (v === 2) { mine++; } else if (v === 1) { theirs++; }
          }
          if (mine && !theirs) { score += [0, 1, 5, 40][mine] || 0; }
          if (theirs && !mine) { score -= [0, 1, 6, 60][theirs] || 0; }
        }
      }
    }
    return score;
  }

  function search(b, depth, alpha, beta, maximizing) {
    if (winnerCells(b, 2)) { return 100000 + depth; }
    if (winnerCells(b, 1)) { return -100000 - depth; }
    const moves = [3, 2, 4, 1, 5, 0, 6].filter((c) => lowestRow(b, c) >= 0);
    if (!moves.length) { return 0; }
    if (depth === 0) { return evaluate(b); }
    let best = maximizing ? -Infinity : Infinity;
    for (const c of moves) {
      const r = lowestRow(b, c);
      b[r * COLS + c] = maximizing ? 2 : 1;
      const v = search(b, depth - 1, alpha, beta, !maximizing);
      b[r * COLS + c] = 0;
      if (maximizing) { best = Math.max(best, v); alpha = Math.max(alpha, v); } else { best = Math.min(best, v); beta = Math.min(beta, v); }
      if (beta <= alpha) { break; }
    }
    return best;
  }

  function cpuColumn(g) {
    const moves = [3, 2, 4, 1, 5, 0, 6].filter((c) => lowestRow(board, c) >= 0);
    if (g.level === 1 && Math.random() < 0.3) { return moves[irnd(moves.length)]; }
    const depth = Math.min(1 + g.level, 6);
    let bestColumn = moves[0], bestValue = -Infinity;
    for (const c of moves) {
      const r = lowestRow(board, c);
      board[r * COLS + c] = 2;
      const v = search(board, depth - 1, -Infinity, Infinity, false) + Math.random();
      board[r * COLS + c] = 0;
      if (v > bestValue) { bestValue = v; bestColumn = c; }
    }
    return bestColumn;
  }

  function drop(c, who) {
    const r = lowestRow(board, c);
    if (r < 0) { return false; }
    dropping = { c, r, y: -1, who };
    return true;
  }

  function newGame() {
    board = Array(COLS * ROWS).fill(0);
    cursor = 3;
    playerStarts = !playerStarts;
    turn = playerStarts ? 1 : 2;
    dropping = null; result = null; winCells = null; cpuDelay = 30;
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'COMPUTER WINS': 'コンピューターの勝ち',
      'YOUR TURN': 'あなたの番',
      'THINKING...': '考え中…',
      'LEFT/RIGHT CHOOSE A COLUMN': '左右で列をえらぶ',
      'A: DROP YOUR DISC': 'A: ディスクを落とす',
      'COMPUTER THINKS DEEPER': 'コンピューターがもっと考える',
      'DRAW': 'ひきわけ',
    },
    title: 'Four in Row',
    pad: { dpad: 'h', a: 'DROP' },
    help: ['LEFT/RIGHT CHOOSE A COLUMN', 'A: DROP YOUR DISC'],
    titleColor: C.dblue,
    startBanner: false,

    init(g) { g.lives = 3; playerStarts = false; },

    startLevel() { newGame(); },

    update(g, k) {
      if (result) {
        if (--resultTimer > 0) { return; }
        if (result === 'win') { g.score += 500 * g.level; Arcade.levelUp('COMPUTER THINKS DEEPER'); return; }
        if (result === 'lose') {
          g.lives--;
          if (g.lives <= 0) { Arcade.over(); return; }
        }
        newGame();
        return;
      }
      if (dropping) {
        dropping.y += 0.5;
        if (dropping.y >= dropping.r) {
          board[dropping.r * COLS + dropping.c] = dropping.who;
          sfx('drop');
          const won = winnerCells(board, dropping.who);
          dropping = null;
          if (won) {
            winCells = won;
            result = board[won[0]] === 1 ? 'win' : 'lose';
            resultTimer = 100;
            sfx(result === 'win' ? 'win' : 'hit');
          } else if (board.every(Boolean)) {
            result = 'draw'; resultTimer = 80;
          } else {
            turn = turn === 1 ? 2 : 1;
            cpuDelay = 20;
          }
        }
        return;
      }
      if (turn === 1) {
        if (k.repeat.left) { cursor = Math.max(0, cursor - 1); sfx('move'); }
        if (k.repeat.right) { cursor = Math.min(COLS - 1, cursor + 1); sfx('move'); }
        if ((k.press.a || k.press.down) && !drop(cursor, 1)) { sfx('bump'); }
      } else if (--cpuDelay <= 0) {
        drop(cpuColumn(g), 2);
      }
    },

    draw(g, d) {
      d.clear(C.navy);
      const disc = (c, y, who, glow) => d.circle(OX + c * CELL + CELL / 2, OY + y * CELL + CELL / 2, 9, glow ? C.white : who === 1 ? C.red : C.yellow);
      if (dropping) { disc(dropping.c, dropping.y, dropping.who, false); }
      d.rect(OX - 4, OY - 4, COLS * CELL + 8, ROWS * CELL + 8, C.blue);
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const v = at(board, c, r);
          const glow = winCells && winCells.includes(r * COLS + c) && (g.frame >> 3) % 2;
          if (v) { disc(c, r, v, glow); } else { d.circle(OX + c * CELL + CELL / 2, OY + r * CELL + CELL / 2, 9, C.navy); }
        }
      }
      if (turn === 1 && !dropping && !result) { d.circle(OX + cursor * CELL + CELL / 2, OY - 16, 8, C.red); }
      const msg = result === 'win' ? 'YOU WIN!' : result === 'lose' ? 'COMPUTER WINS' : result === 'draw' ? 'DRAW' : turn === 1 ? 'YOUR TURN' : 'THINKING...';
      d.textS(Arcade.tr(msg), 128, 222, result === 'win' ? C.lgreen : result === 'lose' ? C.red : C.white, 1, 'center');
      d.hud(g);
    },
  });
})();
