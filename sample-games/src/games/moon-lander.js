/* @title Moon Lander
 * @title_ja ムーンランダー
 * @description Land softly on the flat pads before the fuel runs out. Small pads score more. Gravity grows every level.
 * @description_ja 燃料がなくなる前に、平らな着陸場所にそっと着陸しよう。小さな場所ほど高得点。レベルごとに重力が強くなるよ。
 * @categories Strategy, Casual, Retro
 */
(function () {
  const { W, H, C, sfx, rnd, irnd, clamp } = Arcade;
  const STEP = 16;
  const SAFE_VY = 0.7, SAFE_VX = 0.45;

  let ground, pads, lander, fuel, maxFuel, sparks, thrust, crashed;

  function makeTerrain() {
    ground = [];
    let y = rnd(170, 210);
    for (let i = 0; i <= W / STEP; i++) {
      y = clamp(y + rnd(-26, 26), 120, 226);
      ground.push(y);
    }
    pads = [];
    const used = new Set();
    const wanted = [2, 1, 1];
    for (const width of wanted) {
      for (let tries = 0; tries < 40; tries++) {
        const i = 1 + irnd(ground.length - 2 - width);
        let free = true;
        for (let j = i - 1; j <= i + width + 1; j++) { if (used.has(j)) { free = false; } }
        if (!free) { continue; }
        const h = ground[i];
        for (let j = i; j <= i + width; j++) { ground[j] = h; used.add(j); }
        pads.push({ x0: i * STEP, x1: (i + width) * STEP, y: h, mult: width === 1 ? 4 : 2 });
        break;
      }
    }
  }

  function groundAt(x) {
    const i = clamp(Math.floor(x / STEP), 0, ground.length - 2);
    const t = (x - i * STEP) / STEP;
    return ground[i] + (ground[i + 1] - ground[i]) * clamp(t, 0, 1);
  }

  function resetLander(g) {
    lander = { x: rnd(30, W - 30), y: 26, vx: rnd(-0.6, 0.6), vy: 0 };
    maxFuel = Math.max(260, 620 - g.level * 35);
    fuel = maxFuel;
    sparks = [];
    crashed = false;
  }

  function crash(g) {
    crashed = true;
    for (let i = 0; i < 30; i++) {
      const a = rnd(Math.PI, Math.PI * 2), s = rnd(0.5, 2.5);
      sparks.push({ x: lander.x, y: lander.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(20, 50) });
    }
    sfx('explode');
    Arcade.shake(20);
    Arcade.buzz(200);
    g.lives--;
    if (g.lives <= 0) { Arcade.over(); return; }
    Arcade.banner('CRASHED!', 'LIVES LEFT ' + g.lives, 90);
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'UP: MAIN ENGINE  LEFT/RIGHT: SIDE': '上: メインエンジン 左右: 横',
      'LAND SLOW ON A FLAT PAD': '平らな場所にゆっくり着陸',
      'NICE LANDING +{n}': 'ナイス着陸 +{n}',
    },
    title: 'Moon Lander',
    pad: { dpad: 'all', a: false },
    help: ['UP: MAIN ENGINE  LEFT/RIGHT: SIDE', 'LAND SLOW ON A FLAT PAD'],
    titleColor: C.black,

    init(g) { g.lives = 3; },

    startLevel(g) {
      makeTerrain();
      resetLander(g);
    },

    update(g, k) {
      if (crashed) {
        for (const s of sparks) { s.x += s.vx; s.y += s.vy; s.vy += 0.05; s.life--; }
        sparks = sparks.filter((s) => s.life > 0);
        if (!sparks.length) { resetLander(g); }
        return;
      }
      const gravity = 0.018 + g.level * 0.003;
      thrust = false;
      if (fuel > 0) {
        if (k.held.up || k.held.a) { lander.vy -= gravity + 0.035; fuel -= 1; thrust = true; }
        if (k.held.left) { lander.vx -= 0.025; fuel -= 0.4; }
        if (k.held.right) { lander.vx += 0.025; fuel -= 0.4; }
        fuel = Math.max(0, fuel);
      }
      lander.vy += gravity;
      lander.x += lander.vx;
      lander.y += lander.vy;
      if (lander.x < 6) { lander.x = 6; lander.vx = 0; }
      if (lander.x > W - 6) { lander.x = W - 6; lander.vx = 0; }
      if (lander.y < 14) { lander.y = 14; lander.vy = 0; }

      const feet = lander.y + 6;
      if (feet >= groundAt(lander.x - 5) || feet >= groundAt(lander.x + 5) || feet >= groundAt(lander.x)) {
        const pad = pads.find((p) => lander.x - 5 >= p.x0 && lander.x + 5 <= p.x1);
        if (pad && lander.vy < SAFE_VY && Math.abs(lander.vx) < SAFE_VX) {
          const bonus = 50 * pad.mult * g.level + Math.floor(fuel / 2);
          g.score += bonus;
          sfx('win');
          Arcade.levelUp('NICE LANDING +' + bonus);
        } else {
          crash(g);
        }
      }
    },

    draw(g, d) {
      d.clear(C.black);
      for (let i = 0; i < 40; i++) { d.rect((i * 67) % W, 12 + (i * 41) % 110, 1, 1, i % 4 ? C.gray : C.white); }
      d.circle(210, 40, 12, C.dgray);
      d.circle(214, 37, 12, C.black);
      const poly = ground.map((y, i) => [i * STEP, y]).concat([[W, H], [0, H]]);
      d.fill(poly, '#302838');
      for (let i = 0; i < ground.length - 1; i++) { d.line(i * STEP, ground[i], (i + 1) * STEP, ground[i + 1], C.lgray); }
      for (const p of pads) {
        d.rect(p.x0, p.y - 1, p.x1 - p.x0, 3, C.yellow);
        d.text('X' + p.mult, (p.x0 + p.x1) / 2, p.y + 4, C.yellow, 1, 'center');
      }
      if (!crashed) {
        const x = lander.x, y = lander.y;
        if (thrust && g.frame % 4 < 3) { d.fill([[x - 3, y + 4], [x + 3, y + 4], [x, y + 9 + irnd(4)]], C.orange); }
        d.rect(x - 4, y - 5, 8, 7, C.lgray);
        d.rect(x - 2, y - 4, 4, 3, C.lblue);
        d.line(x - 4, y + 2, x - 6, y + 6, C.lgray);
        d.line(x + 3, y + 2, x + 5, y + 6, C.lgray);
      }
      for (const s of sparks) { d.rect(s.x, s.y, 1, 1, s.life > 25 ? C.yellow : C.orange); }
      d.hud(g);
      d.text('FUEL', 2, 12, C.white);
      d.rect(20, 12, 60, 4, C.dgray);
      d.rect(20, 12, (60 * fuel) / maxFuel, 4, fuel < maxFuel * 0.25 ? C.red : C.lgreen);
      if (!crashed) {
        d.text('VX ' + lander.vx.toFixed(1), W - 60, 12, Math.abs(lander.vx) < SAFE_VX ? C.lgreen : C.red);
        d.text('VY ' + lander.vy.toFixed(1), W - 26, 12, lander.vy < SAFE_VY ? C.lgreen : C.red);
      }
    },
  });
})();
