/* @title Stacker
 * @title_ja スタッカー
 * @description Stop the sliding blocks right on top of the tower. Anything that hangs over falls off. Reach the top to win the level.
 * @description_ja 動くブロックをタワーの上でぴったり止めよう。はみ出した部分は落ちてしまうよ。てっぺんまで積めばレベルクリア。
 * @categories Arcade, Casual
 */
(function () {
  const { C, sfx } = Arcade;
  const COLS = 7, ROWS = 13, CELL = 16, OX = (256 - COLS * CELL) / 2, OY = 24;
  const ROW_COLORS = [C.red, C.orange, C.yellow, C.lgreen, C.green, C.cyan, C.lblue, C.blue, C.purple, C.pink];

  let rows, cur, timer, falling, flashRow;

  function frames(g) { return Math.max(2, 9 - g.level - Math.floor(cur.r / 3)); }
  const screenY = (r) => OY + (ROWS - 1 - r) * CELL;

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'A: STOP THE BLOCKS': 'A: ブロックを止める',
      'STACK UP TO THE TOP': 'てっぺんまで積み上げよう',
      'MISSED!': 'はずれた!',
      'FASTER BLOCKS': 'ブロックが速くなるぞ',
    },
    title: 'Stacker',
    pad: { dpad: false, a: 'STOP' },
    help: ['A: STOP THE BLOCKS', 'STACK UP TO THE TOP'],

    init(g) { g.lives = null; },

    startLevel() {
      rows = [];
      cur = { x: 0, w: 3, dir: 1, r: 0 };
      timer = 0; falling = []; flashRow = -1;
    },

    update(g, k) {
      for (const f of falling) { f.y += f.vy; f.vy += 0.25; }
      falling = falling.filter((f) => f.y < 260);

      if (++timer >= frames(g)) {
        timer = 0;
        cur.x += cur.dir;
        if (cur.x <= 0 || cur.x + cur.w >= COLS) { cur.dir = -cur.dir; }
        cur.x = Math.max(0, Math.min(COLS - cur.w, cur.x));
      }

      if (!k.press.a) { return; }
      let left = cur.x, right = cur.x + cur.w;
      if (cur.r > 0) {
        const below = rows[cur.r - 1];
        left = Math.max(cur.x, below.x);
        right = Math.min(cur.x + cur.w, below.x + below.w);
        for (let c = cur.x; c < cur.x + cur.w; c++) {
          if (c < left || c >= right) { falling.push({ x: OX + c * CELL, y: screenY(cur.r), vy: 0, color: ROW_COLORS[cur.r % 10] }); }
        }
      }
      const w = right - left;
      if (w <= 0) {
        sfx('die');
        Arcade.over('MISSED!');
        return;
      }
      rows.push({ x: left, w });
      flashRow = cur.r;
      g.score += 10 * (cur.r + 1) * g.level + (w === cur.w ? 50 : 0);
      sfx(w === cur.w ? 'coin' : 'drop');
      cur = { x: cur.dir > 0 ? 0 : COLS - w, w, dir: cur.dir, r: cur.r + 1 };
      if (cur.r >= ROWS) {
        g.score += 1000 * g.level;
        Arcade.levelUp('FASTER BLOCKS');
      }
    },

    draw(g, d) {
      d.clear(C.navy);
      d.rect(OX - 4, OY - 4, COLS * CELL + 8, ROWS * CELL + 8, C.dgray);
      d.rect(OX, OY, COLS * CELL, ROWS * CELL, C.black);
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) { d.rect(OX + c * CELL + 7, screenY(r) + 7, 2, 2, '#101828'); }
      }
      d.rect(OX, OY, COLS * CELL, CELL, '#302000');
      d.text('PRIZE', OX + (COLS * CELL) / 2, OY + 6, C.yellow, 1, 'center');
      rows.forEach((row, r) => {
        for (let c = row.x; c < row.x + row.w; c++) {
          const color = r === flashRow && (g.frame >> 2) % 2 ? C.white : ROW_COLORS[r % 10];
          d.rect(OX + c * CELL + 1, screenY(r) + 1, CELL - 2, CELL - 2, color);
          d.rect(OX + c * CELL + 1, screenY(r) + 1, CELL - 2, 2, C.white);
        }
      });
      if (cur.r < ROWS) {
        for (let c = cur.x; c < cur.x + cur.w; c++) {
          d.rect(OX + c * CELL + 1, screenY(cur.r) + 1, CELL - 2, CELL - 2, ROW_COLORS[cur.r % 10]);
          d.rect(OX + c * CELL + 1, screenY(cur.r) + 1, CELL - 2, 2, C.white);
        }
      }
      for (const f of falling) { d.rect(f.x + 1, f.y + 1, CELL - 2, CELL - 2, f.color); }
      d.hud(g);
      d.text('ROW ' + Math.min(cur.r + 1, ROWS) + '/' + ROWS, 8, 120, C.white);
    },
  });
})();
