/* @title Jewel Fall
 * @title_ja ジュエルフォール
 * @description Falling-pair puzzle. Turn and drop pairs of jewels; connect four or more of the same colour to clear them and set off chains.
 * @description_ja 落ちものパズル。2つセットの宝石を回して落とそう。同じ色を4つ以上つなげると消えて、連鎖もおこるよ。
 * @categories Puzzle, Brain Teaser, Casual
 */
(function () {
  const { W, C, sfx, irnd } = Arcade;
  const COLS = 6, ROWS = 12, CELL = 16, OX = 64, OY = 28;
  const COLORS = [C.red, C.lgreen, C.lblue, C.yellow, C.purple];
  const OFFSETS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  let board, piece, next, fallTimer, cleared, resolving, resolveTimer, chain, popping, total;

  function colorCount(g) { return g.level >= 4 ? 5 : 4; }

  function newPair(g) {
    return [irnd(colorCount(g)), irnd(colorCount(g))];
  }

  function cells(p) {
    const [ox, oy] = OFFSETS[p.rot];
    return [{ x: p.x, y: p.y, c: p.colors[0] }, { x: p.x + ox, y: p.y + oy, c: p.colors[1] }];
  }

  function fits(p) {
    return cells(p).every(({ x, y }) => x >= 0 && x < COLS && y < ROWS && (y < 0 || board[y][x] < 0));
  }

  function spawn(g) {
    piece = { x: 2, y: 0, rot: 0, colors: next };
    next = newPair(g);
    if (!fits(piece)) { Arcade.over(); }
  }

  function applyGravity() {
    let moved = false;
    for (let x = 0; x < COLS; x++) {
      for (let y = ROWS - 2; y >= 0; y--) {
        if (board[y][x] >= 0 && board[y + 1][x] < 0) {
          let ny = y;
          while (ny + 1 < ROWS && board[ny + 1][x] < 0) { ny++; }
          board[ny][x] = board[y][x];
          board[y][x] = -1;
          moved = true;
        }
      }
    }
    return moved;
  }

  function findGroups() {
    const seen = new Set();
    const groups = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (board[y][x] < 0 || seen.has(y * COLS + x)) { continue; }
        const color = board[y][x];
        const group = [];
        const stack = [[x, y]];
        seen.add(y * COLS + x);
        while (stack.length) {
          const [cx, cy] = stack.pop();
          group.push([cx, cy]);
          for (const [dx, dy] of OFFSETS) {
            const nx = cx + dx, ny = cy + dy;
            if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && !seen.has(ny * COLS + nx) && board[ny][nx] === color) {
              seen.add(ny * COLS + nx);
              stack.push([nx, ny]);
            }
          }
        }
        if (group.length >= 4) { groups.push(group); }
      }
    }
    return groups;
  }

  function lock(g) {
    for (const { x, y, c } of cells(piece)) {
      if (y < 0) { Arcade.over(); return; }
      board[y][x] = c;
    }
    piece = null;
    sfx('drop');
    applyGravity();
    chain = 0;
    resolving = true;
    resolveTimer = 10;
  }

  function resolveStep(g) {
    const groups = findGroups();
    if (!groups.length) {
      resolving = false;
      if (cleared >= 30 * g.level) {
        g.score += 500 * g.level;
        Arcade.levelUp(g.level + 1 >= 4 ? 'FIVE COLOURS NOW' : 'FASTER DROPS'); // startLevel spawns the next pair
        return;
      }
      spawn(g);
      return;
    }
    chain++;
    let count = 0;
    popping = [];
    for (const group of groups) {
      for (const [x, y] of group) { popping.push({ x, y, c: board[y][x] }); board[y][x] = -1; count++; }
    }
    cleared += count;
    total += count;
    g.score += count * 10 * chain * g.level;
    sfx(chain > 1 ? 'power' : 'coin');
    applyGravity();
    resolveTimer = 24;
  }

  function drawJewel(d, x, y, colorIndex) {
    d.rect(x + 1, y + 1, CELL - 2, CELL - 2, COLORS[colorIndex]);
    d.rect(x + 3, y + 3, 4, 3, C.white);
    d.box(x + 1, y + 1, CELL - 2, CELL - 2, C.black);
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'LEFT/RIGHT MOVE  DOWN DROP': '左右: いどう  下: 落とす',
      'A/B: TURN THE PAIR': 'A/B: 回す',
      'MATCH 4 OF A COLOUR': '同じ色を4つつなげよう',
      'FIVE COLOURS NOW': '5色になったぞ',
      'FASTER DROPS': '落ちるのが速くなるぞ',
    },
    title: 'Jewel Fall',
    pad: { dpad: 'all', a: 'TURN', b: 'TURN' },
    help: ['LEFT/RIGHT MOVE  DOWN DROP', 'A/B: TURN THE PAIR', 'MATCH 4 OF A COLOUR'],
    titleColor: C.dblue,

    init(g) {
      g.lives = null;
      board = Array.from({ length: ROWS }, () => Array(COLS).fill(-1));
      next = newPair(g);
      piece = null; resolving = false;
      cleared = 0; total = 0; popping = []; fallTimer = 0; chain = 0;
    },

    startLevel(g) {
      cleared = 0;
      if (!piece && !resolving) { spawn(g); }
    },

    update(g, k) {
      if (resolving) {
        if (--resolveTimer <= 0) { resolveStep(g); }
        return;
      }
      if (!piece) { return; }
      const r = k.repeat;
      const tryMove = (dx, dy, rot) => {
        const moved = { ...piece, x: piece.x + dx, y: piece.y + dy, rot: (piece.rot + rot + 4) % 4 };
        if (fits(moved)) { piece = moved; return true; }
        return false;
      };
      if (r.left) { tryMove(-1, 0, 0); }
      if (r.right) { tryMove(1, 0, 0); }
      if (k.press.a || k.press.up) { if (tryMove(0, 0, 1) || tryMove(-1, 0, 1) || tryMove(1, 0, 1)) { sfx('move'); } }
      if (k.press.b) { if (tryMove(0, 0, -1) || tryMove(1, 0, -1) || tryMove(-1, 0, -1)) { sfx('move'); } }

      const speed = k.held.down ? 2 : Math.max(5, 40 - g.level * 4);
      if (++fallTimer >= speed) {
        fallTimer = 0;
        if (!tryMove(0, 1, 0)) { lock(g); }
        else if (k.held.down) { g.score += 1; }
      }
    },

    draw(g, d) {
      d.clear(C.navy);
      d.rect(OX - 4, OY - 4, COLS * CELL + 8, ROWS * CELL + 8, C.gray);
      d.rect(OX, OY, COLS * CELL, ROWS * CELL, C.black);
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (board[y][x] >= 0) { drawJewel(d, OX + x * CELL, OY + y * CELL, board[y][x]); }
        }
      }
      if (resolving && resolveTimer > 12) {
        for (const p of popping) { if ((resolveTimer >> 1) % 2) { d.rect(OX + p.x * CELL + 2, OY + p.y * CELL + 2, CELL - 4, CELL - 4, C.white); } }
        if (chain > 1) { d.textS(chain + ' CHAIN!', OX + (COLS * CELL) / 2, OY + 80, C.yellow, 2, 'center'); }
      }
      if (piece) {
        for (const { x, y, c } of cells(piece)) { if (y >= 0) { drawJewel(d, OX + x * CELL, OY + y * CELL, c); } }
      }
      d.text('NEXT', 196, 34, C.white);
      d.rect(192, 42, 24, 40, C.black);
      drawJewel(d, 196, 46, next[1]);
      drawJewel(d, 196, 62, next[0]);
      d.text('CLEARED', 196, 100, C.white);
      d.text(cleared + '/' + 30 * g.level, 196, 108, C.lgreen);
      d.text('TOTAL', 196, 124, C.white);
      d.text(String(total), 196, 132, C.lgreen);
      d.hud(g);
    },
  });
})();
