/* @title Card Flip
 * @title_ja カードめくり
 * @description Memory game. Flip two cards at a time and find all matching pairs before the clock runs out. More cards every level.
 * @description_ja 神経衰弱ゲーム。カードを2枚ずつめくって、時間内に同じ絵のペアをぜんぶ見つけよう。レベルごとにカードが増えるよ。
 * @categories Puzzle, Brain Teaser, Casual
 */
(function () {
  const { C, sfx, shuffle } = Arcade;
  const GRIDS = [[4, 3], [4, 4], [5, 4], [6, 4], [6, 5]];
  const CW = 28, CH = 32, GAP = 4;
  const SHAPE_COLORS = [C.red, C.blue, C.green];

  let cols, rows, deck, up, matched, cursor, waitTimer, timeLeft, timeMax, ox, oy;

  function drawSymbol(d, id, cx, cy) {
    const color = SHAPE_COLORS[Math.floor(id / 5) % 3];
    switch (id % 5) {
      case 0: d.circle(cx, cy, 7, color); break;
      case 1: d.rect(cx - 6, cy - 6, 12, 12, color); break;
      case 2: d.fill([[cx, cy - 8], [cx + 8, cy + 6], [cx - 8, cy + 6]], color); break;
      case 3: d.fill([[cx, cy - 8], [cx + 7, cy], [cx, cy + 8], [cx - 7, cy]], color); break;
      default: d.rect(cx - 2, cy - 8, 4, 16, color); d.rect(cx - 8, cy - 2, 16, 4, color);
    }
  }

  function deal(g) {
    [cols, rows] = GRIDS[Math.min(g.level, GRIDS.length) - 1];
    const pairs = (cols * rows) / 2;
    deck = shuffle(Array.from({ length: pairs * 2 }, (_, i) => i % pairs));
    up = []; matched = new Set(); waitTimer = 0;
    cursor = { x: 0, y: 0 };
    timeMax = Math.max(25, 40 + pairs * 6 - Math.max(0, g.level - GRIDS.length) * 6) * 60;
    timeLeft = timeMax;
    ox = Math.floor((256 - (cols * (CW + GAP) - GAP)) / 2);
    oy = 30 + Math.floor((196 - (rows * (CH + GAP) - GAP)) / 2);
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'A: FLIP A CARD': 'A: カードをめくる',
      'FIND ALL THE PAIRS IN TIME': '時間内にペアをぜんぶ見つけよう',
    },
    title: 'Card Flip',
    pad: { dpad: 'all', a: 'FLIP' },
    help: ['A: FLIP A CARD', 'FIND ALL THE PAIRS IN TIME'],
    titleColor: C.dred,

    init(g) { g.lives = 3; },

    startLevel(g) { deal(g); },

    update(g, k) {
      const r = k.repeat;
      if (r.left) { cursor.x = (cursor.x - 1 + cols) % cols; }
      if (r.right) { cursor.x = (cursor.x + 1) % cols; }
      if (r.up) { cursor.y = (cursor.y - 1 + rows) % rows; }
      if (r.down) { cursor.y = (cursor.y + 1) % rows; }

      if (waitTimer > 0) {
        if (--waitTimer === 0) { up = []; }
      } else if (k.press.a) {
        const i = cursor.y * cols + cursor.x;
        if (!matched.has(i) && !up.includes(i)) {
          up.push(i);
          sfx('select');
          if (up.length === 2) {
            if (deck[up[0]] === deck[up[1]]) {
              matched.add(up[0]); matched.add(up[1]);
              up = [];
              g.score += 100 * g.level;
              sfx('coin');
            } else {
              waitTimer = 40;
              sfx('bump');
            }
          }
        }
      }

      if (matched.size === deck.length) {
        const bonus = Math.floor(timeLeft / 60) * 10 * g.level;
        g.score += bonus;
        Arcade.levelUp('TIME BONUS +' + bonus);
        return;
      }
      if (--timeLeft <= 0) {
        sfx('die');
        g.lives--;
        if (g.lives <= 0) { Arcade.over(); return; }
        deal(g);
        Arcade.banner('TIME UP', 'LIVES LEFT ' + g.lives, 80);
      }
    },

    draw(g, d) {
      d.clear('#305018');
      for (let i = 0; i < deck.length; i++) {
        const x = ox + (i % cols) * (CW + GAP), y = oy + Math.floor(i / cols) * (CH + GAP);
        if (matched.has(i)) {
          d.rect(x, y, CW, CH, '#244010');
          drawSymbol(d, deck[i], x + CW / 2, y + CH / 2);
          continue;
        }
        if (up.includes(i)) {
          d.rect(x, y, CW, CH, C.white);
          d.box(x, y, CW, CH, C.black);
          drawSymbol(d, deck[i], x + CW / 2, y + CH / 2);
        } else {
          d.rect(x, y, CW, CH, C.dblue);
          d.box(x + 2, y + 2, CW - 4, CH - 4, C.lblue);
          d.text('?', x + CW / 2, y + CH / 2 - 4, C.lblue, 2, 'center');
        }
      }
      if ((g.frame >> 3) % 3) {
        d.box(ox + cursor.x * (CW + GAP) - 2, oy + cursor.y * (CH + GAP) - 2, CW + 4, CH + 4, C.yellow);
      }
      d.hud(g);
      d.rect(48, 12, 160, 4, C.black);
      d.rect(48, 12, (160 * timeLeft) / timeMax, 4, timeLeft < 600 ? C.red : C.lgreen);
    },
  });
})();
