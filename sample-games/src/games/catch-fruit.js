/* @title Catch Fruit
 * @title_ja フルーツキャッチ
 * @description Slide the basket to catch falling fruit, but never the bombs! Golden fruit is worth extra. Fruit falls faster each level.
 * @description_ja かごを動かして落ちてくるフルーツをキャッチ。でも、ばくだんはダメ！金のフルーツは高得点。レベルごとに落ちるのが速くなるよ。
 * @categories Casual, Arcade
 */
(function () {
  const { W, H, C, sfx, rnd, clamp } = Arcade;
  const BASKET_Y = 212;
  const FRUITS = [
    { color: C.red, leaf: C.green },
    { color: C.yellow, leaf: C.green },
    { color: C.purple, leaf: C.lgreen },
    { color: C.orange, leaf: C.dgreen },
  ];

  let basket, items, caught, need, spawnIn, pops;

  function spawn(g) {
    const r = Math.random();
    const bombChance = Math.min(0.35, 0.15 + g.level * 0.02);
    const type = r < bombChance ? 'bomb' : r < bombChance + 0.05 ? 'gold' : 'fruit';
    items.push({
      type, x: rnd(12, W - 12), y: 10,
      vy: rnd(0.9, 1.3) + g.level * 0.18,
      sway: g.level >= 3 ? rnd(-0.6, 0.6) : 0, t: 0,
      fruit: FRUITS[Math.floor(Math.random() * FRUITS.length)],
    });
    spawnIn = Math.max(14, 50 - g.level * 3 - Math.random() * 20);
  }

  function loseLife(g, x, y) {
    pops.push({ x, y, t: 0, text: 'OOPS', color: C.red });
    sfx('hit');
    Arcade.shake(8);
    Arcade.buzz(100);
    g.lives--;
    if (g.lives <= 0) { Arcade.over(); }
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'CATCH FRUIT, DODGE BOMBS': 'フルーツを取って ばくだんをよけよう',
      'DROPPED FRUIT COSTS A LIFE': 'フルーツを落とすとライフがへる',
      'FRUIT FALLS FASTER': 'フルーツが速くなるぞ',
    },
    title: 'Catch Fruit',
    pad: { dpad: 'h', a: false },
    help: ['CATCH FRUIT, DODGE BOMBS', 'DROPPED FRUIT COSTS A LIFE'],
    titleColor: C.sky,

    init(g) { g.lives = 3; },

    startLevel(g) {
      basket = { x: W / 2, w: 30 };
      items = []; pops = [];
      caught = 0; need = 12 + g.level * 4; spawnIn = 40;
    },

    update(g, k) {
      if (k.held.left) { basket.x -= 3.4; }
      if (k.held.right) { basket.x += 3.4; }
      basket.x = clamp(basket.x, basket.w / 2, W - basket.w / 2);

      if (--spawnIn <= 0) { spawn(g); }
      for (const it of items) {
        it.t++;
        it.y += it.vy;
        it.x = clamp(it.x + Math.sin(it.t / 20) * it.sway, 8, W - 8);
        if (it.y >= BASKET_Y - 6 && it.y <= BASKET_Y + 2 && Math.abs(it.x - basket.x) < basket.w / 2 + 3) {
          it.done = true;
          if (it.type === 'bomb') {
            loseLife(g, it.x, it.y);
            if (g.lives <= 0) { return; }
          } else {
            caught++;
            const points = it.type === 'gold' ? 100 * g.level : 10 * g.level;
            g.score += points;
            pops.push({ x: it.x, y: it.y - 8, t: 0, text: '+' + points, color: C.yellow });
            sfx(it.type === 'gold' ? 'power' : 'coin');
          }
        } else if (it.y > H + 6) {
          it.done = true;
          if (it.type !== 'bomb') {
            loseLife(g, it.x, H - 30);
            if (g.lives <= 0) { return; }
          }
        }
      }
      items = items.filter((it) => !it.done);
      for (const p of pops) { p.t++; p.y -= 0.5; }
      pops = pops.filter((p) => p.t < 40);

      if (caught >= need) {
        g.score += 300 * g.level;
        Arcade.levelUp('FRUIT FALLS FASTER');
      }
    },

    draw(g, d) {
      d.clear(C.sky);
      d.circle(40, 40, 14, C.yellow);
      d.rect(0, 180, W, 60, C.green);
      for (let x = 0; x < W; x += 32) { d.circle(x + 16, 182, 18, C.dgreen); }
      d.rect(0, 222, W, 18, C.brown);
      for (const it of items) {
        if (it.type === 'bomb') {
          d.circle(it.x, it.y, 5, C.black);
          d.rect(it.x - 1, it.y - 8, 2, 3, C.gray);
          d.rect(it.x - 1, it.y - 10, 2, 2, (g.frame >> 2) % 2 ? C.red : C.yellow);
        } else {
          const color = it.type === 'gold' ? ((g.frame >> 2) % 2 ? C.yellow : C.white) : it.fruit.color;
          d.circle(it.x, it.y, 5, color);
          d.rect(it.x - 2, it.y - 3, 2, 2, C.white);
          d.rect(it.x, it.y - 8, 3, 3, it.fruit.leaf);
        }
      }
      const x = basket.x - basket.w / 2;
      d.rect(x, BASKET_Y, basket.w, 10, C.brown);
      for (let i = 2; i < basket.w; i += 5) { d.rect(x + i, BASKET_Y, 2, 10, C.dbrown); }
      d.rect(x - 2, BASKET_Y - 2, basket.w + 4, 3, C.cream);
      for (const p of pops) { d.textS(p.text, p.x, p.y, p.color, 1, 'center'); }
      d.hud(g);
      d.text('CAUGHT ' + caught + '/' + need, W / 2, 12, C.black, 1, 'center');
    },
  });
})();
