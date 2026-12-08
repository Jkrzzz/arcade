/* @title Pixel Serpent
 * @title_ja ピクセルスネーク
 * @description Classic snake with levels. Eat the apples to grow; each level adds new walls and more speed.
 * @description_ja レベルつきのヘビゲーム。リンゴを食べて長くなろう。レベルごとに新しいかべが増えて、スピードも上がるよ。
 * @categories Arcade, Retro, Casual
 */
(function () {
  const { W, C, sfx, irnd } = Arcade;
  const CELL = 8, COLS = 32, ROWS = 28, TOP = 16;

  const APPLE = [
    '....2...',
    '...2....',
    '.11.11..',
    '1111111.',
    '1131111.',
    '1111111.',
    '.11111..',
    '..111...',
  ];
  const APPLE_COLORS = [null, C.red, C.green, C.white];

  let snake, dir, queue, food, walls, eaten, need, stepEvery, timer, star;

  const key = (x, y) => y * COLS + x;
  const needFor = (level) => 6 + level * 2;

  function makeWalls(level) {
    const w = new Set();
    const hline = (x0, x1, y) => { for (let x = x0; x <= x1; x++) { w.add(key(x, y)); } };
    const vline = (x, y0, y1) => { for (let y = y0; y <= y1; y++) { w.add(key(x, y)); } };
    hline(0, COLS - 1, 0); hline(0, COLS - 1, ROWS - 1); vline(0, 0, ROWS - 1); vline(COLS - 1, 0, ROWS - 1);
    const pattern = (level - 1) % 6;
    if (pattern === 1) { hline(6, 25, 8); hline(6, 25, 19); }
    if (pattern === 2) { vline(10, 3, 11); vline(10, 17, 25); vline(21, 3, 11); vline(21, 17, 25); }
    if (pattern === 3) {
      hline(4, 12, 6); hline(19, 27, 6); hline(4, 12, 21); hline(19, 27, 21);
      vline(4, 6, 10); vline(27, 6, 10); vline(4, 17, 21); vline(27, 17, 21);
    }
    if (pattern === 4) { hline(8, 23, 11); hline(8, 23, 17); vline(15, 3, 8); vline(15, 20, 25); }
    if (pattern === 5) { for (let i = 0; i < 4; i++) { hline(4 + i * 7, 7 + i * 7, 5 + i * 6); } }
    if (level > 6) {
      for (let i = 0; i < level * 2; i++) {
        const x = 2 + irnd(COLS - 4), y = 2 + irnd(ROWS - 4);
        if (Math.abs(y - 14) > 1) { w.add(key(x, y)); }
      }
    }
    return w;
  }

  function free(x, y) {
    return !walls.has(key(x, y)) && !snake.some((p) => p.x === x && p.y === y);
  }

  function randomFreeCell() {
    for (let tries = 0; tries < 500; tries++) {
      const x = 1 + irnd(COLS - 2), y = 1 + irnd(ROWS - 2);
      if (free(x, y) && !(food && food.x === x && food.y === y)) { return { x, y }; }
    }
    return { x: 16, y: 20 };
  }

  function resetSnake() {
    snake = [{ x: 6, y: 14 }, { x: 5, y: 14 }, { x: 4, y: 14 }];
    dir = [1, 0];
    queue = [];
    timer = 0;
  }

  function die(g) {
    sfx('die');
    Arcade.shake(12);
    Arcade.buzz(150);
    g.lives--;
    if (g.lives <= 0) { Arcade.over(); return; }
    resetSnake();
    if (!free(food.x, food.y)) { food = randomFreeCell(); }
    Arcade.banner('OUCH!', 'LIVES LEFT ' + g.lives, 70);
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'EAT APPLES, AVOID WALLS': 'リンゴを食べて かべをよけよう',
      'STAR = BONUS': '星はボーナス',
      'EAT {n} APPLES': 'リンゴを{n}こ食べよう',
    },
    title: 'Pixel Serpent',
    pad: { dpad: 'all', a: false },
    help: ['EAT APPLES, AVOID WALLS', 'STAR = BONUS'],
    titleColor: C.dgreen,

    init(g) { g.lives = 3; },

    startLevel(g) {
      walls = makeWalls(g.level);
      eaten = 0;
      need = needFor(g.level);
      stepEvery = Math.max(3, 8 - Math.floor(g.level / 2));
      resetSnake();
      food = null;
      food = randomFreeCell();
      star = null;
    },

    update(g, k) {
      const p = k.press;
      const wanted = p.up ? [0, -1] : p.down ? [0, 1] : p.left ? [-1, 0] : p.right ? [1, 0] : null;
      if (wanted && queue.length < 2) {
        const lastDir = queue.length ? queue[queue.length - 1] : dir;
        const reverse = wanted[0] === -lastDir[0] && wanted[1] === -lastDir[1];
        const same = wanted[0] === lastDir[0] && wanted[1] === lastDir[1];
        if (!reverse && !same) { queue.push(wanted); }
      }

      if (star && --star.life <= 0) { star = null; }
      if (!star && g.frame % 900 === 450) { star = Object.assign(randomFreeCell(), { life: 300 }); }

      if (++timer < stepEvery) { return; }
      timer = 0;
      if (queue.length) { dir = queue.shift(); }

      const head = { x: snake[0].x + dir[0], y: snake[0].y + dir[1] };
      const grow = head.x === food.x && head.y === food.y;
      const body = grow ? snake : snake.slice(0, -1);
      if (walls.has(key(head.x, head.y)) || body.some((s) => s.x === head.x && s.y === head.y)) {
        die(g);
        return;
      }
      snake.unshift(head);

      if (star && head.x === star.x && head.y === star.y) {
        g.score += 100 * g.level;
        star = null;
        sfx('power');
      }

      if (grow) {
        eaten++;
        g.score += 10 * g.level;
        sfx('coin');
        if (eaten >= need) {
          g.score += 100 * g.level;
          Arcade.levelUp('EAT ' + needFor(g.level + 1) + ' APPLES');
          return;
        }
        food = randomFreeCell();
      } else {
        snake.pop();
      }
    },

    draw(g, d) {
      d.clear(C.black);
      for (let y = 1; y < ROWS - 1; y++) {
        for (let x = 1; x < COLS - 1; x++) {
          d.rect(x * CELL, TOP + y * CELL, CELL, CELL, (x + y) % 2 ? '#0c3010' : '#0f3a14');
        }
      }
      walls.forEach((k) => {
        const x = k % COLS, y = Math.floor(k / COLS);
        d.rect(x * CELL, TOP + y * CELL, CELL, CELL, C.brown);
        d.rect(x * CELL, TOP + y * CELL, CELL - 1, 1, C.cream);
        d.rect(x * CELL, TOP + y * CELL + 4, CELL, 1, C.dbrown);
      });
      d.spr(APPLE, food.x * CELL, TOP + food.y * CELL, APPLE_COLORS);
      if (star && (star.life > 60 || (g.frame >> 2) % 2)) {
        d.text('*', star.x * CELL + 2, TOP + star.y * CELL + 1, C.yellow);
        d.box(star.x * CELL, TOP + star.y * CELL, CELL, CELL, C.yellow);
      }
      snake.forEach((s, i) => {
        d.rect(s.x * CELL, TOP + s.y * CELL, CELL, CELL, C.black);
        d.rect(s.x * CELL + 1, TOP + s.y * CELL + 1, CELL - 2, CELL - 2, i === 0 ? C.lgreen : i % 2 ? C.green : '#00a000');
      });
      const h = snake[0];
      const cx = h.x * CELL + 3 + dir[0] * 2, cy = TOP + h.y * CELL + 3 + dir[1] * 2;
      d.rect(cx - dir[1] * 2, cy + dir[0] * 2, 2, 2, C.black);
      d.rect(cx + dir[1] * 2, cy - dir[0] * 2, 2, 2, C.black);
      d.hud(g);
      d.text('APPLES ' + eaten + '/' + need, W / 2, 10, C.lgreen, 1, 'center');
    },
  });
})();
