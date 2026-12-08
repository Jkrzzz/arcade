/* @title Target Range
 * @title_ja クレー射撃
 * @description Clay disc shooting. Move the crosshair and hit the flying discs with only three shots per round. Hit enough of the ten to pass the level.
 * @description_ja クレー射撃ゲーム。照準を動かして、飛んでくるお皿を撃とう。1ラウンド3発まで。10枚のうち決まった数を当てればレベルクリア。
 * @categories Shooter, Sports, Casual
 */
(function () {
  const { W, H, C, sfx, rnd, clamp } = Arcade;
  const PER_LEVEL = 10;

  let cross, discs, launched, hits, tally, ammo, nextRound, flash, pieces;

  function needed(g) { return Math.min(9, 5 + Math.ceil(g.level / 2)); }

  function launchRound(g) {
    const count = Math.min(2, PER_LEVEL - launched);
    discs = [];
    for (let i = 0; i < count; i++) {
      const fromLeft = Math.random() < 0.5;
      const speed = 1 + g.level * 0.08;
      discs.push({
        x: fromLeft ? -4 : W + 4, y: rnd(170, 200),
        vx: (fromLeft ? 1 : -1) * rnd(1.3, 2.1) * speed, vy: -rnd(3, 4) * Math.sqrt(speed), spin: 0,
      });
    }
    launched += count;
    ammo = 3;
    sfx('select');
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'MOVE THE SIGHT, A: SHOOT': '照準を動かして A: 撃つ',
      '3 SHOTS PER ROUND': '1ラウンド3発',
      'HITS {a}/{b}  BONUS +{c}': '命中 {a}/{b}  ボーナス +{c}',
      'ONLY {n} HITS': '命中 {n}まいだけ',
    },
    title: 'Target Range',
    pad: { dpad: 'all', a: 'FIRE' },
    help: ['MOVE THE SIGHT, A: SHOOT', '3 SHOTS PER ROUND'],
    titleColor: C.dgreen,

    init(g) { g.lives = null; },

    startLevel() {
      cross = { x: W / 2, y: 100, v: 0 };
      discs = []; pieces = [];
      launched = 0; hits = 0; tally = [];
      ammo = 0; nextRound = 60; flash = 0;
    },

    update(g, k) {
      const h = k.held;
      const moving = h.left || h.right || h.up || h.down;
      cross.v = moving ? Math.min(4.2, cross.v + 0.3) : 0;
      if (h.left) { cross.x -= cross.v; }
      if (h.right) { cross.x += cross.v; }
      if (h.up) { cross.y -= cross.v; }
      if (h.down) { cross.y += cross.v; }
      cross.x = clamp(cross.x, 4, W - 4);
      cross.y = clamp(cross.y, 14, 200);
      if (flash > 0) { flash--; }

      if (!discs.length) {
        if (launched >= PER_LEVEL) {
          if (hits >= needed(g)) {
            const bonus = 200 * (hits - needed(g)) + 500;
            g.score += bonus;
            Arcade.levelUp('HITS ' + hits + '/' + PER_LEVEL + '  BONUS +' + bonus);
          } else {
            Arcade.over('ONLY ' + hits + ' HITS');
          }
          return;
        }
        if (--nextRound <= 0) { launchRound(g); nextRound = 50; }
      }

      if (k.press.a && discs.length && ammo > 0) {
        ammo--;
        flash = 4;
        sfx('shoot');
        const target = discs.find((dsc) => Math.hypot(dsc.x - cross.x, dsc.y - cross.y) < 8);
        if (target) {
          target.hit = true;
          hits++;
          tally.push(true);
          g.score += 100 * g.level + Math.round(Math.abs(target.vx) * 20);
          sfx('explode');
          for (let i = 0; i < 10; i++) { pieces.push({ x: target.x, y: target.y, vx: rnd(-2, 2), vy: rnd(-2, 1), t: 30 }); }
        }
      }

      for (const dsc of discs) {
        dsc.x += dsc.vx; dsc.y += dsc.vy; dsc.vy += 0.035; dsc.spin++;
        if (!dsc.hit && (dsc.x < -12 || dsc.x > W + 12 || dsc.y > H + 10)) { dsc.gone = true; tally.push(false); sfx('bump'); }
      }
      discs = discs.filter((dsc) => !dsc.hit && !dsc.gone);
      if (!discs.length && ammo > 0) { ammo = 0; }
      for (const p of pieces) { p.x += p.vx; p.y += p.vy; p.vy += 0.15; p.t--; }
      pieces = pieces.filter((p) => p.t > 0);
    },

    draw(g, d) {
      d.clear(flash > 2 ? C.white : C.sky);
      for (let x = 0; x < W; x += 4) { const y = 160 + Math.sin(x / 25) * 10; d.rect(x, y, 4, 60, '#58a848'); }
      d.rect(0, 200, W, 40, C.green);
      for (let x = 10; x < W; x += 40) { d.rect(x, 186, 6, 14, C.dbrown); d.circle(x + 3, 182, 9, C.dgreen); }
      for (const dsc of discs) {
        const w = 5 + Math.abs(Math.sin(dsc.spin / 6)) * 2;
        d.rect(dsc.x - w, dsc.y - 2, w * 2, 4, C.orange);
        d.rect(dsc.x - w + 1, dsc.y - 2, w * 2 - 2, 1, C.cream);
      }
      for (const p of pieces) { d.rect(p.x, p.y, 2, 2, C.orange); }
      d.ring(cross.x, cross.y, 6, C.red);
      d.rect(cross.x - 9, cross.y, 5, 1, C.red);
      d.rect(cross.x + 5, cross.y, 5, 1, C.red);
      d.rect(cross.x, cross.y - 9, 1, 5, C.red);
      d.rect(cross.x, cross.y + 5, 1, 5, C.red);
      d.rect(0, 216, W, 24, C.black);
      for (let i = 0; i < PER_LEVEL; i++) {
        const color = i < tally.length ? (tally[i] ? C.lgreen : C.red) : C.dgray;
        d.rect(8 + i * 12, 222, 9, 9, color);
      }
      d.text('NEED ' + needed(g), 136, 225, C.white);
      for (let i = 0; i < ammo; i++) { d.rect(W - 14 - i * 8, 221, 5, 11, C.yellow); d.rect(W - 14 - i * 8, 221, 5, 3, C.red); }
      d.hud(g);
    },
  });
})();
