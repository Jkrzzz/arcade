/* @title Desert Run
 * @title_ja さばくラン
 * @description Endless runner. Jump over cactus, duck under birds and grab coins as the desert speeds up level after level.
 * @description_ja エンドレスランナー。サボテンをジャンプでこえ、鳥の下をくぐってコインを集めよう。レベルごとにスピードアップ！
 * @categories Action, Casual, Platformer
 */
(function () {
  const { W, H, C, sfx, rnd, irnd, hit } = Arcade;
  const GROUND = 200, LEVEL_DIST = 3200;

  let runner, obstacles, coins, spawnIn, travelled, safe, scroll, scoreAcc;

  function speed(g) { return 2.4 + g.level * 0.35; }

  function runnerBox() {
    const r = runner;
    return r.duck && r.onGround ? { x: r.x - 7, y: r.y - 10, w: 15, h: 10 } : { x: r.x - 4, y: r.y - 18, w: 9, h: 18 };
  }

  function spawn(g) {
    const s = speed(g);
    if (g.level >= 2 && Math.random() < 0.3) {
      const low = Math.random() < 0.55;
      obstacles.push({ bird: true, x: W + 10, y: low ? GROUND - 24 : GROUND - 42, w: 14, h: 8 });
    } else {
      const w = 8 + irnd(3) * 6, h = 14 + irnd(3) * 6;
      obstacles.push({ bird: false, x: W + 10, y: GROUND - h, w, h });
    }
    if (Math.random() < 0.35) {
      const base = W + 60 + rnd(0, 60);
      for (let i = 0; i < 3; i++) { coins.push({ x: base + i * 14, y: GROUND - 46 - (i === 1 ? 8 : 0) }); }
    }
    spawnIn = s * 42 + rnd(0, 170);
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'A OR UP: JUMP (HOLD = HIGHER)': 'Aか上: ジャンプ(長押しで高く)',
      'DOWN: DUCK UNDER BIRDS': '下: しゃがんで鳥をよける',
    },
    title: 'Desert Run',
    pad: { dpad: 'v', a: 'JUMP' },
    help: ['A OR UP: JUMP (HOLD = HIGHER)', 'DOWN: DUCK UNDER BIRDS'],
    titleColor: C.dbrown,

    init(g) { g.lives = 3; scoreAcc = 0; },

    startLevel() {
      runner = { x: 40, y: GROUND, vy: 0, onGround: true, duck: false };
      obstacles = []; coins = [];
      spawnIn = 120; travelled = 0; safe = 60; scroll = 0;
    },

    update(g, k) {
      const s = speed(g);
      const r = runner;
      if ((k.press.a || k.press.up) && r.onGround) { r.vy = -5.4; r.onGround = false; sfx('jump'); }
      if (!(k.held.a || k.held.up) && r.vy < -2) { r.vy = -2; }
      r.duck = k.held.down;
      if (!r.onGround && r.duck) { r.vy += 0.4; }
      r.vy += 0.3;
      r.y += r.vy;
      if (r.y >= GROUND) { r.y = GROUND; r.vy = 0; r.onGround = true; }
      if (safe > 0) { safe--; }

      scroll += s;
      spawnIn -= s;
      if (spawnIn <= 0) { spawn(g); }
      const box = runnerBox();
      for (const o of obstacles) {
        o.x -= s + (o.bird ? 0.6 : 0);
        if (safe <= 0 && hit(box, { x: o.x + 1, y: o.y + 1, w: o.w - 2, h: o.h - 1 })) {
          safe = 90;
          sfx('hit');
          Arcade.shake(10);
          Arcade.buzz(120);
          g.lives--;
          if (g.lives <= 0) { Arcade.over(); return; }
        }
      }
      obstacles = obstacles.filter((o) => o.x > -30);
      for (const c of coins) {
        c.x -= s;
        if (!c.got && hit(box, { x: c.x - 3, y: c.y - 3, w: 7, h: 7 })) { c.got = true; g.score += 50; sfx('coin'); }
      }
      coins = coins.filter((c) => !c.got && c.x > -10);

      travelled += s;
      scoreAcc += s;
      while (scoreAcc >= 10) { scoreAcc -= 10; g.score++; }
      if (travelled >= LEVEL_DIST) {
        g.score += 300 * g.level;
        Arcade.levelUp('FASTER!');
      }
    },

    draw(g, d) {
      ['#f87858', '#f89858', '#f8b878', '#fcd8a8'].forEach((c, i) => d.rect(0, i * 30, W, 30, c));
      d.circle(190, 70, 18, C.yellow);
      for (let x = -40; x < W + 40; x += 4) {
        const far = 150 + Math.sin((x + scroll * 0.2) / 30) * 12;
        d.rect(x, far, 4, GROUND - far, '#d89848');
      }
      for (let x = 0; x < W; x += 4) {
        const near = 172 + Math.sin((x + scroll * 0.5) / 18) * 8;
        d.rect(x, near, 4, GROUND - near, '#c07830');
      }
      d.rect(0, GROUND, W, H - GROUND, '#e0a858');
      d.rect(0, GROUND, W, 2, C.dbrown);
      for (let i = 0; i < 16; i++) { d.rect((i * 41 - scroll) % W + (scroll % W > i * 41 ? W : 0), GROUND + 6 + (i % 4) * 7, 3, 1, C.brown); }
      for (const c of coins) { d.circle(c.x, c.y, 3, C.yellow); d.rect(c.x - 1, c.y - 2, 1, 3, C.white); }
      for (const o of obstacles) {
        if (o.bird) {
          const up = (g.frame >> 3) % 2;
          d.rect(o.x + 2, o.y + 3, 10, 4, C.dgray);
          d.rect(o.x + 10, o.y + 2, 4, 3, C.dgray);
          d.rect(o.x + 13, o.y + 3, 2, 1, C.orange);
          d.rect(o.x + 3, up ? o.y - 2 : o.y + 6, 7, 3, C.gray);
        } else {
          d.rect(o.x + o.w / 2 - 3, o.y, 6, o.h, C.green);
          d.rect(o.x + o.w / 2 - 2, o.y + 1, 1, o.h - 2, C.lgreen);
          if (o.w > 8) {
            d.rect(o.x, o.y + 5, 3, 6, C.green);
            d.rect(o.x, o.y + 9, o.w / 2, 3, C.green);
            d.rect(o.x + o.w - 3, o.y + 3, 3, 6, C.green);
            d.rect(o.x + o.w / 2, o.y + 7, o.w / 2, 3, C.green);
          }
        }
      }
      if (safe <= 0 || (g.frame >> 2) % 2) {
        const r = runner;
        if (r.duck && r.onGround) {
          d.rect(r.x - 7, r.y - 9, 14, 6, C.blue);
          d.rect(r.x + 3, r.y - 11, 5, 5, C.cream);
          d.rect(r.x - 6, r.y - 3, 4, 3, C.dbrown);
          d.rect(r.x + 1, r.y - 3, 4, 3, C.dbrown);
        } else {
          const step = r.onGround ? (Math.floor(scroll / 10) % 2) : 2;
          d.rect(r.x - 3, r.y - 18, 7, 6, C.cream);
          d.rect(r.x - 3, r.y - 19, 7, 2, C.red);
          d.rect(r.x + 2, r.y - 16, 1, 1, C.black);
          d.rect(r.x - 4, r.y - 12, 8, 7, C.blue);
          d.rect(step === 0 ? r.x - 4 : r.x - 2, r.y - 5, 3, 5, C.dbrown);
          d.rect(step === 1 ? r.x + 2 : r.x, r.y - 5, 3, 5, C.dbrown);
        }
      }
      d.hud(g);
      d.rect(0, 9, (W * travelled) / LEVEL_DIST, 2, C.dbrown);
    },
  });
})();
