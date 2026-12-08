/* @title Paddle Duel
 * @title_ja パドルデュエル
 * @description Table tennis against the computer. First to 5 points wins the match; every level the computer gets quicker.
 * @description_ja コンピューターと卓球対決。先に5点取ったほうが勝ち。レベルごとにコンピューターが速くなるよ。
 * @categories Sports, Arcade, Retro
 */
(function () {
  const { W, H, C, sfx, rnd, clamp } = Arcade;
  const TOP = 16, PH = 28, WIN_POINTS = 5;

  let you, cpu, ball, scoreYou, scoreCpu, serveIn, trail;

  function serve(towardsCpu) {
    ball = { x: W / 2, y: rnd(60, 190), vx: 0, vy: 0, speed: 0 };
    serveIn = 60;
    ball.next = towardsCpu ? 1 : -1;
    trail = [];
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'UP/DOWN: MOVE YOUR PADDLE': '上下: パドルを動かす',
      'FIRST TO 5 WINS': '先に5点で勝ち',
      'MATCH WON! {a}-{b}': '試合に勝った! {a}-{b}',
      'MATCH LOST': '試合に負けた',
    },
    title: 'Paddle Duel',
    pad: { dpad: 'v', a: false },
    help: ['UP/DOWN: MOVE YOUR PADDLE', 'FIRST TO 5 WINS'],

    init(g) { g.lives = 3; },

    startLevel() {
      you = { y: H / 2 }; cpu = { y: H / 2 };
      scoreYou = 0; scoreCpu = 0;
      serve(true);
    },

    update(g, k) {
      if (k.held.up) { you.y -= 3.2; }
      if (k.held.down) { you.y += 3.2; }
      you.y = clamp(you.y, TOP + PH / 2, H - PH / 2);

      // Computer: follows the ball when it comes its way, with a speed limit
      const cpuSpeed = Math.min(4, 1.6 + g.level * 0.35);
      const aim = ball.vx > 0 ? ball.y + Math.sin(g.frame / 30) * (10 - Math.min(8, g.level)) : H / 2;
      cpu.y += clamp(aim - cpu.y, -cpuSpeed, cpuSpeed);
      cpu.y = clamp(cpu.y, TOP + PH / 2, H - PH / 2);

      if (serveIn > 0) {
        if (--serveIn === 0) {
          ball.speed = 2.2 + g.level * 0.2;
          const a = rnd(-0.5, 0.5);
          ball.vx = Math.cos(a) * ball.speed * ball.next;
          ball.vy = Math.sin(a) * ball.speed;
        }
        return;
      }

      const steps = 3;
      for (let s = 0; s < steps; s++) {
        ball.x += ball.vx / steps;
        ball.y += ball.vy / steps;
        if (ball.y < TOP + 2) { ball.y = TOP + 2; ball.vy = Math.abs(ball.vy); sfx('bump'); }
        if (ball.y > H - 2) { ball.y = H - 2; ball.vy = -Math.abs(ball.vy); sfx('bump'); }
        const paddleHit = (px, py, dir) => {
          if (Math.sign(ball.vx) !== dir) { return; }
          if (Math.abs(ball.x - px) < 4 && Math.abs(ball.y - py) < PH / 2 + 2) {
            const offset = clamp((ball.y - py) / (PH / 2), -1, 1);
            ball.speed = Math.min(5.5, ball.speed + 0.15);
            ball.vx = -dir * Math.cos(offset * 0.9) * ball.speed;
            ball.vy = Math.sin(offset * 0.9) * ball.speed;
            sfx('select');
            if (dir < 0) { g.score += 10; }
          }
        };
        paddleHit(12, you.y, -1);
        paddleHit(W - 12, cpu.y, 1);
      }
      if (g.frame % 2 === 0) { trail.push({ x: ball.x, y: ball.y }); if (trail.length > 6) { trail.shift(); } }

      if (ball.x < -6 || ball.x > W + 6) {
        const youScored = ball.x > W;
        if (youScored) { scoreYou++; g.score += 100 * g.level; sfx('coin'); } else { scoreCpu++; sfx('hit'); Arcade.buzz(80); }
        if (scoreYou >= WIN_POINTS) {
          g.score += 500 * g.level;
          Arcade.levelUp('MATCH WON! ' + scoreYou + '-' + scoreCpu);
          return;
        }
        if (scoreCpu >= WIN_POINTS) {
          g.lives--;
          if (g.lives <= 0) { Arcade.over(); return; }
          scoreYou = 0; scoreCpu = 0;
          Arcade.banner('MATCH LOST', 'LIVES LEFT ' + g.lives, 90);
        }
        serve(!youScored);
      }
    },

    draw(g, d) {
      d.clear(C.dgreen);
      d.rect(0, TOP, W, 2, C.white);
      d.rect(0, H - 2, W, 2, C.white);
      for (let y = TOP + 4; y < H; y += 12) { d.rect(W / 2 - 1, y, 2, 6, C.white); }
      d.text(String(scoreYou), W / 2 - 24, 24, C.white, 3, 'center');
      d.text(String(scoreCpu), W / 2 + 24, 24, C.white, 3, 'center');
      d.rect(9, you.y - PH / 2, 4, PH, C.lblue);
      d.rect(W - 13, cpu.y - PH / 2, 4, PH, C.pink);
      trail.forEach((t, i) => d.rect(t.x - 1, t.y - 1, 2, 2, i < 3 ? C.green : C.lgreen));
      if (serveIn <= 0 || (g.frame >> 3) % 2) { d.rect(ball.x - 2, ball.y - 2, 4, 4, C.white); }
      d.hud(g);
    },
  });
})();
