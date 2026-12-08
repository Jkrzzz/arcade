/* @title Crate Pusher
 * @title_ja 倉庫番パズル
 * @description Warehouse puzzle. Push every crate onto a target spot. You can only push, never pull, so think before you move! Eight stages.
 * @description_ja 倉庫のパズル。木箱をぜんぶ目印の上に押そう。押すことはできても引けないので、よく考えて動こう！全8ステージ。
 * @categories Puzzle, Brain Teaser, Strategy
 */
(function () {
  const { C, sfx } = Arcade;
  // '#' wall, '.' target, '$' crate, '*' crate on target, '@' player, '+' player on target
  const LEVELS = [
    ['#####', '#@$.#', '#####'],
    ['######', '#    #', '#@$$.#', '#   .#', '######'],
    ['#######', '#  .  #', '# $#$ #', '#.  @ #', '#######'],
    ['  ####', '###  #', '#@ $ #', '# $. #', '#  . #', '######'],
    ['######', '#.  .#', '# $$ #', '#  @ #', '######'],
    [' #####', ' #   ##', '## $  #', '# .#$ #', '#  .@ #', '#######'],
    ['########', '#  #   #', '# $  $ #', '#  ## .#', '#.   @ #', '########'],
    ['#######', '#     #', '# $.$ #', '# .@. #', '# $.$ #', '#     #', '#######'],
  ];

  let walls, goals, crates, player, history, moves, w, h, cell, ox, oy, doneTimer;

  const key = (x, y) => y * 100 + x;

  function load(g) {
    const rows = LEVELS[g.level - 1];
    h = rows.length;
    w = Math.max(...rows.map((r) => r.length));
    walls = new Set(); goals = new Set(); crates = new Set();
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '#') { walls.add(key(x, y)); }
      if ('.*+'.includes(ch)) { goals.add(key(x, y)); }
      if ('$*'.includes(ch)) { crates.add(key(x, y)); }
      if ('@+'.includes(ch)) { player = { x, y }; }
    }));
    history = []; moves = 0; doneTimer = 0;
    cell = Math.min(20, Math.floor(232 / w), Math.floor(196 / h));
    ox = Math.floor((256 - w * cell) / 2);
    oy = 30 + Math.floor((196 - h * cell) / 2);
  }

  function step(dx, dy) {
    const tx = player.x + dx, ty = player.y + dy;
    if (walls.has(key(tx, ty))) { sfx('bump'); return; }
    const pushing = crates.has(key(tx, ty));
    if (pushing) {
      const bx = tx + dx, by = ty + dy;
      if (walls.has(key(bx, by)) || crates.has(key(bx, by))) { sfx('bump'); return; }
      history.push({ player: { ...player }, crates: new Set(crates) });
      crates.delete(key(tx, ty));
      crates.add(key(bx, by));
      sfx(goals.has(key(bx, by)) ? 'coin' : 'drop');
    } else {
      history.push({ player: { ...player }, crates: new Set(crates) });
      sfx('move');
    }
    player = { x: tx, y: ty };
    moves++;
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'PUSH ALL CRATES ONTO TARGETS': '木箱をぜんぶ目印へ押そう',
      'A: UNDO  B: RESTART STAGE': 'A: もどす  B: やりなおし',
    },
    title: 'Crate Pusher',
    pad: { dpad: 'all', a: 'UNDO', b: 'RESET' },
    help: ['PUSH ALL CRATES ONTO TARGETS', 'A: UNDO  B: RESTART STAGE'],
    titleColor: C.dbrown,
    levels: LEVELS,
    solver: 'crates',

    init(g) { g.lives = null; },

    startLevel(g) {
      if (g.level > LEVELS.length) { Arcade.over('ALL CLEAR!', true); return; }
      load(g);
    },

    update(g, k) {
      if (doneTimer > 0) {
        if (--doneTimer === 0) {
          g.score += Math.max(100, 1000 - moves * 5) * g.level;
          if (g.level >= LEVELS.length) { Arcade.over('ALL CLEAR!', true); return; }
          Arcade.levelUp('SOLVED IN ' + moves + ' MOVES');
        }
        return;
      }
      const r = k.repeat;
      if (r.left) { step(-1, 0); } else if (r.right) { step(1, 0); } else if (r.up) { step(0, -1); } else if (r.down) { step(0, 1); }
      if (k.press.a && history.length) {
        const last = history.pop();
        player = last.player; crates = last.crates; moves++;
        sfx('select');
      }
      if (k.press.b) { load(g); sfx('select'); }
      if ([...crates].every((c) => goals.has(c))) { doneTimer = 50; sfx('win'); }
    },

    draw(g, d) {
      d.clear('#181010');
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const px = ox + x * cell, py = oy + y * cell, k = key(x, y);
          if (walls.has(k)) {
            d.rect(px, py, cell, cell, C.dred);
            d.rect(px, py + Math.floor(cell / 2), cell, 1, C.black);
            d.rect(px + Math.floor(cell / 2), py, 1, Math.floor(cell / 2), C.black);
            d.rect(px, py, cell, 1, C.orange);
          } else if (goals.has(k) || crates.has(k) || (player.x === x && player.y === y)) {
            d.rect(px, py, cell, cell, '#383028');
          }
          if (goals.has(k)) { d.box(px + 4, py + 4, cell - 8, cell - 8, C.yellow); }
          if (crates.has(k)) {
            const on = goals.has(k);
            d.rect(px + 2, py + 2, cell - 4, cell - 4, on ? C.lgreen : C.brown);
            d.box(px + 2, py + 2, cell - 4, cell - 4, on ? C.green : C.dbrown);
            d.line(px + 3, py + 3, px + cell - 4, py + cell - 4, on ? C.green : C.dbrown);
            d.line(px + cell - 4, py + 3, px + 3, py + cell - 4, on ? C.green : C.dbrown);
          }
        }
      }
      const px = ox + player.x * cell, py = oy + player.y * cell;
      d.rect(px + cell / 2 - 3, py + 2, 6, 5, C.cream);
      d.rect(px + cell / 2 - 3, py + 1, 6, 2, C.blue);
      d.rect(px + cell / 2 - 4, py + 7, 8, cell - 12, C.blue);
      d.rect(px + cell / 2 - 4, py + cell - 5, 3, 3, C.black);
      d.rect(px + cell / 2 + 1, py + cell - 5, 3, 3, C.black);
      d.hud(g);
      d.text('STAGE ' + g.level + '/' + LEVELS.length + '   MOVES ' + moves, 128, 14, C.white, 1, 'center');
    },
  });
})();
