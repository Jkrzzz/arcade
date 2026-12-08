/* @title Tower Climb
 * @title_ja タワークライム
 * @description Bounce higher and higher on floating platforms. Watch out for platforms that slide or crumble. Every 2000 metres is a new level.
 * @description_ja うかぶ足場でどんどん高くはねよう。すべる足場やくずれる足場に気をつけて。2000メートルごとに次のレベルへ。
 * @categories Platformer, Casual, Arcade
 */
(function () {
  const { W, H, C, sfx, rnd, irnd } = Arcade;
  const LEVEL_HEIGHT = 2000;
  const THEMES = [
    ['#183060', C.lgreen], ['#402060', C.pink], ['#203818', C.yellow], ['#481818', C.orange], ['#102030', C.cyan],
  ];

  let player, platforms, camY, highest, nextLevelAt, topY, coins;

  function addPlatform(g, y) {
    const r = Math.random();
    const type = g.level >= 3 && r < 0.18 ? 'crumble' : g.level >= 2 && r < 0.4 ? 'move' : r < 0.47 ? 'spring' : 'normal';
    platforms.push({ x: rnd(4, W - 40), y, w: 36, type, vx: type === 'move' ? (Math.random() < 0.5 ? -1 : 1) * (0.6 + g.level * 0.1) : 0, broken: false });
    if (Math.random() < 0.15) { coins.push({ x: rnd(10, W - 10), y: y - 20 }); }
  }

  function fillUp(g) {
    const gapMax = Math.min(88, 40 + g.level * 6);
    while (topY > camY - 40) {
      topY -= rnd(26, gapMax);
      addPlatform(g, topY);
    }
  }

  function respawn() {
    const y = camY + H - 30;
    platforms.push({ x: W / 2 - 24, y, w: 48, type: 'normal', vx: 0, broken: false });
    player.x = W / 2; player.y = y - 12; player.vy = -7;
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'LEFT/RIGHT: STEER': '左右: いどう',
      'YOU BOUNCE BY YOURSELF': '自動でジャンプするよ',
      'FELL!': '落ちた!',
      'HIGHER AND HARDER': 'もっと高く もっと難しく',
    },
    title: 'Tower Climb',
    pad: { dpad: 'h', a: false },
    help: ['LEFT/RIGHT: STEER', 'YOU BOUNCE BY YOURSELF'],
    titleColor: '#183060',

    init(g) {
      g.lives = 3;
      player = { x: W / 2, y: H - 40, vx: 0, vy: -7, face: 1 };
      platforms = [{ x: W / 2 - 30, y: H - 20, w: 60, type: 'normal', vx: 0, broken: false }];
      coins = [];
      camY = 0; highest = 0; topY = H - 20;
      nextLevelAt = LEVEL_HEIGHT;
    },

    startLevel(g) { fillUp(g); },

    update(g, k) {
      if (k.held.left) { player.vx = Math.max(player.vx - 0.35, -2.8); player.face = -1; }
      else if (k.held.right) { player.vx = Math.min(player.vx + 0.35, 2.8); player.face = 1; }
      else { player.vx *= 0.9; }
      player.x += player.vx;
      if (player.x < -6) { player.x = W + 6; } else if (player.x > W + 6) { player.x = -6; }

      const prevBottom = player.y + 6;
      player.vy = Math.min(player.vy + 0.25, 7);
      player.y += player.vy;

      for (const p of platforms) {
        if (p.type === 'move') { p.x += p.vx; if (p.x < 0 || p.x + p.w > W) { p.vx = -p.vx; } }
        if (p.broken) { p.y += 3; continue; }
        const bottom = player.y + 6;
        if (player.vy > 0 && prevBottom <= p.y && bottom >= p.y && player.x + 4 > p.x && player.x - 4 < p.x + p.w) {
          if (p.type === 'crumble') { p.broken = true; sfx('drop'); continue; }
          player.y = p.y - 6;
          player.vy = p.type === 'spring' ? -10.5 : -7;
          sfx(p.type === 'spring' ? 'power' : 'jump');
        }
      }
      for (const c of coins) {
        if (Math.abs(c.x - player.x) < 8 && Math.abs(c.y - player.y) < 9) { c.got = true; g.score += 100; sfx('coin'); }
      }

      if (player.y < camY + 90) { camY = player.y - 90; }
      const climbed = Math.floor((H - player.y) / 4);
      if (climbed > highest) { g.score += (climbed - highest); highest = climbed; }
      platforms = platforms.filter((p) => p.y < camY + H + 40);
      coins = coins.filter((c) => !c.got && c.y < camY + H + 20);
      fillUp(g);

      if (player.y > camY + H + 20) {
        sfx('die');
        Arcade.buzz(150);
        g.lives--;
        if (g.lives <= 0) { Arcade.over(); return; }
        respawn();
        Arcade.banner('FELL!', 'LIVES LEFT ' + g.lives, 60);
        return;
      }
      if (highest * 4 >= nextLevelAt) {
        nextLevelAt += LEVEL_HEIGHT;
        g.score += 500 * g.level;
        Arcade.levelUp('HIGHER AND HARDER');
      }
    },

    draw(g, d) {
      const [sky, accent] = THEMES[(g.level - 1) % THEMES.length];
      d.clear(sky);
      for (let i = 0; i < 30; i++) {
        const y = ((i * 53 - camY * 0.3) % H + H) % H;
        d.rect((i * 89) % W, y, 1, 1, C.lgray);
      }
      for (const p of platforms) {
        const y = p.y - camY;
        const color = p.type === 'crumble' ? C.brown : p.type === 'move' ? C.lblue : p.type === 'spring' ? accent : C.lgreen;
        d.rect(p.x, y, p.w, 5, color);
        d.rect(p.x, y, p.w, 1, C.white);
        if (p.type === 'spring') { d.rect(p.x + p.w / 2 - 4, y - 4, 8, 4, C.lgray); }
        if (p.type === 'crumble') { d.rect(p.x + 10, y + 1, 1, 4, C.dbrown); d.rect(p.x + 24, y + 1, 1, 4, C.dbrown); }
      }
      for (const c of coins) { d.circle(c.x, c.y - camY, 3, C.yellow); }
      const x = player.x, y = player.y - camY;
      d.rect(x - 4, y - 6, 9, 9, C.white);
      d.rect(x - 4, y - 6, 9, 2, C.red);
      d.rect(x + (player.face > 0 ? 1 : -2), y - 3, 2, 2, C.black);
      d.rect(x - 4, y + 3, 3, 3, C.dgray);
      d.rect(x + 2, y + 3, 3, 3, C.dgray);
      d.hud(g);
      d.text((highest * 4) + ' M', W - 2, 12, C.white, 1, 'right');
    },
  });
})();
