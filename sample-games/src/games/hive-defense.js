/* @title Hive Defense
 * @title_ja ハイブディフェンス
 * @description A swarm of robo-bees marches down. Shoot them all before they land; watch out for divers that swoop at your cannon.
 * @description_ja ロボバチの大群がせまってくる。着地する前にぜんぶ撃ちおとそう。急降下してくるハチに気をつけて！
 * @categories Shooter, Arcade, Retro
 */
(function () {
  const { W, H, C, sfx, rnd, irnd, clamp } = Arcade;
  const COLS = 8, ROWS = 5, SX = 22, SY = 16;

  const BEE = [
    ['..11.11..', '.1221221.', '..11111..', '.1131311.', '..11111..', '.1.1.1.1.'],
    ['..11.11..', '.2211122.', '..11111..', '.1131311.', '..11111..', '1.1.1.1.1'],
  ];
  const TYPE_COLORS = [C.lgreen, C.lblue, C.pink];
  const CANNON = ['.....1.....', '....111....', '.111111111.', '11122222111', '11111111111'];

  let player, shots, bugs, bullets, form, booms, safe;

  function slot(b) {
    return { x: form.x + b.c * SX, y: form.y + b.r * SY };
  }

  function hurt(g) {
    if (safe > 0) { return; }
    booms.push({ x: player.x, y: player.y, t: 0, big: true });
    sfx('explode');
    Arcade.shake(15);
    Arcade.buzz(150);
    g.lives--;
    bullets = [];
    if (g.lives <= 0) { Arcade.over(); } else { safe = 120; }
  }

  function kill(g, b) {
    b.alive = false;
    g.score += [30, 50, 80][b.type] * (b.mode === 'form' ? 1 : 2);
    booms.push({ x: b.x, y: b.y, t: 0 });
    sfx('hit');
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'SHOOT EVERY BEE': 'ハチをぜんぶ撃とう',
      'DIVERS SCORE DOUBLE': '急降下するハチは2倍の点',
      'INVADED!': 'しんりゃくされた!',
      'HIVE CLEARED +1000': 'ハチの巣クリア +1000',
    },
    title: 'Hive Defense',
    pad: { dpad: 'h', a: 'FIRE' },
    help: ['SHOOT EVERY BEE', 'DIVERS SCORE DOUBLE'],

    init(g) { g.lives = 3; },

    startLevel(g) {
      player = { x: W / 2, y: H - 14 };
      shots = []; bullets = []; booms = []; safe = 60;
      bugs = [];
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          bugs.push({ c, r, alive: true, mode: 'form', type: r === 0 ? 2 : r < 3 ? 1 : 0, x: 0, y: 0, vx: 0 });
        }
      }
      form = { x: 40, y: 26 + Math.min(g.level - 1, 6) * 5, dir: 1 };
      bugs.forEach((b) => Object.assign(b, slot(b)));
    },

    update(g, k) {
      if (k.held.left) { player.x -= 2.5; }
      if (k.held.right) { player.x += 2.5; }
      player.x = clamp(player.x, 8, W - 8);
      if (safe > 0) { safe--; }
      if (k.press.a && shots.length < 2) { shots.push({ x: player.x, y: player.y - 6 }); sfx('shoot'); }
      for (const s of shots) { s.y -= 4.5; }

      const alive = bugs.filter((b) => b.alive);
      const inForm = alive.filter((b) => b.mode === 'form');
      const speed = 0.3 + g.level * 0.05 + (1 - alive.length / bugs.length) * 1.3;
      form.x += form.dir * speed;
      if (inForm.length) {
        const minX = Math.min(...inForm.map((b) => slot(b).x));
        const maxX = Math.max(...inForm.map((b) => slot(b).x));
        if ((form.dir > 0 && maxX > W - 12) || (form.dir < 0 && minX < 12)) { form.dir = -form.dir; form.y += 4; }
        const lowest = Math.max(...inForm.map((b) => slot(b).y));
        if (lowest > H - 34) { g.lives = 0; Arcade.over('INVADED!'); return; }
      }

      // Start a dive now and then
      if (inForm.length && Math.random() < 0.004 + g.level * 0.0015) {
        const b = inForm[irnd(inForm.length)];
        b.mode = 'dive'; b.vx = 0;
      }
      // Bees in formation shoot
      if (inForm.length && Math.random() < 0.008 + g.level * 0.003) {
        const shooter = inForm[irnd(inForm.length)];
        bullets.push({ x: shooter.x, y: shooter.y + 4, vy: 1.8 + g.level * 0.1 });
      }

      for (const b of alive) {
        const home = slot(b);
        if (b.mode === 'form') { b.x = home.x; b.y = home.y; }
        if (b.mode === 'dive') {
          b.vx = clamp(b.vx + Math.sign(player.x - b.x) * 0.06, -2, 2);
          b.x += b.vx;
          b.y += 1.6 + g.level * 0.08;
          if (Math.random() < 0.01) { bullets.push({ x: b.x, y: b.y + 4, vy: 2.4 }); }
          if (b.y > H + 8) { b.mode = 'back'; b.y = -10; b.x = home.x; }
        }
        if (b.mode === 'back') {
          b.x += clamp(home.x - b.x, -2, 2);
          b.y += clamp(home.y - b.y, -2, 2);
          if (Math.abs(home.x - b.x) < 2 && Math.abs(home.y - b.y) < 2) { b.mode = 'form'; }
        }
        for (const s of shots) {
          if (!s.done && Math.abs(s.x - b.x) < 6 && Math.abs(s.y - b.y) < 5) { s.done = true; kill(g, b); }
        }
        if (b.alive && b.mode !== 'form' && Math.abs(b.x - player.x) < 8 && Math.abs(b.y - player.y) < 6) { kill(g, b); hurt(g); }
      }
      shots = shots.filter((s) => !s.done && s.y > 10);

      for (const b of bullets) {
        b.y += b.vy;
        if (Math.abs(b.x - player.x) < 6 && Math.abs(b.y - player.y) < 4) { b.done = true; hurt(g); }
      }
      bullets = bullets.filter((b) => !b.done && b.y < H);
      for (const b of booms) { b.t++; }
      booms = booms.filter((b) => b.t < 16);

      if (bugs.every((b) => !b.alive)) {
        g.score += 1000;
        Arcade.levelUp('HIVE CLEARED +1000');
      }
    },

    draw(g, d) {
      d.clear(C.black);
      for (let i = 0; i < 40; i++) { d.rect((i * 53) % W, (i * 97 + g.frame / 4) % H, 1, 1, C.dgray); }
      const frame = (g.frame >> 4) % 2;
      for (const b of bugs) {
        if (b.alive) { d.spr(BEE[frame], b.x - 4, b.y - 3, [null, TYPE_COLORS[b.type], C.white, C.black]); }
      }
      for (const s of shots) { d.rect(s.x - 1, s.y - 3, 2, 6, C.white); }
      for (const b of bullets) { d.rect(b.x - 1, b.y - 2, 2, 5, C.yellow); }
      if (safe <= 0 || (g.frame >> 2) % 2) { d.spr(CANNON, player.x - 5, player.y - 3, [null, C.lblue, C.blue]); }
      for (const b of booms) {
        const r = b.big ? b.t : b.t / 2;
        d.circle(b.x, b.y, r, b.t < 6 ? C.white : C.orange);
      }
      d.rect(0, H - 6, W, 1, C.green);
      d.hud(g);
    },
  });
})();
