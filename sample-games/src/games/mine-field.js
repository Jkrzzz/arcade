/* @title Mine Field
 * @title_ja マインフィールド
 * @description Uncover every safe square without hitting a mine. Numbers tell how many mines touch a square. The fields grow each level.
 * @description_ja 地雷をふまずに、安全なマスをぜんぶ開けよう。数字はとなりにある地雷の数。レベルごとにフィールドが広くなるよ。
 * @categories Puzzle, Brain Teaser, Strategy
 */
(function () {
  const { C, sfx, irnd } = Arcade;
  const SIZES = [
    { c: 9, r: 9, m: 10 }, { c: 12, r: 10, m: 18 }, { c: 14, r: 11, m: 28 }, { c: 16, r: 12, m: 38 }, { c: 16, r: 13, m: 46 },
  ];
  const CELL = 14;
  const NUMBER_COLORS = [null, C.lblue, C.lgreen, C.red, C.purple, C.orange, C.cyan, C.white, C.lgray];

  let size, cells, cursor, first, opened, startFrame, deadTimer, ox, oy;

  function sizeFor(level) {
    if (level <= SIZES.length) { return SIZES[level - 1]; }
    return { c: 16, r: 13, m: Math.min(70, 46 + (level - SIZES.length) * 4) };
  }

  const at = (x, y) => (x >= 0 && y >= 0 && x < size.c && y < size.r ? cells[y * size.c + x] : null);
  const around = (x, y) => {
    const list = [];
    for (let dy = -1; dy <= 1; dy++) { for (let dx = -1; dx <= 1; dx++) { if ((dx || dy) && at(x + dx, y + dy)) { list.push([x + dx, y + dy]); } } }
    return list;
  };

  function newBoard(g) {
    size = sizeFor(g.level);
    cells = Array.from({ length: size.c * size.r }, () => ({ mine: false, n: 0, open: false, flag: false }));
    cursor = { x: Math.floor(size.c / 2), y: Math.floor(size.r / 2) };
    first = true; opened = 0; deadTimer = 0;
    startFrame = g.frame;
    ox = Math.floor((256 - size.c * CELL) / 2);
    oy = 30 + Math.floor((200 - size.r * CELL) / 2);
  }

  function placeMines(safeX, safeY) {
    let placed = 0;
    while (placed < size.m) {
      const x = irnd(size.c), y = irnd(size.r);
      const c = at(x, y);
      if (c.mine || (Math.abs(x - safeX) <= 1 && Math.abs(y - safeY) <= 1)) { continue; }
      c.mine = true;
      placed++;
    }
    for (let y = 0; y < size.r; y++) {
      for (let x = 0; x < size.c; x++) { at(x, y).n = around(x, y).filter(([ax, ay]) => at(ax, ay).mine).length; }
    }
  }

  function reveal(g, x, y) {
    const c = at(x, y);
    if (!c || c.open || c.flag) { return; }
    if (first) { placeMines(x, y); first = false; }
    if (c.mine) {
      c.open = true;
      cells.forEach((k) => { if (k.mine) { k.open = true; } });
      sfx('explode');
      Arcade.shake(20);
      Arcade.buzz(200);
      deadTimer = 100;
      return;
    }
    const stack = [[x, y]];
    while (stack.length) {
      const [cx, cy] = stack.pop();
      const k = at(cx, cy);
      if (k.open || k.flag) { continue; }
      k.open = true;
      opened++;
      if (k.n === 0) { stack.push(...around(cx, cy)); }
    }
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'A: OPEN  B: FLAG A MINE': 'A: 開ける  B: 旗を立てる',
      'A ON A NUMBER: OPEN AROUND IT': '数字の上でA: まわりを開ける',
      'NEW FIELD': '新しいフィールド',
      'FIELD CLEARED +{n}': 'フィールドクリア +{n}',
    },
    title: 'Mine Field',
    pad: { dpad: 'all', a: 'OPEN', b: 'FLAG' },
    help: ['A: OPEN  B: FLAG A MINE', 'A ON A NUMBER: OPEN AROUND IT'],
    titleColor: C.dgray,

    init(g) { g.lives = 3; },

    startLevel(g) { newBoard(g); },

    update(g, k) {
      if (deadTimer > 0) {
        if (--deadTimer === 0) {
          g.lives--;
          if (g.lives <= 0) { Arcade.over(); return; }
          newBoard(g);
          Arcade.banner('NEW FIELD', 'LIVES LEFT ' + g.lives, 70);
        }
        return;
      }
      const r = k.repeat;
      if (r.left) { cursor.x = (cursor.x - 1 + size.c) % size.c; }
      if (r.right) { cursor.x = (cursor.x + 1) % size.c; }
      if (r.up) { cursor.y = (cursor.y - 1 + size.r) % size.r; }
      if (r.down) { cursor.y = (cursor.y + 1) % size.r; }

      const c = at(cursor.x, cursor.y);
      if (k.press.b && !c.open) { c.flag = !c.flag; sfx('move'); }
      if (k.press.a) {
        if (c.open && c.n > 0) {
          const list = around(cursor.x, cursor.y);
          if (list.filter(([x, y]) => at(x, y).flag).length === c.n) { list.forEach(([x, y]) => reveal(g, x, y)); }
        } else {
          reveal(g, cursor.x, cursor.y);
        }
        if (deadTimer === 0) { sfx('select'); }
      }

      if (deadTimer === 0 && !first && opened === size.c * size.r - size.m) {
        const seconds = Math.floor((g.frame - startFrame) / 60);
        const bonus = 100 * g.level + Math.max(0, 300 - seconds) * g.level;
        g.score += bonus;
        Arcade.levelUp('FIELD CLEARED +' + bonus);
      }
    },

    draw(g, d) {
      d.clear(C.dgray);
      d.rect(ox - 3, oy - 3, size.c * CELL + 6, size.r * CELL + 6, C.black);
      for (let y = 0; y < size.r; y++) {
        for (let x = 0; x < size.c; x++) {
          const c = at(x, y), px = ox + x * CELL, py = oy + y * CELL;
          if (c.open) {
            d.rect(px, py, CELL, CELL, c.mine ? C.dred : '#202020');
            d.box(px, py, CELL, CELL, '#303030');
            if (c.mine) { d.circle(px + 7, py + 7, 4, C.black); d.rect(px + 5, py + 5, 2, 2, C.white); }
            else if (c.n) { d.text(String(c.n), px + 6, py + 4, NUMBER_COLORS[c.n], 1, 'center'); }
          } else {
            d.rect(px, py, CELL, CELL, C.gray);
            d.rect(px, py, CELL, 1, C.lgray);
            d.rect(px, py, 1, CELL, C.lgray);
            d.rect(px, py + CELL - 1, CELL, 1, C.dgray);
            d.rect(px + CELL - 1, py, 1, CELL, C.dgray);
            if (c.flag) { d.rect(px + 5, py + 3, 1, 8, C.black); d.fill([[px + 6, py + 3], [px + 11, py + 5], [px + 6, py + 7]], C.red); }
          }
        }
      }
      if ((g.frame >> 3) % 3) { d.box(ox + cursor.x * CELL - 1, oy + cursor.y * CELL - 1, CELL + 2, CELL + 2, C.yellow); }
      d.hud(g);
      const flags = cells.filter((c) => c.flag).length;
      d.text('MINES ' + (size.m - flags), 4, 14, C.red);
      d.text('TIME ' + (first ? 0 : Math.floor((g.frame - startFrame) / 60)), 252, 14, C.white, 1, 'right');
    },
  });
})();
