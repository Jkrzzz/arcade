/* @title Road Hopper
 * @title_ja ロードホッパー
 * @description Help the chick cross a busy road and a rushing river, then hop into all five nests. Every level gets faster.
 * @description_ja ヒヨコが車の多い道路と流れの速い川をわたるのを助けよう。5つの巣にぜんぶ入ればクリア。レベルごとに速くなるよ。
 * @categories Arcade, Casual, Retro
 */
(function () {
  const { W, C, sfx } = Arcade;
  const T = 16, TOP = 16, START_ROW = 13;
  const NESTS = [1, 4, 7, 10, 13];
  const LANES = {
    1: { log: true, dir: 1, speed: 0.6, len: 4, gap: 3 },
    2: { log: true, dir: -1, speed: 0.9, len: 2, gap: 3 },
    3: { log: true, dir: 1, speed: 1.2, len: 5, gap: 4 },
    4: { log: true, dir: -1, speed: 0.7, len: 3, gap: 3 },
    5: { log: true, dir: 1, speed: 1.0, len: 3, gap: 2 },
    7: { log: false, dir: -1, speed: 1.4, len: 1, gap: 4, color: C.red },
    8: { log: false, dir: 1, speed: 0.8, len: 2, gap: 5, color: C.lgray },
    9: { log: false, dir: -1, speed: 1.0, len: 1, gap: 3, color: C.yellow },
    10: { log: false, dir: 1, speed: 1.8, len: 1, gap: 6, color: C.pink },
    11: { log: false, dir: -1, speed: 0.6, len: 3, gap: 5, color: C.lblue },
  };
  const CHICK = [
    '....111.....',
    '...11311....',
    '...111122...',
    '.1111111....',
    '11111111....',
    '1111111.....',
    '.11111......',
    '..2..2......',
  ];

  let lanes, chick, filled, timer, bestRow, hopWait, deathAnim;

  function mult(g) { return 1 + (g.level - 1) * 0.15; }

  function buildLanes() {
    lanes = {};
    for (const row in LANES) {
      const L = LANES[row];
      const unit = (L.len + L.gap) * T;
      const count = Math.ceil((W + 64) / unit) + 1;
      const span = count * unit;
      lanes[row] = { ...L, span, items: Array.from({ length: count }, (_, i) => ({ x: i * unit - 32, w: L.len * T })) };
    }
  }

  function resetChick() {
    chick = { x: 7 * T, row: START_ROW };
    timer = 1800;
    bestRow = START_ROW;
    hopWait = 0;
  }

  function die(g, why) {
    sfx('die');
    Arcade.buzz(120);
    deathAnim = { x: chick.x, row: chick.row, t: 40, why };
    g.lives--;
    if (g.lives <= 0) { Arcade.over(); return; }
    resetChick();
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'HOP ACROSS, FILL 5 NESTS': 'わたって 巣を5つうめよう',
      'RIDE THE LOGS': '丸太に乗ろう',
      'ALL NESTS +1000': '巣がぜんぶうまった +1000',
    },
    title: 'Road Hopper',
    pad: { dpad: 'all', a: false },
    help: ['HOP ACROSS, FILL 5 NESTS', 'RIDE THE LOGS'],
    titleColor: C.dgreen,

    init(g) { g.lives = 4; },

    startLevel() {
      buildLanes();
      filled = [false, false, false, false, false];
      deathAnim = null;
      resetChick();
    },

    update(g, k) {
      const m = mult(g);
      for (const row in lanes) {
        const L = lanes[row];
        for (const it of L.items) {
          it.x += L.dir * L.speed * m;
          if (L.dir > 0 && it.x > W + 32) { it.x -= L.span; }
          if (L.dir < 0 && it.x + it.w < -32) { it.x += L.span; }
        }
      }
      if (deathAnim && --deathAnim.t <= 0) { deathAnim = null; }

      // Hop
      if (hopWait > 0) { hopWait--; } else {
        let moved = false;
        if (k.press.up) { chick.row--; moved = true; }
        else if (k.press.down && chick.row < START_ROW) { chick.row++; moved = true; }
        else if (k.press.left) { chick.x = Math.max(0, chick.x - T); moved = true; }
        else if (k.press.right) { chick.x = Math.min(W - T, chick.x + T); moved = true; }
        if (moved) {
          hopWait = 5;
          sfx('move');
          if (chick.row < bestRow) { bestRow = chick.row; g.score += 10; }
        }
      }

      if (--timer <= 0) { die(g, 'TIME!'); return; }

      const row = chick.row;
      const center = chick.x + T / 2;
      if (row === 0) {
        const nest = NESTS.findIndex((c) => Math.abs(center - (c * T + T / 2)) < 9);
        if (nest === -1 || filled[nest]) { die(g, 'OUCH'); return; }
        filled[nest] = true;
        g.score += 200 + Math.floor(timer / 6);
        sfx('coin');
        if (filled.every(Boolean)) {
          g.score += 1000;
          Arcade.levelUp('ALL NESTS +1000');
          return;
        }
        resetChick();
        return;
      }
      const lane = lanes[row];
      if (lane && !lane.log) {
        if (lane.items.some((it) => chick.x + 3 < it.x + it.w && chick.x + T - 3 > it.x)) { die(g, 'SPLAT'); return; }
      }
      if (lane && lane.log) {
        const log = lane.items.find((it) => center > it.x && center < it.x + it.w);
        if (!log) { die(g, 'SPLASH'); return; }
        chick.x += lane.dir * lane.speed * mult(g);
        if (chick.x < -6 || chick.x > W - T + 6) { die(g, 'SPLASH'); return; }
      }
    },

    draw(g, d) {
      d.clear(C.black);
      // Goal row with nests
      d.rect(0, TOP, W, T, C.dgreen);
      NESTS.forEach((c, i) => {
        d.rect(c * T, TOP + 2, T, T - 2, C.dbrown);
        d.rect(c * T + 2, TOP + 4, T - 4, T - 6, '#2a1800');
        if (filled[i]) { d.spr(CHICK, c * T + 2, TOP + 4, [null, C.yellow, C.black, C.orange]); }
      });
      d.rect(0, TOP + T, W, 5 * T, C.blue);
      for (let i = 0; i < 30; i++) { d.rect((i * 37 + g.frame) % W, TOP + T + (i * 29) % (5 * T), 3, 1, C.lblue); }
      d.rect(0, TOP + 6 * T, W, T, C.purple);
      d.rect(0, TOP + 7 * T, W, 5 * T, C.dgray);
      for (let r = 8; r <= 11; r++) {
        for (let x = 0; x < W; x += 24) { d.rect(x, TOP + r * T, 12, 1, C.gray); }
      }
      d.rect(0, TOP + 12 * T, W, 2 * T, C.purple);

      for (const row in lanes) {
        const L = lanes[row];
        const y = TOP + row * T;
        for (const it of L.items) {
          if (L.log) {
            d.rect(it.x, y + 2, it.w, T - 4, C.brown);
            d.rect(it.x, y + 2, it.w, 2, C.cream);
            d.rect(it.x + 2, y + 6, it.w - 4, 1, C.dbrown);
          } else {
            d.rect(it.x + 1, y + 3, it.w - 2, T - 6, L.color);
            d.rect(it.x + (L.dir > 0 ? it.w - 6 : 2), y + 5, 4, T - 10, C.sky);
            d.rect(it.x + 3, y + 2, 4, 2, C.black);
            d.rect(it.x + it.w - 7, y + T - 4, 4, 2, C.black);
          }
        }
      }
      if (deathAnim && (deathAnim.t >> 2) % 2) {
        d.textS(deathAnim.why, deathAnim.x + T / 2, TOP + deathAnim.row * T + 4, C.white, 1, 'center');
      }
      d.spr(CHICK, chick.x + 2, TOP + chick.row * T + 4, [null, C.yellow, C.black, C.orange], 1, false);
      d.hud(g);
      d.rect(W - 62, 10, 60, 4, C.dgray);
      d.rect(W - 62, 10, (60 * timer) / 1800, 4, timer < 400 ? C.red : C.lgreen);
      d.text('TIME', W - 66, 10, C.white, 1, 'right');
    },
  });
})();
