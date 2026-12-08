/* @title Star Dodger
 * @title_ja スタードッジャー
 * @description Fly right through an asteroid belt. Steer up and down with W/S, grab blue orbs for a shield and survive 30 seconds per level.
 * @description_ja 小惑星帯をつき進め。W/Sで上下に動いて、青いオーブでシールドをはろう。1レベル30秒生きのこればクリア。
 * @categories Action, Arcade
 */
(function () {
  const { W, H, C, sfx, rnd, irnd, clamp, dist } = Arcade;
  const LEVEL_FRAMES = 1800; // 30 seconds per level

  const SHIP = [
    '11..........',
    '1111........',
    '.12222111...',
    '.1223332221.',
    '.12222111...',
    '1111........',
    '11..........',
  ];
  const SHIP_COLORS = [null, C.gray, C.white, C.lblue];

  const stars = Array.from({ length: 60 }, () => ({ x: rnd(0, W), y: rnd(10, H), z: 1 + irnd(3) }));
  let ship, rocks, orbs, sparks, t, shield, safe, spawnIn, orbIn;

  const speed = (g) => 1 + (g.level - 1) * 0.22;

  function burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(0.5, 2.5);
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(15, 35), color });
    }
  }

  function addRock(g) {
    const r = rnd(5, 11);
    rocks.push({
      x: W + r, y: rnd(16, H - 8), r,
      vx: -rnd(1, 2.1) * speed(g), vy: rnd(-0.35, 0.35),
      a: rnd(0, 6), spin: rnd(-0.06, 0.06),
      shape: Array.from({ length: 7 }, () => rnd(0.7, 1)),
    });
  }

  function crash(g) {
    burst(ship.x, ship.y, C.yellow, 30);
    sfx('explode');
    Arcade.shake(15);
    Arcade.buzz(150);
    g.lives--;
    if (g.lives <= 0) { Arcade.over(); } else { safe = 120; }
  }

  function drawStars(d) {
    for (const s of stars) {
      d.rect(s.x, s.y, s.z === 3 ? 2 : 1, 1, s.z === 3 ? C.white : s.z === 2 ? C.gray : C.dgray);
    }
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'DODGE THE ROCKS': '岩をよけよう',
      'BLUE ORB = SHIELD': '青いオーブはシールド',
    },
    title: 'Star Dodger',
    pad: { dpad: 'v', a: false },
    help: ['DODGE THE ROCKS', 'BLUE ORB = SHIELD'],
    titleColor: C.black,
    drawTitle(d) { drawStars(d); },

    init(g) { g.lives = 3; },

    startLevel() {
      ship = { x: 28, y: H / 2 };
      rocks = []; orbs = []; sparks = [];
      t = 0; shield = 0; safe = 90; spawnIn = 40; orbIn = 500;
    },

    update(g, k) {
      if (k.held.up) { ship.y -= 2.2; }
      if (k.held.down) { ship.y += 2.2; }
      ship.y = clamp(ship.y, 16, H - 6);

      t++;
      if (t % 6 === 0) { g.score++; }
      if (--spawnIn <= 0) { addRock(g); spawnIn = Math.max(7, 30 - g.level * 2 - irnd(12)); }
      if (--orbIn <= 0) { orbs.push({ x: W + 6, y: rnd(24, H - 12) }); orbIn = 600 + irnd(500); }

      for (const r of rocks) {
        r.x += r.vx; r.y += r.vy; r.a += r.spin;
        if (r.y < 14 + r.r || r.y > H - r.r) { r.vy = -r.vy; }
        if (!r.dead && dist(r, ship) < r.r * 0.85 + 4) {
          if (shield > 0) {
            r.dead = true; burst(r.x, r.y, C.lgray, 10); sfx('hit'); g.score += 10;
          } else if (safe <= 0) {
            r.dead = true; crash(g);
          }
        }
      }
      rocks = rocks.filter((r) => !r.dead && r.x > -20);

      for (const o of orbs) {
        o.x -= 1.3 * speed(g);
        if (dist(o, ship) < 10) { o.dead = true; shield = 300; sfx('power'); }
      }
      orbs = orbs.filter((o) => !o.dead && o.x > -10);

      for (const s of sparks) { s.x += s.vx; s.y += s.vy; s.life--; }
      sparks = sparks.filter((s) => s.life > 0);

      for (const s of stars) {
        s.x -= s.z * 0.6 * speed(g);
        if (s.x < 0) { s.x += W; s.y = rnd(10, H); }
      }
      if (shield > 0) { shield--; }
      if (safe > 0) { safe--; }

      if (t >= LEVEL_FRAMES && g.lives > 0) {
        const bonus = 100 * g.level;
        g.score += bonus;
        Arcade.levelUp('BONUS +' + bonus);
      }
    },

    draw(g, d) {
      d.clear(C.black);
      drawStars(d);
      for (const o of orbs) { d.circle(o.x, o.y, 5, C.blue); d.circle(o.x - 1, o.y - 1, 2, C.lblue); }
      for (const r of rocks) {
        const points = r.shape.map((m, i) => {
          const a = r.a + (i / r.shape.length) * Math.PI * 2;
          return [r.x + Math.cos(a) * r.r * m, r.y + Math.sin(a) * r.r * m];
        });
        d.fill(points, C.dbrown);
        d.poly(points, C.brown);
      }
      if (safe <= 0 || (g.frame >> 2) % 2) {
        const flicker = g.frame % 4 < 2;
        d.rect(ship.x - 9 - (flicker ? 2 : 0), ship.y - 1, 3, 3, flicker ? C.orange : C.yellow);
        d.spr(SHIP, ship.x - 6, ship.y - 3, SHIP_COLORS);
      }
      if (shield > 0 && (shield > 60 || (g.frame >> 2) % 2)) { d.ring(ship.x, ship.y, 10, C.lblue); }
      for (const s of sparks) { d.rect(s.x, s.y, 1, 1, s.color); }
      d.hud(g);
      d.rect(0, 9, (W * t) / LEVEL_FRAMES, 2, C.green);
    },
  });
})();
