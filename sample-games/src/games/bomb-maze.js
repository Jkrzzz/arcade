/* @title Bomb Maze
 * @title_ja ボムメイズ
 * @description Drop bombs to blast crates and trap the blob monsters. Find power-ups for more bombs and bigger blasts, then take the exit.
 * @description_ja ばくだんで木箱をこわして、ブロブモンスターをやっつけよう。パワーアップでばくだんを増やし、爆風を大きくしたら出口へ！
 * @categories Action, Strategy, Puzzle
 */
(function () {
  const { C, sfx, irnd, shuffle } = Arcade;
  const T = 16, COLS = 15, ROWS = 13, OX = 8, OY = 24;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  let tiles, items, bombs, fires, enemies, player, maxBombs, range, exitOpen;

  const key = (x, y) => y * COLS + x;
  const bombAt = (x, y) => bombs.some((b) => b.x === x && b.y === y);
  const walkable = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && tiles[y][x] === 0 && !bombAt(x, y);
  const tileOf = (e) => (e.prog >= T / 2 ? { x: e.tx + e.dx, y: e.ty + e.dy } : { x: e.tx, y: e.ty });
  const pos = (e) => ({ x: OX + e.tx * T + (e.dx * e.prog), y: OY + e.ty * T + (e.dy * e.prog) });

  function generate(g) {
    tiles = [];
    for (let y = 0; y < ROWS; y++) {
      tiles.push([]);
      for (let x = 0; x < COLS; x++) {
        const solid = x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1 || (x % 2 === 0 && y % 2 === 0);
        const nearStart = x <= 2 && y <= 2;
        tiles[y].push(solid ? 1 : !nearStart && Math.random() < 0.45 ? 2 : 0);
      }
    }
    const soft = [];
    tiles.forEach((row, y) => row.forEach((t, x) => { if (t === 2) { soft.push([x, y]); } }));
    shuffle(soft);
    items = new Map();
    items.set(key(...soft[0]), { type: 'exit', seen: false });
    items.set(key(...soft[1]), { type: 'bomb', seen: false });
    items.set(key(...soft[2]), { type: 'fire', seen: false });
    if (soft[3] && Math.random() < 0.5) { items.set(key(...soft[3]), { type: Math.random() < 0.5 ? 'bomb' : 'fire', seen: false }); }

    bombs = []; fires = [];
    player = { tx: 1, ty: 1, dx: 0, dy: 0, prog: 0 };
    exitOpen = false;
    enemies = [];
    const floor = [];
    tiles.forEach((row, y) => row.forEach((t, x) => { if (t === 0 && x + y > 8) { floor.push([x, y]); } }));
    shuffle(floor);
    const count = Math.min(3 + g.level, 9);
    for (let i = 0; i < count && i < floor.length; i++) {
      enemies.push({ tx: floor[i][0], ty: floor[i][1], dx: 0, dy: 0, prog: 0, alive: true, speed: Math.min(1, 0.5 + g.level * 0.05) });
    }
  }

  function stepEntity(e, speed, chooseNext) {
    if (!e.dx && !e.dy) { chooseNext(e); }
    if (!e.dx && !e.dy) { return; }
    e.prog += speed;
    if (e.prog >= T) {
      e.tx += e.dx; e.ty += e.dy; e.prog = 0;
      chooseNext(e);
    }
  }

  function wander(e) {
    const ahead = walkable(e.tx + e.dx, e.ty + e.dy) && (e.dx || e.dy);
    if (ahead && Math.random() < 0.7) { return; }
    const options = DIRS.filter(([dx, dy]) => walkable(e.tx + dx, e.ty + dy));
    if (!options.length) { e.dx = 0; e.dy = 0; return; }
    const [dx, dy] = options[irnd(options.length)];
    e.dx = dx; e.dy = dy;
  }

  function explode(b) {
    bombs = bombs.filter((o) => o !== b);
    sfx('explode');
    Arcade.shake(6);
    const cells = [[b.x, b.y]];
    for (const [dx, dy] of DIRS) {
      for (let i = 1; i <= b.range; i++) {
        const x = b.x + dx * i, y = b.y + dy * i;
        if (tiles[y][x] === 1) { break; }
        cells.push([x, y]);
        if (tiles[y][x] === 2) {
          tiles[y][x] = 0;
          const it = items.get(key(x, y));
          if (it) { it.seen = true; }
          break;
        }
        const other = bombs.find((o) => o.x === x && o.y === y);
        if (other) { other.t = Math.min(other.t, 2); }
      }
    }
    cells.forEach(([x, y]) => fires.push({ x, y, t: 30 }));
  }

  function die(g) {
    sfx('die');
    Arcade.buzz(150);
    g.lives--;
    if (g.lives <= 0) { Arcade.over(); return; }
    generate(g);
    Arcade.banner('BOOM!', 'LIVES LEFT ' + g.lives, 80);
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'A: DROP A BOMB': 'A: ばくだんをおく',
      'BEAT ALL BLOBS, FIND THE EXIT': 'ブロブをたおして出口へ',
      'BOOM!': 'ドカーン!',
      'MORE BLOBS AHEAD': 'ブロブがふえるぞ',
    },
    title: 'Bomb Maze',
    pad: { dpad: 'all', a: 'BOMB' },
    help: ['A: DROP A BOMB', 'BEAT ALL BLOBS, FIND THE EXIT'],
    titleColor: C.dgreen,

    init(g) { g.lives = 3; maxBombs = 1; range = 2; },

    startLevel(g) { generate(g); },

    update(g, k) {
      const h = k.held;
      const want = h.up ? [0, -1] : h.down ? [0, 1] : h.left ? [-1, 0] : h.right ? [1, 0] : null;
      if (player.dx || player.dy) {
        if (want && want[0] === -player.dx && want[1] === -player.dy) {
          player.tx += player.dx; player.ty += player.dy; player.prog = T - player.prog; player.dx = want[0]; player.dy = want[1];
        }
      }
      stepEntity(player, 1.3, (p) => {
        p.dx = 0; p.dy = 0;
        if (want && walkable(p.tx + want[0], p.ty + want[1])) { p.dx = want[0]; p.dy = want[1]; }
      });

      const here = tileOf(player);
      if (k.press.a && bombs.length < maxBombs && !bombAt(here.x, here.y) && tiles[here.y][here.x] === 0) {
        bombs.push({ x: here.x, y: here.y, t: 150, range });
        sfx('drop');
      }
      for (const b of bombs.slice()) { if (--b.t <= 0) { explode(b); } }

      for (const f of fires) {
        f.t--;
        for (const e of enemies) {
          const et = tileOf(e);
          if (e.alive && et.x === f.x && et.y === f.y) { e.alive = false; g.score += 100 * g.level; sfx('hit'); }
        }
      }
      fires = fires.filter((f) => f.t > 0);
      const burning = fires.some((f) => f.x === here.x && f.y === here.y);
      if (burning) { die(g); return; }

      const pp = pos(player);
      for (const e of enemies) {
        if (!e.alive) { continue; }
        stepEntity(e, e.speed, wander);
        const ep = pos(e);
        if (Math.abs(ep.x - pp.x) < 11 && Math.abs(ep.y - pp.y) < 11) { die(g); return; }
      }
      enemies = enemies.filter((e) => e.alive);
      if (!enemies.length && !exitOpen) { exitOpen = true; sfx('power'); }

      const it = items.get(key(here.x, here.y));
      if (it && it.seen && tiles[here.y][here.x] === 0) {
        if (it.type === 'bomb') { maxBombs = Math.min(maxBombs + 1, 6); items.delete(key(here.x, here.y)); sfx('power'); g.score += 200; }
        if (it.type === 'fire') { range = Math.min(range + 1, 6); items.delete(key(here.x, here.y)); sfx('power'); g.score += 200; }
        if (it.type === 'exit' && exitOpen && player.prog === 0) {
          g.score += 1000 * g.level;
          Arcade.levelUp('MORE BLOBS AHEAD');
        }
      }
    },

    draw(g, d) {
      d.clear(C.dgray);
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const px = OX + x * T, py = OY + y * T, t = tiles[y][x];
          if (t === 1) {
            d.rect(px, py, T, T, C.gray);
            d.rect(px, py, T, 2, C.lgray);
            d.rect(px, py + T - 2, T, 2, C.dgray);
          } else {
            d.rect(px, py, T, T, '#207020');
            const it = items.get(key(x, y));
            if (it && it.seen && t === 0) {
              if (it.type === 'exit') {
                d.rect(px + 2, py + 2, 12, 12, exitOpen && (g.frame >> 3) % 2 ? C.yellow : C.brown);
                d.rect(px + 5, py + 5, 6, 9, C.black);
              } else {
                d.rect(px + 2, py + 2, 12, 12, C.dblue);
                d.text(it.type === 'bomb' ? 'B' : 'F', px + 7, py + 6, C.white, 1, 'center');
              }
            }
            if (t === 2) {
              d.rect(px, py, T, T, C.brown);
              d.rect(px, py + 7, T, 1, C.dbrown);
              d.rect(px + 7, py, 1, 7, C.dbrown);
              d.rect(px + 3, py + 8, 1, 8, C.dbrown);
              d.rect(px + 11, py + 8, 1, 8, C.dbrown);
            }
          }
        }
      }
      for (const b of bombs) {
        const px = OX + b.x * T + 8, py = OY + b.y * T + 9;
        d.circle(px, py, 5 + ((b.t >> 3) % 2), C.black);
        d.rect(px + 2, py - 8, 2, 3, (b.t >> 2) % 2 ? C.red : C.yellow);
      }
      for (const f of fires) {
        d.rect(OX + f.x * T + 1, OY + f.y * T + 1, T - 2, T - 2, f.t > 15 ? C.yellow : C.orange);
        d.rect(OX + f.x * T + 5, OY + f.y * T + 5, 6, 6, C.white);
      }
      for (const e of enemies) {
        const p = pos(e);
        d.circle(p.x + 8, p.y + 8, 6, C.pink);
        d.rect(p.x + 5, p.y + 6, 2, 3, C.black);
        d.rect(p.x + 9, p.y + 6, 2, 3, C.black);
      }
      const p = pos(player);
      d.rect(p.x + 4, p.y + 1, 8, 7, C.white);
      d.rect(p.x + 6, p.y + 3, 1, 2, C.black);
      d.rect(p.x + 9, p.y + 3, 1, 2, C.black);
      d.rect(p.x + 3, p.y + 8, 10, 5, C.blue);
      d.rect(p.x + 4, p.y + 13, 3, 3, C.pink);
      d.rect(p.x + 9, p.y + 13, 3, 3, C.pink);
      d.hud(g, C.dgray);
      d.text('BOMBS ' + maxBombs + '  FIRE ' + range + (exitOpen ? '  EXIT OPEN!' : ''), 128, 14, exitOpen ? C.yellow : C.white, 1, 'center');
    },
  });
})();
