/* @title Cave Flyer
 * @title_ja どうくつフライヤー
 * @description Hold the button to climb, let go to drop. Steer your little copter through an endless twisting cave that keeps getting narrower.
 * @description_ja ボタンを押すと上昇、はなすと下降。どんどんせまくなる、くねくねの洞窟を小さなヘリで進もう。
 * @categories Action, Casual, Arcade
 */
(function () {
  const { W, H, C, sfx, rnd, clamp, hit } = Arcade;
  const COLW = 4, COLS = W / COLW + 2, LEVEL_DIST = 3000;

  const COPTER = [
    '11111111..',
    '....1.....',
    '.22222....',
    '2233322..2',
    '2222222222',
    '.22222...2',
    '.1...1....',
    '11111111..',
  ];

  let cave, offset, obstacles, player, center, drift, gap, targetGap, travelled, sinceObstacle, trail, scoreAcc;

  function nextColumn() {
    drift = clamp(drift + rnd(-0.4, 0.4), -2.2, 2.2);
    center += drift;
    const min = 14 + gap / 2, max = H - 4 - gap / 2;
    if (center < min) { center = min; drift = Math.abs(drift); }
    if (center > max) { center = max; drift = -Math.abs(drift); }
    if (gap > targetGap) { gap -= 0.25; }
    return { top: center - gap / 2, bot: center + gap / 2 };
  }

  function resetCave() {
    center = H / 2 + 6;
    drift = 0;
    gap = 150;
    cave = [];
    for (let i = 0; i < COLS; i++) { cave.push(nextColumn()); }
    offset = 0;
    obstacles = [];
    sinceObstacle = 0;
    trail = [];
    player = { x: 60, y: center, vy: 0 };
  }

  function crash(g) {
    sfx('explode');
    Arcade.shake(18);
    Arcade.buzz(180);
    g.lives--;
    if (g.lives <= 0) { Arcade.over(); return; }
    resetCave();
    Arcade.banner('CRASH!', 'LIVES LEFT ' + g.lives, 70);
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'HOLD A (OR UP) TO CLIMB': 'A(または上)を押して上昇',
      'LET GO TO DROP': 'はなすと下降',
      'TIGHTER CAVE AHEAD': '洞窟がせまくなるぞ',
    },
    title: 'Cave Flyer',
    pad: { dpad: false, a: 'UP' },
    help: ['HOLD A (OR UP) TO CLIMB', 'LET GO TO DROP'],
    titleColor: C.dbrown,

    init(g) { g.lives = 3; scoreAcc = 0; },

    startLevel(g) {
      targetGap = Math.max(58, 124 - g.level * 8);
      travelled = 0;
      resetCave();
    },

    update(g, k) {
      const speed = 2 + g.level * 0.25;
      offset += speed;
      while (offset >= COLW) {
        offset -= COLW;
        cave.shift();
        cave.push(nextColumn());
      }

      sinceObstacle += speed;
      if (g.level >= 2 && sinceObstacle > Math.max(90, 170 - g.level * 8)) {
        sinceObstacle = 0;
        obstacles.push({ x: W + 4, y: center - 12 + rnd(-gap / 5, gap / 5), w: 8, h: 24 });
      }
      for (const o of obstacles) { o.x -= speed; }
      obstacles = obstacles.filter((o) => o.x > -10);

      if (k.held.a || k.held.up) { player.vy -= 0.34; } else { player.vy += 0.22; }
      player.vy = clamp(player.vy, -3.2, 3.2);
      player.y += player.vy;
      if (g.frame % 3 === 0) { trail.push({ x: player.x - 6, y: player.y }); }
      for (const t of trail) { t.x -= speed; }
      trail = trail.filter((t) => t.x > 0);

      const box = { x: player.x - 4, y: player.y - 3, w: 9, h: 7 };
      const first = Math.floor((box.x + offset) / COLW);
      for (let i = first; i <= first + 3; i++) {
        const col = cave[i];
        if (col && (box.y < col.top || box.y + box.h > col.bot)) { crash(g); return; }
      }
      if (obstacles.some((o) => hit(box, o))) { crash(g); return; }

      travelled += speed;
      scoreAcc += speed;
      while (scoreAcc >= 8) { scoreAcc -= 8; g.score++; }
      if (travelled >= LEVEL_DIST) {
        g.score += 200 * g.level;
        Arcade.levelUp('TIGHTER CAVE AHEAD');
      }
    },

    draw(g, d) {
      d.clear('#100818');
      cave.forEach((col, i) => {
        const x = i * COLW - offset;
        d.rect(x, 0, COLW, col.top, C.dbrown);
        d.rect(x, col.top - 2, COLW, 2, C.brown);
        d.rect(x, col.bot, COLW, H - col.bot, C.dbrown);
        d.rect(x, col.bot, COLW, 2, C.brown);
      });
      for (const o of obstacles) { d.rect(o.x, o.y, o.w, o.h, C.gray); d.rect(o.x, o.y, o.w, 2, C.lgray); }
      for (const t of trail) { d.rect(t.x, t.y, 2, 2, C.dgray); }
      d.spr(COPTER, player.x - 5, player.y - 4, [null, C.lgray, C.red, C.lblue]);
      d.hud(g);
      d.rect(0, 9, (W * travelled) / LEVEL_DIST, 2, C.lgreen);
    },
  });
})();
