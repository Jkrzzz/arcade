/* @title Tank Patrol
 * @title_ja タンクパトロール
 * @description Top-down tank battle. Blast through brick walls, stop every enemy tank and protect your flag at the bottom of the map.
 * @description_ja 見下ろし型の戦車バトル。レンガのかべをこわし、敵の戦車をぜんぶ止めて、マップの下にある旗を守ろう。
 * @categories Action, Shooter, Strategy
 */
(function () {
  const { C, sfx, irnd, pick } = Arcade;
  const TILE = 16, TW = 15, TH = 13, CELL = 8, CW = 30, CH = 26, OX = 8, OY = 24;
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const SPAWNS = [[0, 0], [7 * TILE, 0], [14 * TILE, 0]];
  const PLAYER_SPAWN = [4 * TILE, 12 * TILE];

  let cells, tanks, bullets, booms, player, left, spawned, spawnIn, baseAlive;

  function makeMap(level) {
    const t = Array.from({ length: TH }, () => Array(TW).fill('.'));
    for (let y = 1; y <= 10; y++) {
      for (let x = 0; x <= 7; x++) {
        const r = Math.random();
        const type = r < 0.32 ? 'b' : r < 0.38 ? 's' : level > 2 && r < 0.42 ? 'w' : r < 0.48 ? 'g' : '.';
        t[y][x] = type;
        t[y][TW - 1 - x] = type;
      }
    }
    for (let x = 0; x < TW; x++) { t[11][x] = Math.random() < 0.25 ? 'b' : '.'; t[12][x] = '.'; }
    [0, 7, 14].forEach((x) => { t[0][x] = '.'; t[1][x] = t[1][x] === 'w' ? '.' : t[1][x]; });
    t[12][4] = '.'; t[11][4] = '.'; t[12][10] = '.';
    t[12][7] = 'F';
    [[6, 11], [7, 11], [8, 11], [6, 12], [8, 12]].forEach(([x, y]) => { t[y][x] = 'b'; });
    cells = Array.from({ length: CH }, (_, cy) => Array.from({ length: CW }, (_, cx) => t[cy >> 1][cx >> 1]));
  }

  function cellAt(px, py) {
    if (px < 0 || py < 0 || px >= CW * CELL || py >= CH * CELL) { return 'X'; }
    return cells[Math.floor(py / CELL)][Math.floor(px / CELL)];
  }

  function blocked(x, y, self) {
    for (let py = y; py < y + 16; py += 5) {
      for (let px = x; px < x + 16; px += 5) {
        const c = cellAt(Math.min(px, x + 15), Math.min(py, y + 15));
        if (c === 'X' || c === 'b' || c === 's' || c === 'w' || c === 'F') { return true; }
      }
    }
    return tanks.some((o) => o !== self && o.alive && Math.abs(o.x - x) < 16 && Math.abs(o.y - y) < 16);
  }

  function tryMove(tk, dir, steps) {
    if (tk.dir !== dir) {
      const [dx] = DIRS[dir];
      const snapped = dx ? { x: tk.x, y: Math.round(tk.y / CELL) * CELL } : { x: Math.round(tk.x / CELL) * CELL, y: tk.y };
      if (!blocked(snapped.x, snapped.y, tk)) { tk.x = snapped.x; tk.y = snapped.y; }
      tk.dir = dir;
    }
    const [dx, dy] = DIRS[dir];
    let moved = false;
    tk.acc += steps;
    while (tk.acc >= 1) {
      tk.acc -= 1;
      if (blocked(tk.x + dx, tk.y + dy, tk)) { tk.acc = 0; return moved; }
      tk.x += dx; tk.y += dy; moved = true;
    }
    return true;
  }

  function fire(tk, speed) {
    if (bullets.some((b) => b.owner === tk)) { return; }
    const [dx, dy] = DIRS[tk.dir];
    bullets.push({ x: tk.x + 8 + dx * 8, y: tk.y + 8 + dy * 8, dx, dy, speed, owner: tk });
    if (tk === player) { sfx('shoot'); }
  }

  function boom(x, y, big) {
    booms.push({ x, y, t: 0, big });
  }

  function spawnPlayer() {
    player = { x: PLAYER_SPAWN[0], y: PLAYER_SPAWN[1], dir: 'up', acc: 0, alive: true, hp: 1, isPlayer: true, safe: 150 };
    tanks = tanks.filter((t) => !t.isPlayer);
    tanks.push(player);
  }

  function spawnEnemy(g) {
    const [x, y] = pick(SPAWNS);
    if (blocked(x, y, null)) { return; }
    const r = Math.random();
    const type = r < Math.min(0.3, g.level * 0.05) ? 'armor' : r < 0.25 + g.level * 0.04 ? 'fast' : 'basic';
    const stats = { basic: [0.6, 1, 100, C.lgray], fast: [1.1, 1, 200, C.cream], armor: [0.5, 3, 400, C.lgreen] }[type];
    tanks.push({ x, y, dir: 'down', acc: 0, alive: true, speed: stats[0], hp: stats[1], points: stats[2], color: stats[3], turnIn: 60 });
    spawned++;
  }

  function hitCells(b) {
    const px = b.dy ? [b.x - 3, b.x + 2] : [b.x, b.x];
    const py = b.dx ? [b.y - 3, b.y + 2] : [b.y, b.y];
    let stop = false;
    for (let i = 0; i < 2; i++) {
      const c = cellAt(px[i], py[i]);
      if (c === 'X' || c === 's') { stop = true; }
      if (c === 'b') { cells[Math.floor(py[i] / CELL)][Math.floor(px[i] / CELL)] = '.'; stop = true; }
      if (c === 'F') { baseAlive = false; stop = true; }
    }
    return stop;
  }

  function drawTank(d, tk, color) {
    const x = OX + tk.x, y = OY + tk.y;
    const [dx, dy] = DIRS[tk.dir];
    d.rect(x + 1, y + 1, 14, 14, C.black);
    if (dx) { d.rect(x + 1, y + 1, 14, 4, C.dgray); d.rect(x + 1, y + 11, 14, 4, C.dgray); } else { d.rect(x + 1, y + 1, 4, 14, C.dgray); d.rect(x + 11, y + 1, 4, 14, C.dgray); }
    d.rect(x + 4, y + 4, 8, 8, color);
    d.rect(x + 6, y + 6, 4, 4, C.white);
    if (dx) { d.rect(x + 8 + (dx > 0 ? 2 : -8), y + 7, 6, 2, color); } else { d.rect(x + 7, y + 8 + (dy > 0 ? 2 : -8), 2, 6, color); }
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'A: FIRE  PROTECT THE FLAG': 'A: 発射  旗を守ろう',
      'DESTROY ALL ENEMY TANKS': '敵の戦車をぜんぶたおせ',
      'FLAG LOST': '旗をうばわれた',
      'AREA SECURED +1000': 'エリア確保 +1000',
    },
    title: 'Tank Patrol',
    pad: { dpad: 'all', a: 'FIRE' },
    help: ['A: FIRE  PROTECT THE FLAG', 'DESTROY ALL ENEMY TANKS'],

    init(g) { g.lives = 3; },

    startLevel(g) {
      makeMap(g.level);
      tanks = []; bullets = []; booms = [];
      left = 10 + g.level * 2;
      spawned = 0; spawnIn = 30; baseAlive = true;
      spawnPlayer();
    },

    update(g, k) {
      // Player
      if (player.alive) {
        const h = k.held;
        const dir = h.up ? 'up' : h.down ? 'down' : h.left ? 'left' : h.right ? 'right' : null;
        if (dir) { tryMove(player, dir, 1); }
        if (k.press.a) { fire(player, 3); }
        if (player.safe > 0) { player.safe--; }
      }

      // Enemies
      const onScreen = tanks.filter((t) => !t.isPlayer && t.alive).length;
      if (spawned < left && onScreen < (g.level >= 4 ? 5 : 4) && --spawnIn <= 0) { spawnEnemy(g); spawnIn = Math.max(50, 120 - g.level * 6); }
      for (const tk of tanks) {
        if (tk.isPlayer || !tk.alive) { continue; }
        const moved = tryMove(tk, tk.dir, tk.speed);
        if (!moved || --tk.turnIn <= 0) {
          tk.dir = pick(['down', 'down', 'down', 'left', 'left', 'right', 'right', 'up']);
          tk.turnIn = 40 + irnd(120);
        }
        if (Math.random() < 0.015 + g.level * 0.003) { fire(tk, 2.2 + g.level * 0.05); }
      }

      // Bullets
      for (const b of bullets) {
        for (let s = 0; s < Math.ceil(b.speed) && !b.done; s++) {
          b.x += (b.dx * b.speed) / Math.ceil(b.speed);
          b.y += (b.dy * b.speed) / Math.ceil(b.speed);
          if (hitCells(b)) { b.done = true; boom(b.x, b.y, false); sfx('bump'); break; }
          for (const tk of tanks) {
            if (!tk.alive || tk === b.owner || (b.owner.isPlayer === tk.isPlayer)) { continue; }
            if (b.x > tk.x && b.x < tk.x + 16 && b.y > tk.y && b.y < tk.y + 16) {
              b.done = true;
              if (tk.isPlayer) {
                if (tk.safe > 0) { break; }
                tk.alive = false;
                boom(tk.x + 8, tk.y + 8, true);
                sfx('explode');
                Arcade.shake(15);
                Arcade.buzz(150);
                g.lives--;
                if (g.lives <= 0) { Arcade.over(); return; }
                spawnPlayer();
              } else if (--tk.hp <= 0) {
                tk.alive = false;
                g.score += tk.points;
                boom(tk.x + 8, tk.y + 8, true);
                sfx('explode');
              } else {
                sfx('hit');
              }
              break;
            }
          }
          for (const o of bullets) {
            if (o !== b && !o.done && o.owner.isPlayer !== b.owner.isPlayer && Math.abs(o.x - b.x) < 4 && Math.abs(o.y - b.y) < 4) {
              o.done = true; b.done = true;
            }
          }
        }
      }
      bullets = bullets.filter((b) => !b.done);
      tanks = tanks.filter((t) => t.alive);
      for (const b of booms) { b.t++; }
      booms = booms.filter((b) => b.t < 18);

      if (!baseAlive) {
        boom(7 * TILE + 8, 12 * TILE + 8, true);
        sfx('explode');
        g.lives = 0;
        Arcade.over('FLAG LOST');
        return;
      }
      if (spawned >= left && !tanks.some((t) => !t.isPlayer)) {
        g.score += 1000;
        Arcade.levelUp('AREA SECURED +1000');
      }
    },

    draw(g, d) {
      d.clear(C.dgray);
      d.rect(OX, OY, CW * CELL, CH * CELL, C.black);
      for (let cy = 0; cy < CH; cy++) {
        for (let cx = 0; cx < CW; cx++) {
          const c = cells[cy][cx], x = OX + cx * CELL, y = OY + cy * CELL;
          if (c === 'b') {
            d.rect(x, y, CELL, CELL, C.dred);
            d.rect(x, y + 3, CELL, 1, C.lgray);
            d.rect(x + (cy % 2 ? 2 : 6), y, 1, 3, C.lgray);
            d.rect(x + (cy % 2 ? 6 : 2), y + 4, 1, 4, C.lgray);
          } else if (c === 's') {
            d.rect(x, y, CELL, CELL, C.gray);
            d.rect(x + 2, y + 2, 4, 4, C.white);
          } else if (c === 'w') {
            d.rect(x, y, CELL, CELL, C.blue);
            d.rect(x + ((g.frame >> 4) + cx) % 6, y + 3, 2, 1, C.lblue);
          }
        }
      }
      const fx = OX + 7 * TILE, fy = OY + 12 * TILE;
      d.rect(fx + 3, fy + 2, 2, 13, C.lgray);
      d.rect(fx + 5, fy + 2, 9, 6, baseAlive ? C.red : C.dgray);
      d.text('*', fx + 7, fy + 3, C.yellow);
      for (const tk of tanks) {
        if (tk.isPlayer) {
          if (tk.safe <= 0 || (g.frame >> 2) % 2) { drawTank(d, tk, C.yellow); }
        } else {
          drawTank(d, tk, tk.hp > 1 && (g.frame >> 3) % 2 ? C.white : tk.color);
        }
      }
      for (let cy = 0; cy < CH; cy++) {
        for (let cx = 0; cx < CW; cx++) {
          if (cells[cy][cx] === 'g') {
            const x = OX + cx * CELL, y = OY + cy * CELL;
            d.rect(x, y, CELL, CELL, C.dgreen);
            d.rect(x + 1, y + 1, 2, 2, C.green);
            d.rect(x + 5, y + 4, 2, 2, C.green);
          }
        }
      }
      for (const b of bullets) { d.rect(OX + b.x - 1, OY + b.y - 1, 3, 3, C.white); }
      for (const b of booms) { d.circle(OX + b.x, OY + b.y, b.big ? b.t * 0.8 : b.t / 3, b.t < 6 ? C.white : C.orange); }
      d.hud(g, C.dgray);
      d.text('ENEMIES ' + (left - spawned + tanks.filter((t) => !t.isPlayer).length), 128, 14, C.white, 1, 'center');
    },
  });
})();
