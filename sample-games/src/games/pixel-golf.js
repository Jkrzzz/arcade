/* @title Pixel Golf
 * @title_ja ピクセルゴルフ
 * @description Nine holes of mini golf with walls, sand traps and water. Aim, time the power meter and sink the ball in as few strokes as you can.
 * @description_ja かべ、バンカー、池のある9ホールのミニゴルフ。ねらいを決めて、パワーメーターのタイミングを合わせ、少ない打数でカップインしよう。
 * @categories Sports, Casual, Strategy
 */
(function () {
  const { C, sfx, clamp } = Arcade;
  const AREA = { x: 16, y: 26, w: 224, h: 200 };
  // walls / sand / water are [x, y, w, h]
  const HOLES = [
    { par: 2, start: [40, 126], cup: [216, 126], walls: [], sand: [], water: [] },
    { par: 3, start: [40, 190], cup: [216, 60], walls: [[110, 26, 16, 130]], sand: [], water: [] },
    { par: 3, start: [40, 60], cup: [200, 200], walls: [[16, 100, 170, 16]], sand: [], water: [] },
    { par: 2, start: [40, 126], cup: [210, 126], walls: [], sand: [[120, 90, 50, 72]], water: [] },
    { par: 3, start: [40, 200], cup: [200, 60], walls: [], sand: [], water: [[90, 80, 80, 70]] },
    { par: 4, start: [36, 200], cup: [210, 50], walls: [[70, 26, 14, 140], [140, 86, 14, 140]], sand: [], water: [] },
    { par: 2, start: [40, 125], cup: [200, 125], walls: [[170, 90, 60, 10], [170, 150, 60, 10], [220, 90, 10, 70]], sand: [], water: [] },
    { par: 4, start: [40, 133], cup: [220, 40], walls: [], sand: [[200, 140, 40, 40]], water: [[80, 26, 40, 90], [80, 150, 40, 76], [160, 60, 40, 140]] },
    { par: 4, start: [30, 125], cup: [226, 125], walls: [[60, 60, 136, 10], [60, 180, 136, 10], [120, 70, 10, 60]], sand: [[150, 110, 40, 40]], water: [[60, 120, 40, 40]] },
  ];

  let hole, ball, last, angle, phase, power, powerDir, strokes, totalStrokes, sunkTimer;

  const inRect = (x, y, r) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3];

  function loadHole(g) {
    hole = HOLES[g.level - 1];
    ball = { x: hole.start[0], y: hole.start[1], vx: 0, vy: 0 };
    last = { x: ball.x, y: ball.y };
    angle = Math.atan2(hole.cup[1] - ball.y, hole.cup[0] - ball.x);
    phase = 'aim'; power = 0; powerDir = 1; strokes = 0; sunkTimer = 0;
  }

  function solids() {
    const a = AREA;
    return hole.walls.concat([[0, 0, a.x, 240], [a.x + a.w, 0, 40, 240], [0, 0, 256, a.y], [0, a.y + a.h, 256, 40]]);
  }

  function holeDone(g) {
    const score = Math.max(0, hole.par - strokes + 3) * 100;
    g.score += score;
    totalStrokes += strokes;
    const name = strokes === 1 ? 'HOLE IN ONE!' : strokes < hole.par ? 'BIRDIE!' : strokes === hole.par ? 'PAR' : 'BOGEY';
    if (g.level >= HOLES.length) { Arcade.over(totalStrokes + ' STROKES', true); return; }
    Arcade.levelUp(name + '  HOLE ' + (g.level + 1) + ' PAR ' + HOLES[g.level].par);
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'LEFT/RIGHT: AIM': '左右: ねらう',
      'A: START POWER, A AGAIN: HIT': 'A: パワー開始 もう一度A: 打つ',
      '{n} STROKES': '{n}打',
      '{name}  HOLE {h} PAR {p}': '{name}  ホール{h} パー{p}',
      'HOLE IN ONE!': 'ホールインワン!',
      'BIRDIE!': 'バーディー!',
      'PAR': 'パー',
      'BOGEY': 'ボギー',
      'SPLASH!': 'ポチャン!',
      '+1 STROKE': '+1打',
      'PICKED UP': 'ギブアップ',
      'TOO MANY STROKES': '打ちすぎ',
    },
    title: 'Pixel Golf',
    pad: { dpad: 'h', a: 'SWING' },
    help: ['LEFT/RIGHT: AIM', 'A: START POWER, A AGAIN: HIT'],
    titleColor: C.dgreen,

    init(g) { g.lives = null; totalStrokes = 0; },

    startLevel(g) {
      if (g.level > HOLES.length) { Arcade.over(totalStrokes + ' STROKES', true); return; }
      loadHole(g);
    },

    update(g, k) {
      if (sunkTimer > 0) {
        if (--sunkTimer === 0) { holeDone(g); }
        return;
      }
      if (phase === 'aim') {
        if (k.held.left) { angle -= 0.04; }
        if (k.held.right) { angle += 0.04; }
        if (k.press.a) { phase = 'power'; power = 0; powerDir = 1; }
        return;
      }
      if (phase === 'power') {
        power += powerDir * 0.022;
        if (power >= 1) { power = 1; powerDir = -1; }
        if (power <= 0) { power = 0; powerDir = 1; }
        if (k.press.a) {
          const speed = 0.6 + power * 5.4;
          ball.vx = Math.cos(angle) * speed;
          ball.vy = Math.sin(angle) * speed;
          last = { x: ball.x, y: ball.y };
          strokes++;
          phase = 'roll';
          sfx('hit');
        }
        return;
      }

      // Rolling
      const steps = 4;
      for (let s = 0; s < steps; s++) {
        const px = ball.x, py = ball.y;
        ball.x += ball.vx / steps;
        ball.y += ball.vy / steps;
        for (const r of solids()) {
          if (ball.x + 2 > r[0] && ball.x - 2 < r[0] + r[2] && ball.y + 2 > r[1] && ball.y - 2 < r[1] + r[3]) {
            const fromSide = px + 2 <= r[0] || px - 2 >= r[0] + r[2];
            if (fromSide) { ball.vx = -ball.vx * 0.8; } else { ball.vy = -ball.vy * 0.8; }
            ball.x = px; ball.y = py;
            sfx('bump');
            break;
          }
        }
      }
      const inSand = hole.sand.some((r) => inRect(ball.x, ball.y, r));
      const friction = inSand ? 0.9 : 0.985;
      ball.vx *= friction; ball.vy *= friction;
      const speed = Math.hypot(ball.vx, ball.vy);

      if (hole.water.some((r) => inRect(ball.x, ball.y, r))) {
        sfx('drop');
        strokes++;
        ball = { x: last.x, y: last.y, vx: 0, vy: 0 };
        phase = 'aim';
        Arcade.banner('SPLASH!', '+1 STROKE', 60);
        return;
      }
      const toCup = Math.hypot(ball.x - hole.cup[0], ball.y - hole.cup[1]);
      if (toCup < 4 && speed < 3.5) {
        sfx('coin');
        sunkTimer = 50;
        ball.x = hole.cup[0]; ball.y = hole.cup[1];
        return;
      }
      if (speed < 0.05) {
        ball.vx = 0; ball.vy = 0;
        if (strokes >= hole.par + 4) {
          strokes = hole.par + 4;
          Arcade.banner('PICKED UP', 'TOO MANY STROKES', 60);
          sunkTimer = 1;
          return;
        }
        phase = 'aim';
        angle = Math.atan2(hole.cup[1] - ball.y, hole.cup[0] - ball.x);
      }
    },

    draw(g, d) {
      d.clear(C.dgreen);
      d.rect(AREA.x, AREA.y, AREA.w, AREA.h, C.green);
      for (let y = AREA.y; y < AREA.y + AREA.h; y += 20) { d.rect(AREA.x, y, AREA.w, 10, '#00a800'); }
      for (const r of hole.sand) { d.rect(r[0], r[1], r[2], r[3], C.cream); }
      for (const r of hole.water) {
        d.rect(r[0], r[1], r[2], r[3], C.blue);
        for (let i = 0; i < 4; i++) { d.rect(r[0] + 4 + ((g.frame / 4 + i * 11) % (r[2] - 10)), r[1] + 6 + i * (r[3] / 4), 6, 1, C.lblue); }
      }
      for (const r of hole.walls) { d.rect(r[0], r[1], r[2], r[3], C.brown); d.rect(r[0], r[1], r[2], 2, C.cream); }
      d.circle(hole.cup[0], hole.cup[1], 4, C.black);
      d.rect(hole.cup[0], hole.cup[1] - 18, 1, 18, C.white);
      d.fill([[hole.cup[0] + 1, hole.cup[1] - 18], [hole.cup[0] + 10, hole.cup[1] - 15], [hole.cup[0] + 1, hole.cup[1] - 12]], C.red);
      if (phase !== 'roll' && sunkTimer === 0) {
        for (let i = 1; i <= 6; i++) { d.rect(ball.x + Math.cos(angle) * i * 6, ball.y + Math.sin(angle) * i * 6, 1, 1, C.white); }
      }
      if (sunkTimer === 0) { d.circle(ball.x + 1, ball.y + 1, 2, C.dgreen); d.circle(ball.x, ball.y, 2, C.white); }
      if (phase === 'power') {
        d.rect(60, 230, 136, 7, C.black);
        d.rect(61, 231, 134 * power, 5, power > 0.8 ? C.red : power > 0.5 ? C.yellow : C.lgreen);
      }
      d.hud(g);
      d.text('HOLE ' + g.level + '  PAR ' + hole.par + '  STROKES ' + strokes, 128, 14, C.white, 1, 'center');
    },
  });
})();
