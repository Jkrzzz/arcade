/* @title Number Merge
 * @title_ja ナンバーマージ
 * @description Slide the tiles; two equal numbers merge into one. Reach 128 for level 2, then 256, 512 and beyond before the board fills up.
 * @description_ja タイルをすべらせよう。同じ数字がぶつかると1つに合体。128でレベル2、次は256、512…盤がうまる前にめざせ！
 * @categories Puzzle, Brain Teaser, Casual
 */
(function () {
  const { C, sfx, irnd } = Arcade;
  const N = 4, TILE = 44, GAP = 4, OX = (256 - (N * TILE + (N + 1) * GAP)) / 2, OY = 34;
  const COLORS = ['#383838', C.cream, C.yellow, C.orange, C.red, C.pink, C.purple, C.lblue, C.cyan, C.lgreen, C.green, C.white];

  let board, pops, target;

  function addTile() {
    const empty = [];
    board.forEach((v, i) => { if (!v) { empty.push(i); } });
    if (!empty.length) { return; }
    const i = empty[irnd(empty.length)];
    board[i] = Math.random() < 0.9 ? 2 : 4;
    pops[i] = 8;
  }

  function lineIndices(dir, n) {
    const list = [];
    for (let i = 0; i < N; i++) {
      if (dir === 'left') { list.push(n * N + i); }
      if (dir === 'right') { list.push(n * N + (N - 1 - i)); }
      if (dir === 'up') { list.push(i * N + n); }
      if (dir === 'down') { list.push((N - 1 - i) * N + n); }
    }
    return list;
  }

  function move(g, dir) {
    let changed = false;
    for (let n = 0; n < N; n++) {
      const idx = lineIndices(dir, n);
      const values = idx.map((i) => board[i]).filter(Boolean);
      const out = [];
      const merged = [];
      for (let i = 0; i < values.length; i++) {
        if (values[i] === values[i + 1]) {
          out.push(values[i] * 2);
          merged.push(out.length - 1);
          g.score += values[i] * 2;
          i++;
        } else {
          out.push(values[i]);
        }
      }
      while (out.length < N) { out.push(0); }
      idx.forEach((boardIndex, i) => {
        if (board[boardIndex] !== out[i]) { changed = true; }
        board[boardIndex] = out[i];
        if (merged.includes(i)) { pops[boardIndex] = 10; }
      });
    }
    return changed;
  }

  function canMove() {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const v = board[y * N + x];
        if (!v) { return true; }
        if (x < N - 1 && board[y * N + x + 1] === v) { return true; }
        if (y < N - 1 && board[(y + 1) * N + x] === v) { return true; }
      }
    }
    return false;
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'ARROWS SLIDE ALL TILES': '矢印でタイルをぜんぶ動かす',
      'SAME NUMBERS MERGE': '同じ数字が合体する',
      'NEXT GOAL {n}': '次の目標 {n}',
      'NO MOVES LEFT': 'もう動かせない',
    },
    title: 'Number Merge',
    pad: { dpad: 'all', a: false },
    help: ['ARROWS SLIDE ALL TILES', 'SAME NUMBERS MERGE'],
    titleColor: C.dbrown,

    init(g) {
      g.lives = null;
      board = Array(N * N).fill(0);
      pops = Array(N * N).fill(0);
      addTile();
      addTile();
    },

    startLevel(g) { target = 2 ** (g.level + 6); },

    update(g, k) {
      for (let i = 0; i < pops.length; i++) { if (pops[i] > 0) { pops[i]--; } }
      const dir = k.press.left ? 'left' : k.press.right ? 'right' : k.press.up ? 'up' : k.press.down ? 'down' : null;
      if (!dir) { return; }
      if (!move(g, dir)) { sfx('bump'); return; }
      sfx('move');
      addTile();
      if (Math.max(...board) >= target) {
        sfx('power');
        Arcade.levelUp('NEXT GOAL ' + target * 2);
        return;
      }
      if (!canMove()) { Arcade.over('NO MOVES LEFT'); }
    },

    draw(g, d) {
      d.clear(C.dbrown);
      const size = N * TILE + (N + 1) * GAP;
      d.rect(OX, OY, size, size, '#504030');
      board.forEach((v, i) => {
        const x = OX + GAP + (i % N) * (TILE + GAP), y = OY + GAP + Math.floor(i / N) * (TILE + GAP);
        const grow = pops[i] > 0 ? 2 : 0;
        const color = v ? COLORS[Math.min(Math.log2(v), COLORS.length - 1)] : COLORS[0];
        d.rect(x - grow, y - grow, TILE + grow * 2, TILE + grow * 2, color);
        if (v) {
          d.rect(x - grow, y - grow, TILE + grow * 2, 2, C.white);
          const scale = String(v).length > 4 ? 1 : 2;
          d.text(String(v), x + TILE / 2, y + TILE / 2 - (scale === 2 ? 5 : 2), v >= 64 ? C.white : C.black, scale, 'center');
        }
      });
      d.hud(g);
      d.text('GOAL ' + target, 128, 14, C.yellow, 1, 'center');
      d.text('BEST TILE ' + Math.max(...board), 128, 232, C.cream, 1, 'center');
    },
  });
})();
