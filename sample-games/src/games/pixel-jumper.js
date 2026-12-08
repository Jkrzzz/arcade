/* @title Pixel Jumper
 * @title_ja ピクセルジャンパー
 * @description A classic platformer. Run, jump, stomp the beetles, dodge the spikes and reach the flag on six hand-made stages.
 * @description_ja 王道のジャンプアクション。走って、ジャンプして、カブトムシをふみつけ、トゲをよけて、手作りの6ステージでゴールの旗をめざそう。
 * @categories Platformer, Action, Retro
 */
(function () {
  const { W, H, C, sfx, clamp, hit } = Arcade;
  const T = 16, TOP = 16;
  // '#' ground, '=' bricks, 'o' coin, '^' spikes, 'E' beetle, 'P' start, 'F' flag
  const LEVELS = [
    [
      '................', '................', '................', '................', '................',
      '................', '................', '..........ooo...', '.........====...', '....ooo.........',
      '...====.........', '.P.......E....F.', '######..########', '######..########',
    ],
    [
      '................', '................', '................', '..............F.', '............====',
      '................', '.........===....', '.....oo.........', '....====........', '................',
      '..===.....E.....', 'P...............', '######^^^#######', '################',
    ],
    [
      '................', '................', '................', '................', '................',
      '................', '................', '................', '................', '....ooo...ooo...',
      '.......E........', 'P.............F.', '####...###...###', '####...###...###',
    ],
    [
      '................', '...F............', '..===...........', '................', '.......===......',
      '................', '...........===..', '.......o........', '.......===..E...', '...o............',
      '...===..........', 'P...............', '################', '################',
    ],
    [
      '................', '................', '................', '................', '................',
      '................', '................', '.....ooo........', '....=====.......', '................',
      '..===......===..', 'P...........E.F.', '####^^^^^^^#####', '################',
    ],
    [
      '................', '..F.............', '.====...........', '........oE......', '......=====.....',
      '............o...', '...........====.', '.......o........', '......===.......', '................',
      '..===...........', 'P..........E....', '#####^^^^^######', '################',
    ],
  ];

  let map, player, enemies, coinsLeft, finished;

  function tile(c, r) {
    if (c < 0 || c >= 16) { return '#'; }
    if (r < 0 || r >= 14) { return '.'; }
    return map[r][c];
  }

  function solidAt(px, py) {
    const t = tile(Math.floor(px / T), Math.floor((py - TOP) / T));
    return t === '#' || t === '=';
  }

  function moveX(o) {
    o.x += o.vx;
    const top = o.y + 1, bottom = o.y + o.h - 1;
    if (o.vx > 0) {
      const right = o.x + o.w - 1;
      if (solidAt(right, top) || solidAt(right, bottom)) { o.x = Math.floor(right / T) * T - o.w; o.vx = 0; return true; }
    } else if (o.vx < 0) {
      if (solidAt(o.x, top) || solidAt(o.x, bottom)) { o.x = (Math.floor(o.x / T) + 1) * T; o.vx = 0; return true; }
    }
    return false;
  }

  function moveY(o) {
    o.y += o.vy;
    o.onGround = false;
    const left = o.x + 1, right = o.x + o.w - 2;
    if (o.vy > 0) {
      const bottom = o.y + o.h - 1;
      if (solidAt(left, bottom) || solidAt(right, bottom)) {
        o.y = TOP + Math.floor((bottom - TOP) / T) * T - o.h;
        o.vy = 0;
        o.onGround = true;
      }
    } else if (o.vy < 0) {
      if (solidAt(left, o.y) || solidAt(right, o.y)) {
        o.y = TOP + (Math.floor((o.y - TOP) / T) + 1) * T;
        o.vy = 0;
      }
    }
  }

  function loadLevel(g) {
    map = LEVELS[(g.level - 1) % LEVELS.length].map((row) => row.split(''));
    enemies = [];
    coinsLeft = 0;
    finished = false;
    map.forEach((row, r) => row.forEach((ch, c) => {
      if (ch === 'P') { player = { x: c * T + 3, y: TOP + r * T + 2, w: 10, h: 14, vx: 0, vy: 0, onGround: false, face: 1, coyote: 0, jumpBuffer: 0, safe: 0 }; row[c] = '.'; }
      if (ch === 'E') { enemies.push({ x: c * T + 2, y: TOP + r * T + 6, w: 12, h: 10, vx: -(0.5 + Math.floor((g.level - 1) / LEVELS.length) * 0.3), vy: 0, alive: true }); row[c] = '.'; }
      if (ch === 'o') { coinsLeft++; }
    }));
  }

  function die(g) {
    sfx('die');
    Arcade.shake(10);
    Arcade.buzz(150);
    g.lives--;
    if (g.lives <= 0) { Arcade.over(); return; }
    loadLevel(g);
    Arcade.banner('OUCH!', 'LIVES LEFT ' + g.lives, 70);
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'A: JUMP (HOLD = HIGHER)': 'A: ジャンプ(長押しで高く)',
      'STOMP BEETLES, REACH THE FLAG': 'カブトムシをふんで旗をめざせ',
      'ALL COINS! +{n}': 'コインぜんぶ! +{n}',
    },
    title: 'Pixel Jumper',
    pad: { dpad: 'h', a: 'JUMP' },
    help: ['A: JUMP (HOLD = HIGHER)', 'STOMP BEETLES, REACH THE FLAG'],
    titleColor: '#3878f8',

    init(g) { g.lives = 5; },

    startLevel(g) {
      if (g.level > LEVELS.length * 2) { Arcade.over('YOU WIN!', true); return; }
      loadLevel(g);
    },

    update(g, k) {
      const p = player;
      if (k.held.left) { p.vx -= 0.25; p.face = -1; } else if (k.held.right) { p.vx += 0.25; p.face = 1; } else { p.vx *= p.onGround ? 0.75 : 0.95; }
      p.vx = clamp(p.vx, -1.9, 1.9);
      if (Math.abs(p.vx) < 0.05) { p.vx = 0; }

      if (k.press.a || k.press.up) { p.jumpBuffer = 6; }
      if (p.jumpBuffer > 0) { p.jumpBuffer--; }
      if (p.jumpBuffer > 0 && p.coyote > 0) { p.vy = -5.2; p.jumpBuffer = 0; p.coyote = 0; sfx('jump'); }
      if (!(k.held.a || k.held.up) && p.vy < -2) { p.vy = -2; }
      p.vy = Math.min(p.vy + 0.32, 6);

      moveX(p);
      moveY(p);
      p.x = clamp(p.x, 0, W - p.w);
      p.coyote = p.onGround ? 6 : Math.max(0, p.coyote - 1);
      if (p.y > H + 10) { die(g); return; }

      const box = { x: p.x, y: p.y, w: p.w, h: p.h };
      for (let r = Math.floor((p.y - TOP) / T); r <= Math.floor((p.y + p.h - 1 - TOP) / T); r++) {
        for (let c = Math.floor(p.x / T); c <= Math.floor((p.x + p.w - 1) / T); c++) {
          const t = tile(c, r);
          if (t === 'o') { map[r][c] = '.'; coinsLeft--; g.score += 50; sfx('coin'); }
          if (t === '^' && hit({ x: p.x + 2, y: p.y + 4, w: p.w - 4, h: p.h - 4 }, { x: c * T + 2, y: TOP + r * T + 6, w: T - 4, h: T - 6 })) { die(g); return; }
          if (t === 'F' && !finished) {
            finished = true;
            const bonus = 500 * g.level + (coinsLeft === 0 ? 1000 : 0);
            g.score += bonus;
            if (g.level >= LEVELS.length * 2) { Arcade.over('YOU WIN!', true); return; }
            Arcade.levelUp(coinsLeft === 0 ? 'ALL COINS! +' + bonus : 'STAGE CLEAR +' + bonus);
            return;
          }
        }
      }

      for (const e of enemies) {
        if (!e.alive) { continue; }
        e.vy = Math.min(e.vy + 0.32, 6);
        if (moveX(e)) { e.vx = -e.vx || 0.5; }
        moveY(e);
        // Turn around at ledges
        const aheadX = e.vx > 0 ? e.x + e.w + 1 : e.x - 1;
        if (e.onGround && !solidAt(aheadX, e.y + e.h + 2)) { e.vx = -e.vx; }
        if (e.y > H + 10) { e.alive = false; }
        if (hit(box, e)) {
          if (p.vy > 0 && p.y + p.h - p.vy <= e.y + 4) {
            e.alive = false;
            p.vy = -3.8;
            g.score += 100;
            sfx('hit');
          } else {
            die(g);
            return;
          }
        }
      }
    },

    draw(g, d) {
      d.clear('#5c94fc');
      d.rect(30, 40, 30, 8, C.white); d.rect(36, 34, 18, 6, C.white);
      d.rect(170, 60, 36, 8, C.white); d.rect(178, 54, 20, 6, C.white);
      map.forEach((row, r) => row.forEach((ch, c) => {
        const x = c * T, y = TOP + r * T;
        if (ch === '#') {
          d.rect(x, y, T, T, C.brown);
          d.rect(x, y + 7, T, 1, C.dbrown);
          d.rect(x + 7, y, 1, 7, C.dbrown);
          if (tile(c, r - 1) === '.' || tile(c, r - 1) === 'o' || tile(c, r - 1) === 'F') { d.rect(x, y, T, 4, C.green); d.rect(x, y + 4, T, 1, C.dgreen); }
        }
        if (ch === '=') {
          d.rect(x, y, T, T, C.orange);
          d.rect(x, y, T, 1, C.cream);
          d.rect(x, y + 7, T, 1, C.dred);
          d.rect(x + 3, y, 1, 7, C.dred);
          d.rect(x + 11, y + 8, 1, 8, C.dred);
        }
        if (ch === '^') { for (let i = 0; i < 4; i++) { d.fill([[x + i * 4, y + T], [x + i * 4 + 2, y + 6], [x + i * 4 + 4, y + T]], C.lgray); } }
        if (ch === 'o') { const w = (g.frame >> 3) % 4 === 3 ? 2 : 6; d.rect(x + 8 - w / 2, y + 4, w, 9, C.yellow); }
        if (ch === 'F') {
          d.rect(x + 7, y - 8, 2, 24, C.lgray);
          d.fill([[x + 9, y - 8], [x + 9 + 10, y - 4], [x + 9, y]], (g.frame >> 4) % 2 ? C.lgreen : C.green);
        }
      }));
      for (const e of enemies) {
        if (!e.alive) { continue; }
        d.rect(e.x, e.y + 2, e.w, e.h - 4, C.purple);
        d.rect(e.x + 2, e.y, e.w - 4, 3, C.pink);
        d.rect(e.x + (e.vx > 0 ? 8 : 2), e.y + 3, 2, 2, C.white);
        const legs = (g.frame >> 3) % 2;
        d.rect(e.x + 1 + legs, e.y + e.h - 2, 3, 2, C.black);
        d.rect(e.x + e.w - 4 - legs, e.y + e.h - 2, 3, 2, C.black);
      }
      const p = player;
      const run = p.onGround && Math.abs(p.vx) > 0.3 ? (g.frame >> 2) % 2 : 0;
      d.rect(p.x + 1, p.y, 8, 3, C.red);
      d.rect(p.x + (p.face > 0 ? 3 : 0), p.y + 1, 7, 1, C.red);
      d.rect(p.x + 2, p.y + 3, 6, 4, C.cream);
      d.rect(p.x + (p.face > 0 ? 6 : 3), p.y + 4, 1, 1, C.black);
      d.rect(p.x + 1, p.y + 7, 8, 4, C.blue);
      d.rect(p.x + (run ? 0 : 1), p.y + 11, 3, 3, C.dbrown);
      d.rect(p.x + (run ? 7 : 6), p.y + 11, 3, 3, C.dbrown);
      d.hud(g);
      d.text('STAGE ' + (((g.level - 1) % LEVELS.length) + 1) + '  COINS ' + coinsLeft, W / 2, 230, C.white, 1, 'center');
    },
  });
})();
