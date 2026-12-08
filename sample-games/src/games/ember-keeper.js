/* @title Ember Keeper
 * @title_ja ともしびの番人
 * @description Survive the night as a tiny lantern spirit. Your magic fires by itself: dodge, dash, gather embers and pick 1 of 3 upgrades at every level, then beat the Night Mother before dawn.
 * @description_ja 小さなランタンの精になって夜を生きのびよう。魔法は自動で発射！よけて、ダッシュして、ひばなを集め、レベルアップごとに3つから1つ強化をえらぼう。夜明け前に夜の女王をたおせ！
 * @categories Action, Shooter, Arcade
 */
(function () {
  const { W, H, C, sfx, tone, noise, rnd, clamp, shuffle } = Arcade;

  const NIGHT = 60 * 60;   // frames until the Night Mother comes
  const MAX_FOES = 110;
  const FAR = 330;         // foes further away than this come back from the screen edge

  // ------------------------------------------------------------------
  // Language: the engine's (the arcade's language, Japanese by default).
  // B (X key) on the title screen switches it here too.
  // ------------------------------------------------------------------

  const STR = {
    ja: {
      engine: {
        title: 'ともしびの番人',
        pushStart: 'START をおしてね', tapStart: 'タップでスタート', best: 'ベスト ', score: 'スコア ',
        paused: 'ポーズ', tapGoOn: 'タップでつづける', gameOver: 'ゲームオーバー', tapAgain: 'タップでもういちど',
        level: 'レベル ', ready: 'じゅんびOK!', getReady: 'つぎへ!',
        moveAll: '矢印/WASD: いどう', keyA: 'Z/スペース: ', keyB: 'X: ', btnA: 'ダッシュ', btnB: 'ENGLISH',
        pauseKeys: 'ENTER: ポーズ  M: サウンド',
      },
      help: ['魔法は自動でうつよ', 'ひばなを集めて強くなろう', '夜明けまで生きのびろ!'],
      touchHelp: 'JA/EN ボタン: ENGLISH',
      night: '夜 ', boss: 'ボス', dawn: '夜明け', score: 'スコア ', dash: 'ダッシュ',
      firstNight: '夜明けまで生きのびろ!', nextNight: 'また夜がやってきた…',
      surrounded: 'かこまれた!', bossComes: '夜の女王があらわれた!', dawnBreaks: '夜明けだ! ボーナス +',
      lightFades: 'ともしびが消えた',
      levelUp: 'レベルアップ!', choose: 'ひとつえらんでね',
      pickKeys: '上下でえらんで Z で決定', pickTouch: '十字キーでえらんで ダッシュで決定',
      up: {
        bolt: ['ひばな弾', ['いちばん近い敵をうつ', '弾 +1', '威力 +1 れんしゃアップ', '弾 +1', '弾が3体をつらぬく']],
        orbit: ['ホタル', ['ホタル2匹がまわりを回る', 'ホタル +1', '広く回る 威力 +1', 'ホタル +1', 'ホタル +1 回転アップ']],
        pulse: ['ほのおの輪', ['炎の輪で敵をはじく', '輪が大きくなる', '威力 +3 回数アップ', '輪が大きくなる', 'もっとひんぱんに']],
        star: ['ながれ星', ['近くの敵に星がおちる', '星 +1', '威力 +4 ばくはつ大', '星 +1', '星 +1 おちるのが速い']],
        feet: ['はやあし', ['いどうが 12% 速くなる']],
        wick: ['ふとい芯', ['光が広がり ひばなを引きよせる']],
        heart: ['あたたかい心', ['最大ハート +1 全回復']],
        fuse: ['クイック芯', ['すべての魔法が 12% 速い']],
        might: ['あつい炎', ['すべての魔法の威力 +20%']],
        tea: ['あったかいお茶', ['ハート2つ回復 +250点']],
      },
    },
    en: {
      engine: { btnB: '日本語', btnA: 'DASH' },
      help: ['YOUR MAGIC FIRES BY ITSELF', 'GATHER EMBERS, PICK UPGRADES', 'SURVIVE UNTIL DAWN!'],
      touchHelp: 'JA/EN BUTTON: 日本語',
      night: 'NIGHT ', boss: 'BOSS', dawn: 'DAWN', score: 'SCORE ', dash: 'DASH',
      firstNight: 'SURVIVE UNTIL DAWN!', nextNight: 'NIGHT FALLS AGAIN...',
      surrounded: 'SURROUNDED!', bossComes: 'THE NIGHT MOTHER COMES!', dawnBreaks: 'DAWN BREAKS! BONUS +',
      lightFades: 'THE LIGHT FADES',
      levelUp: 'LEVEL UP!', choose: 'CHOOSE ONE',
      pickKeys: 'UP/DOWN, THEN Z TO PICK', pickTouch: 'D-PAD, THEN DASH TO PICK',
      up: {
        bolt: ['SPARK BOLT', ['SHOOTS THE NEAREST FOE', '+1 BOLT', '+1 DAMAGE, FIRES FASTER', '+1 BOLT', 'BOLTS PIERCE 3 FOES']],
        orbit: ['FIREFLIES', ['2 FIREFLIES CIRCLE YOU', '+1 FIREFLY', 'WIDER, +1 DAMAGE', '+1 FIREFLY', '+1 FIREFLY, SPIN FASTER']],
        pulse: ['FLAME RING', ['A RING OF FIRE PUSHES FOES', 'BIGGER RING', '+3 DAMAGE, MORE OFTEN', 'BIGGER RING', 'MUCH MORE OFTEN']],
        star: ['FALLING STAR', ['STARS STRIKE FOES NEARBY', '+1 STAR', '+4 DAMAGE, BIGGER BLAST', '+1 STAR', '+1 STAR, FALLS FASTER']],
        feet: ['SWIFT FEET', ['MOVE 12% FASTER']],
        wick: ['BIG WICK', ['MORE LIGHT, PULLS EMBERS']],
        heart: ['WARM HEART', ['+1 MAX HEART, FULL HEAL']],
        fuse: ['QUICK FUSE', ['ALL MAGIC 12% FASTER']],
        might: ['HOT FLAME', ['ALL MAGIC +20% DAMAGE']],
        tea: ['WARM TEA', ['HEAL 2 HEARTS, +250 POINTS']],
      },
    },
  };
  const L = () => STR[Arcade.lang()];

  function toggleLang() {
    Arcade.setLang(Arcade.lang() === 'ja' ? 'en' : 'ja');
    sfx('select');
  }

  // ------------------------------------------------------------------
  // Sprites
  // ------------------------------------------------------------------
  const KEEPER_A = [
    '...111...',
    '..1...1..',
    '.2222222.',
    '.3455543.',
    '.3456543.',
    '.3455543.',
    '.3444443.',
    '.2222222.',
    '..7...7..',
    '.77...77.',
  ];
  const KEEPER_B = KEEPER_A.slice(0, 8).concat(['...7.7...', '..77.77..']);
  const KEEPER_COLORS = [null, C.lgray, C.brown, C.dbrown, C.orange, C.yellow, C.white, '#3a2410'];

  const WISP = [
    '..1111..',
    '.111111.',
    '11111111',
    '11111111',
    '12111121',
    '11111111',
    '1.11.11.',
    '.1..1..1',
  ];
  const BAT_A = [
    '1...11...1',
    '11.1111.11',
    '1111111111',
    '.11.11.11.',
    '..1....1..',
  ];
  const BAT_B = [
    '....11....',
    '...1111...',
    '.11111111.',
    '1111111111',
    '1........1',
  ];
  const STUMP = [
    '..1111111.',
    '.12222221.',
    '.12333321.',
    '.12222221.',
    '.11111111.',
    '.11111111.',
    '.11111111.',
    '.11111111.',
    '11.11.11.1',
    '1..1...1.1',
  ];
  const SHADE = [
    '...1111...',
    '..111111..',
    '.11111111.',
    '.11111111.',
    '1111111111',
    '1111111111',
    '1111111111',
    '1111111111',
    '1111111111',
    '11.111.111',
    '1...1...11',
  ];

  const FOES = {
    wisp: { hp: 3, r: 4, speed: 0.42, xp: 1, score: 10, rows: [WISP], colors: [null, '#2a1840', '#4a2c6c'], eye: C.red, eyeY: -1 },
    bat: { hp: 2, r: 4, speed: 0.85, xp: 1, score: 15, rows: [BAT_A, BAT_B], colors: [null, '#30203a'], eye: C.yellow, eyeY: -1 },
    stump: { hp: 16, r: 6, speed: 0.28, xp: 3, score: 40, rows: [STUMP], colors: [null, '#3a2410', '#6a4a20', '#8a6a30'], eye: C.orange, eyeY: 1 },
    shade: { hp: 8, r: 5, speed: 0.45, xp: 2, score: 30, rows: [SHADE], colors: [null, '#141428'], eye: C.white, eyeY: -2 },
  };
  const FLASH = [null, C.white, C.white, C.white];

  const UPGRADES = [
    { id: 'bolt', icon: C.yellow, max: 5 },
    { id: 'orbit', icon: C.lgreen, max: 5 },
    { id: 'pulse', icon: C.orange, max: 5 },
    { id: 'star', icon: C.lblue, max: 5 },
    { id: 'feet', icon: C.cyan, max: 3 },
    { id: 'wick', icon: C.cream, max: 3 },
    { id: 'heart', icon: C.red, max: 3 },
    { id: 'fuse', icon: C.pink, max: 3 },
    { id: 'might', icon: C.red, max: 3 },
  ];
  const TEA = { id: 'tea', icon: C.brown, max: 999 };

  // ------------------------------------------------------------------
  // State
  // ------------------------------------------------------------------
  let p, foes, bolts, orbs, rings, stars, embers, pickups, sparks, boss, menu;
  let nightT, spawnT, dawnT, alert, chain, chainT;
  const quiet = {};

  function play(name, frames, fn) {
    if ((quiet[name] || 0) > 0) { return; }
    quiet[name] = frames;
    fn();
  }

  const might = () => 1 + 0.2 * p.has.might;
  const haste = () => Math.pow(0.88, p.has.fuse);
  const lightRadius = () => 62 + 14 * p.has.wick;
  const magnet = () => 22 + 16 * p.has.wick;

  function say(textKey, frames, color, extra) {
    alert = { key: textKey, extra: extra || '', t: frames, color: color || C.yellow };
  }

  function spark(x, y, color, n, speed) {
    for (let i = 0; i < n && sparks.length < 220; i++) {
      const a = Math.random() * Math.PI * 2, s = rnd(0.3, speed || 1.6);
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 14 + Math.random() * 14, color });
    }
  }

  function spawnPoint() {
    const hw = W / 2 + 14, hh = H / 2 + 14;
    if (Math.random() < 0.5) { return { x: p.x + (Math.random() < 0.5 ? -hw : hw), y: p.y + rnd(-hh, hh) }; }
    return { x: p.x + rnd(-hw, hw), y: p.y + (Math.random() < 0.5 ? -hh : hh) };
  }

  function addFoe(g, kind, x, y) {
    if (foes.length >= MAX_FOES) { return; }
    const k = FOES[kind];
    const hp = Math.round(k.hp * (1 + (g.level - 1) * 0.6 + (nightT / NIGHT) * 0.4));
    foes.push({
      kind, x, y, hp, r: k.r, speed: k.speed + (g.level - 1) * 0.05,
      vx: 0, vy: 0, t: Math.floor(Math.random() * 60), flash: 0, orbCd: 0, mode: 'walk', modeT: 0, cd: 90, dx: 0, dy: 0,
    });
  }

  function pickKind(g) {
    const t = nightT / NIGHT + (g.level - 1);
    const r = Math.random();
    if (t > 0.55 && r < 0.12 + 0.03 * g.level) { return 'stump'; }
    if (t > 0.85 && r < 0.3) { return 'shade'; }
    if (t > 0.22 && r < 0.55) { return 'bat'; }
    return 'wisp';
  }

  function hurtFoe(g, f, dmg, kx, ky) {
    if (f.dead) { return; }
    f.hp -= dmg;
    f.flash = 6;
    const resist = f.kind === 'stump' ? 0.35 : 1;
    f.vx += kx * resist;
    f.vy += ky * resist;
    play('bump', 4, () => tone(180, 0.04, 'square', 0.02, -60));
    if (f.hp <= 0) { killFoe(g, f); }
  }

  function killFoe(g, f) {
    f.dead = true;
    const k = FOES[f.kind];
    g.score += k.score * g.level;
    addEmber(f.x, f.y, k.xp);
    spark(f.x, f.y, k.colors[2] || '#6a5a8a', 6, 1.2);
    if (Math.random() < (f.kind === 'stump' ? 0.05 : 0.004)) { pickups.push({ x: f.x, y: f.y, t: 0 }); }
    play('pop', 3, () => tone(160, 0.08, 'triangle', 0.03, -80));
  }

  function hurtBoss(g, dmg) {
    if (!boss || boss.dead) { return; }
    boss.hp -= dmg;
    boss.flash = 4;
    g.score += 2;
    if (boss.hp <= 0) { killBoss(g); }
  }

  function addEmber(x, y, v) {
    if (embers.length > 170) { embers[0].v += v; return; }
    const a = Math.random() * Math.PI * 2;
    embers.push({ x, y, v, vx: Math.cos(a) * 0.8, vy: Math.sin(a) * 0.8, pull: false, sp: 0 });
  }

  function hurtPlayer(g) {
    if (p.inv > 0 || dawnT > 0 || g.lives <= 0) { return; }
    g.lives--;
    p.inv = 70;
    Arcade.shake(10);
    Arcade.buzz(80);
    sfx('hit');
    spark(p.x, p.y, C.orange, 12, 2);
    for (const f of foes) {
      const dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (d < 40) { f.vx += (dx / d) * 4; f.vy += (dy / d) * 4; }
    }
    if (g.lives <= 0) {
      spark(p.x, p.y, C.yellow, 40, 2.5);
      Arcade.over(L().lightFades);
    }
  }

  // ------------------------------------------------------------------
  // Nights
  // ------------------------------------------------------------------
  function startLevel(g) {
    foes = []; bolts = []; orbs = []; rings = []; stars = []; sparks = [];
    boss = null; nightT = 0; spawnT = 30; dawnT = 0; alert = null;
    if (g.level > 1) { g.lives = Math.min(p.maxHp, g.lives + 1); }
    Arcade.banner(L().night + g.level, g.level === 1 ? L().firstNight : L().nextNight, 100);
  }

  function nextNight(g) {
    g.level++;
    startLevel(g);
    sfx('level');
  }

  function spawnBoss(g) {
    const s = spawnPoint();
    const hp = 170 + (g.level - 1) * 210;
    boss = { x: s.x, y: s.y, hp, max: hp, r: 13, t: 0, flash: 0, vx: 0, vy: 0, orbCd: 0 };
    say('bossComes', 150, C.red);
    tone(110, 0.9, 'sawtooth', 0.05, -50);
    tone(82, 0.9, 'square', 0.03, -30, 0.1);
  }

  function killBoss(g) {
    boss.dead = true;
    const bonus = 1000 * g.level;
    g.score += bonus;
    for (let i = 0; i < 24; i++) { addEmber(boss.x + rnd(-14, 14), boss.y + rnd(-14, 14), 3); }
    pickups.push({ x: boss.x, y: boss.y, t: 0 });
    spark(boss.x, boss.y, C.pink, 60, 3);
    for (const f of foes) { spark(f.x, f.y, '#6a5a8a', 3, 1); }
    foes = []; orbs = [];
    boss = null;
    dawnT = 170;
    Arcade.shake(30);
    sfx('win');
    say('dawnBreaks', 170, C.lgreen, String(bonus));
  }

  // ------------------------------------------------------------------
  // Level-up menu
  // ------------------------------------------------------------------
  function openMenu() {
    const pool = UPGRADES.filter((u) => p.has[u.id] < u.max);
    // Until the player owns two weapons, always offer at least one new one
    const weapons = pool.filter((u) => ['bolt', 'orbit', 'pulse', 'star'].includes(u.id) && p.has[u.id] === 0);
    let choices = shuffle(pool.slice()).slice(0, 3);
    const owned = ['bolt', 'orbit', 'pulse', 'star'].filter((id) => p.has[id] > 0).length;
    if (owned < 2 && weapons.length && !choices.some((u) => weapons.includes(u))) { choices[0] = weapons[0]; }
    if (choices.length < 3) { choices = choices.concat([TEA]); }
    menu = { choices, sel: 0, t: 0 };
    sfx('power');
  }

  function choose(g, u) {
    if (u.id === 'tea') {
      g.lives = Math.min(p.maxHp, g.lives + 2);
      g.score += 250;
    } else {
      p.has[u.id]++;
      if (u.id === 'heart') { p.maxHp++; g.lives = p.maxHp; }
    }
    p.xp -= p.need;
    p.lv++;
    p.need = Math.floor(6 + p.lv * 4 + p.lv * p.lv * 0.35);
    p.inv = Math.max(p.inv, 40);
    menu = null;
    sfx('coin');
  }

  function updateMenu(g, k) {
    menu.t++;
    const n = menu.choices.length;
    if (k.press.up) { menu.sel = (menu.sel + n - 1) % n; sfx('move'); }
    if (k.press.down) { menu.sel = (menu.sel + 1) % n; sfx('move'); }
    if (menu.t > 24 && k.press.a) { choose(g, menu.choices[menu.sel]); }
  }

  // ------------------------------------------------------------------
  // Weapons
  // ------------------------------------------------------------------
  function targets(count, range) {
    const list = [];
    for (const f of foes) {
      const d = Math.hypot(f.x - p.x, f.y - p.y);
      if (d < range) { list.push({ x: f.x, y: f.y, d }); }
    }
    if (boss) {
      const d = Math.hypot(boss.x - p.x, boss.y - p.y);
      if (d < range) { list.push({ x: boss.x, y: boss.y, d }); }
    }
    list.sort((a, b) => a.d - b.d);
    return list.slice(0, count);
  }

  function weapons(g) {
    const mul = might();

    const B = p.has.bolt;
    if (B && --p.boltT <= 0) {
      const count = 1 + (B >= 2 ? 1 : 0) + (B >= 4 ? 1 : 0);
      const near = targets(count, 150);
      if (near.length) {
        for (let i = 0; i < count; i++) {
          const t = near[i % near.length];
          const a = Math.atan2(t.y - p.y, t.x - p.x) + (i >= near.length ? (i % 2 ? 0.25 : -0.25) : 0);
          bolts.push({ x: p.x, y: p.y - 2, vx: Math.cos(a) * 3.6, vy: Math.sin(a) * 3.6, life: 55, dmg: (3 + (B >= 3 ? 1 : 0)) * mul, pierce: B >= 5 ? 3 : 1, hit: [] });
        }
        p.boltT = (B >= 3 ? 30 : 40) * haste();
        play('bolt', 6, () => tone(760, 0.05, 'square', 0.015, -380));
      } else {
        p.boltT = 5;
      }
    }

    const O = p.has.orbit;
    p.flies = [];
    if (O) {
      p.spin += O >= 5 ? 0.075 : 0.055;
      const n = [0, 2, 3, 3, 4, 5][O];
      const radius = O >= 3 ? 30 : 24;
      const dmg = (O >= 3 ? 3 : 2) * mul;
      for (let i = 0; i < n; i++) {
        const a = p.spin + (i * Math.PI * 2) / n;
        const fx = p.x + Math.cos(a) * radius, fy = p.y + Math.sin(a) * radius;
        p.flies.push({ x: fx, y: fy });
        for (const f of foes) {
          if (f.orbCd > 0 || f.dead) { continue; }
          const dx = f.x - fx, dy = f.y - fy;
          if (Math.abs(dx) < f.r + 3 && Math.abs(dy) < f.r + 3) {
            const d = Math.hypot(f.x - p.x, f.y - p.y) || 1;
            hurtFoe(g, f, dmg, ((f.x - p.x) / d) * 1.5, ((f.y - p.y) / d) * 1.5);
            f.orbCd = 18;
          }
        }
        if (boss && boss.orbCd <= 0 && Math.hypot(boss.x - fx, boss.y - fy) < boss.r + 3) {
          hurtBoss(g, dmg);
          if (boss) { boss.orbCd = 14; }
        }
      }
    }

    const P = p.has.pulse;
    if (P && --p.pulseT <= 0) {
      rings.push({ r: 4, max: 34 + (P >= 2 ? 8 : 0) + (P >= 4 ? 10 : 0), dmg: (4 + (P >= 3 ? 3 : 0)) * mul, hit: new Set() });
      p.pulseT = [0, 150, 150, 120, 120, 80][P] * haste();
      tone(180, 0.25, 'sine', 0.05, 260);
    }

    const S = p.has.star;
    if (S && --p.starT <= 0) {
      const n = [0, 1, 2, 2, 3, 4][S];
      const near = targets(12, 120);
      for (let i = 0; i < n; i++) {
        const t = near.length ? near[Math.floor(Math.random() * near.length)] : { x: p.x + rnd(-70, 70), y: p.y + rnd(-60, 60) };
        stars.push({ x: t.x + rnd(-4, 4), y: t.y + rnd(-4, 4), t: -i * 6, fall: S >= 5 ? 16 : 24, r: S >= 3 ? 19 : 14, dmg: (8 + (S >= 3 ? 4 : 0)) * mul });
      }
      p.starT = 110 * haste();
    }
  }

  function updateShots(g) {
    for (const b of bolts) {
      b.x += b.vx; b.y += b.vy; b.life--;
      for (const f of foes) {
        if (f.dead || b.life <= 0 || b.hit.includes(f)) { continue; }
        if (Math.abs(f.x - b.x) < f.r + 2 && Math.abs(f.y - b.y) < f.r + 2) {
          b.hit.push(f);
          hurtFoe(g, f, b.dmg, b.vx * 0.5, b.vy * 0.5);
          if (--b.pierce <= 0) { b.life = 0; }
        }
      }
      if (boss && b.life > 0 && Math.hypot(boss.x - b.x, boss.y - b.y) < boss.r + 2) {
        hurtBoss(g, b.dmg);
        b.life = 0;
      }
    }
    bolts = bolts.filter((b) => b.life > 0);

    for (const r of rings) {
      r.r += 2.2;
      for (const f of foes) {
        if (f.dead || r.hit.has(f)) { continue; }
        const dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy) || 1;
        if (d < r.r + f.r) {
          r.hit.add(f);
          hurtFoe(g, f, r.dmg, (dx / d) * 3.5, (dy / d) * 3.5);
        }
      }
      if (boss && !r.hit.has(boss) && Math.hypot(boss.x - p.x, boss.y - p.y) < r.r + boss.r) {
        r.hit.add(boss);
        hurtBoss(g, r.dmg);
      }
      orbs = orbs.filter((o) => Math.hypot(o.x - p.x, o.y - p.y) > r.r + 2 || Math.abs(Math.hypot(o.x - p.x, o.y - p.y) - r.r) > 5);
    }
    rings = rings.filter((r) => r.r < r.max);

    for (const s of stars) {
      s.t++;
      if (s.t === s.fall) {
        for (const f of foes) {
          const dx = f.x - s.x, dy = f.y - s.y, d = Math.hypot(dx, dy) || 1;
          if (d < s.r + f.r) { hurtFoe(g, f, s.dmg, (dx / d) * 2.5, (dy / d) * 2.5); }
        }
        if (boss && Math.hypot(boss.x - s.x, boss.y - s.y) < s.r + boss.r) { hurtBoss(g, s.dmg); }
        spark(s.x, s.y, C.lblue, 10, 2);
        play('star', 5, () => noise(0.18, 0.05));
        Arcade.shake(3);
      }
    }
    stars = stars.filter((s) => s.t < s.fall + 12);
  }

  // ------------------------------------------------------------------
  // Foes and the boss
  // ------------------------------------------------------------------
  function updateFoes(g) {
    for (const f of foes) {
      if (f.dead) { continue; }
      f.t++;
      if (f.flash > 0) { f.flash--; }
      if (f.orbCd > 0) { f.orbCd--; }
      let dx = p.x - f.x, dy = p.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > FAR) {
        const s = spawnPoint();
        f.x = s.x; f.y = s.y; f.vx = 0; f.vy = 0;
        continue;
      }
      dx /= d; dy /= d;
      let sp = f.speed;
      if (f.kind === 'bat') {
        const wob = Math.sin(f.t / 9) * 0.9;
        f.x += -dy * wob; f.y += dx * wob;
      } else if (f.kind === 'shade') {
        if (f.cd > 0) { f.cd--; }
        if (f.mode === 'walk' && f.cd <= 0 && d < 90) { f.mode = 'aim'; f.modeT = 32; f.dx = dx; f.dy = dy; }
        if (f.mode === 'aim') {
          sp = 0;
          if (--f.modeT <= 0) { f.mode = 'dash'; f.modeT = 24; play('shade', 8, () => tone(520, 0.12, 'sawtooth', 0.02, -300)); }
        } else if (f.mode === 'dash') {
          sp = 0;
          f.x += f.dx * 2.7; f.y += f.dy * 2.7;
          if (--f.modeT <= 0) { f.mode = 'walk'; f.cd = 130; }
        }
      }
      f.x += dx * sp + f.vx;
      f.y += dy * sp + f.vy;
      f.vx *= 0.82; f.vy *= 0.82;
      if (d < f.r + 4) { hurtPlayer(g); }
    }
    foes = foes.filter((f) => !f.dead);

    // Keep the swarm from melting into one blob
    for (let i = 0; i < foes.length; i++) {
      const a = foes[i];
      for (let j = i + 1; j < foes.length; j++) {
        const b = foes[j];
        const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r;
        if (dx > min || dx < -min || dy > min || dy < -min) { continue; }
        const d = Math.hypot(dx, dy) || 0.1;
        if (d < min) {
          const push = (min - d) * 0.25;
          a.x -= (dx / d) * push; a.y -= (dy / d) * push;
          b.x += (dx / d) * push; b.y += (dy / d) * push;
        }
      }
    }
  }

  function updateBoss(g) {
    if (!boss) { return; }
    boss.t++;
    if (boss.flash > 0) { boss.flash--; }
    if (boss.orbCd > 0) { boss.orbCd--; }
    const dx = p.x - boss.x, dy = p.y - boss.y, d = Math.hypot(dx, dy) || 1;
    const sp = d > 200 ? 1.3 : 0.38 + g.level * 0.03;
    boss.x += (dx / d) * sp;
    boss.y += (dy / d) * sp;
    if (boss.t % 110 === 0) {
      const n = 10 + g.level * 2, off = (boss.t / 110) % 2 ? Math.PI / n : 0, s = 1 + g.level * 0.1;
      for (let i = 0; i < n; i++) {
        const a = off + (i * Math.PI * 2) / n;
        orbs.push({ x: boss.x, y: boss.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 240 });
      }
      tone(140, 0.2, 'sawtooth', 0.03, -60);
    }
    if (boss.t % 260 === 130) {
      for (let i = 0; i < 3 + g.level; i++) {
        const a = (i * Math.PI * 2) / (3 + g.level);
        addFoe(g, 'wisp', boss.x + Math.cos(a) * 24, boss.y + Math.sin(a) * 24);
      }
    }
    if (d < boss.r + 4) { hurtPlayer(g); }
  }

  function updateOrbs(g) {
    for (const o of orbs) {
      o.x += o.vx; o.y += o.vy; o.life--;
      if (Math.abs(o.x - p.x) < 4 && Math.abs(o.y - p.y) < 4) { o.life = 0; hurtPlayer(g); }
    }
    orbs = orbs.filter((o) => o.life > 0);
  }

  function updateEmbers(g) {
    const reach = magnet();
    for (const e of embers) {
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      if (d < reach || dawnT > 0) { e.pull = true; }
      if (e.pull) {
        e.sp = Math.min(e.sp + 0.18, 5);
        e.x += (dx / d) * e.sp; e.y += (dy / d) * e.sp;
      } else {
        e.x += e.vx; e.y += e.vy; e.vx *= 0.9; e.vy *= 0.9;
      }
      if (d < 6) {
        e.got = true;
        p.xp += e.v;
        g.score += e.v * 2;
        chain = chainT > 0 ? Math.min(chain + 1, 24) : 0;
        chainT = 30;
        play('ember', 3, () => tone(880 + chain * 40, 0.04, 'square', 0.02));
      }
    }
    embers = embers.filter((e) => !e.got);
    if (chainT > 0) { chainT--; }

    for (const h of pickups) {
      h.t++;
      if (Math.abs(h.x - p.x) < 8 && Math.abs(h.y - p.y) < 8) {
        h.got = true;
        g.lives = Math.min(p.maxHp, g.lives + 1);
        g.score += 100;
        sfx('power');
      }
    }
    pickups = pickups.filter((h) => !h.got && h.t < 60 * 30);
  }

  // ------------------------------------------------------------------
  // Main update
  // ------------------------------------------------------------------
  function update(g, k) {
    for (const name in quiet) { if (quiet[name] > 0) { quiet[name]--; } }
    if (menu) { updateMenu(g, k); return; }

    // Player
    let dx = (k.held.right ? 1 : 0) - (k.held.left ? 1 : 0);
    let dy = (k.held.down ? 1 : 0) - (k.held.up ? 1 : 0);
    p.moving = dx !== 0 || dy !== 0;
    if (p.moving) {
      const l = Math.hypot(dx, dy);
      dx /= l; dy /= l;
      p.fx = dx; p.fy = dy;
      p.walk++;
      if (dx) { p.flip = dx < 0; }
    }
    if (p.inv > 0) { p.inv--; }
    if (p.dashCd > 0) { p.dashCd--; }
    if (k.press.a && p.dashCd <= 0) {
      p.dashT = 10;
      p.dashCd = 70;
      p.inv = Math.max(p.inv, 14);
      tone(300, 0.1, 'triangle', 0.04, 500);
    }
    if (p.dashT > 0) {
      p.dashT--;
      p.x += p.fx * 3.4; p.y += p.fy * 3.4;
      if (sparks.length < 220) { sparks.push({ x: p.x + rnd(-3, 3), y: p.y + rnd(-3, 3), vx: 0, vy: 0, life: 12, color: C.orange }); }
    } else if (p.moving) {
      const sp = 1.1 * (1 + 0.12 * p.has.feet);
      p.x += dx * sp; p.y += dy * sp;
    }

    if (dawnT > 0) {
      if (--dawnT === 0) {
        updateEmbers(g);
        nextNight(g);
        return;
      }
    } else {
      // Spawning
      nightT++;
      const prog = nightT / NIGHT;
      if (!boss && nightT < NIGHT) {
        if (--spawnT <= 0) {
          const n = 1 + Math.floor(prog * 2 + (g.level - 1) * 0.7);
          for (let i = 0; i < n; i++) { const s = spawnPoint(); addFoe(g, pickKind(g), s.x, s.y); }
          spawnT = Math.max(10, 46 - (g.level - 1) * 5 - prog * 26);
        }
        if (nightT === 45) {
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI * 2) / 8 + 0.3;
            addFoe(g, i % 4 === 3 && g.level > 1 ? 'bat' : 'wisp', p.x + Math.cos(a) * 105, p.y + Math.sin(a) * 95);
          }
        }
        if (nightT % 1200 === 0) {
          const n = 14 + g.level * 2;
          for (let i = 0; i < n; i++) {
            const a = (i * Math.PI * 2) / n;
            addFoe(g, 'wisp', p.x + Math.cos(a) * 150, p.y + Math.sin(a) * 140);
          }
          say('surrounded', 100, C.orange);
          tone(220, 0.3, 'sawtooth', 0.03, -100);
        }
      }
      if (nightT === NIGHT && !boss) { spawnBoss(g); }
      weapons(g);
    }

    updateShots(g);
    updateFoes(g);
    updateBoss(g);
    updateOrbs(g);
    if (g.lives <= 0) { return; }
    updateEmbers(g);

    for (const s of sparks) { s.x += s.vx; s.y += s.vy; s.vx *= 0.92; s.vy *= 0.92; s.life--; }
    sparks = sparks.filter((s) => s.life > 0);
    if (alert && --alert.t <= 0) { alert = null; }

    if (p.xp >= p.need) { openMenu(); }
  }

  // ------------------------------------------------------------------
  // Drawing
  // ------------------------------------------------------------------
  function hash(x, y) {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function ground(d, cx, cy) {
    d.clear('#173d1c');
    const x0 = Math.floor(cx / 16), y0 = Math.floor(cy / 16);
    for (let gy = y0; gy <= y0 + 15; gy++) {
      for (let gx = x0; gx <= x0 + 16; gx++) {
        const h = hash(gx, gy), v = h % 100;
        const sx = gx * 16 - cx + ((h >>> 8) & 7), sy = gy * 16 - cy + ((h >>> 12) & 7);
        if (v < 22) {
          d.rect(sx, sy, 1, 3, '#2c6a2a'); d.rect(sx + 2, sy - 1, 1, 4, '#2c6a2a'); d.rect(sx + 4, sy + 1, 1, 2, '#2c6a2a');
        } else if (v < 26) {
          d.rect(sx + 1, sy + 2, 1, 2, '#2c6a2a');
          d.rect(sx, sy, 3, 2, (h >>> 16) & 1 ? C.pink : C.yellow);
        } else if (v < 28) {
          d.rect(sx, sy, 6, 3, '#4c4c4c'); d.rect(sx + 1, sy - 1, 4, 1, '#6c6c6c');
        } else if (v < 29) {
          d.rect(sx + 1, sy + 2, 2, 2, C.cream); d.rect(sx, sy, 4, 2, C.red);
        } else if (v < 33) {
          d.rect(sx, sy, 10, 6, '#12341a');
        }
      }
    }
  }

  const SHADES = [null, 'rgba(4,6,22,0.3)', 'rgba(4,6,22,0.52)', 'rgba(4,6,22,0.72)', 'rgba(4,6,22,0.88)'];

  function darkness(d, cx, cy, g) {
    const lights = [{ x: p.x - cx, y: p.y - cy - 2, r: lightRadius() + Math.sin(g.frame / 7) * 2 }];
    for (const r of rings) { lights.push({ x: p.x - cx, y: p.y - cy, r: r.r }); }
    for (const s of stars) { if (s.t >= s.fall) { lights.push({ x: s.x - cx, y: s.y - cy, r: s.r + 8 }); } }
    if (dawnT > 0) { lights[0].r += (170 - dawnT) * 2; }
    for (let y = 0; y < H; y += 8) {
      for (let x = 0; x < W; x += 8) {
        let best = 1;
        for (const l of lights) {
          const a = (Math.hypot(x + 4 - l.x, y + 4 - l.y) - l.r) / 36;
          if (a < best) { best = a; }
        }
        if (best > 0) { d.rect(x, y, 8, 8, SHADES[Math.min(4, Math.ceil(best * 4))]); }
      }
    }
  }

  function drawIcon(d, id, x, y, color) {
    if (id === 'bolt') { d.fill([[x, y - 5], [x + 4, y], [x, y + 5], [x - 4, y]], color); }
    else if (id === 'orbit') { d.circle(x - 3, y - 2, 2, color); d.circle(x + 3, y - 1, 2, color); d.circle(x, y + 3, 2, color); }
    else if (id === 'pulse') { d.ring(x, y, 5, color); d.ring(x, y, 2, C.yellow); }
    else if (id === 'star') { d.rect(x - 5, y, 11, 1, color); d.rect(x, y - 5, 1, 11, color); d.rect(x - 2, y - 2, 5, 5, C.white); }
    else if (id === 'feet') { d.fill([[x - 4, y - 4], [x + 4, y], [x - 4, y + 4]], color); }
    else if (id === 'wick') { d.circle(x, y + 1, 4, color); d.circle(x, y - 2, 2, C.yellow); }
    else if (id === 'heart' || id === 'tea') { d.text('@', x - 3, y - 4, color, 2); }
    else if (id === 'fuse') { d.rect(x - 5, y - 1, 11, 3, color); d.rect(x - 1, y - 5, 3, 11, color); }
    else { d.fill([[x, y - 6], [x + 4, y + 4], [x - 4, y + 4]], color); d.rect(x - 1, y, 2, 3, C.yellow); }
  }

  function drawMenu(d) {
    d.rect(0, 0, W, H, 'rgba(0,0,0,0.74)');
    d.textS(L().levelUp, W / 2, 30, C.yellow, 2, 'center');
    d.textS(L().choose, W / 2, 52, C.lgray, 1, 'center');
    menu.choices.forEach((u, i) => {
      const y = 66 + i * 40, sel = i === menu.sel;
      const [name, lines] = L().up[u.id];
      const level = u.id === 'tea' ? 0 : p.has[u.id];
      d.rect(16, y, 224, 34, sel ? '#2a2048' : '#101020');
      d.box(16, y, 224, 34, sel ? (Math.floor(menu.t / 8) % 2 ? C.yellow : C.orange) : C.dgray);
      d.rect(24, y + 9, 16, 16, C.black);
      d.box(24, y + 9, 16, 16, u.icon);
      drawIcon(d, u.id, 32, y + 17, u.icon);
      d.text(name, 48, y + 8, sel ? C.white : C.lgray);
      if (u.id !== 'tea') { d.text(level === 0 ? 'NEW!' : 'LV ' + (level + 1), 232, y + 8, level === 0 ? C.lgreen : C.yellow, 1, 'right'); }
      d.text(lines[Math.min(level, lines.length - 1)], 48, y + 21, sel ? C.cream : C.gray);
    });
    d.textS(Arcade.touch ? L().pickTouch : L().pickKeys, W / 2, 196, C.white, 1, 'center');
  }

  function draw(g, d) {
    const cx = Math.round(p.x - W / 2), cy = Math.round(p.y - H / 2);
    ground(d, cx, cy);

    // Bodies (hidden by the dark)
    for (const f of foes) {
      const k = FOES[f.kind];
      const rows = k.rows[(f.t >> 3) % k.rows.length];
      const aiming = f.mode === 'aim' && (f.t >> 2) % 2;
      d.spr(rows, f.x - rows[0].length / 2 - cx, f.y - rows.length / 2 - cy, f.flash || aiming ? FLASH : k.colors, 1, f.x > p.x);
    }
    if (boss) {
      const bx = boss.x - cx, by = boss.y - cy, col = boss.flash ? C.white : '#1a0f2e';
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.sin(boss.t / 20) * 0.25;
        const len = 17 + Math.sin(boss.t / 10 + i) * 3;
        d.circle(bx + Math.cos(a) * len, by + Math.sin(a) * len, 3, '#2a1840');
        d.circle(bx + Math.cos(a) * len * 0.6, by + Math.sin(a) * len * 0.6, 4, '#24143a');
      }
      d.circle(bx, by, 14, col);
      d.fill([[bx - 9, by - 10], [bx - 6, by - 20], [bx - 3, by - 12], [bx, by - 22], [bx + 3, by - 12], [bx + 6, by - 20], [bx + 9, by - 10]], '#3a1050');
    }

    darkness(d, cx, cy, g);

    // Glowing things on top of the dark
    for (const f of foes) {
      const k = FOES[f.kind];
      const eye = f.mode === 'aim' ? C.red : k.eye;
      const ex = Math.round(f.x - cx), ey = Math.round(f.y - cy + k.eyeY);
      if ((f.t + f.r * 37) % 180 > 6) { d.rect(ex - 2, ey, 1, 1, eye); d.rect(ex + 1, ey, 1, 1, eye); }
    }
    if (boss) {
      const bx = boss.x - cx, by = boss.y - cy;
      d.rect(bx - 6, by - 3, 3, 2, C.red); d.rect(bx + 3, by - 3, 3, 2, C.red);
      d.rect(bx - 4, by + 4, 8, 1, C.pink);
    }
    for (const r of rings) {
      d.ring(p.x - cx, p.y - cy, r.r, C.orange);
      d.ring(p.x - cx, p.y - cy, Math.max(1, r.r - 2), 'rgba(248,184,0,0.6)');
    }
    for (const e of embers) {
      const ex = e.x - cx, ey = e.y - cy;
      if (ex < -4 || ey < -4 || ex > W + 4 || ey > H + 4) { continue; }
      if (e.v >= 3) { d.rect(ex - 1, ey - 1, 3, 3, C.orange); d.rect(ex, ey, 1, 1, C.white); } else { d.rect(ex, ey, 2, 2, (g.frame + e.x) % 20 < 10 ? C.yellow : C.orange); }
    }
    for (const h of pickups) {
      if (h.t > 60 * 25 && (h.t >> 3) % 2) { continue; }
      d.textS('@', h.x - cx - 3, h.y - cy - 4 + Math.sin(h.t / 10) * 1.5, C.red, 2);
    }
    for (const o of orbs) {
      d.circle(o.x - cx, o.y - cy, 3, '#8a2cc0');
      d.rect(o.x - cx - 1, o.y - cy - 1, 2, 2, C.pink);
    }
    for (const s of stars) {
      if (s.t < 0) { continue; }
      const sx = s.x - cx, sy = s.y - cy;
      if (s.t < s.fall) {
        const k = 1 - s.t / s.fall;
        if ((s.t >> 2) % 2) { d.ring(sx, sy, 4, C.lblue); }
        d.line(sx + k * 40, sy - k * 140, sx + k * 40 + 6, sy - k * 140 - 16, C.lblue);
        d.rect(sx + k * 40 - 1, sy - k * 140 - 1, 3, 3, C.white);
      } else {
        const k = (s.t - s.fall) / 12;
        d.circle(sx, sy, s.r * (0.6 + k * 0.4), k < 0.3 ? C.white : 'rgba(60,188,252,' + (0.6 * (1 - k)).toFixed(2) + ')');
      }
    }
    for (const b of bolts) {
      d.rect(b.x - cx - b.vx * 0.8, b.y - cy - b.vy * 0.8, 1, 1, C.orange);
      d.rect(b.x - cx - 1, b.y - cy - 1, 2, 2, C.yellow);
    }
    for (const f of p.flies || []) {
      d.circle(f.x - cx, f.y - cy, 2.5, 'rgba(184,248,24,0.35)');
      d.rect(f.x - cx - 1, f.y - cy - 1, 2, 2, C.lgreen);
    }
    for (const s of sparks) { d.rect(s.x - cx, s.y - cy, 1, 1, s.color); }

    // The keeper
    if (g.lives > 0) {
      const px = p.x - cx, py = p.y - cy;
      d.circle(px, py - 1, 9 + Math.sin(g.frame / 7), 'rgba(248,184,0,0.14)');
      if (p.inv <= 0 || p.dashT > 0 || (p.inv >> 2) % 2) {
        d.spr(p.moving && (p.walk >> 3) % 2 ? KEEPER_B : KEEPER_A, px - 4, py - 6, KEEPER_COLORS, 1, p.flip);
      }
    }

    // HUD
    const t = L();
    d.rect(0, 0, W, 10, C.black);
    for (let i = 0; i < p.maxHp; i++) { d.text('@', 2 + i * 5, 2, i < g.lives ? C.red : C.dgray); }
    d.text(t.night + g.level, W / 2, 2, C.yellow, 1, 'center');
    let clock;
    if (boss) { clock = t.boss; } else if (dawnT > 0) { clock = t.dawn; } else {
      const secs = Math.max(0, Math.ceil((NIGHT - nightT) / 60));
      clock = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
    }
    d.text(clock, W - 2, 2, boss ? C.red : C.white, 1, 'right');
    d.rect(0, 10, W, 3, '#101830');
    d.rect(0, 10, W * clamp(p.xp / p.need, 0, 1), 3, C.cyan);
    if (boss) {
      d.rect(48, 16, 160, 3, C.dgray);
      d.rect(48, 16, 160 * Math.max(0, boss.hp) / boss.max, 3, C.pink);
    }
    d.textS(t.score + g.score, 2, 231, C.white);
    d.textS(t.dash, W / 2, 231, p.dashCd > 0 ? C.gray : C.lgreen, 1, 'center');
    d.textS('LV ' + p.lv, W - 2, 231, C.cyan, 1, 'right');
    if (alert && (alert.t > 30 || (alert.t >> 2) % 2)) { d.textS(t[alert.key] + alert.extra, W / 2, 26, alert.color, 1, 'center'); }

    if (menu) { drawMenu(d); }
  }

  // ------------------------------------------------------------------
  Arcade.run({
    title: 'Ember Keeper',
    pad: { dpad: 'all', a: 'DASH', b: 'JA/EN' },
    lives: 5,
    startBanner: false,
    titleColor: '#060818',
    texts: () => L().engine,
    ja: { 'JA/EN': 'JA/EN' },
    help: () => L().help.concat(Arcade.touch ? [L().touchHelp] : []),
    titleInput(k) { if (k.press.b) { toggleLang(); } },

    init(g) {
      p = {
        x: 0, y: 0, fx: 1, fy: 0, flip: false, moving: false, walk: 0,
        maxHp: 5, inv: 0, dashT: 0, dashCd: 0, xp: 0, need: 10, lv: 1,
        has: { bolt: 1, orbit: 0, pulse: 0, star: 0, feet: 0, wick: 0, heart: 0, fuse: 0, might: 0 },
        boltT: 20, pulseT: 60, starT: 60, spin: 0, flies: [],
      };
      g.lives = p.maxHp;
      embers = []; pickups = []; menu = null; chain = 0; chainT = 0;
    },

    startLevel,
    update,
    draw,

    drawTitle(d, clock) {
      for (let i = 0; i < 40; i++) {
        const h = hash(i, 7);
        if ((clock + i * 13) % 90 > 4) { d.rect(h % W, (h >>> 8) % 100, 1, 1, i % 3 ? C.gray : C.white); }
      }
      d.rect(0, 150, W, 90, '#0a1a10');
      for (let i = 0; i < 18; i++) {
        const h = hash(i, 3);
        d.fill([[(h % W) - 10, 152], [h % W, 120 + ((h >>> 8) % 20)], [(h % W) + 10, 152]], '#071208');
      }
      const glow = Math.sin(clock / 10) * 2;
      d.circle(W / 2, 88, 30 + glow, 'rgba(248,184,0,0.08)');
      d.circle(W / 2, 88, 20 + glow, 'rgba(248,184,0,0.14)');
      d.spr(KEEPER_A, W / 2 - 13, 74, KEEPER_COLORS, 3);
      [[34, 96], [214, 82], [60, 142], [196, 138], [120, 150]].forEach(([x, y], i) => {
        if ((clock + i * 47) % 160 > 8) { d.rect(x, y, 1, 1, C.red); d.rect(x + 3, y, 1, 1, C.red); }
      });
    },
  });
})();
