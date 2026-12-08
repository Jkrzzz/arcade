/* @title Deep Diver
 * @title_ja ディープダイバー
 * @description Pilot a mini sub, collect pearls from the sea floor and fire torpedoes at sharks. Surface to refill your oxygen before it runs out.
 * @description_ja 小さな潜水艦で海の底の真珠を集め、サメに魚雷を撃とう。酸素がなくなる前に海面にもどって補給しよう。
 * @categories Action, Arcade, Casual
 */
(function () {
  const { W, C, sfx, rnd, clamp, hit } = Arcade;
  const SURFACE = 40, SEABED = 222;
  const SUB = [
    '....11......',
    '....11......',
    '.2222222222.',
    '22233223322.',
    '222222222222',
    '.2222222222.',
  ];

  let sub, oxygen, pearls, sharks, jellies, torps, bubbles, collected, need, safe, cooldown;

  function newPearl() {
    return { x: rnd(16, W - 16), y: SEABED - 6 };
  }

  function newShark(g, side) {
    const fromLeft = side === undefined ? Math.random() < 0.5 : side;
    return { x: fromLeft ? -20 : W + 20, y: rnd(SURFACE + 24, SEABED - 20), vx: (fromLeft ? 1 : -1) * (0.7 + g.level * 0.15 + rnd(0, 0.5)), wait: 0 };
  }

  function die(g) {
    sfx('die');
    Arcade.shake(12);
    Arcade.buzz(150);
    g.lives--;
    if (g.lives <= 0) { Arcade.over(); return; }
    sub = { x: W / 2, y: SURFACE + 4, face: 1 };
    oxygen = 100;
    safe = 120;
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'COLLECT PEARLS, A: TORPEDO': '真珠を集めよう A: 魚雷',
      'SURFACE FOR OXYGEN': '海面で酸素を補給',
      'MORE SHARKS BELOW': 'サメがふえるぞ',
    },
    title: 'Deep Diver',
    pad: { dpad: 'all', a: 'FIRE' },
    help: ['COLLECT PEARLS, A: TORPEDO', 'SURFACE FOR OXYGEN'],
    titleColor: C.dblue,

    init(g) { g.lives = 3; },

    startLevel(g) {
      sub = { x: W / 2, y: SURFACE + 4, face: 1 };
      oxygen = 100; safe = 60; cooldown = 0;
      collected = 0; need = 5 + g.level * 2;
      pearls = [newPearl(), newPearl(), newPearl()];
      sharks = Array.from({ length: 2 + g.level }, (_, i) => Object.assign(newShark(g), { wait: i * 90 }));
      jellies = Array.from({ length: Math.floor(g.level / 2) }, () => ({ x: rnd(30, W - 30), base: rnd(90, 180), t: rnd(0, 100) }));
      torps = []; bubbles = [];
    },

    update(g, k) {
      if (k.held.left) { sub.x -= 1.6; sub.face = -1; }
      if (k.held.right) { sub.x += 1.6; sub.face = 1; }
      if (k.held.up) { sub.y -= 1.6; }
      if (k.held.down) { sub.y += 1.6; }
      sub.x = clamp(sub.x, 8, W - 8);
      sub.y = clamp(sub.y, SURFACE, SEABED - 8);
      if (safe > 0) { safe--; }

      if (sub.y <= SURFACE + 2) { oxygen = Math.min(100, oxygen + 1); } else { oxygen -= 0.045 + g.level * 0.004; }
      if (oxygen <= 0) { die(g); return; }
      if (g.frame % 20 === 0 && sub.y > SURFACE + 4) { bubbles.push({ x: sub.x - sub.face * 6, y: sub.y - 2 }); }
      for (const b of bubbles) { b.y -= 0.6; b.x += Math.sin(b.y / 6) * 0.3; }
      bubbles = bubbles.filter((b) => b.y > SURFACE);

      if (cooldown > 0) { cooldown--; }
      if (k.press.a && cooldown <= 0) {
        cooldown = 30;
        torps.push({ x: sub.x + sub.face * 8, y: sub.y + 1, vx: sub.face * 3.5 });
        sfx('shoot');
      }
      for (const t of torps) { t.x += t.vx; }

      const box = { x: sub.x - 6, y: sub.y - 2, w: 12, h: 6 };
      for (const p of pearls) {
        if (hit(box, { x: p.x - 4, y: p.y - 4, w: 8, h: 8 })) {
          p.got = true;
          collected++;
          g.score += 100 * g.level;
          sfx('coin');
        }
      }
      pearls = pearls.filter((p) => !p.got);
      while (pearls.length < 3) { pearls.push(newPearl()); }

      for (const s of sharks) {
        if (s.wait > 0) { s.wait--; continue; }
        s.x += s.vx;
        if (s.x < -30 || s.x > W + 30) { Object.assign(s, newShark(g, s.vx < 0)); }
        const sbox = { x: s.x - 10, y: s.y - 3, w: 20, h: 7 };
        for (const t of torps) {
          if (!t.done && hit({ x: t.x - 3, y: t.y - 1, w: 6, h: 3 }, sbox)) {
            t.done = true;
            g.score += 50;
            sfx('hit');
            Object.assign(s, newShark(g), { wait: 120 });
          }
        }
        if (safe <= 0 && s.wait <= 0 && hit(box, sbox)) { die(g); return; }
      }
      for (const j of jellies) {
        j.t++;
        j.y = j.base + Math.sin(j.t / 40) * 30;
        j.x += Math.sin(j.t / 90) * 0.3;
        for (const t of torps) {
          if (!t.done && Math.abs(t.x - j.x) < 7 && Math.abs(t.y - j.y) < 7) { t.done = true; g.score += 30; j.base = rnd(90, 180); j.x = rnd(30, W - 30); }
        }
        if (safe <= 0 && Math.abs(sub.x - j.x) < 10 && Math.abs(sub.y - j.y) < 8) { die(g); return; }
      }
      torps = torps.filter((t) => !t.done && t.x > -10 && t.x < W + 10);

      if (collected >= need) {
        g.score += 500 * g.level;
        Arcade.levelUp('MORE SHARKS BELOW');
      }
    },

    draw(g, d) {
      d.rect(0, 0, W, SURFACE, C.sky);
      ['#0070c0', '#0058a8', '#004890', '#003878', '#002860', '#001848'].forEach((c, i) => d.rect(0, SURFACE + i * 32, W, 32, c));
      for (let x = 0; x < W; x += 8) { d.rect(x, SURFACE - 1 + ((x / 8 + (g.frame >> 4)) % 2), 8, 2, C.white); }
      d.rect(0, SEABED, W, 18, '#c8a060');
      for (let x = 6; x < W; x += 28) {
        const sway = Math.round(Math.sin((g.frame + x * 3) / 30) * 2);
        d.rect(x + sway, SEABED - 14, 2, 14, C.green);
        d.rect(x + 3 - sway, SEABED - 9, 2, 9, C.dgreen);
      }
      for (const p of pearls) {
        d.rect(p.x - 5, p.y, 10, 4, C.pink);
        d.circle(p.x, p.y, 2.5, C.white);
      }
      for (const j of jellies) {
        d.circle(j.x, j.y, 5, C.pink);
        for (let i = -3; i <= 3; i += 2) { d.rect(j.x + i, j.y + 3, 1, 5 + ((g.frame >> 3) + i) % 3, C.pink); }
      }
      for (const s of sharks) {
        if (s.wait > 0) { continue; }
        const f = s.vx > 0 ? 1 : -1;
        d.fill([[s.x - 10 * f, s.y], [s.x + 10 * f, s.y - 1], [s.x + 7 * f, s.y + 3], [s.x - 8 * f, s.y + 3]], C.lgray);
        d.fill([[s.x - 1, s.y - 1], [s.x - 4 * f, s.y - 6], [s.x + 3 * f, s.y - 1]], C.gray);
        d.fill([[s.x - 10 * f, s.y + 1], [s.x - 14 * f, s.y - 4], [s.x - 14 * f, s.y + 5]], C.gray);
        d.rect(s.x + 6 * f, s.y, 1, 1, C.black);
      }
      for (const t of torps) { d.rect(t.x - 3, t.y, 6, 2, C.yellow); }
      for (const b of bubbles) { d.ring(b.x, b.y, 1.5, C.sky); }
      if (safe <= 0 || (g.frame >> 2) % 2) { d.spr(SUB, sub.x - 6, sub.y - 4, [null, C.gray, C.yellow, C.lblue], 1, sub.face < 0); }
      d.hud(g);
      d.text('O2', 2, 12, C.white);
      d.rect(12, 12, 50, 4, C.dgray);
      d.rect(12, 12, oxygen / 2, 4, oxygen < 25 ? C.red : C.lgreen);
      d.text('PEARLS ' + collected + '/' + need, W - 2, 12, C.white, 1, 'right');
    },
  });
})();
