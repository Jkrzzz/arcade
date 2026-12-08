/* @title Color Echo
 * @title_ja カラーエコー
 * @description Watch the coloured pads light up, then repeat the pattern with the arrows. One more step every round, and faster every level.
 * @description_ja 光るパッドの順番をおぼえて、矢印キーで同じようにくり返そう。ラウンドごとに1つ増えて、レベルごとに速くなるよ。
 * @categories Puzzle, Brain Teaser, Casual
 */
(function () {
  const { C, sfx, tone, irnd } = Arcade;
  // 0 = up, 1 = right, 2 = down, 3 = left
  const PADS = [
    { color: C.green, dim: C.dgreen, freq: 523, dir: 'up', points: [[128, 40], [168, 80], [88, 80]] },
    { color: C.red, dim: C.dred, freq: 659, dir: 'right', points: [[216, 128], [176, 168], [176, 88]] },
    { color: C.yellow, dim: C.brown, freq: 392, dir: 'down', points: [[128, 216], [88, 176], [168, 176]] },
    { color: C.lblue, dim: C.dblue, freq: 330, dir: 'left', points: [[40, 128], [80, 88], [80, 168]] },
  ];

  let sequence, phase, timer, showIndex, inputIndex, lit, litTimer, rounds;

  const onFrames = (g) => Math.max(10, 30 - g.level * 3);

  function light(i, frames) {
    lit = i;
    litTimer = frames;
    tone(PADS[i].freq, frames / 60, 'square', 0.05);
  }

  function nextRound() {
    sequence.push(irnd(4));
    phase = 'show';
    showIndex = 0;
    timer = 40;
  }

  Arcade.run({
    // Japanese texts (title screen, banners, messages); see engine.js tr()
    ja: {
      'WATCH, THEN REPEAT': '見て、おぼえて',
      'WITH THE ARROWS': '矢印でくり返そう',
      'SEQUENCE {n}': '{n}こまでクリア',
      'FASTER FLASHES': '光るのが速くなるぞ',
    },
    title: 'Color Echo',
    pad: { dpad: 'all', a: false },
    help: ['WATCH, THEN REPEAT', 'WITH THE ARROWS'],
    titleColor: C.black,

    init(g) { g.lives = 3; sequence = []; rounds = 0; lit = -1; litTimer = 0; },

    startLevel() { nextRound(); },

    update(g, k) {
      if (litTimer > 0 && --litTimer === 0) { lit = -1; }

      if (phase === 'show') {
        if (--timer > 0) { return; }
        if (showIndex >= sequence.length) { phase = 'input'; inputIndex = 0; return; }
        light(sequence[showIndex], onFrames(g));
        showIndex++;
        timer = onFrames(g) + 8;
        return;
      }
      if (phase === 'wait') {
        if (--timer <= 0) { nextRound(); }
        return;
      }
      if (phase === 'retry') {
        if (--timer <= 0) { phase = 'show'; showIndex = 0; timer = 30; }
        return;
      }

      const pressed = PADS.findIndex((p) => k.press[p.dir]);
      if (pressed < 0) { return; }
      light(pressed, 12);
      if (pressed !== sequence[inputIndex]) {
        sfx('hit');
        Arcade.shake(8);
        Arcade.buzz(150);
        g.lives--;
        if (g.lives <= 0) { Arcade.over('SEQUENCE ' + sequence.length); return; }
        phase = 'retry';
        timer = 70;
        return;
      }
      inputIndex++;
      if (inputIndex >= sequence.length) {
        rounds++;
        g.score += 10 * sequence.length * g.level;
        if (rounds % 4 === 0) {
          Arcade.levelUp('FASTER FLASHES');
        } else {
          phase = 'wait';
          timer = 40;
        }
      }
    },

    draw(g, d) {
      d.clear(C.black);
      d.circle(128, 128, 96, C.dgray);
      PADS.forEach((p, i) => d.fill(p.points, lit === i ? p.color : p.dim));
      d.circle(128, 128, 26, C.black);
      d.text(String(sequence.length), 128, 120, C.white, 3, 'center');
      const message = phase === 'input' ? 'YOUR TURN' : phase === 'retry' ? 'WRONG! WATCH AGAIN' : 'WATCH...';
      d.textS(message, 128, 228, phase === 'input' ? C.lgreen : phase === 'retry' ? C.red : C.white, 1, 'center');
      d.hud(g);
    },
  });
})();
