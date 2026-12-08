/* @title Slide Puzzle
 * @title_ja スライドパズル
 * @description Slide the numbered tiles back into order. Starts with 3x3 and grows to a tough 5x5. Fewer moves means more points.
 * @description_ja 数字のタイルをすべらせて、順番どおりにならべよう。3x3から始まって、難しい5x5まで。少ない手数ほど高得点。
 * @categories Puzzle, Brain Teaser
 */
(function () {
  const { C, sfx, irnd } = Arcade;
  const STAGES = [[3, 20], [3, 80], [4, 60], [4, 160], [5, 120], [5, 260]];
  const ROW_COLORS = [C.red, C.orange, C.yellow, C.lgreen, C.lblue];

  let n, tiles, blank, moves, tileSize, ox, oy, solvedFlash;

  function solved() {
    for (let i = 0; i < n * n - 1; i++) { if (tiles[i] !== i + 1) { return false; } }
    return true;
  }

  function slide(dir) {
    // The tile next to the blank moves INTO the blank (in the pressed direction)
    const bx = blank % n, by = Math.floor(blank / n);
    const from = { up: [bx, by + 1], down: [bx, by - 1], left: [bx + 1, by], right: [bx - 1, by] }[dir];
    if (!from || from[0] < 0 || from[1] < 0 || from[0] >= n || from[1] >= n) { return false; }
    const src = from[1] * n + from[0];
    tiles[blank] = tiles[src];
    tiles[src] = 0;
    blank = src;
    return true;
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'ARROWS SLIDE A TILE': '矢印でタイルを',
      'INTO THE EMPTY SPACE': '空いた場所へすべらせる',
      'PUT 1, 2, 3... IN ORDER': '1、2、3…の順にならべよう',
      'ALL SOLVED!': 'ぜんぶクリア!',
    },
    title: 'Slide Puzzle',
    pad: { dpad: 'all', a: false },
    help: ['ARROWS SLIDE A TILE', 'INTO THE EMPTY SPACE', 'PUT 1, 2, 3... IN ORDER'],
    titleColor: C.purple,

    init(g) { g.lives = null; },

    startLevel(g) {
      if (g.level > STAGES.length) { Arcade.over('ALL SOLVED!', true); return; }
      const [size, shuffles] = STAGES[g.level - 1];
      n = size;
      tiles = Array.from({ length: n * n }, (_, i) => (i + 1) % (n * n));
      blank = n * n - 1;
      const dirs = ['up', 'down', 'left', 'right'];
      const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' };
      let last = null;
      for (let i = 0; i < shuffles || solved(); i++) {
        const dir = dirs[irnd(4)];
        if (dir === opposite[last]) { continue; }
        if (slide(dir)) { last = dir; }
      }
      moves = 0;
      solvedFlash = 0;
      tileSize = Math.floor(190 / n);
      ox = Math.floor((256 - tileSize * n) / 2);
      oy = 32 + Math.floor((196 - tileSize * n) / 2);
    },

    update(g, k) {
      if (solvedFlash > 0) {
        if (--solvedFlash === 0) {
          const bonus = Math.max(100, 2000 - moves * 10) * g.level;
          g.score += bonus;
          if (g.level >= STAGES.length) { Arcade.over('ALL SOLVED!', true); return; }
          Arcade.levelUp('SOLVED IN ' + moves + ' MOVES');
        }
        return;
      }
      const r = k.repeat;
      for (const dir of ['up', 'down', 'left', 'right']) {
        if (r[dir] && slide(dir)) { moves++; sfx('move'); }
      }
      if (solved()) { solvedFlash = 60; sfx('win'); }
    },

    draw(g, d) {
      d.clear(C.navy);
      d.rect(ox - 4, oy - 4, tileSize * n + 8, tileSize * n + 8, C.dgray);
      d.rect(ox, oy, tileSize * n, tileSize * n, C.black);
      tiles.forEach((v, i) => {
        if (!v) { return; }
        const x = ox + (i % n) * tileSize, y = oy + Math.floor(i / n) * tileSize;
        const home = v - 1 === i;
        const color = ROW_COLORS[Math.floor((v - 1) / n) % ROW_COLORS.length];
        d.rect(x + 1, y + 1, tileSize - 2, tileSize - 2, solvedFlash && (g.frame >> 2) % 2 ? C.white : color);
        d.rect(x + 1, y + 1, tileSize - 2, 2, C.white);
        d.rect(x + 1, y + tileSize - 3, tileSize - 2, 2, C.black);
        d.textS(String(v), x + tileSize / 2, y + tileSize / 2 - 5, home ? C.white : C.black, 2, 'center');
      });
      d.hud(g);
      d.text('MOVES ' + moves + '   ' + n + 'X' + n, 128, 14, C.white, 1, 'center');
    },
  });
})();
