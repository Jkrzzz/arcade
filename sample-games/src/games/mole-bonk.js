/* @title Mole Bonk
 * @title_ja もぐらたたき
 * @description Moles pop out of nine holes. Move the hammer and bonk them before they hide. Gold moles score big; never hit the bombs!
 * @description_ja 9つの穴からもぐらが顔を出すよ。ハンマーを動かして、かくれる前にたたこう。金のもぐらは高得点。ばくだんはたたかないで！
 * @categories Casual, Arcade
 */
(function () {
  const { C, sfx, irnd } = Arcade;
  const XS = [64, 128, 192], YS = [76, 132, 188];

  let holes, cursor, spawnIn, hits, need, swing, pops;

  function upTime(g) { return Math.max(36, 100 - g.level * 8); }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'MOVE THE HAMMER, A: BONK': 'ハンマーを動かして A: たたく',
      'GOLD = BONUS, DO NOT HIT BOMBS': '金はボーナス ばくだんはダメ',
      'QUICKER MOLES': 'もぐらが速くなるぞ',
    },
    title: 'Mole Bonk',
    pad: { dpad: 'all', a: 'BONK' },
    help: ['MOVE THE HAMMER, A: BONK', 'GOLD = BONUS, DO NOT HIT BOMBS'],
    titleColor: C.dgreen,

    init(g) { g.lives = 5; },

    startLevel(g) {
      holes = Array.from({ length: 9 }, () => ({ up: 0, type: 'mole' }));
      cursor = { x: 1, y: 1 };
      spawnIn = 40; hits = 0; need = 12 + g.level * 3; swing = 0; pops = [];
    },

    update(g, k) {
      const r = k.repeat;
      if (r.left) { cursor.x = Math.max(0, cursor.x - 1); }
      if (r.right) { cursor.x = Math.min(2, cursor.x + 1); }
      if (r.up) { cursor.y = Math.max(0, cursor.y - 1); }
      if (r.down) { cursor.y = Math.min(2, cursor.y + 1); }
      if (swing > 0) { swing--; }
      for (const p of pops) { p.t++; p.y -= 0.6; }
      pops = pops.filter((p) => p.t < 30);

      if (--spawnIn <= 0) {
        const free = holes.map((h, i) => (h.up ? -1 : i)).filter((i) => i >= 0);
        if (free.length) {
          const h = holes[free[irnd(free.length)]];
          const roll = Math.random();
          h.type = g.level >= 2 && roll < 0.15 ? 'bomb' : roll > 0.92 ? 'gold' : 'mole';
          h.up = upTime(g);
          h.max = h.up;
        }
        spawnIn = Math.max(14, 50 - g.level * 4 - irnd(20));
      }

      for (let i = 0; i < 9; i++) {
        const h = holes[i];
        if (h.up > 0 && --h.up === 0 && h.type === 'mole') {
          sfx('bump');
          g.lives--;
          pops.push({ x: XS[i % 3], y: YS[Math.floor(i / 3)] - 20, t: 0, text: 'MISS', color: C.red });
          if (g.lives <= 0) { Arcade.over(); return; }
        }
      }

      if (k.press.a) {
        swing = 8;
        const i = cursor.y * 3 + cursor.x;
        const h = holes[i];
        const x = XS[cursor.x], y = YS[cursor.y] - 20;
        if (h.up > 0) {
          h.up = 0;
          if (h.type === 'bomb') {
            sfx('explode');
            Arcade.shake(15);
            Arcade.buzz(200);
            g.lives--;
            pops.push({ x, y, t: 0, text: 'BOOM', color: C.red });
            if (g.lives <= 0) { Arcade.over(); return; }
          } else {
            const points = (h.type === 'gold' ? 100 : 10) * g.level;
            g.score += points;
            hits++;
            pops.push({ x, y, t: 0, text: '+' + points, color: C.yellow });
            sfx(h.type === 'gold' ? 'power' : 'hit');
          }
        } else {
          sfx('drop');
        }
      }

      if (hits >= need) {
        g.score += 300 * g.level;
        Arcade.levelUp('QUICKER MOLES');
      }
    },

    draw(g, d) {
      d.clear(C.green);
      for (let i = 0; i < 40; i++) { d.rect((i * 61) % 256, 20 + (i * 37) % 220, 2, 3, C.dgreen); }
      for (let i = 0; i < 9; i++) {
        const x = XS[i % 3], y = YS[Math.floor(i / 3)];
        const h = holes[i];
        if (h.up > 0) {
          const rise = Math.min(1, Math.min(h.max - h.up, h.up) / 8);
          const top = y - 4 - rise * 22;
          if (h.type === 'bomb') {
            d.circle(x, top + 10, 10, C.black);
            d.rect(x - 1, top - 4, 2, 5, C.gray);
            d.rect(x - 1, top - 6, 2, 2, (g.frame >> 2) % 2 ? C.red : C.yellow);
          } else {
            const fur = h.type === 'gold' ? C.yellow : C.brown;
            d.rect(x - 10, top, 20, 26, fur);
            d.rect(x - 8, top - 2, 16, 4, fur);
            d.rect(x - 6, top + 6, 3, 3, C.black);
            d.rect(x + 3, top + 6, 3, 3, C.black);
            d.rect(x - 3, top + 11, 6, 4, C.pink);
            d.rect(x - 2, top + 15, 4, 3, C.white);
          }
        }
        d.rect(x - 22, y, 44, 14, C.dbrown);
        d.rect(x - 24, y + 4, 48, 10, '#2a1800');
        d.rect(x - 22, y + 14, 44, 30, C.green);
      }
      const hx = XS[cursor.x], hy = YS[cursor.y] - 34;
      const down = swing > 4 ? 12 : 0;
      d.rect(hx + 10, hy - 8 + down, 4, 26, C.cream);
      d.rect(hx - 2, hy - 14 + down, 26, 12, C.lgray);
      d.rect(hx - 2, hy - 14 + down, 26, 2, C.white);
      d.box(XS[cursor.x] - 26, YS[cursor.y] - 2, 52, 20, C.yellow);
      for (const p of pops) { d.textS(p.text, p.x, p.y, p.color, 1, 'center'); }
      d.hud(g);
      d.text('BONKS ' + hits + '/' + need, 128, 14, C.white, 1, 'center');
    },
  });
})();
