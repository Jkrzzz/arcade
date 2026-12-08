/* @title City Shield
 * @title_ja シティシールド
 * @description Missiles rain on your six cities. Aim the crosshair and fire interceptors to blow them up in the sky. Save cities for big bonuses.
 * @description_ja 6つの町にミサイルがふってくる。照準を合わせて迎撃ミサイルを撃ち、空中でこわそう。町をたくさん守るとボーナス！
 * @categories Strategy, Action, Arcade
 */
(function () {
  const { W, C, sfx, rnd, irnd, pick, clamp } = Arcade;
  const GROUND = 222;
  const BASE_X = [18, 128, 238];
  const CITY_X = [48, 72, 96, 160, 184, 208];

  let cities, bases, cursor, missiles, interceptors, booms, toSpawn, spawnIn;

  function explode(x, y, size) {
    booms.push({ x, y, t: 0, size: size || 18 });
  }

  function targets() {
    return CITY_X.map((x, i) => ({ x, i, city: true })).filter((t) => cities[t.i])
      .concat(BASE_X.map((x, i) => ({ x, i, city: false })).filter((t) => bases[t.i].alive));
  }

  function launch(g, x, y) {
    const list = targets();
    if (!list.length) { return; }
    const t = pick(list);
    const speed = Math.min(1.25, 0.25 + g.level * 0.05);
    const ty = GROUND - 4;
    const len = Math.hypot(t.x - x, ty - y);
    missiles.push({ x0: x, y0: y, x, y, vx: ((t.x - x) / len) * speed, vy: ((ty - y) / len) * speed, target: t, split: g.level >= 3 && Math.random() < 0.18 });
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'MOVE THE CROSSHAIR': '照準を動かそう',
      'A: FIRE FROM NEAREST BASE': 'A: 近くの基地から発射',
      'CITIES LOST': '町がぜんめつ',
    },
    title: 'City Shield',
    pad: { dpad: 'all', a: 'FIRE' },
    help: ['MOVE THE CROSSHAIR', 'A: FIRE FROM NEAREST BASE'],
    titleColor: C.navy,

    init(g) { g.lives = null; cities = [true, true, true, true, true, true]; },

    startLevel(g) {
      if (g.level > 1 && g.level % 5 === 1) {
        const lost = cities.findIndex((c) => !c);
        if (lost >= 0) { cities[lost] = true; }
      }
      bases = BASE_X.map(() => ({ alive: true, ammo: 10 }));
      cursor = { x: W / 2, y: 110 };
      missiles = []; interceptors = []; booms = [];
      toSpawn = 8 + g.level * 3;
      spawnIn = 60;
    },

    update(g, k) {
      const sp = 3;
      if (k.held.left) { cursor.x -= sp; }
      if (k.held.right) { cursor.x += sp; }
      if (k.held.up) { cursor.y -= sp; }
      if (k.held.down) { cursor.y += sp; }
      cursor.x = clamp(cursor.x, 6, W - 6);
      cursor.y = clamp(cursor.y, 16, GROUND - 24);

      if (k.press.a) {
        const ready = bases.map((b, i) => ({ b, i })).filter(({ b }) => b.alive && b.ammo > 0)
          .sort((p, q) => Math.abs(BASE_X[p.i] - cursor.x) - Math.abs(BASE_X[q.i] - cursor.x));
        if (ready.length) {
          const { b, i } = ready[0];
          b.ammo--;
          interceptors.push({ x0: BASE_X[i], y0: GROUND - 8, x: BASE_X[i], y: GROUND - 8, tx: cursor.x, ty: cursor.y });
          sfx('shoot');
        } else {
          sfx('bump');
        }
      }

      if (toSpawn > 0 && --spawnIn <= 0) {
        launch(g, rnd(10, W - 10), 12);
        toSpawn--;
        spawnIn = Math.max(25, 90 - g.level * 6 - irnd(40));
      }

      for (const m of interceptors) {
        const dx = m.tx - m.x, dy = m.ty - m.y, len = Math.hypot(dx, dy);
        if (len < 5) { m.done = true; explode(m.tx, m.ty, 18); sfx('hit'); } else { m.x += (dx / len) * 5; m.y += (dy / len) * 5; }
      }
      interceptors = interceptors.filter((m) => !m.done);

      for (const b of booms) { b.t++; b.r = b.t < 20 ? (b.t / 20) * b.size : ((40 - b.t) / 20) * b.size; }
      booms = booms.filter((b) => b.t < 40);

      const children = [];
      for (const m of missiles) {
        m.x += m.vx; m.y += m.vy;
        if (m.split && m.y > 80) {
          m.split = false;
          for (let i = 0; i < 2; i++) {
            const before = missiles.length;
            launch(g, m.x, m.y);
            if (missiles.length > before) { children.push(missiles.pop()); }
          }
        }
        if (booms.some((b) => Math.hypot(b.x - m.x, b.y - m.y) < b.r)) {
          m.done = true;
          g.score += 25 * g.level;
          explode(m.x, m.y, 10);
          continue;
        }
        if (m.y >= GROUND - 4) {
          m.done = true;
          explode(m.x, GROUND - 6, 20);
          sfx('explode');
          Arcade.shake(10);
          Arcade.buzz(100);
          if (m.target.city) { cities[m.target.i] = false; } else { bases[m.target.i].alive = false; bases[m.target.i].ammo = 0; }
        }
      }
      missiles = missiles.filter((m) => !m.done).concat(children);

      if (!cities.some(Boolean)) {
        Arcade.over('CITIES LOST');
        return;
      }
      if (toSpawn <= 0 && !missiles.length && !interceptors.length && !booms.length) {
        const saved = cities.filter(Boolean).length;
        const ammo = bases.reduce((sum, b) => sum + b.ammo, 0);
        const bonus = saved * 100 + ammo * 5;
        g.score += bonus;
        Arcade.levelUp('BONUS +' + bonus);
      }
    },

    draw(g, d) {
      d.clear(C.navy);
      for (let y = 12; y < 120; y += 12) { d.rect(0, y, W, 6, y < 60 ? '#000030' : '#00003a'); }
      d.rect(0, GROUND, W, 18, C.brown);
      d.rect(0, GROUND, W, 2, C.yellow);
      CITY_X.forEach((x, i) => {
        if (cities[i]) {
          d.rect(x - 9, GROUND - 6, 18, 6, C.lblue);
          d.rect(x - 6, GROUND - 11, 5, 5, C.lblue);
          d.rect(x + 1, GROUND - 9, 6, 3, C.lblue);
          d.rect(x - 5, GROUND - 9, 1, 1, C.yellow);
          d.rect(x + 3, GROUND - 4, 1, 1, C.yellow);
        } else {
          d.rect(x - 9, GROUND - 3, 18, 3, C.dgray);
        }
      });
      BASE_X.forEach((x, i) => {
        d.fill([[x - 12, GROUND], [x - 5, GROUND - 9], [x + 5, GROUND - 9], [x + 12, GROUND]], bases[i].alive ? C.cream : C.dgray);
        if (bases[i].alive) { d.text(String(bases[i].ammo), x, GROUND + 6, C.black, 1, 'center'); }
      });
      for (const m of missiles) { d.line(m.x0, m.y0, m.x, m.y, C.dred); d.rect(m.x - 1, m.y - 1, 2, 2, C.white); }
      for (const m of interceptors) { d.line(m.x0, m.y0, m.x, m.y, C.blue); d.rect(m.x - 1, m.y - 1, 2, 2, C.lblue); }
      for (const b of booms) { d.circle(b.x, b.y, b.r, [C.white, C.yellow, C.orange, C.pink][(g.frame >> 1) % 4]); }
      d.rect(cursor.x - 6, cursor.y, 4, 1, C.white);
      d.rect(cursor.x + 3, cursor.y, 4, 1, C.white);
      d.rect(cursor.x, cursor.y - 6, 1, 4, C.white);
      d.rect(cursor.x, cursor.y + 3, 1, 4, C.white);
      d.hud(g);
      d.text('INCOMING ' + (toSpawn + missiles.length), W - 2, 12, C.orange, 1, 'right');
    },
  });
})();
