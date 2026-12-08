/* @title Maze Muncher
 * @title_ja メイズマンチャー
 * @description Munch every dot in a new random maze each level while robots hunt you. Grab a power cell to turn the tables.
 * @description_ja ロボットに追われながら、毎回ちがう迷路のドットをぜんぶ食べよう。パワーセルを取れば反撃のチャンス！
 * @categories Arcade, Action, Retro
 */
(function () {
  const { W, C, sfx, irnd, shuffle } = Arcade;
  const COLS = 31, ROWS = 27, T = 8, OX = 4, OY = 18;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const ROBOT_COLORS = [C.red, C.pink, C.cyan, C.orange, C.lgreen, C.purple];
  const ROBOT = ['.1111.', '111111', '1.11.1', '111111', '111111', '1.1.1.'];

  let grid, dots, dotCount, player, robots, scared, combo, layer, home;

  const open = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && grid[y][x] === 0;

  function makeMaze() {
    grid = Array.from({ length: ROWS }, () => Array(COLS).fill(1));
    const stack = [[1, 1]];
    grid[1][1] = 0;
    while (stack.length) {
      const [x, y] = stack[stack.length - 1];
      const options = shuffle(DIRS.slice()).filter(([dx, dy]) => {
        const nx = x + dx * 2, ny = y + dy * 2;
        return nx > 0 && ny > 0 && nx < COLS - 1 && ny < ROWS - 1 && grid[ny][nx] === 1;
      });
      if (!options.length) { stack.pop(); continue; }
      const [dx, dy] = options[0];
      grid[y + dy][x + dx] = 0;
      grid[y + dy * 2][x + dx * 2] = 0;
      stack.push([x + dx * 2, y + dy * 2]);
    }
    // Remove dead ends and add loops, so there is always a way to escape
    for (let y = 1; y < ROWS - 1; y += 2) {
      for (let x = 1; x < COLS - 1; x += 2) {
        const walls = DIRS.filter(([dx, dy]) => grid[y + dy][x + dx] === 1);
        if (walls.length >= 3 || Math.random() < 0.12) {
          const breakable = shuffle(walls.slice()).filter(([dx, dy]) => {
            const nx = x + dx * 2, ny = y + dy * 2;
            return nx > 0 && ny > 0 && nx < COLS - 1 && ny < ROWS - 1;
          });
          if (breakable.length) { grid[y + breakable[0][1]][x + breakable[0][0]] = 0; }
        }
      }
    }
  }

  function drawLayer() {
    layer = document.createElement('canvas');
    layer.width = COLS * T;
    layer.height = ROWS * T;
    const c = layer.getContext('2d');
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x] !== 1) { continue; }
        c.fillStyle = C.dblue;
        c.fillRect(x * T, y * T, T, T);
        c.fillStyle = C.lblue;
        if (open(x, y - 1)) { c.fillRect(x * T, y * T, T, 1); }
        if (open(x, y + 1)) { c.fillRect(x * T, y * T + T - 1, T, 1); }
        if (open(x - 1, y)) { c.fillRect(x * T, y * T, 1, T); }
        if (open(x + 1, y)) { c.fillRect(x * T + T - 1, y * T, 1, T); }
      }
    }
  }

  function placeActors(g) {
    player = { tx: 15, ty: 25, dx: 0, dy: 0, prog: 0, want: null, speed: 1 };
    if (!open(15, 25)) { player.tx = 1; player.ty = 25; }
    home = { tx: 15, ty: 1 };
    if (!open(15, 1)) { home = { tx: 1, ty: 1 }; }
    const count = Math.min(2 + g.level, 6);
    robots = Array.from({ length: count }, (_, i) => ({
      tx: home.tx, ty: home.ty, dx: 0, dy: 0, prog: 0, wait: i * 120, mode: 'chase', color: ROBOT_COLORS[i],
    }));
    scared = 0;
  }

  function pixel(e) {
    return { x: OX + (e.tx + (e.dx * e.prog) / T) * T + T / 2, y: OY + (e.ty + (e.dy * e.prog) / T) * T + T / 2 };
  }

  function eat(g, x, y) {
    const v = dots[y][x];
    if (!v) { return; }
    dots[y][x] = 0;
    dotCount--;
    if (v === 2) {
      g.score += 50;
      scared = Math.max(150, 420 - g.level * 30);
      combo = 1;
      sfx('power');
      robots.forEach((r) => { if (r.mode === 'chase') { r.mode = 'scared'; } });
    } else {
      g.score += 10;
      if (dotCount % 2 === 0) { sfx('move'); }
    }
  }

  function chooseRobotDir(r, g) {
    const options = DIRS.filter(([dx, dy]) => open(r.tx + dx, r.ty + dy) && !(dx === -r.dx && dy === -r.dy && (r.dx || r.dy)));
    const list = options.length ? options : DIRS.filter(([dx, dy]) => open(r.tx + dx, r.ty + dy));
    if (!list.length) { r.dx = 0; r.dy = 0; return; }
    let target = { x: player.tx, y: player.ty };
    if (r.mode === 'eyes') { target = { x: home.tx, y: home.ty }; }
    const randomness = r.mode === 'chase' ? Math.max(0.05, 0.35 - g.level * 0.04) : 0;
    let choice;
    if (r.mode === 'scared' || Math.random() < randomness) {
      choice = list[irnd(list.length)];
    } else {
      choice = list.reduce((bestDir, d) => {
        const dist = Math.hypot(r.tx + d[0] - target.x, r.ty + d[1] - target.y);
        return dist < bestDir.dist ? { d, dist } : bestDir;
      }, { d: list[0], dist: Infinity }).d;
    }
    r.dx = choice[0];
    r.dy = choice[1];
  }

  function moveRobot(r, g) {
    if (r.wait > 0) { r.wait--; return; }
    const speed = r.mode === 'eyes' ? 2 : r.mode === 'scared' ? 0.5 : Math.min(0.95, 0.7 + g.level * 0.04);
    if (!r.dx && !r.dy) { chooseRobotDir(r, g); }
    r.prog += speed;
    while (r.prog >= T) {
      r.prog -= T;
      r.tx += r.dx;
      r.ty += r.dy;
      if (r.mode === 'eyes' && r.tx === home.tx && r.ty === home.ty) { r.mode = 'chase'; }
      chooseRobotDir(r, g);
    }
  }

  function movePlayer(g, k) {
    const h = k.held;
    const want = h.up ? [0, -1] : h.down ? [0, 1] : h.left ? [-1, 0] : h.right ? [1, 0] : null;
    if (want) { player.want = want; }
    const p = player;
    const w = p.want;
    if (!p.dx && !p.dy) {
      if (w && open(p.tx + w[0], p.ty + w[1])) { p.dx = w[0]; p.dy = w[1]; }
    } else if (w && w[0] === -p.dx && w[1] === -p.dy) {
      p.tx += p.dx; p.ty += p.dy; p.prog = T - p.prog; p.dx = w[0]; p.dy = w[1];
    }
    if (!p.dx && !p.dy) { return; }
    p.prog += p.speed;
    while (p.prog >= T) {
      p.prog -= T;
      p.tx += p.dx;
      p.ty += p.dy;
      eat(g, p.tx, p.ty);
      if (w && open(p.tx + w[0], p.ty + w[1])) { p.dx = w[0]; p.dy = w[1]; }
      else if (!open(p.tx + p.dx, p.ty + p.dy)) { p.dx = 0; p.dy = 0; p.prog = 0; break; }
    }
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'EAT ALL DOTS': 'ドットをぜんぶ食べよう',
      'POWER CELL = EAT ROBOTS': 'パワーセルでロボットを食べる',
      'CAUGHT!': 'つかまった!',
      'NEW MAZE, FASTER ROBOTS': '新しい迷路 ロボットも速いぞ',
    },
    title: 'Maze Muncher',
    pad: { dpad: 'all', a: false },
    help: ['EAT ALL DOTS', 'POWER CELL = EAT ROBOTS'],

    init(g) { g.lives = 3; },

    startLevel(g) {
      makeMaze();
      dots = grid.map((row) => row.map((v) => (v === 0 ? 1 : 0)));
      [[1, 1], [COLS - 2, 1], [1, ROWS - 2], [COLS - 2, ROWS - 2]].forEach(([x, y]) => { if (open(x, y)) { dots[y][x] = 2; } });
      placeActors(g);
      dots[player.ty][player.tx] = 0;
      dotCount = dots.flat().filter(Boolean).length;
      drawLayer();
    },

    update(g, k) {
      movePlayer(g, k);
      if (scared > 0 && --scared === 0) { robots.forEach((r) => { if (r.mode === 'scared') { r.mode = 'chase'; } }); }
      const pp = pixel(player);
      for (const r of robots) {
        moveRobot(r, g);
        const rp = pixel(r);
        if (r.wait <= 0 && Math.abs(rp.x - pp.x) < 6 && Math.abs(rp.y - pp.y) < 6) {
          if (r.mode === 'scared') {
            r.mode = 'eyes';
            g.score += 200 * combo;
            combo *= 2;
            sfx('coin');
          } else if (r.mode === 'chase') {
            sfx('die');
            Arcade.shake(12);
            Arcade.buzz(150);
            g.lives--;
            if (g.lives <= 0) { Arcade.over(); return; }
            placeActors(g);
            Arcade.banner('CAUGHT!', 'LIVES LEFT ' + g.lives, 70);
            return;
          }
        }
      }
      if (dotCount <= 0) {
        g.score += 1000;
        Arcade.levelUp('NEW MAZE, FASTER ROBOTS');
      }
    },

    draw(g, d) {
      d.clear(C.black);
      d.ctx.drawImage(layer, OX, OY);
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (dots[y][x] === 1) { d.rect(OX + x * T + 3, OY + y * T + 3, 2, 2, C.cream); }
          if (dots[y][x] === 2 && (g.frame >> 3) % 2) { d.circle(OX + x * T + 4, OY + y * T + 4, 3, C.white); }
        }
      }
      for (const r of robots) {
        const p = pixel(r);
        if (r.mode === 'eyes') {
          d.rect(p.x - 3, p.y - 1, 2, 2, C.white);
          d.rect(p.x + 1, p.y - 1, 2, 2, C.white);
        } else {
          const color = r.mode === 'scared' ? (scared < 90 && (g.frame >> 3) % 2 ? C.white : C.blue) : r.color;
          d.spr(ROBOT, p.x - 3, p.y - 3, [null, color]);
          d.rect(p.x - 2, p.y - 1, 1, 1, C.black);
          d.rect(p.x + 1, p.y - 1, 1, 1, C.black);
        }
      }
      const p = pixel(player);
      d.circle(p.x, p.y, 3.5, C.yellow);
      const open = (g.frame >> 2) % 2 && (player.dx || player.dy);
      if (open) {
        const fx = player.dx || 0, fy = player.dy || 0;
        d.fill([[p.x, p.y], [p.x + fx * 5 - fy * 3, p.y + fy * 5 - fx * 3], [p.x + fx * 5 + fy * 3, p.y + fy * 5 + fx * 3]], C.black);
      }
      d.hud(g);
      d.text('DOTS ' + dotCount, W / 2, 11, C.cream, 1, 'center');
    },
  });
})();
