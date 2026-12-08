/* @title Sky Raider
 * @title_ja スカイレイダー
 * @description Vertical shoot-em-up. Blast enemy waves, collect P to power up your guns and defeat a big boss at the end of every level.
 * @description_ja たてスクロールシューティング。敵をうちおとし、Pを取って武器をパワーアップ。レベルの最後には大きなボスが待っているよ。
 * @categories Shooter, Action, Arcade
 */
(function () {
  const { W, H, C, sfx, rnd, irnd, clamp, hit } = Arcade;

  const PLANE = [
    '......1......',
    '.....121.....',
    '.....131.....',
    '1...11211...1',
    '1111122211111',
    '.11112221111.',
    '....12221....',
    '.....121.....',
    '....11111....',
    '...1.....1...',
  ];
  const PLANE_COLORS = [null, C.lgray, C.white, C.lblue];
  const ENEMY = [
    '1.......1',
    '11.....11',
    '.1122211.',
    '..12321..',
    '...121...',
    '....1....',
  ];

  let player, shots, enemies, bullets, items, booms, clouds, kills, need, boss, power, safe, spawnIn, cooldown;

  function addBoom(x, y, size) {
    booms.push({ x, y, r: 1, max: size, t: 0 });
  }

  function aimAt(e, speed) {
    const a = Math.atan2(player.y - e.y, player.x - e.x);
    bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed });
  }

  function spawnEnemy(g) {
    if (Math.random() < 0.3 + g.level * 0.03) {
      enemies.push({ type: 'gunner', x: rnd(20, W - 20), y: -10, hp: 3, stopY: rnd(40, 100), t: 0, fire: 60 + irnd(60), w: 14, h: 10 });
    } else {
      const x = rnd(20, W - 20);
      enemies.push({ type: 'diver', x, baseX: x, y: -10, hp: 1, t: irnd(100), w: 9, h: 6 });
    }
  }

  function hurt(g) {
    if (safe > 0) { return; }
    addBoom(player.x, player.y, 14);
    sfx('explode');
    Arcade.shake(15);
    Arcade.buzz(150);
    g.lives--;
    power = Math.max(1, power - 1);
    if (g.lives <= 0) { Arcade.over(); } else { safe = 120; bullets = []; }
  }

  function killEnemy(g, e) {
    e.dead = true;
    kills++;
    g.score += e.type === 'gunner' ? 150 : 50;
    addBoom(e.x, e.y, e.type === 'gunner' ? 10 : 7);
    sfx('hit');
    if (e.type === 'gunner' && Math.random() < 0.35) { items.push({ x: e.x, y: e.y }); }
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'HOLD A TO FIRE': 'Aを押しつづけて発射',
      'GET P TO POWER UP': 'Pでパワーアップ',
      'WARNING': 'けいこく',
      'BOSS APPROACHING': 'ボスが来るぞ!',
      'BOSS DOWN! +{n}': 'ボスげきは! +{n}',
    },
    title: 'Sky Raider',
    pad: { dpad: 'all', a: 'FIRE' },
    help: ['HOLD A TO FIRE', 'GET P TO POWER UP'],
    titleColor: C.dblue,

    init(g) {
      g.lives = 3;
      power = 1;
      clouds = Array.from({ length: 8 }, () => ({ x: rnd(0, W), y: rnd(0, H), w: rnd(20, 50) }));
    },

    startLevel(g) {
      player = { x: W / 2, y: H - 30 };
      shots = []; enemies = []; bullets = []; items = []; booms = [];
      kills = 0; need = 20 + g.level * 5; boss = null; safe = 60; spawnIn = 60; cooldown = 0;
    },

    update(g, k) {
      if (k.held.left) { player.x -= 2.3; }
      if (k.held.right) { player.x += 2.3; }
      if (k.held.up) { player.y -= 2.3; }
      if (k.held.down) { player.y += 2.3; }
      player.x = clamp(player.x, 8, W - 8);
      player.y = clamp(player.y, 20, H - 8);
      if (safe > 0) { safe--; }

      if (cooldown > 0) { cooldown--; }
      if ((k.held.a || k.press.a) && cooldown <= 0) {
        cooldown = 8;
        sfx('shoot');
        shots.push({ x: player.x, y: player.y - 8, vx: 0 });
        if (power >= 2) { shots.push({ x: player.x - 5, y: player.y - 4, vx: -0.6 }, { x: player.x + 5, y: player.y - 4, vx: 0.6 }); }
        if (power >= 3) { shots.push({ x: player.x - 7, y: player.y, vx: -1.4 }, { x: player.x + 7, y: player.y, vx: 1.4 }); }
      }
      for (const s of shots) { s.y -= 5; s.x += s.vx; }
      shots = shots.filter((s) => s.y > 0 && s.x > 0 && s.x < W && !s.done);

      // Waves, then the boss
      if (!boss) {
        if (kills < need && --spawnIn <= 0) { spawnEnemy(g); spawnIn = Math.max(14, 50 - g.level * 4 - irnd(20)); }
        if (kills >= need && enemies.length === 0) {
          boss = { x: W / 2, y: -30, hp: 50 + g.level * 20, max: 50 + g.level * 20, t: 0, w: 48, h: 22 };
          Arcade.banner('WARNING', 'BOSS APPROACHING', 80);
        }
      }

      const bulletSpeed = 1.5 + g.level * 0.12;
      for (const e of enemies) {
        e.t++;
        if (e.type === 'diver') {
          e.y += 1.2 + g.level * 0.08;
          e.x = e.baseX + Math.sin(e.t / 18) * 30;
        } else {
          if (e.y < e.stopY) { e.y += 1; } else { e.x += Math.sin(e.t / 40) * 1.2; }
          if (--e.fire <= 0) { aimAt(e, bulletSpeed); e.fire = Math.max(40, 110 - g.level * 8); }
          if (e.t > 900) { e.y += 1.5; }
        }
        if (Math.abs(e.x - player.x) < 9 && Math.abs(e.y - player.y) < 8) { killEnemy(g, e); hurt(g); }
        for (const s of shots) {
          if (!s.done && Math.abs(s.x - e.x) < e.w / 2 + 1 && Math.abs(s.y - e.y) < e.h / 2 + 2) {
            s.done = true;
            if (--e.hp <= 0) { killEnemy(g, e); } else { sfx('bump'); }
          }
        }
      }
      enemies = enemies.filter((e) => !e.dead && e.y < H + 20);

      if (boss) {
        boss.t++;
        if (boss.y < 46) { boss.y += 0.6; } else {
          boss.x = W / 2 + Math.sin(boss.t / 70) * 80;
          if (boss.t % Math.max(40, 80 - g.level * 5) === 0) {
            for (let i = -2; i <= 2; i++) { bullets.push({ x: boss.x, y: boss.y + 10, vx: i * 0.6, vy: bulletSpeed }); }
          }
          if (boss.t % 50 === 25) { aimAt(boss, bulletSpeed + 0.5); }
        }
        for (const s of shots) {
          if (!s.done && Math.abs(s.x - boss.x) < 24 && Math.abs(s.y - boss.y) < 12) {
            s.done = true;
            boss.hp--;
            g.score += 5;
            if (boss.t % 3 === 0) { sfx('bump'); }
          }
        }
        if (Math.abs(boss.x - player.x) < 26 && Math.abs(boss.y - player.y) < 14) { hurt(g); }
        if (boss.hp <= 0) {
          for (let i = 0; i < 6; i++) { addBoom(boss.x + rnd(-20, 20), boss.y + rnd(-10, 10), 16); }
          sfx('explode');
          Arcade.shake(30);
          g.score += 2000 * g.level;
          Arcade.levelUp('BOSS DOWN! +' + 2000 * (g.level));
          return;
        }
      }

      for (const b of bullets) {
        b.x += b.vx; b.y += b.vy;
        if (Math.abs(b.x - player.x) < 4 && Math.abs(b.y - player.y) < 5) { b.done = true; hurt(g); }
      }
      bullets = bullets.filter((b) => !b.done && b.x > -4 && b.x < W + 4 && b.y > -4 && b.y < H + 4);

      for (const it of items) {
        it.y += 0.8;
        if (hit({ x: it.x - 6, y: it.y - 6, w: 12, h: 12 }, { x: player.x - 6, y: player.y - 5, w: 12, h: 10 })) {
          it.done = true;
          sfx('power');
          if (power < 3) { power++; } else { g.score += 500; }
        }
      }
      items = items.filter((it) => !it.done && it.y < H + 8);

      for (const b of booms) { b.t++; b.r = b.t < 8 ? b.t * (b.max / 8) : b.max * (1 - (b.t - 8) / 12); }
      booms = booms.filter((b) => b.t < 20);
      for (const c of clouds) { c.y += 0.8; if (c.y > H + 10) { c.y = -10; c.x = rnd(0, W); } }
    },

    draw(g, d) {
      d.clear('#1050a0');
      for (const c of clouds) { d.rect(c.x, c.y, c.w, 6, '#3070c0'); d.rect(c.x + 6, c.y - 3, c.w - 12, 3, '#3070c0'); }
      for (const it of items) { d.rect(it.x - 6, it.y - 6, 12, 12, C.dred); d.box(it.x - 6, it.y - 6, 12, 12, C.yellow); d.text('P', it.x - 1, it.y - 2, C.yellow); }
      for (const e of enemies) {
        if (e.type === 'diver') { d.spr(ENEMY, e.x - 4, e.y - 3, [null, C.dgreen, C.green, C.lgreen]); } else {
          d.rect(e.x - 7, e.y - 5, 14, 10, C.dred);
          d.rect(e.x - 4, e.y - 3, 8, 6, C.orange);
          d.rect(e.x - 1, e.y + 3, 2, 4, C.lgray);
        }
      }
      if (boss) {
        d.rect(boss.x - 24, boss.y - 10, 48, 20, C.dgray);
        d.rect(boss.x - 20, boss.y - 7, 40, 14, C.gray);
        d.rect(boss.x - 8, boss.y - 4, 16, 8, boss.t % 20 < 10 ? C.red : C.dred);
        d.rect(boss.x - 30, boss.y - 2, 8, 4, C.lgray);
        d.rect(boss.x + 22, boss.y - 2, 8, 4, C.lgray);
        d.rect(40, 12, 176, 3, C.dgray);
        d.rect(40, 12, (176 * boss.hp) / boss.max, 3, C.red);
      }
      for (const s of shots) { d.rect(s.x - 1, s.y - 3, 2, 5, C.yellow); }
      for (const b of bullets) { d.rect(b.x - 1, b.y - 1, 3, 3, g.frame % 6 < 3 ? C.pink : C.white); }
      if (safe <= 0 || (g.frame >> 2) % 2) { d.spr(PLANE, player.x - 6, player.y - 5, PLANE_COLORS); }
      for (const b of booms) { d.circle(b.x, b.y, b.r, b.t < 6 ? C.white : b.t < 12 ? C.yellow : C.orange); }
      d.hud(g);
      d.text('PWR ' + power, 2, 230, C.yellow);
      if (!boss) { d.text('LEFT ' + Math.max(0, need - kills), W - 2, 230, C.white, 1, 'right'); }
    },
  });
})();
