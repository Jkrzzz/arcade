/* @title Road Racer
 * @title_ja ロードレーサー
 * @description Race against the clock on a busy highway. Weave through traffic and reach each checkpoint before time runs out.
 * @description_ja 車の多いハイウェイで時間との勝負。車のあいだをすりぬけて、時間内にチェックポイントへたどりつこう。
 * @categories Racing, Action, Arcade
 */
(function () {
  const { W, H, C, sfx, rnd, irnd, pick, clamp } = Arcade;
  const ROAD_L = 48, ROAD_R = 208, LANE_W = 40;
  const CAR_COLORS = [C.lblue, C.lgreen, C.yellow, C.pink, C.lgray, C.orange];

  let player, traffic, travelled, levelLength, time, offset, spawnIn, safe;

  function drawCar(d, x, y, color) {
    d.rect(x - 7, y - 11, 14, 22, C.black);
    d.rect(x - 6, y - 10, 12, 20, color);
    d.rect(x - 5, y - 6, 10, 5, C.sky);
    d.rect(x - 5, y + 4, 10, 3, C.dgray);
    d.rect(x - 8, y - 8, 2, 5, C.black);
    d.rect(x + 6, y - 8, 2, 5, C.black);
    d.rect(x - 8, y + 4, 2, 5, C.black);
    d.rect(x + 6, y + 4, 2, 5, C.black);
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'A OR UP: GAS  B OR DOWN: BRAKE': 'Aか上: アクセル  Bか下: ブレーキ',
      'REACH THE CHECKPOINT IN TIME': '時間内にチェックポイントへ',
      'CHECKPOINT! TIME +35': 'チェックポイント! +35秒',
    },
    title: 'Road Racer',
    pad: { dpad: 'all', a: 'GAS', b: 'BRAKE' },
    help: ['A OR UP: GAS  B OR DOWN: BRAKE', 'REACH THE CHECKPOINT IN TIME'],
    titleColor: C.dgreen,

    init(g) { g.lives = null; time = 45 * 60; },

    startLevel(g) {
      player = { x: 128, y: 196, speed: 0 };
      traffic = [];
      travelled = 0;
      levelLength = 4000 + g.level * 600;
      offset = 0; spawnIn = 60; safe = 0;
      if (g.level > 1) { time += 35 * 60; }
    },

    update(g, k) {
      const maxSpeed = 4 + g.level * 0.3;
      if (k.held.up || k.held.a) { player.speed += 0.06; }
      else if (k.held.down || k.held.b) { player.speed -= 0.14; }
      else { player.speed -= 0.01; }
      player.speed = clamp(player.speed, 0, maxSpeed);
      if (k.held.left) { player.x -= 2.4; }
      if (k.held.right) { player.x += 2.4; }
      player.x = clamp(player.x, 22, W - 22);
      if (player.x < ROAD_L + 7 || player.x > ROAD_R - 7) { player.speed = Math.min(player.speed, 1.5); }
      if (safe > 0) { safe--; }

      travelled += player.speed;
      offset = (offset + player.speed) % 32;
      g.score += Math.round(player.speed);

      if (--spawnIn <= 0) {
        const lane = irnd(4);
        const x = ROAD_L + lane * LANE_W + LANE_W / 2;
        if (!traffic.some((c) => c.lane === lane && c.y < 30)) {
          traffic.push({ lane, x, y: -30, speed: rnd(1.2, 2.6 + g.level * 0.1), color: pick(CAR_COLORS) });
        }
        spawnIn = Math.max(18, 55 - g.level * 4 - irnd(20));
      }
      for (const c of traffic) {
        c.y += player.speed - c.speed;
        if (safe <= 0 && Math.abs(c.x - player.x) < 13 && Math.abs(c.y - player.y) < 21) {
          safe = 60;
          player.speed = 0;
          time = Math.max(0, time - 120);
          c.y -= 30;
          sfx('explode');
          Arcade.shake(12);
          Arcade.buzz(150);
        }
      }
      traffic = traffic.filter((c) => c.y < H + 40 && c.y > -90);

      if (--time <= 0) { time = 0; Arcade.over('TIME UP'); return; }
      if (travelled >= levelLength) {
        g.score += 500 * g.level;
        Arcade.levelUp('CHECKPOINT! TIME +35');
      }
    },

    draw(g, d) {
      d.clear(C.green);
      for (let y = -32 + offset; y < H; y += 32) {
        d.rect(0, y, ROAD_L - 6, 16, C.dgreen);
        d.rect(ROAD_R + 6, y, W - ROAD_R - 6, 16, C.dgreen);
      }
      d.rect(ROAD_L - 6, 0, ROAD_R - ROAD_L + 12, H, C.dgray);
      for (let y = -32 + offset; y < H; y += 16) {
        const red = Math.floor((y - offset) / 16) % 2 === 0;
        d.rect(ROAD_L - 6, y, 5, 16, red ? C.red : C.white);
        d.rect(ROAD_R + 1, y, 5, 16, red ? C.red : C.white);
      }
      for (let lane = 1; lane < 4; lane++) {
        for (let y = -32 + offset; y < H; y += 32) { d.rect(ROAD_L + lane * LANE_W - 1, y, 2, 16, C.lgray); }
      }
      if (levelLength - travelled < H) {
        const y = player.y - (levelLength - travelled);
        for (let x = ROAD_L; x < ROAD_R; x += 8) { d.rect(x, y, 8, 6, ((x - ROAD_L) / 8) % 2 ? C.black : C.white); }
      }
      for (const c of traffic) { drawCar(d, c.x, c.y, c.color); }
      if (safe <= 0 || (g.frame >> 2) % 2) { drawCar(d, player.x, player.y, C.red); }

      d.rect(0, 0, W, 9, C.black);
      d.text('SCORE ' + g.score, 2, 2, C.white);
      d.text('LV ' + g.level, 128, 2, C.yellow, 1, 'center');
      d.text('TIME ' + Math.ceil(time / 60), W - 2, 2, time < 600 ? C.red : C.lgreen, 1, 'right');
      d.text(Math.round(player.speed * 40) + ' KM/H', W - 2, 12, C.white, 1, 'right');
      d.rect(2, 12, 60, 4, C.black);
      d.rect(2, 12, (60 * travelled) / levelLength, 4, C.yellow);
    },
  });
})();
