/* game.js — 主循环：状态机、玩家、房间、敌人、战斗、关卡流程 */
(function () {
  var D = (window.DSC = window.DSC || {});
  var T = 48;

  var G = {
    uid: 0,
    state: 'title', prev: null,
    run: null, player: null, room: null,
    enemies: [], shots: [], effects: [], traps: [], summons: [], texts: [], rings: [], zones: [],
    cds: {}, ultUsed: 0, bossFight: false, boss: null,
    time: 0, dt: 0, cam: { x: 0, y: 0 }, zoom: 1,
    mouse: { x: 0, y: 0, down: false }, keys: {},
    mouseWorld: { x: 0, y: 0 },
    shakeT: 0, shakeA: 0,
    loot: null, shop: null, event: null, mapSel: null,
    statsReturn: 'play', pendingT: 0,
    ambient: null
  };
  D.game = G;

  /* 重击蓄力参数：达到 heavy 阈值后开始蓄力，蓄满 max 秒时范围/伤害最高 */
  var CHARGE = { heavy: 0.45, max: 1.35, radMin: 42, radMax: 84, coefMin: 0.64, coefMax: 1.16 };
  G.CHARGE = CHARGE;
  G.chargeT = function () {
    var p = G.player;
    if (!p || !p.charging) return 0;
    var t = (p.charge - CHARGE.heavy) / (CHARGE.max - CHARGE.heavy);
    return Math.max(0, Math.min(1, t));
  };

  /* ---------------- 资源/音效 ---------------- */
  var AC = null;
  function audio() {
    if (AC) return AC;
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
    return AC;
  }
  function noiseBurst(dur, vol, freq, q) {
    var ac = audio(); if (!ac) return;
    try {
      var len = Math.max(1, Math.floor(ac.sampleRate * dur));
      var buf = ac.createBuffer(1, len, ac.sampleRate), data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ac.createBufferSource(); src.buffer = buf;
      var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq || 1800; bp.Q.value = q || 0.9;
      var gn = ac.createGain(); gn.gain.setValueAtTime(vol || 0.05, ac.currentTime);
      gn.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      src.connect(bp); bp.connect(gn); gn.connect(ac.destination);
      src.start(); src.stop(ac.currentTime + dur);
    } catch (e) {}
  }
  function tone(f1, f2, dur, type, vol) {
    var ac = audio(); if (!ac) return;
    try {
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f1, ac.currentTime);
      if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), ac.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.05, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + dur + 0.02);
    } catch (e) {}
  }
  var SFX = {
    swing: function () { tone(420, 160, 0.12, 'triangle', 0.05); },
    slash: function () { noiseBurst(0.09, 0.05, 2600, 1.2); tone(900, 300, 0.08, 'triangle', 0.02); },
    slash_heavy: function () { noiseBurst(0.2, 0.09, 1400, 0.7); tone(320, 80, 0.22, 'sawtooth', 0.05); },
    bow: function () { tone(300, 130, 0.07, 'triangle', 0.05); noiseBurst(0.05, 0.03, 3600, 2.2); },
    bow_heavy: function () { tone(210, 80, 0.13, 'triangle', 0.06); noiseBurst(0.11, 0.05, 2500, 1.4); },
    cast_heavy: function () { tone(250, 760, 0.26, 'sine', 0.05); noiseBurst(0.14, 0.035, 3000, 1.6); },
    hit: function () { tone(180, 90, 0.1, 'square', 0.05); },
    crit: function () { tone(720, 300, 0.16, 'sawtooth', 0.05); },
    hurt: function () { tone(140, 60, 0.18, 'sawtooth', 0.07); },
    kill: function () { tone(320, 60, 0.2, 'triangle', 0.05); },
    cast: function () { tone(520, 980, 0.16, 'sine', 0.045); noiseBurst(0.07, 0.02, 4200, 2.0); },
    level: function () { tone(520, 780, 0.18, 'sine', 0.06); setTimeout(function () { tone(780, 1040, 0.2, 'sine', 0.05); }, 120); },
    coin: function () { tone(880, 1200, 0.08, 'square', 0.035); },
    boom: function () { tone(90, 40, 0.3, 'sawtooth', 0.08); },
    pop: function () { noiseBurst(0.1, 0.045, 1000, 0.9); tone(190, 80, 0.12, 'triangle', 0.035); },
    boss: function () { tone(70, 45, 0.6, 'sawtooth', 0.09); }
  };
  G.sfx = function (n) { try { (SFX[n] || SFX.hit)(); } catch (e) {} };

  /* ---------------- 工具 ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { if (b === undefined) { b = a; a = 0; } return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  G.toast = function (msg) { D.UI.toast(msg); };
  G.shake = function (n) { G.shakeA = Math.max(G.shakeA, n); G.shakeT = 0.25; };
  G.fxRing = function (x, y, r, color) { G.rings.push({ x: x, y: y, r: r, t: 0, dur: 0.35, color: color || '#fff' }); };
  G.fxNova = function (x, y, r, color) { G.rings.push({ x: x, y: y, r: r, t: 0, dur: 0.45, color: color || '#ffd479', wide: true }); };
  G.fxLine = function (x1, y1, x2, y2, color) { G.rings.push({ line: true, x1: x1, y1: y1, x2: x2, y2: y2, t: 0, dur: 0.25, color: color || '#fff' }); };
  G.fxArc = function (x, y, aim, range, arcDeg) { G.rings.push({ arc: true, x: x, y: y, aim: aim, r: range, a: arcDeg * Math.PI / 180, t: 0, dur: 0.22, color: '#cfe4ff' }); };
  G.text = function (x, y, s, color, size) { G.texts.push({ x: x, y: y, s: s, color: color || '#fff', t: 0, dur: 0.9, size: size || 15 }); };

  /* ---------------- 玩家 ---------------- */
  function makePlayer(run) {
    var st = run.stats;
    return {
      x: 0, y: 0, r: 16, hp: run.hp, res: 0, hpMax: st.hpMax,
      aim: -Math.PI / 2, faceLeft: false, moving: false, walkPhase: 0,
      atkT: 0, atkDur: 0.3, atkCd: 0, charge: 0, charging: false,
      invuln: 0, dashT: 0, dashCd: 0, dashDir: 0, dashPower: 0,
      shield: 0, shieldT: 0, buffs: [], hitFlash: 0, regenT: 0,
      blockCd: 0, nextHit: 0, comboCount: 0, lowHpShieldCd: 0
    };
  }

  G.stats = function () {
    var base = G.run.stats, out = {}, k;
    for (k in base) out[k] = base[k];
    G.player.buffs.forEach(function (b) {
      for (var key in b.stats) {
        var v = b.stats[key];
        if (typeof v !== 'number') { out[key] = v; continue; }
        if (/Pct$|Add$|Bonus$|steal$|Pen$|Pct$/.test(key) || key === 'crit' || key === 'spd') {
          if (key === 'crit' || key === 'critDmg') out[key] = (base[key] + v);
          else out[key] = (base[key] || 0) + v;
        } else out[key] = (base[key] || 0) + v;
      }
    });
    if (G.run.flags.desperate && G.player.hp / G.player.hpMax < 0.3) out.dmgPct += (G.run.flags.desperate || 0.3);
    if (G.run.flags.boil && G.player.stacks > 0) out.dmgPct += Math.min(G.player.stacks, G.run.flags.boil) * 0.03;
    return out;
  };

  /* ---------------- 战斗 ---------------- */
  function effAtk(st) { return st.atk; }

  G.basicDamage = function (e, mult) {
    var st = G.stats();
    mult = mult || 1;
    var pen = Math.min(0.9, st.basicPen || 0);
    var raw = st.atk * (1 + (st.basicBonus || 0));
    var dmg = Math.max(1, raw - e.def * (1 - pen));
    dmg *= (1 + (st.dmgPct || 0)) * mult;
    if (G.run.flags.lowhp20 && e && e.hp / e.max < 0.35) dmg *= 1.2;
    var crit = Math.random() < st.crit;
    if (crit) dmg *= st.critDmg;
    return { dmg: dmg, crit: crit };
  };

  G.skillDamage = function (e, power, opts) {
    opts = opts || {};
    if (!e || e.dead) return 0;
    var st = G.stats();
    var isMagic = G.run.cls === 'mage';
    var atk = isMagic ? st.ap : st.atk;
    var dmg;
    if (opts.fixed != null) dmg = opts.fixed;
    else dmg = Math.max(1, atk * power * (D.SKILL_SCALE || 1) * (1 + (st.skillDmgPct || 0)) - e.def * (1 - (st.spellPen || 0)));
    var crit = Math.random() < st.crit;
    if (crit) dmg *= st.critDmg;
    var ls = isMagic ? st.spellLifesteal : st.lifesteal;
    if (ls) G.heal(dmg * ls);
    G.hitEnemy(e, dmg, { crit: crit, skill: true, resGain: opts.resGain });
    return dmg;
  };

  G.hitEnemy = function (e, dmg, opts) {
    opts = opts || {};
    if (!e || e.dead) return;
    if (!isFinite(dmg) || dmg <= 0) return;
    if (e.invuln > 0) return;
    // 条件增伤：只对直接命中生效，灼烧/毒/反伤不重复吃
    if (opts.basic || opts.skill) {
      var fl0 = G.run.flags, ratio0 = e.hp / e.max;
      if (fl0.execbonus && ratio0 < 0.30) dmg *= 1 + fl0.execbonus;
      if (fl0.executioner && ratio0 < 0.25) dmg *= 1 + fl0.executioner;
      if (fl0.fullhp && e.hp >= e.max) dmg *= 1 + fl0.fullhp;
      if (fl0.giant && (e.elite || e.boss)) dmg *= 1 + fl0.giant;
      if (fl0.far && Math.hypot(G.player.x - e.x, G.player.y - e.y) > 250) dmg *= 1 + fl0.far;
      if (fl0.frostamp && e.slowT > 0) dmg *= 1 + fl0.frostamp;
      if (fl0.overload) dmg *= 1 + fl0.overload;
      if (e.marked && e.markAmp) dmg *= 1 + e.markAmp;
      if (opts.skill && fl0.twist) G.status(e, 'slow', 1.5, fl0.twist);
    }
    // 石像鬼正面减伤 / 盾卫正面格挡：从正面打折扣，绕后可破
    if (e.mon && (e.mon.frontDR || e.mon.frontBlock) && e.faceX != null) {
      var af = Math.atan2(G.player.y - e.y, G.player.x - e.x);
      var ff = Math.atan2(e.faceY || 0, e.faceX || 0);
      if (Math.abs(Math.atan2(Math.sin(af - ff), Math.cos(af - ff))) < 1.05) {
        if (e.mon.frontBlock) { dmg *= (1 - e.mon.frontBlock); G.text(e.x, e.y - e.r - 30, '格挡', '#9fd6ff', 12); }
        else if (e.mon.frontDR) { dmg *= (1 - e.mon.frontDR); G.text(e.x, e.y - e.r - 30, '硬甲', '#9fd6ff', 12); }
        if (dmg <= 0.5) { e.flash = 0.06; return; }
      }
    }
    if (e.shield > 0) {
      var ab = Math.min(e.shield, dmg); e.shield -= ab; dmg -= ab;
      G.text(e.x, e.y - e.r - 24, '盾 -' + Math.round(ab), '#7fd0ff', 12);
      if (dmg <= 0) { e.flash = 0.08; return; }
    }
    if (e.affix && e.affix.indexOf('thorn') >= 0) {
      var pd = Math.hypot(G.player.x - e.x, G.player.y - e.y);
      if (pd < e.r + G.player.r + 34) G.damagePlayer(dmg * 0.2, null);
    }
    var hpBefore = e.hp + (e.shield || 0);
    e.hp -= dmg;
    if (!isFinite(e.hp)) e.hp = 0;
    if (hpBefore > e.hp + (e.shield || 0)) {
      if (opts.resGain != null) G.gainRes(opts.resGain);
      else if (opts.basic) G.gainRes(1);
      else if (opts.skill) G.gainRes(5);
    }
    if (opts.basic) {
      var lsB = (G.stats().lifesteal || 0) + (G.stats().basicLifesteal || 0);
      if (lsB > 0) G.heal(dmg * lsB);
    }
    e.flash = 0.12;
    e.aggro = true;
    G.text(e.x + rnd(-6, 6), e.y - e.r - 14, Math.round(dmg), opts.crit ? '#ffd479' : '#e8eef7', opts.crit ? 20 : 15);
    if (!opts.silent) { if (opts.crit) { G.sfx('crit'); G.shake(3); } else G.sfx('hit'); }
    if (e.hp <= 0) G.killEnemy(e);
  };

  G.killEnemy = function (e) {
    if (e.dead) return;
    e.dead = true;
    G.run.kills++;
    var st = G.stats();
    if (G.run.flags.killheal) G.heal(G.player.hpMax * (G.run.flags.killheal || 0));
    if (G.run.flags.stealthkill) { G.player.stealthT = 1.6; G.text(G.player.x, G.player.y - 40, '隐没', '#c8b6ff', 12); }
    if (G.run.flags.killstack) { var _p = G.player; _p.stacks = Math.min(10, (_p.stacks || 0) + 1); _p.stackT = 8; }
    if (G.run.flags.burnspread && e.burnT > 0) {
      var _br = G.run.flags.burnspread, _bd = (e.burnDps || 0) * 0.6;
      G.enemiesInRadius(e.x, e.y, _br).forEach(function (o) { if (o !== e && !o.dead) G.status(o, 'burn', 3, _bd); });
      G.text(e.x, e.y - 30, '蔓延', '#ff9a5c', 12);
    }
    if (e.gold) {
      var g = Math.round(e.gold * (1 + (st.goldPct || 0)));
      G.run.gold += g;
      G.text(e.x, e.y - 30, '+' + g + ' 金', '#f0c060', 14);
    }
    if (e.exp) G.gainExp(Math.round(e.exp * (1 + (st.expPct || 0))));
    if (e.marked && G.run.flags.markboom) {
      var p = G.run.flags.markboom || 0.8;
      G.explode(e.x, e.y, 110, G.stats().atk * p);
    }
    if (e.mon && e.mon.deathGas) G.effects.push({ type: 'gas', x: e.x, y: e.y, r: 60, dur: 3, t: 0, dps: e.atk * 0.4 });
    if (e.mon && (e.mon.kind === 'bomber' || e.mon.kind === 'burster')) G.startBomb(e.x, e.y, e.mon.boom || 74, e.atk * 1.4, 1.5);
    if (e.affix && e.affix.indexOf('split') >= 0 && !e.splitChild) {
      for (var si = 0; si < 2; si++) {
        var c2 = { kind: e.kind, mon: e.mon, x: e.x + (si ? 22 : -22), y: e.y + (si ? 10 : -10), r: e.r * 0.78,
          hp: e.max * 0.3, max: e.max * 0.3, atk: e.atk * 0.6, def: e.def, spd: e.spd * 1.15, elite: false, boss: false, dead: false,
          stun: 0, slowT: 0, slowV: 0, flash: 0, kx: 0, ky: 0, windup: 0, cd: 0.6, aggro: true, exp: 6, gold: 3,
          t: Math.random() * 6, uid: ++G.uid, atkT: 0, atkDur: (e.mon && e.mon.windup) || 0.6, wob: 0, affix: [], splitChild: true, marked: false };
        G.enemies.push(c2);
      }
      G.text(e.x, e.y - 24, '分裂！', '#c58bff', 14);
    }
    if (e.boss) G.onBossDeath(e);
    G.sfx('kill');
    G.shake(2);
    G.rings.push({ x: e.x, y: e.y, r: e.r + 10, t: 0, dur: 0.3, color: '#e8b06a' });
  };

  G.onBossDeath = function (e) {
    G.shake(24);
    // 清掉 Boss 留下的弹幕 / 落点，避免击杀后玩家被残留伤害打死
    G.shots = (G.shots || []).filter(function (x) { return !x.enemy; });
    G.strikes = [];
    G.rings.push({ x: e.x, y: e.y, r: 40, t: 0, dur: 0.8, color: '#e8b06a', wide: true });
    G.rings.push({ x: e.x, y: e.y, r: 80, t: 0, dur: 1.1, color: '#d64545', wide: true });
    for (var i = 0; i < 26; i++) {
      var a = Math.random() * Math.PI * 2, d = 20 + Math.random() * 70;
      G.text(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d - 20, '✦', '#f0c060', 12 + Math.random() * 8);
    }
    G.text(e.x, e.y - 60, '『' + (e.name || '守层者') + '』倒下了', '#f2d68a', 20);
    G.toast('守层者倒下了 · 获得技能点');
  };

  G.bombs = [];
  G.startBomb = function (x, y, r, dmg, delay) {
    G.bombs.push({ x: x, y: y, r: r, dmg: dmg, delay: delay || 1.5, t: 0 });
    G.sfx('fuse');
  };
  function updateBombs(dt) {
    for (var i = G.bombs.length - 1; i >= 0; i--) {
      var b = G.bombs[i];
      b.t += dt;
      if (b.t >= b.delay) { G.explode(b.x, b.y, b.r, b.dmg); G.bombs.splice(i, 1); }
    }
  }

  G.miniBlast = function (x, y, base, exclude) {
    var st = G.stats(), r = 36;
    G.fxNova(x, y, r, '#ffd479');
    G.fxNova(x, y, r * 0.55, '#fff3cf');
    G.sfx('pop');
    G.enemiesInRadius(x, y, r).forEach(function (e) {
      if (e.dead || e === exclude) return;
      var ratio = st.miniblastDmg || 0.2;
      var d = Math.max(1, base * ratio - e.def * (1 - (st.basicPen || 0)));
      var crit = Math.random() < st.crit;
      if (crit) d *= st.critDmg;
      G.hitEnemy(e, d, { crit: crit, basic: true });
    });
  };

  G.explode = function (x, y, r, dmg) {
    G.fxNova(x, y, r, '#ff9a5c');
    G.shake(6);
    G.sfx('boom');
    G.enemies.forEach(function (e) {
      if (e.dead) return;
      if (Math.hypot(e.x - x, e.y - y) < r + e.r) G.hitEnemy(e, dmg, {});
    });
    var pd = Math.hypot(G.player.x - x, G.player.y - y);
    if (pd < r + G.player.r) G.damagePlayer(dmg * 0.6);
  };

  G.damagePlayer = function (n, src) {
    var p = G.player, st = G.stats();
    if (p.invuln > 0 || p.dashT > 0) return;
    if (p.buffs.some(function (b) { return b.stats.undying; }) && p.hp - n < 1) n = Math.max(0, p.hp - 1);
    if (Math.random() < st.dodge) { G.text(p.x, p.y - 30, '闪避', '#9fe6ff'); return; }
    if (p.shield > 0) {
      var absorb = Math.min(p.shield, n);
      p.shield -= absorb; n -= absorb;
      if (absorb > 0) G.text(p.x, p.y - 30, '-' + Math.round(absorb), '#7fd0ff');
    }
    if (G.run.flags.manashield && p.res > 0) {
      var ab2 = Math.min(p.res, n * 0.4); p.res -= ab2; n -= ab2;
      if (ab2 > 0) G.text(p.x + rnd(-6, 6), p.y - 44, '法力护盾', '#7fd0ff', 12);
    }
    if (G.run.flags.block50 && Math.random() < 0.5) { n *= 0.5; G.text(p.x, p.y - 40, '格挡', '#9fd6ff', 12); }
    if (G.stance && G.stance.t > 0) {
      G.stance = null;
      G.hitEnemy(src, st.atk * 1.5, { crit: false });
      G.text(p.x, p.y - 34, '格挡', '#ffd479');
      return;
    }
    n *= (1 + (st.dmgTakenPct || 0));
    if (n <= 0) return;
    p.hp -= n;
    if (p.hp < 0) p.hp = 0;
    if (src && src.affix) {
      if (src.affix.indexOf('leech') >= 0 && !src.dead) { src.hp = Math.min(src.max, src.hp + n * 0.3); G.text(src.x, src.y - src.r - 18, '+' + Math.round(n * 0.3), '#7ce0a0', 11); }
      if (src.affix.indexOf('frost') >= 0) { p.slowT = 1.5; p.slowV = 0.3; G.text(p.x, p.y - 48, '霜寒', '#9fd6ff', 12); }
    }
    p.hitFlash = 0.18;
    G.shake(Math.min(9, 2 + n * 0.25));
    G.sfx('hurt');
    G.text(p.x + rnd(-5, 5), p.y - 34, '-' + Math.round(n), '#ff6b5c', 16);
    var thornsPct = G.stats().thorns || 0;
    if (src && thornsPct > 0) G.hitEnemy(src, n * thornsPct, {});
    if (src && src.steal && src.hp > 0) src.hp = Math.min(src.max, src.hp + n * 0.5);
    if (G.run.flags.reflect10 && src) G.hitEnemy(src, n * 0.1, {});
    if (p.hp <= 0) G.die();
  };

  G.heal = function (n) {
    var p = G.player;
    p.hp = Math.min(p.hpMax + (p.shield || 0), p.hp + n);
    if (n >= 1) G.text(p.x, p.y - 36, '+' + Math.round(n), '#8fe38f', 14);
  };

  G.shield = function (n, dur) {
    G.player.shield = Math.max(G.player.shield, n);
    G.player.shieldT = dur;
    G.fxRing(G.player.x, G.player.y, 30, '#7fd0ff');
  };

  G.addBuff = function (stats, dur, scale, s) {
    var b = { stats: {}, t: dur, dur: dur, scale: scale || 1 };
    for (var k in stats) {
      var v = stats[k];
      if (typeof v === 'number' && k !== 'slowImmune' && k !== 'undying') v = v * (scale || 1);
      b.stats[k] = v;
    }
    if (s && s.drain) b.drain = s.drain;
    G.player.buffs.push(b);
  };

  G.status = function (e, kind, dur, val) {
    if (!e || e.dead) return;
    if (e.boss) dur *= 0.5;
    if (kind === 'stun' || kind === 'freeze') e.stun = Math.max(e.stun || 0, dur);
    if (kind === 'slow') { e.slowT = dur; e.slowV = Math.min(0.75, (val || 0.4) * (G.run.flags.slow50 ? 1.5 : 1)); }
    if (kind === 'burn') { e.burnT = dur; e.burnDps = (val || 0) * (G.run.flags.burndmg50 ? 1.5 : 1); }
    if (kind === 'poison') { e.poisonT = dur; e.poisonDps = val || 0; }
    if (kind === 'mark') { e.marked = true; e.markT = dur; e.markAmp = val || 0.25; }
    if (kind === 'invuln') G.player.invuln = Math.max(G.player.invuln, dur);
  };

  G.gainRes = function (n) {
    if (!G.player || !G.run) return;
    var st = G.stats();
    G.player.res = Math.min(st.resMax, G.player.res + n * (1 + (st.resRegenPct || 0)) + (G.player.resRegenBonus || 0));
  };

  G.knock = function (e, force, dir) {
    if (!e || e.boss || e.elite || e.r >= 24) return;
    e.kx = (e.kx || 0) + Math.cos(dir) * force * 2.4;
    e.ky = (e.ky || 0) + Math.sin(dir) * force * 2.4;
  };

  /* 击退分级：1 级只有重击击退；2 级普攻 50%；3 级普攻 100%；大怪免疫 */
  G.tryKnock = function (e, heavy, dir) {
    if (!e || e.dead) return false;
    if (e.boss || e.elite || e.r >= 24) return false;
    var fl = G.run.flags.knock;
    if (!fl) return false;
    if (!heavy) {
      if (fl < 2) return false;
      if (fl < 3 && G.run.rng() > 0.5) return false;
    }
    G.knock(e, heavy ? 120 : 78, dir || G.player.aim);
    return true;
  };

  /* ---------------- 空间查询 ---------------- */
  G.enemiesInRadius = function (x, y, r) {
    var out = [];
    G.enemies.forEach(function (e) {
      if (e.dead) return;
      if (Math.hypot(e.x - x, e.y - y) <= r + e.r) out.push(e);
    });
    return out;
  };
  G.enemiesInArc = function (x, y, aim, range, arcDeg) {
    var half = arcDeg * Math.PI / 360, out = [];
    G.enemies.forEach(function (e) {
      if (e.dead) return;
      var d = Math.hypot(e.x - x, e.y - y);
      if (d > range + e.r) return;
      var a = Math.atan2(e.y - y, e.x - x);
      if (Math.abs(Math.atan2(Math.sin(a - aim), Math.cos(a - aim))) <= half) out.push(e);
    });
    return out;
  };
  G.nearestEnemy = function (x, y, r) {
    var best = null, bd = r || 1e9;
    G.enemies.forEach(function (e) {
      if (e.dead) return;
      var d = Math.hypot(e.x - x, e.y - y);
      if (d < bd) { bd = d; best = e; }
    });
    return best;
  };
  G.freeSpot = function (x, y) {
    var r = G.room;
    if (!r) return { x: x, y: y };
    var m = 40;
    return {
      x: Math.max(m, Math.min(r.w * T - m, x)),
      y: Math.max(m, Math.min(r.h * T - m, y))
    };
  };

  /* ---------------- 房间 ---------------- */
  function makeRoom(boss) {
    var w = boss ? 32 : 26, h = boss ? 22 : 18;
    var r = { w: w, h: h, tile: T, boss: !!boss, arena: { x: w * T / 2, y: h * T / 2, r: (boss ? 380 : 290) } };
    r.arena.r = Math.min(r.arena.r, Math.min(w, h) * T / 2 - 40);
    return r;
  }

  /* ---------------- 关卡流程 ---------------- */
  G.newRun = function (cls) {
    G.run = D.newRun(cls, (Date.now() & 0x7fffffff));
    G.player = makePlayer(G.run);
    G.enterStage(0);
    G.state = 'play';
    D.UI.show('play');
    D.UI.renderHud();
  };

  G.resumeRun = function (rec) {
    G.run = D.loadSave(rec);
    G.player = makePlayer(G.run);
    G.enterStage(G.run.stage || 0, true);
    G.state = 'play';
    D.UI.show('play');
  };

  G.layer = function () { return G.run.layer; };
  G.stageTotal = function () { return D.stagesInLayer(G.run.layer); };

  G.enterStage = function (idx, restore) {
    var run = G.run;
    run.stage = idx;
    var st = D.currentStage(run);
    if (!st) { D.genLayer(run); st = D.currentStage(run); }
    if (!st.doorType) st.doorType = (st.doors && st.doors[0] && st.doors[0].type) || 'battle';
    var type = st.doorType;
    G.bossFight = type === 'boss';
    G.room = makeRoom(G.bossFight);
    G.enemies = []; G.shots = []; G.effects = []; G.traps = []; G.summons = []; G.texts = []; G.rings = []; G.strikes = []; G.bombs = [];
    G.player.stacks = 0; G.player.stackT = 0;
    G.cds = {}; G.ultUsed = 0; G.boss = null; G.stance = null; G.chargeShot = null;
    G.player.x = G.room.arena.x - G.room.arena.r * 0.55;
    G.player.y = G.room.arena.y;
    G.player.hp = Math.max(1, run.hp);
    G.player.res = Math.min(G.player.res, run.stats.resMax);
    G.player.shield = 0; G.player.buffs = [];
    G.pendingT = 0; G.wavesLeft = 0; G.spawnQ = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1;
    G.stageType = type;
    G.state = 'play';
    D.UI.show('play');
    D.UI.renderHud();

    if (type === 'boss') { G.startBoss(); }
    else if (type === 'elite') { G.startElite(); }
    else { G.startBattle(); }
    if (!restore) D.saveRun(run);
  };

  G.startBattle = function () {
    var run = G.run;
    var waves = 2 + Math.floor(G.run.rng() * 3);
    G.planWaves(waves, false);
    G.toast('第 ' + (run.stage + 1) + ' 关 · 战斗');
  };

  G.startElite = function () {
    G.planWaves(1, true);
    G.toast('第 ' + (G.run.stage + 1) + ' 关 · 精英');
  };

  G.planWaves = function (n, elite) {
    G.waveQueue = [];
    var run = G.run;
    for (var i = 0; i < n; i++) {
      var count = 5 + Math.floor(G.run.rng() * 4) + Math.min(4, run.layer - 1);
      if (i === n - 1) count += 1;
      G.waveQueue.push({ count: count, elite: elite && i === 0, spawned: 0, total: count });
    }
    G.waveIdx = -1;
    G.nextWave();
  };

  G.nextWave = function () {
    G.waveIdx++;
    if (G.waveIdx >= G.waveQueue.length) return;
    var w = G.waveQueue[G.waveIdx];
    G.curWave = w;
    G.spawnTimer = 0.4;
    D.UI.renderHud();
  };

  G.spawnMonster = function (type, elite) {
    var run = G.run, L = run.layer, s = run.stage;
    var mon = D.MON_MAP[type] || D.MON_MAP.slime;
    var wd = mon.windup || 0.6;
    if (mon.id === 'skeleton') wd = Math.max(0.3, 0.6 - 0.03 * (L - 1));
    if (mon.id === 'bat') wd = Math.max(0.22, 0.35 - 0.01 * (L - 1));
    var baseHP = 300 * Math.pow(1.32, L - 1) * (1 + 0.05 * s);
    var baseAtk = 26 * Math.pow(1.22, L - 1) * (1 + 0.03 * s);
    var baseDef = 8 * (L - 1) + 1 * s;
    var hp = baseHP * mon.hp * (elite ? 2.5 : 1) * (1 + run.curses.enemyBuff);
    var atk = baseAtk * mon.atk * (elite ? 1.4 : 1);
    var def = baseDef * mon.def * (elite ? 1.5 : 1);
    var affix = elite ? pickAffix() : [];
    if (affix.indexOf('rage') >= 0) atk *= 1.35;
    if (affix.indexOf('shield') >= 0) hp *= 1.15;
    if (affix.indexOf('split') >= 0) hp *= 0.9;
    var a = G.room.arena;
    var ang = G.run.rng() * Math.PI * 2, rad = a.r * (0.55 + G.run.rng() * 0.38);
    var e = {
      kind: mon.id, mon: mon, x: a.x + Math.cos(ang) * rad, y: a.y + Math.sin(ang) * rad,
      r: mon.r, hp: hp, max: hp, atk: atk, def: def, spd: mon.spd,
      elite: !!elite, boss: false, dead: false, stun: 0, slowT: 0, slowV: 0,
      flash: 0, kx: 0, ky: 0, windup: 0, cd: rnd(0.3, 1.2), aggro: false,
      cone: mon.id === 'skeleton', hitR: mon.r + 34, lockAim: null,
      exp: elite ? 45 : 12, gold: elite ? 45 : 6, t: G.run.rng() * 6,
      uid: ++G.uid, atkT: 0, atkDur: wd, windupDur: wd,
      wob: G.run.rng() * 6, affix: affix, marked: false
    };
    e.atk = atk; e.hp = hp; e.max = hp;
    if (elite && affix.indexOf('shield') >= 0) e.shield = hp * 0.25;
    if (run.flags.drill) {}
    G.enemies.push(e);
    if (elite) { G.fxRing(e.x, e.y, e.r + 16, '#f0c060'); }
    return e;
  };

  function pickAffix() {
    var pool = ['rage', 'shield', 'split', 'leech', 'thorn', 'frost'];
    var one = pool[Math.floor(G.run.rng() * pool.length)];
    if (G.run.layer >= 5 && G.run.rng() < 0.4) {
      var two = pool[Math.floor(G.run.rng() * pool.length)];
      if (two !== one) return [one, two];
    }
    return [one];
  }

  G.startBoss = function () {
    var run = G.run;
    var proto = D.BOSSES[(run.layer - 1) % D.BOSSES.length];
    var L = run.layer, s = run.stage;
    var baseHP = 300 * Math.pow(1.32, L - 1) * (1 + 0.05 * s);
    var baseAtk = 26 * Math.pow(1.22, L - 1) * (1 + 0.03 * s);
    var baseDef = 8 * (L - 1) + 1 * s;
    var e = {
      kind: 'boss', mon: { name: proto.name, r: 26, color: '#6e4a5a' }, boss: true, name: proto.name,
      x: G.room.arena.x, y: G.room.arena.y - G.room.arena.r * 0.35, r: 26,
      hp: baseHP * proto.hpMul, max: baseHP * proto.hpMul,
      atk: baseAtk * proto.atkMul, def: baseDef + proto.defAdd, spd: 66,
      dead: false, stun: 0, flash: 0, kx: 0, ky: 0, windup: 0, cd: 2,
      exp: 300, gold: 220, t: 0, phase: 1, moves: proto.phases[0].moves,
      proto: proto, tele: 0, teleType: null, teleR: 130, chargeT: 0,
      invuln: 0, summonDone: false, hitCharge: false, uid: ++G.uid, atkT: 0, atkDur: 0.6
    };
    G.boss = e;
    G.enemies.push(e);
    G.shake(10);
    G.sfx('boss');
    G.toast('『' + e.name + '』 · 守层者苏醒');
    D.UI.renderHud();
  };

  /* ---------------- 主更新 ---------------- */
  G.update = function (dt) {
    G.time += dt; G.dt = dt;
    G.zoom = Math.max(1.15, Math.min(1.7, D.W / 900));
    if (G.shakeT > 0) { G.shakeT -= dt; if (G.shakeT <= 0) G.shakeA = 0; }
    updateTexts(dt);
    if (G.state !== 'play') return;
    var run = G.run, p = G.player, st = G.stats();

    run.elapsed = Math.floor((Date.now() - run.startedAt) / 1000);
    if (!G.chargeShot) G.charging = G.mouse.down;

    // 资源：只有造成伤害才会增长（见 hitEnemy），不再随时间回复
    p.buffs.forEach(function (b) {
      b.t -= dt;
      if (b.drain) p.res = Math.max(0, p.res - b.drain * dt);
    });
    if (p.buffs.some(function (b) { return b.t <= 0 && b.healEnd; })) {}
    p.buffs = p.buffs.filter(function (b) {
      if (b.t <= 0) {
        if (b.healEnd) G.heal(p.hpMax * b.healEnd);
        return false;
      }
      return true;
    });
    (p.buffs || []).forEach(function (b) { if (b.stats.regenPct) p.hp = Math.min(p.hpMax, p.hp + p.hpMax * b.stats.regenPct * dt); });
    if (st.regenPct) p.hp = Math.min(st.hpMax, p.hp + st.hpMax * st.regenPct * dt);
    if (G.run.flags.regen1) p.hp = Math.min(p.hpMax, p.hp + p.hpMax * 0.01 * dt);
    if (G.run.flags.shieldwall) {
      p.blockCd -= dt;
      if (p.blockCd <= 0) { p.blockCd = G.run.flags.shieldwall || 12; }
    }
    if (G.run.flags.autoshield) {
      p.autoShieldT = (p.autoShieldT || 0) - dt;
      var asv = G.run.flags.autoshield || 8;
      if (p.autoShieldT <= 0) { p.autoShieldT = 25 - 1.25 * (asv - 8); G.shield(p.hpMax * (asv / 100), 6); }
    }
    if (G.run.flags.lowshield && p.hp / p.hpMax < 0.2 && (p.lowShieldCd || 0) <= 0) {
      G.shield(p.hpMax * 0.3, 8); p.lowShieldCd = 20;
    }
    p.lowShieldCd = Math.max(0, (p.lowShieldCd || 0) - dt);

    // 冷却与状态
    for (var k in G.cds) if (G.cds[k] > 0) G.cds[k] = Math.max(0, G.cds[k] - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    if (p.stealthT > 0) p.stealthT -= dt;
    if (p.stackT > 0) { p.stackT -= dt; if (p.stackT <= 0) p.stacks = 0; }
    p.invuln = Math.max(0, p.invuln - dt);
    p.atkCd = Math.max(0, p.atkCd - dt);
    if (G.stance && (G.stance.t -= dt) <= 0) G.stance = null;
    p.shieldT = Math.max(0, p.shieldT - dt);
    if (p.shieldT <= 0) p.shield = 0;
    if (p.hitFlash > 0) p.hitFlash -= dt;

    // 蓄力/攻击
    if (G.chargeShot) {
      G.chargeShot.t -= dt;
      if (G.chargeShot.t <= 0) {
        var cs = G.chargeShot; G.chargeShot = null;
        G.shotsFrom(p.x, p.y, p.aim, G.skillBase() * cs.s.power * cs.scale, 1, 0, 'arrow', cs.s);
      }
    }
    if (G.mouse.down && !p.charging) { p.charging = true; p.charge = 0; }
    if (p.charging && G.mouse.down) p.charge = Math.min(CHARGE.max, p.charge + dt);
    if (p.atkT > 0) {
      p.atkT -= dt;
      if (p.atkT <= 0) p.atkT = 0;
    }

    // 吟唱推进：准心可移动，结束后在准心释放
    if (p.channel) {
      var ch = p.channel;
      ch.t += dt;
      if (G.mouseWorld) { ch.x = G.mouseWorld.x; ch.y = G.mouseWorld.y; }
      if (ch.t >= ch.dur) {
        p.channel = null;
        if (D.resolveChannel) D.resolveChannel(G, ch);
      }
    }

    // 移动
    var mx = (G.keys.d ? 1 : 0) - (G.keys.a ? 1 : 0);
    var my = (G.keys.s ? 1 : 0) - (G.keys.w ? 1 : 0);
    if (p.channel) { mx = 0; my = 0; }   // 吟唱：原地不动
    var len = Math.hypot(mx, my);
    p.moving = len > 0;
    var spd = st.spd * (1 + buffVal(p, 'spdPct'));
    if (p.slowT > 0) spd *= (1 - (p.slowV || 0.3));
    if (G.stance) spd *= 0.9;
    if (p.charging) {
      var chPen = 0.45;
      if (run.cls === 'mage' && p.charge >= CHARGE.heavy) chPen = st.chargeSpdPct || 0.6;
      spd *= (1 - chPen);
    }
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.x += Math.cos(p.dashDir) * 900 * dt;
      p.y += Math.sin(p.dashDir) * 900 * dt;
      if (p.dashHit) {
        G.enemies.forEach(function (e) {
          if (e.dead || p.dashHit[e.uid || (e.uid = ++G.uid)]) return;
          if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r + 6) {
            p.dashHit[e.uid] = 1;
            if (p.dashPower) G.hitEnemy(e, st.atk * p.dashPower, {});
            if (p.dashKnock) G.knock(e, p.dashKnock, p.dashDir);
          }
        });
      }
    } else if (len > 0) {
      mx /= len; my /= len;
      p.x += mx * spd * dt;
      p.y += my * spd * dt;
      p.walkPhase += dt * 11;
      p.faceLeft = Math.cos(p.aim) < 0;
    }
    var spot = G.freeSpot(p.x, p.y);
    p.x = spot.x; p.y = spot.y;

    // 相机先跟随（含边界夹取），再据此换算鼠标世界坐标，保证准星与画面一致
    G.cam.x = p.x; G.cam.y = p.y;
    var vcam = G.clampCam(G.cam.x, G.cam.y);

    // 瞄准
    G.mouseWorld = { x: vcam.x + (G.mouse.x - (D.W || 1280) / 2) / G.zoom, y: vcam.y + (G.mouse.y - (D.H || 800) / 2) / G.zoom };
    p.aim = Math.atan2(G.mouseWorld.y - p.y, G.mouseWorld.x - p.x);

    // 攻击
    if (p.queuedAtk && p.atkCd <= 0 && p.atkT <= 0 && !p.channel) { p.queuedAtk = false; G.basicAttack(); }

    updateEnemies(dt);
    updateShots(dt);
    updateEffects(dt);
    updateBombs(dt);
    updateStrikes(dt);
    updateSummons(dt);
    updateSpawns(dt);


    if (G.player.slowT > 0) G.player.slowT -= dt;
    checkClear(dt);
    D.UI.renderHud();
  };

  function buffVal(p, key) {
    var v = 0;
    p.buffs.forEach(function (b) { if (typeof b.stats[key] === 'number') v += b.stats[key]; });
    return v;
  }

  G.basicAttack = function () {
    var p = G.player, st = G.stats();
    if (p.channel) return;                       // 吟唱中不能普攻
    var c = D.CLASSES[G.run.cls];
    var heavy = p.charge >= CHARGE.heavy;
    var chT = heavy ? Math.min(1, (p.charge - CHARGE.heavy) / (CHARGE.max - CHARGE.heavy)) : 0;
    p.atkT = c.basicCd * (1 - Math.min(0.5, st.atkSpdPct || 0)) * 0.55 * (heavy ? 1.35 : 1);
    var _stackSpd = G.run.flags.killstack ? Math.min(0.5, (p.stacks || 0) * G.run.flags.killstack) : 0;
    p.atkCd = c.basicCd * (1 - Math.min(0.7, (st.atkSpdPct || 0) + _stackSpd));
    p.charging = false; p.charge = 0;
    p.comboCount = (p.comboCount || 0) + 1;
    p.attackN = (p.attackN || 0) + 1;
    var mbInt = G.run.flags.miniblast || 0;
    p.blastShot = mbInt > 0 && (p.attackN % mbInt === 0);
    var splash = buffVal(p, 'basicSplash');

    if (c.basic === 'arc') {
      var list = G.enemiesInArc(p.x, p.y, p.aim, c.basicRange * (1 + (st.rangePct || 0)) * (heavy ? 1.15 : 1), c.basicArc * (heavy ? 1.2 : 1));
      var hitAny = false;
      list.forEach(function (e) {
        var r = G.basicDamage(e, heavy ? 2.0 : 1);
        G.hitEnemy(e, r.dmg, { crit: r.crit, basic: true });
        G.tryKnock(e, heavy, p.aim);
        if (G.run.flags.basicburn) G.status(e, 'burn', 3, st.atk * G.run.flags.basicburn);
        if (G.run.flags.basicslow) G.status(e, 'slow', 2, G.run.flags.basicslow);
        G.tryKnock(e, heavy, p.aim);
        hitAny = true;
      });
      if (G.run.flags.every3splash && p.comboCount % 3 === 0) {
        G.fxNova(p.x, p.y, 120, '#ffd479');
        G.enemiesInRadius(p.x, p.y, 120).forEach(function (e) {
          G.hitEnemy(e, st.atk * (G.run.flags.every3splash || 0.4), {});
        });
      }
      if (splash) G.enemiesInRadius(p.x, p.y, 90).forEach(function (e) { G.hitEnemy(e, st.atk * splash, {}); });
      G.fxArc(p.x, p.y - 8, p.aim, c.basicRange * (heavy ? 1.15 : 1), c.basicArc * (heavy ? 1.2 : 1), heavy);
      G.sfx(heavy ? 'slash_heavy' : 'slash');
      p.charge = 0;
    } else if (c.basic === 'bolt' && heavy) {
      // 法师重击：蓄力越久，准心处的爆裂范围与法强系数越高
      var brad = CHARGE.radMin + (CHARGE.radMax - CHARGE.radMin) * chT;
      var bcoef = CHARGE.coefMin + (CHARGE.coefMax - CHARGE.coefMin) * chT;
      var bpt = G.mouseWorld || { x: p.x + Math.cos(p.aim) * 220, y: p.y + Math.sin(p.aim) * 220 };
      var bdx = bpt.x - p.x, bdy = bpt.y - p.y, bdist = Math.hypot(bdx, bdy);
      var bmax = (c.basicRange || 330) * 1.2;
      if (bdist > bmax) bpt = { x: p.x + bdx / bdist * bmax, y: p.y + bdy / bdist * bmax };
      G.effects.push({
        type: 'blast', x: bpt.x, y: bpt.y, r: brad, coef: bcoef, magic: true, basicHeavy: true,
        t: 0, delay: 0.07, fired: false, t2: 0, aim: p.aim
      });
      G.sfx('cast_heavy');
    } else {
      var shots = 1;
      var shotPower = st.atk * (heavy ? 2.1 : 1.0);
      var shotKind = c.basic === 'bolt' ? 'bolt' : 'arrow';
      if (G.run.flags.multishot && Math.random() < G.run.flags.multishot) shots++;
      // 多重射击：额外 1 箭，但每发按书的档位减伤（−25/20/15/10%）
      if (G.run.flags.multishotbook) { shots++; shotPower *= (1 - G.run.flags.multishotbook); }
      if (G.run.flags.double25 && Math.random() < 0.25) shots++;
      G.shotsFrom(p.x, p.y, p.aim, shotPower, shots, shots > 1 ? 8 : 0, shotKind, null, { basic: true, heavy: heavy });
      // 连射：每第 4 次普攻额外 1 箭（按天赋档位 60/80/100%）
      if (G.run.flags.every4shot && p.comboCount % 4 === 0) {
        G.shotsFrom(p.x, p.y, p.aim, st.atk * G.run.flags.every4shot * (heavy ? 2.1 : 1.0), 1, 0, shotKind, null, { basic: true, heavy: heavy });
      }
      G.sfx(c.basic === 'bolt' ? (heavy ? 'cast_heavy' : 'cast') : (heavy ? 'bow_heavy' : 'bow'));
    }
    if (G.run.flags.boil) p.boilStacks = Math.min(G.run.flags.boil || 5, (p.boilStacks || 0) + 1);
    D.UI.renderHud();
  };

  /* ---------------- 弹道 ---------------- */
  G.shotsFrom = function (x, y, aim, power, count, spreadDeg, kind, skill, opts) {
    opts = opts || {};
    count = count || 1;
    var st = G.stats();
    var base = Math.max(1, power);
    var spread = (spreadDeg || 0) * Math.PI / 180;
    for (var i = 0; i < count; i++) {
      var a = aim + (count > 1 ? (i - (count - 1) / 2) * (spread / Math.max(1, count - 1)) : 0);
      G.shots.push({
        x: x, y: y, vx: Math.cos(a), vy: Math.sin(a), a: a,
        dmg: base, life: (skill && skill.range ? skill.range : 420) / ((skill && skill.speed) || 900),
        speed: (skill && skill.speed) || 900,
        pierce: (skill && skill.pierce) || Math.max(opts.basic ? (G.run.flags.basicpierce || (G.run.flags.pierce1 ? 1 : 0)) : 0, opts.heavy ? 2 : 0),
        hit: {}, kind: kind || 'arrow', skill: skill || null,
        homing: skill && skill.homing, explode: skill && skill.explode,
        burn: skill && skill.burn, burnDur: skill && skill.burnDur,
        poison: (skill && skill.poison) || (opts.basic && (G.run.flags.basicpoison || (G.run.flags.poisonhit ? 0.3 : 0))),
        slow: (skill && skill.slow) || (opts.basic && G.run.flags.basicslow) || 0,
        slowDur: (skill && skill.slowDur) || 2,
        burnOnHit: (opts.basic && G.run.flags.basicburn) || 0,
        basic: !!opts.basic, heavy: !!opts.heavy, tr: null
      });
      if (opts.basic && G.player.blastShot) G.shots[G.shots.length - 1].miniBlast = true;
    }
  };

  function updateShots(dt) {
    for (var i = G.shots.length - 1; i >= 0; i--) {
      var s = G.shots[i];
      if (s.enemy) {
        var pp = G.player;
        if (s.homing) {
          var wp = Math.atan2(pp.y - s.y, pp.x - s.x), cp = Math.atan2(s.vy, s.vx);
          var ap = cp + Math.atan2(Math.sin(wp - cp), Math.cos(wp - cp)) * Math.min(1, dt * 3.4);
          s.vx = Math.cos(ap); s.vy = Math.sin(ap);
        }
        s.x += s.vx * s.speed * dt;
        s.y += s.vy * s.speed * dt;
        if (pp.hp > 0 && Math.hypot(pp.x - s.x, pp.y - s.y) < pp.r + 7) {
          G.damagePlayer(s.dmg, s.src || null);
          s.life = 0;
        }
        s.life -= dt;
        if (s.life <= 0 || (G.worldBlocked && G.worldBlocked(s.x, s.y))) G.shots.splice(i, 1);
        continue;
      }
      if (s.homing) {
        var t = G.nearestEnemy(s.x, s.y, 300);
        if (t) {
          var want = Math.atan2(t.y - s.y, t.x - s.x);
          var cur = Math.atan2(s.vy, s.vx);
          var na = cur + Math.atan2(Math.sin(want - cur), Math.cos(want - cur)) * Math.min(1, dt * 6);
          s.vx = Math.cos(na); s.vy = Math.sin(na);
        }
      }
      var steps = 3, hitAny = false;
      for (var k = 0; k < steps && !hitAny; k++) {
        s.x += s.vx * s.speed * dt / steps;
        s.y += s.vy * s.speed * dt / steps;
        for (var j = 0; j < G.enemies.length; j++) {
          var e = G.enemies[j];
          if (e.dead || s.hit[e.uid || (e.uid = ++G.uid)]) continue;
          if (Math.hypot(e.x - s.x, e.y - s.y) < e.r + 6) {
            s.hit[e.uid] = 1;
            var stt = G.stats();
            var skillShot = !!(s.skill || !s.basic);
            var pen2 = skillShot ? (stt.spellPen || 0) : (stt.basicPen || 0);
            var dmg = Math.max(1, s.dmg - e.def * (1 - pen2));
            if (skillShot) dmg *= (1 + (stt.skillDmgPct || 0));
            var crit = Math.random() < stt.crit;
            if (crit) dmg *= stt.critDmg;
            G.hitEnemy(e, dmg, { crit: crit, skill: !s.basic, basic: !!s.basic });
            if (s.basic) G.tryKnock(e, !!s.heavy, s.a);
            if (s.miniBlast) G.miniBlast(s.x, s.y, s.dmg, e);
            if (s.burn) G.status(e, 'burn', s.burnDur || 3, s.dmg * s.burn);
            if (s.poison) G.status(e, 'poison', 4, s.dmg * s.poison);
            if (s.slow) G.status(e, 'slow', s.slowDur || 3, s.slow);
            if (s.burnOnHit) G.status(e, 'burn', 3, Math.max(1, stt.atk * s.burnOnHit));
            if (s.explode) G.explode(s.x, s.y, s.explode.radius, s.dmg * s.explode.power);
            if (s.pierce > 0) { s.pierce--; }
            else hitAny = true;
            break;
          }
        }
        if (G.worldBlocked && G.worldBlocked(s.x, s.y)) { hitAny = true; }
      }
      if (s.heavy) {
        var tr = s.tr || (s.tr = []);
        tr.push(s.x, s.y);
        if (tr.length > 48) tr.splice(0, 2);
      }
      s.life -= dt;
      if (s.life <= 0 || hitAny) G.shots.splice(i, 1);
    }
  }

  /* ---------------- 效果 ---------------- */
  function updateSummons(dt) {
    for (var i = G.summons.length - 1; i >= 0; i--) {
      var s = G.summons[i];
      s.t += dt;
      if (s.flash > 0) s.flash -= dt;
      if (s.t >= s.dur) { s.dead = true; G.summons.splice(i, 1); continue; }
      if (s.kind === 'clone') {
        s.shotT -= dt;
        if (s.shotT <= 0) {
          s.shotT = s.rate;
          var t = G.nearestEnemy(s.x, s.y, 520);
          if (t) {
            s.aim = Math.atan2(t.y - s.y, t.x - s.x);
            G.shotsFrom(s.x, s.y, s.aim, G.skillBase() * s.power, 1, 0, 'arrow', null, {});
            G.sfx('bow');
          }
        }
      }
    }
  }

  function updateStrikes(dt) {
    for (var i = G.strikes.length - 1; i >= 0; i--) {
      var st = G.strikes[i];
      st.t -= dt;
      if (st.t > 0) continue;
      G.strikes.splice(i, 1);
      G.fxNova(st.x, st.y, st.r, '#ffb066');
      G.shake(6);
      if (Math.hypot(G.player.x - st.x, G.player.y - st.y) < st.r + G.player.r) G.damagePlayer(st.dmg, st.src || null);
    }
  }

  function updateEffects(dt) {
    for (var i = G.effects.length - 1; i >= 0; i--) {
      var f = G.effects[i];
      f.t += dt;
      if (f.type === 'meteor') {
        if (f.t >= f.delay) {
          G.explode(f.x, f.y, f.r, f.power);
          G.effects.splice(i, 1);
        }
      } else if (f.type === 'blast') {
        if (!f.fired && f.t >= f.delay) {
          f.fired = true; f.t2 = 0;
          G.fxNova(f.x, f.y, f.r, '#9fd2ff');
          G.fxRing(f.x, f.y, f.r * 0.52, '#dff1ff');
          G.shake(5);
          G.sfx('boom');
          var stb = G.stats();
          G.enemiesInRadius(f.x, f.y, f.r).forEach(function (e) {
            if (f.magic) G.skillDamage(e, f.coef || 1, f.basicHeavy ? { resGain: 3 } : null);
            else {
              var rr2 = G.basicDamage(e, f.power);
              G.hitEnemy(e, rr2.dmg, { crit: rr2.crit, basic: true });
            }
            if (G.run.flags.basicburn) G.status(e, 'burn', 3, stb.atk * G.run.flags.basicburn);
            if (G.run.flags.basicslow) G.status(e, 'slow', 2, G.run.flags.basicslow);
            G.tryKnock(e, true, f.aim);
          });
        }
        if (f.fired) { f.t2 += dt; if (f.t2 >= 0.26) G.effects.splice(i, 1); }
      } else if (f.type === 'fireball') {
        if (!f.fired && f.t >= f.delay) {
          f.fired = true; f.t2 = 0;
          G.fxNova(f.x, f.y, f.r, '#ff9a3c');
          G.fxRing(f.x, f.y, f.r * 0.55, '#ffd9a0');
          G.shake(7);
          G.sfx('boom');
          var stf = G.stats();
          G.enemiesInRadius(f.x, f.y, f.r).forEach(function (e) {
            G.skillDamage(e, f.power);
            G.status(e, 'burn', f.burnDur || 3, stf.ap * (f.burn || 0.25));
          });
        }
        if (f.fired) { f.t2 += dt; if (f.t2 >= 0.34) G.effects.splice(i, 1); }
      } else if (f.type === 'icefall') {
        f.spikes.forEach(function (sp) {
          if (sp.done || f.t < sp.delay) return;
          sp.done = true;
          var sx = f.x + sp.dx, sy = f.y + sp.dy;
          G.fxNova(sx, sy, sp.r, '#9fd8ff');
          G.shake(2.5);
          G.enemiesInRadius(sx, sy, sp.r).forEach(function (e) {
            G.skillDamage(e, f.power);
            if (f.slow) G.status(e, 'slow', f.slowDur || 3, f.slow);
          });
        });
        if (f.t >= f.dur) G.effects.splice(i, 1);
      } else if (f.type === 'beam') {
        f.tick = (f.tick || 0) + dt;
        var st = G.stats();
        G.enemies.forEach(function (e) {
          if (e.dead) return;
          if (pointSeg(e.x, e.y, f.x, f.y, f.x + Math.cos(f.aim) * f.len, f.y + Math.sin(f.aim) * f.len) < e.r + 10) {
            G.hitEnemy(e, (f.enemyBeam ? f.dps : f.dps * st.atk) * dt, { silent: true });
          }
        });
        if (f.t >= f.dur) G.effects.splice(i, 1);
      } else if (f.type === 'zone') {
        f.tickT = (f.tickT || 0) + dt;
        if (f.follow) { f.x = G.player.x; f.y = G.player.y; }
        if (f.tickT >= (f.tick || 0.5)) {
          f.tickT = 0;
          G.enemiesInRadius(f.x, f.y, f.r).forEach(function (e) {
            G.skillDamage(e, f.power);
            if (f.slow) G.status(e, 'slow', 2, f.slow);
          });
        }
        if (f.pull) {
          G.enemies.forEach(function (e) {
            var d = Math.hypot(e.x - f.x, e.y - f.y);
            if (d < f.r && d > 2) { e.x += (f.x - e.x) / d * 60 * dt; e.y += (f.y - e.y) / d * 60 * dt; }
          });
        }
        if (f.t >= f.dur) G.effects.splice(i, 1);
      } else if (f.type === 'rain') {
        f.tickT = (f.tickT || 0) + dt;
        if (f.tickT >= f.tick) {
          f.tickT = 0;
          for (var c = 0; c < f.count; c++) {
            if (f.x != null) {
              var inz = G.enemies.filter(function (e) { return !e.dead && Math.hypot(e.x - f.x, e.y - f.y) <= (f.r || 110); });
              var fx, fy;
              if (inz.length) {
                var zt = inz[Math.floor(rnd(0, inz.length))];
                fx = zt.x + rnd(-20, 20); fy = zt.y + rnd(-20, 20);
              } else {
                var ra = rnd(0, D.TAU), rr = Math.sqrt(rnd(0, 1)) * (f.r || 110);
                fx = f.x + Math.cos(ra) * rr; fy = f.y + Math.sin(ra) * rr;
              }
              G.effects.push({ type: 'fall', x: fx, y: fy, t: 0, delay: (f.delay || 0.34) + rnd(0, 0.1), r: 34, power: f.power });
            } else {
              var tgt = G.enemies.filter(function (e) { return !e.dead; })[Math.floor(Math.random() * Math.max(1, G.enemies.filter(function (e) { return !e.dead; }).length))];
              if (!tgt) break;
              G.effects.push({ type: 'fall', x: tgt.x + rnd(-20, 20), y: tgt.y + rnd(-20, 20), t: 0, delay: 0.35, r: 34, power: f.power });
            }
          }
        }
        if (f.t >= f.dur) G.effects.splice(i, 1);
      } else if (f.type === 'fall') {
        if (f.t >= f.delay) {
          G.skillDamage(G.nearestEnemy(f.x, f.y, f.r), f.power);
          G.fxRing(f.x, f.y, f.r, '#ffd479');
          G.effects.splice(i, 1);
        }
      } else if (f.type === 'gas') {
        G.enemies.forEach(function (e) { if (!e.dead && Math.hypot(e.x - f.x, e.y - f.y) < f.r) G.hitEnemy(e, f.dps * dt, { silent: true }); });
        if (Math.hypot(G.player.x - f.x, G.player.y - f.y) < f.r) G.damagePlayer(f.dps * dt * 0.5);
        if (f.t >= f.dur) G.effects.splice(i, 1);
      } else if (f.type === 'stop') {
        if (f.t >= f.dur) G.effects.splice(i, 1);
      }
    }
    // 陷阱
    for (var j = G.traps.length - 1; j >= 0; j--) {
      var tr = G.traps[j];
      tr.t -= dt; tr.arm -= dt;
      if (tr.arm <= 0) {
        var hit = G.enemiesInRadius(tr.x, tr.y, tr.r)[0];
        if (hit) {
          G.skillDamage(hit, tr.power);
          G.status(hit, 'stun', tr.root || 1.5);
          G.fxRing(tr.x, tr.y, tr.r, '#c8a2ff');
          G.traps.splice(j, 1);
        }
      }
      if (tr.t <= 0) G.traps.splice(j, 1);
    }
    // 环/线/文字
    for (var r = G.rings.length - 1; r >= 0; r--) {
      G.rings[r].t += dt;
      if (G.rings[r].t >= G.rings[r].dur) G.rings.splice(r, 1);
    }
    for (var t2 = G.texts.length - 1; t2 >= 0; t2--) {
      G.texts[t2].t += dt;
      G.texts[t2].y -= 26 * dt;
      if (G.texts[t2].t >= G.texts[t2].dur) G.texts.splice(t2, 1);
    }
  }

  function updateTexts(dt) {
    for (var i = G.rings.length - 1; i >= 0; i--) {
      G.rings[i].t += dt * 0.6;
    }
  }

  function pointSeg(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var l2 = dx * dx + dy * dy;
    var t = l2 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2)) : 0;
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  /* ---------------- 敌人 ---------------- */
  function updateEnemies(dt) {
    var p = G.player;
    G.enemies.forEach(function (e) {
      if (e.dead) return;
      e.t += dt;
      e.atkT = e.windup; e.atkDur = e.mon.windup || 0.6;
      if (e.flash > 0) e.flash -= dt;
      if (e.marked) { e.markT -= dt; if (e.markT <= 0) e.marked = false; }
      if (e.burnT > 0) {
        e.burnT -= dt;
        G.hitEnemy(e, e.burnDps * dt, { silent: true });
        if (Math.random() < dt * 8) G.text(e.x + rnd(-8, 8), e.y - e.r, '灼', '#ff9a5c', 11);
      }
      if (e.poisonT > 0) { e.poisonT -= dt; G.hitEnemy(e, e.poisonDps * dt, { silent: true }); }
      if (e.stun > 0) { e.stun -= dt; return; }
      if (e.defCutT > 0) e.defCutT -= dt;
      if (e.slowT > 0) e.slowT -= dt;

      if (p.stealthT > 0 && !e.boss) {
        if (e.kx || e.ky) { e.x += e.kx * dt; e.y += e.ky * dt; e.kx *= 0.86; e.ky *= 0.86; }
        return;
      }
      // 击退
      if (e.kx || e.ky) {
        e.x += e.kx * dt; e.y += e.ky * dt;
        e.kx *= 0.86; e.ky *= 0.86;
        if (Math.abs(e.kx) < 2) e.kx = 0;
        if (Math.abs(e.ky) < 2) e.ky = 0;
      }

      var tx = p.x, ty = p.y, dPl = Math.hypot(p.x - e.x, p.y - e.y) || 1;
      if (e.mon.kind !== 'ranged' && e.mon.kind !== 'support' && !e.boss) {
        var dec = G.summonDecoy();
        if (dec && Math.hypot(dec.x - e.x, dec.y - e.y) < 300) { tx = dec.x; ty = dec.y; }
      }
      var dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1;
      var spd = e.spd * (1 - (e.slowT > 0 ? (e.slowV || 0.4) : 0));
      if (Math.abs(dx) + Math.abs(dy) > 1) { e.faceX = dx / d; e.faceY = dy / d; }
      if (e.boss) return updateBoss(e, dt);
      if (e.mon.kind === 'ranged') updateRanged(e, dt, d, dx, dy);
      else if (e.mon.kind === 'support') updateSupport(e, dt, d);
      else if (e.mon.kind === 'burster') updateBurster(e, dt, d, dx, dy);
      else {
        // 近战/坦克/自爆/ erratic
        var reach = e.r + p.r + 26;
        if (e.mon.kind === 'erratic') {
          e.wob += dt * 6;
          var px = Math.cos(e.wob) * 60, py = Math.sin(e.wob * 1.3) * 60;
          if (d > reach) { e.x += (dx / d * spd + px * 0.4) * dt; e.y += (dy / d * spd + py * 0.4) * dt; }
        } else if (d > reach && e.mon.kind !== 'bomber') {
          e.x += dx / d * spd * dt;
          e.y += dy / d * spd * dt;
        }
        var wu = e.windupDur || e.mon.windup || 0.6;
        if (e.mon.kind === 'bomber') {
          // 黄史莱姆：保持中距离，定期在玩家脚下投一枚大范围炸弹（引信 1.25s）
          if (dPl < 190) { e.x -= dx / d * spd * dt; e.y -= dy / d * spd * dt; }
          else if (dPl > 300) { e.x += dx / d * spd * dt; e.y += dy / d * spd * dt; }
          if (e.cd <= 0 && dPl < 460 && G.bombs.length < 6 && !G.bombs.some(function (b) { return Math.hypot(b.x - p.x, b.y - p.y) < 60; })) {
            e.cd = 5.4 + rnd(-0.8, 0.8);
            G.startBomb(p.x, p.y, e.mon.boom || 74, e.atk * 0.9, 1.25);
            G.text(e.x, e.y - e.r - 16, '投弹！', '#ffb45c', 12);
          }
        } else if (e.windup > 0) {
          e.windup += dt;
          if (dPl > reach + 26) e.windup = 0;              // 玩家走开 → 取消起手
          else if (e.windup >= wu) {
            e.windup = 0; e.cd = e.mon.cd || 1.6;
            var dd2 = Math.hypot(p.x - e.x, p.y - e.y);
            if (e.cone) {
              var ad2 = Math.atan2(p.y - e.y, p.x - e.x);
              var df2 = Math.abs(Math.atan2(Math.sin(ad2 - (e.lockAim || 0)), Math.cos(ad2 - (e.lockAim || 0))));
              if (dd2 <= reach + 16 && df2 <= 0.95) G.damagePlayer(e.atk, e);
              else G.text(e.x, e.y - e.r - 30, '落空', '#9fd6ff', 12);
            } else if (dd2 <= (e.hitR || e.r + 34)) {
              G.damagePlayer(e.atk, e);
            } else {
              G.text(e.x, e.y - e.r - 30, '落空', '#9fd6ff', 12);
            }
          }
        } else if (dPl <= reach + 6 && e.cd <= 0) {
          e.windup = dt;                                    // 开始起手（有抬手，不即时伤害）
          e.lockAim = Math.atan2(p.y - e.y, p.x - e.x);      // 起手瞬间锁定朝向
        }
      }
      e.cd = Math.max(0, (e.cd || 0) - dt);
      e.x = clamp(e.x, 34 + e.r, G.room.w * T - 34 - e.r);
      e.y = clamp(e.y, 34 + e.r, G.room.h * T - 34 - e.r);
      separate(e);
    });
    if (G.effects.some(function (f) { return f.type === 'stop'; })) {
      G.enemies.forEach(function (e) { if (!e.boss) e.stun = Math.max(e.stun, 0.05); });
    }
  }

  function updateRanged(e, dt, d, dx, dy) {
    var p = G.player;
    if (d > 240) { e.x += dx / d * e.spd * dt; e.y += dy / d * e.spd * dt; }
    else if (d < 160) { e.x -= dx / d * e.spd * 0.6 * dt; e.y -= dy / d * e.spd * 0.6 * dt; }
    if (d < 360 && e.cd <= 0) {
      e.windup += dt;
      if (e.windup >= (e.mon.windup || 0.9)) {
        e.windup = 0; e.cd = e.mon.cd || 2;
        G.shots.push({
          x: e.x, y: e.y, vx: dx / d, vy: dy / d, a: Math.atan2(dy, dx),
          dmg: e.atk, life: 420 / 320, speed: 320, enemy: true, kind: 'enemy_arrow', hit: {}, pierce: 0
        });
      }
    }
  }
  function updateSupport(e, dt, d) {
    var p = G.player;
    if (d < 220) { e.x -= (p.x - e.x) / d * e.spd * dt; e.y -= (p.y - e.y) / d * e.spd * dt; }
    if (e.cd <= 0) {
      e.cd = 6;
      var t = G.spawnMonster('slime', false);
      t.x = e.x + rnd(-30, 30); t.y = e.y + rnd(-30, 30);
      G.fxRing(e.x, e.y, 30, '#b98cff');
    }
  }
  function updateBurster(e, dt, d, dx, dy) {
    if (d > e.r + G.player.r + 10) { e.x += dx / d * e.spd * dt; e.y += dy / d * e.spd * dt; }
    else { G.killEnemy(e); }   // 贴身即引爆：由 killEnemy 留下 1.5s 引信
  }

  function separate(e) {
    var p = G.player;
    var d = Math.hypot(e.x - p.x, e.y - p.y);
    var min = e.r + p.r + 12;
    if (d < min && d > 0.01) {
      e.x += (e.x - p.x) / d * (min - d);
      e.y += (e.y - p.y) / d * (min - d);
    }
  }

  function updateBoss(e, dt) {
    var p = G.player;
    var d = Math.hypot(p.x - e.x, p.y - e.y);
    e.t = (e.t || 0) + dt;
    if (!e.enraged && e.t > 180) {
      e.enraged = true; e.atk *= 1.5;
      G.toast('『' + e.name + '』狂暴了');
      G.shake(16);
    }
    if (e.pullT > 0) {
      e.pullT -= dt;
      var dxp = e.x - p.x, dyp = e.y - p.y, dp = Math.hypot(dxp, dyp) || 1;
      p.x += dxp / dp * 130 * dt; p.y += dyp / dp * 130 * dt;
      if (e.pullT <= 0) { e.castCd = 6; }
      return;
    }
    // 阶段
    var pct = e.hp / e.max;
    var phase = pct > 0.6 ? 1 : (pct > 0.3 ? 2 : 3);
    if (phase !== e.phase) {
      e.phase = phase; e.invuln = 1;
      e.moves = e.proto.phases[phase - 1].moves;
      G.toast('『' + e.name + '』进入第 ' + phase + ' 阶段');
      G.shake(12);
    }
    e.invuln = Math.max(0, e.invuln - dt);
    if (e.tele > 0) {
      e.tele -= dt;
      if (e.tele <= 0) G.bossStrike(e);
      return;
    }
    if (e.chargeT > 0) {
      e.chargeT -= dt;
      e.x += e.cvx * 620 * dt; e.y += e.cvy * 620 * dt;
      if (d < e.r + p.r + 8 && !e.hitCharge) { e.hitCharge = true; G.damagePlayer(e.atk + 6, e); }
      e.x = clamp(e.x, 34 + e.r, G.room.w * T - 34 - e.r);
      e.y = clamp(e.y, 34 + e.r, G.room.h * T - 34 - e.r);
      return;
    }
    var can = e.moves;
    e.cds = e.cds || {};
    for (var mk in e.cds) { if (e.cds[mk] > 0) e.cds[mk] -= dt; }
    function mv(name, cdv) { if ((e.cds[name] || 0) > 0) return false; e.cds[name] = cdv; return true; }
    if (can.indexOf('slam') >= 0 && d < 160 && mv('slam', 2.6)) {
      e.tele = 0.75; e.teleType = 'slam'; e.teleR = 130;
      return;
    }
    if (can.indexOf('charge') >= 0 && d > 160 && d < 520 && mv('charge', 5.4)) {
      e.tele = 0.5; e.teleType = 'charge';
      e.cvx = (p.x - e.x) / d; e.cvy = (p.y - e.y) / d;
      return;
    }
    if (can.indexOf('summon') >= 0 && !e.summonDone && pct < 0.5) {
      e.summonDone = true;
      for (var i = 0; i < 3; i++) { var m = G.spawnMonster(G.run.layer > 2 ? 'skeleton' : 'slime', false); m.x = e.x + rnd(-70, 70); m.y = e.y + rnd(-70, 70); }
      G.toast('『' + e.name + '』召唤了仆从');
      return;
    }
    if (can.indexOf('blink') >= 0 && mv('blink', 6.5)) {
      if (d > 170) { e.pullT = 1.1; G.toast('『' + e.name + '』牵引虚空'); }
      else { bossBlink(e); }
      return;
    }
    if (can.indexOf('bullet') >= 0 && mv('bullet', 5)) { bossBullet(e); return; }
    if (can.indexOf('rain') >= 0 && mv('rain', 5)) { bossRain(e); return; }
    if (can.indexOf('bonefan') >= 0 && mv('bonefan', 4.5)) { bossFan(e); return; }
    if (can.indexOf('homing') >= 0 && mv('homing', 3.4)) { bossHoming(e); return; }
    if (can.indexOf('quake') >= 0 && d < 430 && mv('quake', 5)) { bossQuake(e); return; }
    if (can.indexOf('laser') >= 0 && mv('laser', 5.5)) { bossLaser(e); return; }
    if (can.indexOf('collapse') >= 0 && !e.collapsed && pct < 0.35) { e.collapsed = true; bossCollapse(e); return; }
    // 追击
    if (d > 90) { e.x += (p.x - e.x) / d * 66 * dt; e.y += (p.y - e.y) / d * 66 * dt; }
  }

  G.bossStrike = function (e) {
    var p = G.player;
    if (e.teleType === 'slam') {
      var dd = Math.hypot(p.x - e.x, p.y - e.y);
      G.fxNova(e.x, e.y, e.teleR, '#ff6b5c');
      G.shake(10);
      if (dd < e.teleR + p.r) G.damagePlayer(e.atk + 8, e);
    } else if (e.teleType === 'charge') {
      e.chargeT = 0.42; e.hitCharge = false;
    }
    e.teleType = null;
  };

  function bossBlink(e) {
    var p = G.player, a = Math.random() * Math.PI * 2;
    G.fxRing(e.x, e.y, e.r + 8, '#b48bff');
    e.x = clamp(p.x + Math.cos(a) * 120, 34 + e.r, G.room.w * T - 34 - e.r);
    e.y = clamp(p.y + Math.sin(a) * 120, 34 + e.r, G.room.h * T - 34 - e.r);
    G.fxRing(e.x, e.y, e.r + 8, '#b48bff');
    G.sfx('cast');
  }
  function bossBullet(e) {
    var n = 16;
    for (var i = 0; i < n; i++) {
      var a = (Math.PI * 2 / n) * i + Math.random() * 0.12;
      G.shots.push({ x: e.x, y: e.y, vx: Math.cos(a), vy: Math.sin(a), a: a, dmg: e.atk * 0.55, life: 1.8, speed: 260, enemy: true, kind: 'orb', src: e, hit: {} });
    }
    G.sfx('cast');
  }
  function bossRain(e) {
    var p = G.player;
    for (var i = 0; i < 5; i++) {
      G.strikes.push({ x: p.x + rnd(-90, 90), y: p.y + rnd(-90, 90), t: 0.9 + i * 0.12, r: 62, dmg: e.atk * 0.8, src: e });
    }
    G.sfx('cast');
  }
  function bossCollapse(e) {
    var a = G.room.arena;
    a.r = Math.max(200, a.r * 0.86);
    G.shake(20);
    G.fxNova(a.x, a.y, a.r, '#ff9a5c');
    G.toast('场地在塌陷');
    G.sfx('boom');
  }
  function bossFan(e) {
    var p = G.player, base = Math.atan2(p.y - e.y, p.x - e.x);
    for (var i = -2; i <= 2; i++) {
      var a = base + i * 0.18;
      G.shots.push({ x: e.x, y: e.y, vx: Math.cos(a), vy: Math.sin(a), a: a, dmg: e.atk * 0.8, life: 1.4, speed: 300, enemy: true, kind: 'bone', hit: {} });
    }
    G.sfx('cast');
  }
  function bossHoming(e) {
    for (var i = 0; i < 3; i++) {
      var a = Math.random() * Math.PI * 2;
      G.shots.push({ x: e.x, y: e.y, vx: Math.cos(a), vy: Math.sin(a), a: a, dmg: e.atk * 0.7, life: 2.2, speed: 220, enemy: true, kind: 'orb', homing: true, hit: {} });
    }
    G.sfx('cast');
  }
  function bossQuake(e) {
    var p = G.player;
    G.fxNova(e.x, e.y, 200, '#e0a060');
    G.shake(10);
    if (Math.hypot(p.x - e.x, p.y - e.y) < 200) { G.damagePlayer(e.atk + 4, e); G.statusPlayer && G.statusPlayer('slow', 1.5); }
  }
  function bossLaser(e) {
    var p = G.player;
    G.effects.push({ type: 'beam', x: e.x, y: e.y, aim: Math.atan2(p.y - e.y, p.x - e.x), len: 640, dur: 1.2, dps: e.atk * 1.8, t: 0, enemyBeam: true });
  }

  /* ---------------- 刷怪 ---------------- */
  function updateSpawns(dt) {
    if (!G.curWave) return;
    if (G.curWave.spawned < G.curWave.total) {
      G.spawnTimer -= dt;
      if (G.spawnTimer <= 0) {
        G.spawnTimer = 0.72;
        G.curWave.spawned++;
        var pool = G.monsterPool();
        var type = pool[Math.floor(G.run.rng() * pool.length)];
        G.spawnMonster(type, G.curWave.elite && G.curWave.spawned === 1);
        D.UI.renderHud();
      }
    }
  }

  G.monsterPool = function () {
    var L = G.run.layer;
    var pool = ['slime', 'slime2'];
    if (L >= 1) pool.push('skeleton');
    if (L >= 2) pool.push('bat', 'archer');
    if (L >= 3) pool.push('corpse', 'shield');
    if (L >= 4) pool.push('gargoyle', 'burster');
    if (L >= 5) pool.push('warlock');
    return pool;
  };

  /* ---------------- 清场判定 ---------------- */
  function checkClear(dt) {
    if (G.state !== 'play') return;
    var alive = G.enemies.filter(function (e) { return !e.dead; }).length;
    var waveDone = !G.curWave || G.curWave.spawned >= G.curWave.total;
    var hasMoreWaves = G.waveQueue && G.waveIdx < G.waveQueue.length - 1;
    if (alive === 0 && waveDone) {
      G.pendingT += dt;
      if (G.pendingT > 0.8) {
        G.pendingT = 0;
        if (hasMoreWaves) { G.nextWave(); }
        else G.stageCleared();
      }
    } else G.pendingT = 0;
  }

  G.stageCleared = function () {
    var run = G.run;
    if (G.stageType === 'boss') {
      run.skillPoints += 1;
      run.gold += 220;
      var bTier = Math.min(3, run.layer);
      var bPool = D.itemsOf(run.cls).filter(function (it) { return it.tier <= bTier; });
      if (bPool.length) { var bPick = bPool[Math.floor(run.rng() * bPool.length)]; D.equip(run, bPick.id); G.toast('守层者掉落：' + bPick.name); }
      run.hp = Math.min(run.stats.hpMax, G.player.hp + run.stats.hpMax * 0.3);
      D.saveRun(run);
      if (run.layer >= 7) {
        var meta = D.loadMeta();
        meta.clears = (meta.clears || 0) + 1; meta.bestLevel = Math.max(meta.bestLevel || 0, 7);
        meta.totalKills += run.kills; meta.bestKills = Math.max(meta.bestKills || 0, run.kills);
        meta.bestByClass[run.cls] = 7; D.saveMeta(meta); D.deleteSave(run.id);
        G.state = 'clear'; D.UI.showClear(); return;
      }
      run.layer += 1; run.stage = 0;
      D.genLayer(run);
      G.state = 'map';
      D.UI.showMap('层已通过 · 进入第 ' + run.layer + ' 层');
      return;
    }
    run.hp = G.player.hp;
    G.state = 'loot';
    G.loot = D.rollLoot(run);
    G.lootAdvance = true;
    D.UI.showLoot();
  };

  G.takeLoot = function (kind, id, replaceIdx) {
    var run = G.run;
    if (kind === 'book' && id) {
      var res = D.takeBook(run, id, replaceIdx);
      if (res && res.needReplace) { G.pendingBook = id; D.UI.showLoot(); return; }
    }
    if (kind === 'upgrade' && id) D.upgradeBook(run, id);
    if (kind === 'gold') run.gold += 120;
    G.player.hp = run.hp;
    run.hp = G.player.hp;
    if (G.lootAdvance !== false) run.stage += 1;
    G.lootAdvance = null;
    G.state = 'map';
    D.UI.showMap();
    D.saveRun(run);
  };

  /* ---------------- 门/地图 ---------------- */
  G.chooseDoor = function (doorIdx) {
    var run = G.run;
    var st = D.currentStage(run);
    if (!st || !st.doors[doorIdx]) return;
    var door = st.doors[doorIdx];
    st.doorType = door.type;
    if (door.type === 'shop') {
      G.state = 'shop';
      G.shop = D.rollShop(run);
      D.UI.showShop();
      return;
    }
    if (door.type === 'event') {
      G.state = 'event';
      G.event = D.EVENTS[Math.floor(G.run.rng() * D.EVENTS.length)];
      D.UI.showEvent();
      return;
    }
    G.enterStage(run.stage);
  };

  G.leaveShop = function () {
    G.run.stage += 1;
    if (G.run.stage >= D.stagesInLayer(G.run.layer)) { G.run.stage = D.stagesInLayer(G.run.layer) - 1; }
    G.state = 'map';
    D.UI.showMap();
    D.saveRun(G.run);
  };

  G.resolveEvent = function (optIdx) {
    var ev = G.event;
    var opt = ev.options[optIdx];
    var r = D.applyEvent(G.run, opt.effect);
    G.eventResult = r || { msg: '' };
    if (r && r.book) { G.state = 'loot'; G.loot = D.rollLoot(G.run); G.lootAdvance = true; D.UI.showLoot(); return; }
    G.state = 'eventresult';
    D.UI.showEventResult();
  };

  G.eventDone = function () {
    G.run.stage += 1;
    G.state = 'map';
    D.UI.showMap();
    D.saveRun(G.run);
  };

  /* ---------------- 升级 ---------------- */
  G.gainExp = function (n) {
    var run = G.run;
    run.exp += n;
    while (run.exp >= run.expNeed) {
      run.exp -= run.expNeed;
      run.level++;
      if (run.level % 2 === 0) run.skillPoints += 1;
      run.expNeed = D.expNeed(run.level);
      D.recalc(run);
      G.player.hpMax = run.stats.hpMax;
      G.player.hp = Math.min(run.stats.hpMax, G.player.hp + 20);
      G.state = 'levelup';
      G.levelChoices = G.rollTalents();
      D.UI.showLevelUp();
      G.sfx('level');
      D.saveRun(run);
      return;
    }
  };

  G.rollTalents = function () {
    var run = G.run;
    var lv = function (t) { return run.talents[t.id] || 0; };
    var pool = D.talentsOf(run.cls).filter(function (t) { return lv(t) < t.max; });
    var fresh = pool.filter(function (t) { return lv(t) === 0; });
    var grown = pool.filter(function (t) { return lv(t) > 0; });
    var picks = [];
    function takeFrom(list) {
      if (!list.length) return null;
      var i = Math.floor(run.rng() * list.length);
      return list.splice(i, 1)[0];
    }
    // 已加过点：1–2 张「已有天赋」，其余给新天赋；完全没加过点则三张全新
    var wantGrown = grown.length ? (1 + Math.floor(run.rng() * 2)) : 0;
    for (var i = 0; i < wantGrown && picks.length < 2; i++) {
      var g = takeFrom(grown) || takeFrom(fresh);
      if (g) picks.push(g);
    }
    while (picks.length < 3) {
      var f = takeFrom(fresh) || takeFrom(grown);
      if (!f) break;
      picks.push(f);
    }
    return picks;
  };

  G.takeTalent = function (id) {
    // 出场动画期间不响应（游戏时钟或真实时间任一满足即解锁：升级页里 update 不走，G.time 不前进）
    if (G.time < (G.luUntil || 0) && Date.now() < (G.luUntilReal || 0)) return;
    var run = G.run;
    run.talents[id] = Math.min(3, (run.talents[id] || 0) + 1);
    D.recalc(run);
    G.state = 'play';
    D.UI.show('play');
    D.UI.renderHud();
    // 经验溢出：还有没领的升级就继续弹
    if (run.exp >= run.expNeed) G.gainExp(0);
  };

  /* ---------------- 死亡/结算 ---------------- */
  G.die = function () {
    var run = G.run;
    G.state = 'dead';
    var meta = D.loadMeta();
    meta.runs++; meta.totalKills += run.kills;
    if (run.layer > meta.bestLevel) meta.bestLevel = run.layer;
    if (run.kills > meta.bestKills) meta.bestKills = run.kills;
    meta.bestByClass[run.cls] = Math.max(meta.bestByClass[run.cls] || 0, run.layer);
    D.saveMeta(meta);
    D.deleteSave(run.id);
    D.UI.showDead();
  };

  G.abandon = function () {
    D.deleteSave(G.run.id);
    G.state = 'title';
    D.UI.showTitle();
  };

  G.exitToTitle = function () {
    G.state = 'title';
    D.UI.showTitle();
  };

  /* ---------------- 输入 ---------------- */
  G.worldBlocked = function (x, y) {
    var r = G.room;
    if (!r) return false;
    return x < 34 || y < 34 || x > r.w * T - 34 || y > r.h * T - 34;
  };

  G.clampCam = function (x, y) {
    var room = G.room;
    if (!room) return { x: x, y: y };
    var vw = (D.W || 1280) / G.zoom, vh = (D.H || 800) / G.zoom;
    var rw = room.w * T, rh = room.h * T;
    return {
      x: vw >= rw ? rw / 2 : Math.min(Math.max(x, vw / 2), rw - vw / 2),
      y: vh >= rh ? rh / 2 : Math.min(Math.max(y, vh / 2), rh - vh / 2)
    };
  };

  G.setMouse = function (x, y) { G.mouse.x = x; G.mouse.y = y; };
  G.setMouseDown = function (v) {
    v = !!v;
    var p = G.player;
    if (v && !G.mouse.down) {
      if (p) { p.charging = true; p.charge = 0; }
    } else if (!v && G.mouse.down && p) {
      p.charging = false;
      if (G.state === 'play') {
        if (p.atkCd <= 0 && p.atkT <= 0) G.basicAttack();
        else p.queuedAtk = true;
      }
    }
    G.mouse.down = v;
  };
  G.castSlot = function (slot) {
    if (G.state !== 'play') return;
    var id = G.run.loadout[slot];
    if (!id) return;
    if (D.canCast(G, id)) { D.castSkill(G, id); return; }
    var sk = D.SKILL_MAP[id];
    if (!G.run.unlocked[id]) G.toast('『' + sk.name + '』尚未激活 · 按 K 分配技能点');
    else if ((G.cds[id] || 0) > 0) G.toast(sk.name + ' 冷却中 ' + Math.ceil(G.cds[id]) + 's');
    else if (sk.hpCost) G.toast('生命不足，无法施放');
    else if (sk.cost > G.player.res) G.toast('资源不足（' + Math.ceil(G.player.res) + ' / ' + sk.cost + '）');
    else G.toast('现在无法施放');
  };
  G.tryDash = function () {
    var p = G.player;
    if (G.state !== 'play' || p.dashCd > 0) return;
    var mx = (G.keys.d ? 1 : 0) - (G.keys.a ? 1 : 0);
    var my = (G.keys.s ? 1 : 0) - (G.keys.w ? 1 : 0);
    p.dashDir = (mx || my) ? Math.atan2(my, mx) : p.aim;
    p.dashCd = 1.05 * (G.run.flags.dashcd ? 0.7 : 1); p.dashT = 0.15; p.invuln = Math.max(p.invuln, 0.18);
    if (p.channel) { p.channel = null; G.toast && G.toast('吟唱被打断'); }
  };
  G.statusPlayer = function (kind, dur) { if (kind === 'invuln') G.player.invuln = Math.max(G.player.invuln, dur); };

  G.skillBase = function () {
    var st = G.stats();
    return G.run.cls === 'mage' ? st.ap : st.atk;
  };

  /* 技能位移：沿用 update 里 p.dashT 的 900px/s 位移与沿途伤害 */
  G.startDash = function (dir, dist, opts) {
    opts = opts || {};
    var p = G.player;
    p.dashDir = dir;
    p.dashT = Math.max(0.08, (dist || 220) / 900);
    p.dashHit = {};
    p.dashPower = opts.power || 0;
    p.dashKnock = opts.knock || 0;
    p.invuln = Math.max(p.invuln, opts.invuln || 0.16);
    G.fxRing(p.x, p.y, 22, '#ffd479');
    G.sfx('dash');
  };

  G.spawnSummon = function (kind, dur, s) {
    s = s || {};
    var p = G.player;
    var sx = p.x - Math.cos(p.aim) * 38, sy = p.y - Math.sin(p.aim) * 38;
    var spot = G.freeSpot(sx, sy);
    var sum = {
      kind: kind || 'clone', x: spot.x, y: spot.y, t: 0, dur: dur || 6,
      aim: p.aim, rate: (s.shot && s.shot.rate) || 0.5, power: (s.shot && s.shot.power) || 0.6,
      shotT: 0.3, dead: false, scale: 0.94, flash: 0
    };
    G.summons.push(sum);
    G.fxRing(sum.x, sum.y, 28, kind === 'clone' ? '#8fe07f' : '#b98cff');
    G.sfx('cast');
    G.toast(kind === 'clone' ? '影分身出动' : '镜像展开');
    return sum;
  };

  G.summonDecoy = function () {
    for (var i = 0; i < G.summons.length; i++) {
      if (G.summons[i].kind === 'decoy' && !G.summons[i].dead) return G.summons[i];
    }
    return null;
  };

  /* ---------------- 调试 ---------------- */
  G.debug = {
    start: function (cls, seed) { G.run = D.newRun(cls || 'warrior', seed || 12345); G.player = makePlayer(G.run); G.enterStage(0); G.state = 'play'; D.UI.show('play'); },
    tick: function (n) { for (var i = 0; i < (n || 1); i++) G.update(1 / 60); return { state: G.state, hp: G.player.hp, enemies: G.enemies.filter(function (e) { return !e.dead; }).length, gold: G.run.gold }; },
    state: function () { return G.state; },
    run: function () { return G.run; },
    player: function () { return G.player; },
    enemies: function () { return G.enemies; },
    door: function (i) { G.chooseDoor(i || 0); },
    killAll: function () { G.enemies.forEach(function (e) { if (!e.dead) G.killEnemy(e); }); },
    give: function (n) { G.run.gold += n || 1000; },
    talent: function (id) { G.run.talents[id] = 3; D.recalc(G.run); },
    skill: function (id) { G.run.unlocked[id] = true; G.run.skillLv[id] = 5; D.recalc(G.run); },
    aim: function (a) { G.player.aim = a; G.player.faceLeft = Math.cos(a) < 0; return a; },
    summons: function () { return G.summons; },
    heal: function () { G.player.hp = G.stats().hpMax; },
    bossMove: function (name) {
      var e = G.boss; if (!e) return false;
      var m = { blink: bossBlink, bullet: bossBullet, rain: bossRain, collapse: bossCollapse, fan: bossFan, quake: bossQuake, laser: bossLaser, homing: bossHoming };
      if (!m[name]) return false; m[name](e); return true;
    },
    shotAt: function (dmg) {
      var p = G.player;
      G.shots.push({ x: p.x + 60, y: p.y, vx: -1, vy: 0, a: Math.PI, dmg: dmg, life: 2, speed: 400, enemy: true, kind: 'orb', hit: {} });
      return G.shots.length;
    },
    jump: function (layer, stage) { G.run.layer = layer; D.genLayer(G.run); G.run.stage = stage || 0; G.player.hp = G.stats().hpMax; G.enterStage(G.run.stage); G.state = 'play'; D.UI.show('play'); }
  };

  window.addEventListener('resize', function () { D.resize && D.resize(); });
})();
