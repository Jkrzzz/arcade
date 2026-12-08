/* @title Light Trails
 * @title_ja ライトトレイル
 * @description Neon bike duel. You leave a glowing wall behind you; make the computer riders crash first. More and faster rivals every level.
 * @description_ja ネオンバイクの対決。走ったあとに光のかべができるよ。コンピューターのライダーを先にぶつけさせよう。レベルごとにライバルが増えて速くなる。
 * @categories Action, Strategy, Arcade
 */
(function () {
  const { W, C, sfx, irnd } = Arcade;
  const CELL = 4, COLS = 64, ROWS = 56, TOP = 16;
  const RIDER_COLORS = [C.cyan, C.orange, C.pink, C.lgreen, C.yellow];
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  let grid, riders, layer, lctx, stepEvery, timer, queued;

  const blocked = (x, y) => x < 0 || y < 0 || x >= COLS || y >= ROWS || grid[y * COLS + x] !== 0;

  function paint(x, y, color) {
    grid[y * COLS + x] = 1;
    lctx.fillStyle = color;
    lctx.fillRect(x * CELL, y * CELL, CELL, CELL);
  }

  function room(x, y, limit) {
    // Flood fill: how much free space is reachable from (x, y)?
    if (blocked(x, y)) { return 0; }
    const seen = new Set([y * COLS + x]);
    const stack = [[x, y]];
    while (stack.length && seen.size < limit) {
      const [cx, cy] = stack.pop();
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx, ny = cy + dy, key = ny * COLS + nx;
        if (!blocked(nx, ny) && !seen.has(key)) { seen.add(key); stack.push([nx, ny]); }
      }
    }
    return seen.size;
  }

  function think(r) {
    let best = null, bestScore = -1;
    for (const d of DIRS) {
      if (d[0] === -r.dx && d[1] === -r.dy) { continue; }
      let score = room(r.x + d[0], r.y + d[1], 220);
      if (d[0] === r.dx && d[1] === r.dy) { score += 3; }
      score += Math.random() * 4;
      if (score > bestScore) { bestScore = score; best = d; }
    }
    if (best) { r.dx = best[0]; r.dy = best[1]; }
  }

  function startRound(g) {
    grid = new Uint8Array(COLS * ROWS);
    layer = document.createElement('canvas');
    layer.width = COLS * CELL;
    layer.height = ROWS * CELL;
    lctx = layer.getContext('2d');
    const cpus = Math.min(1 + Math.floor(g.level / 2), 4);
    const starts = [[8, ROWS / 2, 1, 0], [COLS - 9, ROWS / 2, -1, 0], [COLS / 2, 6, 0, 1], [COLS / 2, ROWS - 7, 0, -1], [COLS - 9, 8, -1, 0]];
    riders = [];
    for (let i = 0; i <= cpus; i++) {
      const [x, y, dx, dy] = starts[i];
      riders.push({ x, y, dx, dy, alive: true, cpu: i > 0, color: RIDER_COLORS[i] });
      paint(x, y, RIDER_COLORS[i]);
    }
    queued = null;
    timer = 0;
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'TURN WITH THE ARROWS': '矢印で曲がろう',
      'LAST RIDER STANDING WINS': '最後まで残れば勝ち',
      'YOU WIN THE ROUND!': 'ラウンドの勝ち!',
    },
    title: 'Light Trails',
    pad: { dpad: 'all', a: false },
    help: ['TURN WITH THE ARROWS', 'LAST RIDER STANDING WINS'],
    titleColor: C.black,

    init(g) { g.lives = 3; },

    startLevel(g) {
      stepEvery = Math.max(2, 5 - Math.floor(g.level / 2));
      startRound(g);
    },

    update(g, k) {
      const player = riders[0];
      const p = k.press;
      const want = p.up ? [0, -1] : p.down ? [0, 1] : p.left ? [-1, 0] : p.right ? [1, 0] : null;
      if (want && !(want[0] === -player.dx && want[1] === -player.dy)) { queued = want; }

      if (++timer < stepEvery) { return; }
      timer = 0;
      if (queued) { player.dx = queued[0]; player.dy = queued[1]; queued = null; }

      for (const r of riders) { if (r.alive && r.cpu) { think(r); } }
      const targets = riders.filter((r) => r.alive).map((r) => ({ r, x: r.x + r.dx, y: r.y + r.dy }));
      for (const t of targets) {
        const headOn = targets.some((o) => o !== t && o.x === t.x && o.y === t.y);
        if (blocked(t.x, t.y) || headOn) { t.r.alive = false; t.r.crashed = 20; sfx(t.r.cpu ? 'hit' : 'explode'); }
      }
      for (const t of targets) {
        if (t.r.alive) { t.r.x = t.x; t.r.y = t.y; paint(t.x, t.y, t.r.color); }
      }
      g.score += 1;

      if (!player.alive) {
        Arcade.shake(15);
        Arcade.buzz(150);
        g.lives--;
        if (g.lives <= 0) { Arcade.over(); return; }
        startRound(g);
        Arcade.banner('CRASHED!', 'LIVES LEFT ' + g.lives, 80);
        return;
      }
      if (riders.every((r) => !r.cpu || !r.alive)) {
        g.score += 500 * g.level;
        Arcade.levelUp('YOU WIN THE ROUND!');
      }
    },

    draw(g, d) {
      d.clear(C.black);
      for (let x = 0; x <= COLS; x += 8) { d.rect(x * CELL, TOP, 1, ROWS * CELL, '#101830'); }
      for (let y = 0; y <= ROWS; y += 8) { d.rect(0, TOP + y * CELL, W, 1, '#101830'); }
      d.ctx.drawImage(layer, 0, TOP);
      for (const r of riders) {
        if (r.alive) { d.rect(r.x * CELL - 1, TOP + r.y * CELL - 1, CELL + 2, CELL + 2, C.white); }
        else if (r.crashed > 0) { r.crashed--; d.circle(r.x * CELL + 2, TOP + r.y * CELL + 2, 20 - r.crashed, r.color); }
      }
      d.hud(g);
      d.text('RIVALS ' + riders.filter((r) => r.cpu && r.alive).length, W / 2, 10, C.cyan, 1, 'center');
    },
  });
})();
