/* @title Rock Blaster
 * @title_ja ロックブラスター
 * @description Spin, thrust and shoot in deep space. Big rocks split into smaller ones; clear the field to warp to a harder level.
 * @description_ja 宇宙で回転、噴射、発射！大きな岩はわれて小さくなるよ。ぜんぶこわすと、もっと難しいエリアへワープ。
 * @categories Shooter, Arcade, Retro
 */
(function () {
  const { W, H, C, sfx, rnd, irnd } = Arcade;
  const RADIUS = { 3: 16, 2: 9, 1: 5 };
  const POINTS = { 3: 20, 2: 50, 1: 100 };

  let ship, rocks, shots, sparks, safe, cooldown, thrusting;

  function wrap(o) {
    if (o.x < 0) { o.x += W; } else if (o.x >= W) { o.x -= W; }
    if (o.y < 12) { o.y += H - 12; } else if (o.y >= H) { o.y -= H - 12; }
  }

  function makeRock(x, y, size, g) {
    const a = rnd(0, Math.PI * 2);
    const s = rnd(0.35, 0.9) + (3 - size) * 0.35 + g.level * 0.05;
    return {
      x, y, size, r: RADIUS[size], vx: Math.cos(a) * s, vy: Math.sin(a) * s, a: 0, spin: rnd(-0.03, 0.03),
      shape: Array.from({ length: 10 }, () => rnd(0.72, 1)),
    };
  }

  function burst(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(0.3, 2);
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(15, 40), color });
    }
  }

  function resetShip() {
    ship = { x: W / 2, y: H / 2 + 6, vx: 0, vy: 0, a: -Math.PI / 2 };
    safe = 150;
  }

  function shipPoints() {
    const p = (ang, r) => [ship.x + Math.cos(ship.a + ang) * r, ship.y + Math.sin(ship.a + ang) * r];
    return [p(0, 7), p(2.5, 6), p(Math.PI, 2), p(-2.5, 6)];
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'LEFT/RIGHT TURN  UP THRUST': '左右: 回転  上: 噴射',
      'A: FIRE  B: HYPERSPACE': 'A: 発射  B: ハイパースペース',
      'WARPING TO SECTOR {n}': 'エリア{n}へワープ',
    },
    title: 'Rock Blaster',
    pad: { dpad: 'all', a: 'FIRE', b: 'WARP' },
    help: ['LEFT/RIGHT TURN  UP THRUST', 'A: FIRE  B: HYPERSPACE'],
    titleColor: C.black,

    init(g) { g.lives = 3; },

    startLevel(g) {
      resetShip();
      shots = []; sparks = []; cooldown = 0;
      rocks = [];
      for (let i = 0; i < 3 + g.level; i++) {
        let x, y;
        do { x = rnd(0, W); y = rnd(12, H); } while (Math.hypot(x - ship.x, y - ship.y) < 70);
        rocks.push(makeRock(x, y, 3, g));
      }
    },

    update(g, k) {
      if (k.held.left) { ship.a -= 0.075; }
      if (k.held.right) { ship.a += 0.075; }
      thrusting = k.held.up;
      if (thrusting) {
        ship.vx += Math.cos(ship.a) * 0.08;
        ship.vy += Math.sin(ship.a) * 0.08;
        const speed = Math.hypot(ship.vx, ship.vy);
        if (speed > 3.5) { ship.vx *= 3.5 / speed; ship.vy *= 3.5 / speed; }
      }
      ship.vx *= 0.992; ship.vy *= 0.992;
      ship.x += ship.vx; ship.y += ship.vy;
      wrap(ship);
      if (safe > 0) { safe--; }

      if (k.press.b) {
        ship.x = rnd(20, W - 20); ship.y = rnd(30, H - 20); ship.vx = 0; ship.vy = 0;
        sfx('power');
      }

      if (cooldown > 0) { cooldown--; }
      if (k.press.a && shots.length < 5 && cooldown <= 0) {
        cooldown = 6;
        shots.push({ x: ship.x + Math.cos(ship.a) * 7, y: ship.y + Math.sin(ship.a) * 7, vx: ship.vx + Math.cos(ship.a) * 4, vy: ship.vy + Math.sin(ship.a) * 4, life: 45 });
        sfx('shoot');
      }
      for (const s of shots) { s.x += s.vx; s.y += s.vy; s.life--; wrap(s); }

      const born = [];
      for (const r of rocks) {
        r.x += r.vx; r.y += r.vy; r.a += r.spin;
        wrap(r);
        for (const s of shots) {
          if (s.life > 0 && !r.dead && Math.hypot(s.x - r.x, s.y - r.y) < r.r) {
            s.life = 0;
            r.dead = true;
            g.score += POINTS[r.size];
            burst(r.x, r.y, 8 + r.size * 4, C.lgray);
            sfx(r.size === 3 ? 'explode' : 'hit');
            if (r.size > 1) { born.push(makeRock(r.x, r.y, r.size - 1, g), makeRock(r.x, r.y, r.size - 1, g)); }
          }
        }
        if (!r.dead && safe <= 0 && Math.hypot(ship.x - r.x, ship.y - r.y) < r.r + 4) {
          burst(ship.x, ship.y, 30, C.yellow);
          sfx('explode');
          Arcade.shake(15);
          Arcade.buzz(150);
          g.lives--;
          if (g.lives <= 0) { Arcade.over(); return; }
          resetShip();
        }
      }
      rocks = rocks.filter((r) => !r.dead).concat(born);
      shots = shots.filter((s) => s.life > 0);
      for (const s of sparks) { s.x += s.vx; s.y += s.vy; s.life--; }
      sparks = sparks.filter((s) => s.life > 0);

      if (!rocks.length) {
        g.score += 500 * g.level;
        Arcade.levelUp('WARPING TO SECTOR ' + (g.level + 1));
      }
    },

    draw(g, d) {
      d.clear(C.black);
      for (let i = 0; i < 50; i++) { d.rect((i * 71) % W, 12 + (i * 113) % (H - 12), 1, 1, i % 5 ? C.dgray : C.gray); }
      for (const r of rocks) {
        d.poly(r.shape.map((m, i) => {
          const a = r.a + (i / r.shape.length) * Math.PI * 2;
          return [r.x + Math.cos(a) * r.r * m, r.y + Math.sin(a) * r.r * m];
        }), C.lgray);
      }
      for (const s of shots) { d.rect(s.x, s.y, 2, 2, C.white); }
      for (const s of sparks) { d.rect(s.x, s.y, 1, 1, s.color); }
      if (safe <= 0 || (g.frame >> 2) % 2) {
        d.poly(shipPoints(), C.lblue);
        if (thrusting && g.frame % 4 < 2) {
          const bx = ship.x - Math.cos(ship.a) * 4, by = ship.y - Math.sin(ship.a) * 4;
          d.line(bx, by, bx - Math.cos(ship.a) * 5, by - Math.sin(ship.a) * 5, C.orange);
        }
      }
      d.hud(g);
    },
  });
})();
