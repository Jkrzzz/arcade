/* @title X-O Duel
 * @title_ja まるばつ対決
 * @description Three in a row against the computer. Win a round to reach the next level, where the computer makes fewer mistakes.
 * @description_ja コンピューターと三目ならべ。ラウンドに勝つと次のレベルへ。コンピューターのミスがどんどん少なくなるよ。
 * @categories Strategy, Brain Teaser, Casual
 */
(function () {
  const { C, sfx, irnd } = Arcade;
  const CELL = 48, OX = 56, OY = 44;
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

  let board, cursor, turn, playerStarts, cpuDelay, result, resultTimer, winLine;

  function winner(b) {
    for (const line of LINES) {
      const [a, c, e] = line;
      if (b[a] && b[a] === b[c] && b[a] === b[e]) { return { who: b[a], line }; }
    }
    return b.every(Boolean) ? { who: 0, line: null } : null;
  }

  function minimax(b, player) {
    const w = winner(b);
    if (w) { return { score: w.who === 2 ? 10 : w.who === 1 ? -10 : 0 }; }
    let best = { score: player === 2 ? -Infinity : Infinity, move: -1 };
    for (let i = 0; i < 9; i++) {
      if (b[i]) { continue; }
      b[i] = player;
      const s = minimax(b, player === 2 ? 1 : 2).score;
      b[i] = 0;
      if ((player === 2 && s > best.score) || (player === 1 && s < best.score)) { best = { score: s, move: i }; }
    }
    return best;
  }

  function cpuMove(g) {
    const empty = board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    const mistake = Math.max(0.05, 0.55 - (g.level - 1) * 0.1);
    const move = Math.random() < mistake ? empty[irnd(empty.length)] : minimax(board, 2).move;
    board[move] = 2;
    sfx('select');
  }

  function newRound() {
    board = Array(9).fill(0);
    cursor = 4;
    playerStarts = !playerStarts;
    turn = playerStarts ? 1 : 2;
    cpuDelay = 30;
    result = null;
    winLine = null;
  }

  function finish(g, w) {
    result = w.who === 1 ? 'win' : w.who === 2 ? 'lose' : 'draw';
    winLine = w.line;
    resultTimer = 80;
    sfx(result === 'win' ? 'coin' : result === 'lose' ? 'hit' : 'bump');
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'COMPUTER WINS': 'コンピューターの勝ち',
      'YOUR TURN': 'あなたの番',
      'THINKING...': '考え中…',
      'YOUR TURN (X)': 'あなたの番 (X)',
      'MOVE AND PRESS A TO MARK': '動かして Aでマーク',
      'GET THREE IN A ROW': '3つならべよう',
      'DRAW': 'ひきわけ',
    },
    title: 'X-O Duel',
    pad: { dpad: 'all', a: 'MARK' },
    help: ['MOVE AND PRESS A TO MARK', 'GET THREE IN A ROW'],
    titleColor: C.navy,
    startBanner: false,

    init(g) { g.lives = 3; playerStarts = false; },

    startLevel() { newRound(); },

    update(g, k) {
      if (result) {
        if (--resultTimer > 0) { return; }
        if (result === 'win') { g.score += 300 * g.level; Arcade.levelUp('SMARTER COMPUTER'); return; }
        if (result === 'draw') { g.score += 50; newRound(); return; }
        g.lives--;
        if (g.lives <= 0) { Arcade.over(); return; }
        newRound();
        return;
      }
      if (turn === 1) {
        const r = k.repeat;
        if (r.left && cursor % 3 > 0) { cursor--; }
        if (r.right && cursor % 3 < 2) { cursor++; }
        if (r.up && cursor > 2) { cursor -= 3; }
        if (r.down && cursor < 6) { cursor += 3; }
        if (k.press.a) {
          if (board[cursor]) { sfx('bump'); return; }
          board[cursor] = 1;
          sfx('select');
          turn = 2;
          cpuDelay = 30;
        }
      } else if (--cpuDelay <= 0) {
        cpuMove(g);
        turn = 1;
      }
      const w = winner(board);
      if (w) { finish(g, w); }
    },

    draw(g, d) {
      d.clear(C.navy);
      for (let i = 1; i < 3; i++) {
        d.rect(OX + i * CELL - 2, OY, 4, CELL * 3, C.lgray);
        d.rect(OX, OY + i * CELL - 2, CELL * 3, 4, C.lgray);
      }
      board.forEach((v, i) => {
        const cx = OX + (i % 3) * CELL + CELL / 2, cy = OY + Math.floor(i / 3) * CELL + CELL / 2;
        const glow = winLine && winLine.includes(i) && (g.frame >> 3) % 2;
        if (v === 1) {
          for (let t = -1; t <= 1; t++) {
            d.line(cx - 14 + t, cy - 14, cx + 14 + t, cy + 14, glow ? C.white : C.lblue);
            d.line(cx + 14 + t, cy - 14, cx - 14 + t, cy + 14, glow ? C.white : C.lblue);
          }
        }
        if (v === 2) { for (let t = 0; t < 3; t++) { d.ring(cx, cy, 14 - t, glow ? C.white : C.pink); } }
      });
      if (turn === 1 && !result && (g.frame >> 3) % 3) {
        d.box(OX + (cursor % 3) * CELL + 3, OY + Math.floor(cursor / 3) * CELL + 3, CELL - 6, CELL - 6, C.yellow);
      }
      const msg = result === 'win' ? 'YOU WIN!' : result === 'lose' ? 'COMPUTER WINS' : result === 'draw' ? 'DRAW' : turn === 1 ? 'YOUR TURN (X)' : 'THINKING...';
      d.textS(Arcade.tr(msg), 128, 206, result === 'win' ? C.lgreen : result === 'lose' ? C.red : C.white, 2, 'center');
      d.hud(g);
    },
  });
})();
