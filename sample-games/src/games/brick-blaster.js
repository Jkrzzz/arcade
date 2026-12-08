/* @title Brick Blaster
 * @title_ja ブロックくずし
 * @description Bounce the ball and break every brick. Six hand-made stages that loop harder, steel walls and power capsules.
 * @description_ja ボールをはね返して、ブロックをぜんぶこわそう。手作りの6ステージがだんだん難しくなってくり返し。鉄のかべとパワーカプセルもあるよ。
 * @categories Arcade, Action, Retro
 */
(function () {
  const { W, H, C, sfx, rnd, clamp } = Arcade;
  const BW = 18, BH = 8, COLS = 13, LEFT = 5, TOP = 24;
  const LAYOUTS = [
    ['1111111111111', '1111111111111', '2222222222222', '1111111111111', '1111111111111'],
    ['.1.1.1.1.1.1.', '1212121212121', '.2.2.2.2.2.2.', '1212121212121', '.1.1.1.1.1.1.'],
    ['3333333333333', '2.....#.....2', '2.111.#.111.2', '2.....#.....2', '2222222222222'],
    ['......3......', '.....323.....', '....32123....', '...3211123...', '....32123....', '.....323.....', '......3......'],
    ['#...........#', '1#1#1#1#1#1#1', '2222222222222', '1.1.1.1.1.1.1', '3333333333333', '#...........#'],
    ['2222.....2222', '3113.....3113', '3113.###.3113', '2222.....2222', '.....111.....', '.....111.....'],
  ];
  const HP_COLORS = { 1: C.orange, 2: C.lgreen, 3: C.pink };

  let paddle, ball, bricks, capsules, wide, slow;

  function ballSpeed(g) {
    return Math.min(4, 2.1 + g.level * 0.15) * (slow > 0 ? 0.75 : 1);
  }

  function stick() {
    ball.stuck = true;
    ball.vx = 0;
    ball.vy = 0;
  }

  function launch(g) {
    const a = rnd(-0.5, 0.5);
    const s = ballSpeed(g);
    ball.stuck = false;
    ball.vx = Math.sin(a) * s;
    ball.vy = -Math.cos(a) * s;
  }

  function loseBall(g) {
    g.lives--;
    sfx('die');
    Arcade.shake(10);
    Arcade.buzz(120);
    if (g.lives <= 0) { Arcade.over(); return; }
    wide = 0; slow = 0; capsules = [];
    stick();
  }

  function moveBall(g, steps) {
    for (let i = 0; i < steps; i++) {
      const px = ball.x, py = ball.y;
      ball.x += ball.vx / steps;
      ball.y += ball.vy / steps;
      if (ball.x < 2) { ball.x = 2; ball.vx = Math.abs(ball.vx); sfx('bump'); }
      if (ball.x > W - 2) { ball.x = W - 2; ball.vx = -Math.abs(ball.vx); sfx('bump'); }
      if (ball.y < 12) { ball.y = 12; ball.vy = Math.abs(ball.vy); sfx('bump'); }
      if (ball.y > H + 4) { loseBall(g); return; }

      const pw = wide > 0 ? 48 : 32;
      if (ball.vy > 0 && ball.y + 2 >= paddle.y && ball.y - 2 <= paddle.y + 4 &&
          ball.x >= paddle.x - pw / 2 - 2 && ball.x <= paddle.x + pw / 2 + 2) {
        const offset = clamp((ball.x - paddle.x) / (pw / 2), -1, 1);
        const s = ballSpeed(g);
        ball.vx = Math.sin(offset * 1.05) * s;
        ball.vy = -Math.cos(offset * 1.05) * s;
        ball.y = paddle.y - 2;
        sfx('bump');
      }

      for (const b of bricks) {
        if (b.hp <= 0) { continue; }
        if (ball.x + 2 < b.x || ball.x - 2 > b.x + BW || ball.y + 2 < b.y || ball.y - 2 > b.y + BH) { continue; }
        if (px + 2 < b.x || px - 2 > b.x + BW) { ball.vx = -ball.vx; } else { ball.vy = -ball.vy; }
        ball.x = px; ball.y = py;
        if (b.hp !== Infinity) {
          b.hp--;
          g.score += b.hp <= 0 ? 20 * g.level : 5;
          sfx(b.hp <= 0 ? 'hit' : 'bump');
          if (b.hp <= 0 && Math.random() < 0.1) {
            capsules.push({ x: b.x + BW / 2, y: b.y, type: Math.random() < 0.2 ? 'L' : Math.random() < 0.5 ? 'W' : 'S' });
          }
        } else {
          sfx('bump');
        }
        if (bricks.every((k) => k.hp <= 0 || k.hp === Infinity)) {
          g.score += 500;
          Arcade.levelUp(g.level % 6 === 0 ? 'HARDER BRICKS!' : 'STAGE CLEAR');
          return;
        }
        break;
      }
    }
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'A: LAUNCH THE BALL': 'A: ボールを発射',
      'W=WIDE S=SLOW L=LIFE': 'W=ワイド S=スロー L=ライフ',
      'HARDER BRICKS!': 'かたいブロック登場!',
    },
    title: 'Brick Blaster',
    pad: { dpad: 'h', a: 'GO' },
    help: ['A: LAUNCH THE BALL', 'W=WIDE S=SLOW L=LIFE'],

    init(g) { g.lives = 3; },

    startLevel(g) {
      const layout = LAYOUTS[(g.level - 1) % LAYOUTS.length];
      const extra = Math.floor((g.level - 1) / LAYOUTS.length);
      bricks = [];
      layout.forEach((row, r) => {
        [...row].forEach((ch, c) => {
          if (ch === '.') { return; }
          const hp = ch === '#' ? Infinity : Math.min(3, Number(ch) + extra);
          bricks.push({ x: LEFT + c * (BW + 1), y: TOP + r * (BH + 1), hp });
        });
      });
      paddle = { x: W / 2, y: H - 16 };
      ball = { x: W / 2, y: H - 20, vx: 0, vy: 0, stuck: true };
      capsules = []; wide = 0; slow = 0;
    },

    update(g, k) {
      const pw = wide > 0 ? 48 : 32;
      if (k.held.left) { paddle.x -= 3.5; }
      if (k.held.right) { paddle.x += 3.5; }
      paddle.x = clamp(paddle.x, pw / 2, W - pw / 2);
      if (wide > 0) { wide--; }
      if (slow > 0) { slow--; }

      if (ball.stuck) {
        ball.x = paddle.x;
        ball.y = paddle.y - 3;
        if (k.press.a || k.press.up) { launch(g); }
      } else {
        moveBall(g, 6);
      }

      for (const cap of capsules) {
        cap.y += 1.2;
        if (cap.y > paddle.y - 4 && cap.y < paddle.y + 6 && Math.abs(cap.x - paddle.x) < pw / 2 + 4) {
          cap.done = true;
          sfx('power');
          g.score += 50;
          if (cap.type === 'W') { wide = 900; }
          if (cap.type === 'S') { slow = 900; }
          if (cap.type === 'L') { g.lives = Math.min(9, g.lives + 1); }
        }
      }
      capsules = capsules.filter((cap) => !cap.done && cap.y < H);
    },

    draw(g, d) {
      d.clear(C.navy);
      for (let y = 12; y < H; y += 16) {
        for (let x = (y / 16) % 2 ? 0 : 8; x < W; x += 16) { d.rect(x, y, 1, 1, C.dblue); }
      }
      for (const b of bricks) {
        if (b.hp <= 0) { continue; }
        const color = b.hp === Infinity ? C.lgray : HP_COLORS[b.hp];
        d.rect(b.x, b.y, BW, BH, color);
        d.rect(b.x, b.y, BW, 1, C.white);
        d.rect(b.x, b.y + BH - 1, BW, 1, C.black);
        d.rect(b.x + BW - 1, b.y, 1, BH, C.black);
      }
      for (const cap of capsules) {
        d.rect(cap.x - 6, cap.y - 3, 12, 7, cap.type === 'L' ? C.red : cap.type === 'W' ? C.blue : C.green);
        d.text(cap.type, cap.x - 1, cap.y - 2, C.white);
      }
      const pw = wide > 0 ? 48 : 32;
      d.rect(paddle.x - pw / 2, paddle.y, pw, 5, C.lgray);
      d.rect(paddle.x - pw / 2, paddle.y, 5, 5, C.red);
      d.rect(paddle.x + pw / 2 - 5, paddle.y, 5, 5, C.red);
      d.rect(paddle.x - pw / 2, paddle.y, pw, 1, C.white);
      d.rect(ball.x - 2, ball.y - 2, 4, 4, C.yellow);
      d.hud(g);
      if (ball.stuck && (g.frame >> 4) % 2) { d.textS(Arcade.touch ? 'TAP GO' : 'PRESS A', W / 2, 160, C.white, 1, 'center'); }
    },
  });
})();
