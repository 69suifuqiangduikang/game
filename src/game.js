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
  var CHARGE = { heavy: 0.45, max: 1.35, radMin: 42, radMax: 84, coefMin: 1.05, coefMax: 1.50 };
  G.CHARGE = CHARGE;

  /* v0.4 深渊成长
     以 v0.3 为基准，只放大"每层斜率增量"：
       HP  300 × 1.32^(L-1) → 增量 0.32 ×2.8（Boss ×3）
       ATK  26 × 1.22^(L-1) → 增量 0.22 ×1.2（Boss ×1.5）
       DEF   8 × (L-1)      → 斜率 ×2.5（Boss ×3）
     想整体回调时只改这一张表即可。 */
  var GROW = { hp: 2.5, bossHp: 2.0, atk: 1.2, bossAtk: 1.5, def: 1.4, bossDef: 1.6 };
  var MON_BASE = { hp: 1.32, atk: 1.22, def: 8 };
  G.GROW = GROW;
  G.MON_BASE = MON_BASE;
  G.enemyHpRate = function (L, isBoss) {
    var k = isBoss ? GROW.bossHp : GROW.hp;
    return Math.pow(1 + (MON_BASE.hp - 1) * k, L - 1);
  };
  G.enemyAtkRate = function (L, isBoss) {
    var k = isBoss ? GROW.bossAtk : GROW.atk;
    return Math.pow(1 + (MON_BASE.atk - 1) * k, L - 1);
  };
  G.enemyDefSlope = function (isBoss) {
    return MON_BASE.def * (isBoss ? GROW.bossDef : GROW.def);
  };
  /* 骷髅弓手箭速：L1 1.0× → L7 1.8× 线性插值，之后封顶 */
  G.arrowMul = function () {
    var L = (G.run && G.run.layer) || 1;
    return 1 + 0.8 * Math.min(1, Math.max(0, (L - 1) / 6));
  };
  G.arrowSpeed = function () { return 320 * G.arrowMul(); };
  /* v0.3：蓄力改为职业属性（chargeMax/chargeSlow/recovery），满蓄伤害 ×2.0 */
  G.chargeCfg = function () {
    var c = D.CLASSES[(G.run && G.run.cls) || 'warrior'] || D.CLASSES.warrior;
    var st = (G.run && G.run.stats) || {};
    var max = (c.chargeMax || 0.55) * (1 - Math.min(0.6, st.chargeMaxPct || 0));
    var cs = st.chargeSpdPct;
    return { max: Math.max(0.15, max), slow: (cs > 0 ? cs : (c.chargeSlow || 0.45)), recovery: c.recovery || 0.1 };
  };
  G.chargeT = function () {
    var p = G.player;
    if (!p || !p.charging) return 0;
    var cfg = G.chargeCfg();
    return Math.max(0, Math.min(1, p.charge / cfg.max));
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
    fuse: function () { tone(820, 1320, 0.14, 'square', 0.035); },
    pop: function () { noiseBurst(0.1, 0.045, 1000, 0.9); tone(190, 80, 0.12, 'triangle', 0.035); },
    boss: function () { tone(70, 45, 0.6, 'sawtooth', 0.09); },
    ice: function () { tone(1400, 620, 0.2, 'sine', 0.045); noiseBurst(0.12, 0.03, 5200, 2.4); },
    fire: function () { noiseBurst(0.26, 0.05, 900, 0.8); tone(180, 60, 0.26, 'sawtooth', 0.05); },
    time: function () { tone(700, 240, 0.5, 'sine', 0.05); tone(350, 120, 0.6, 'triangle', 0.04); },
    dash: function () { noiseBurst(0.14, 0.035, 1800, 1.6); },
    aim: function () { tone(880, 1040, 0.05, 'sine', 0.03); },
    thunder: function () { noiseBurst(0.16, 0.05, 3000, 1.2); tone(1400, 220, 0.18, 'sawtooth', 0.045); },
    holy: function () { tone(660, 990, 0.24, 'sine', 0.05); tone(990, 1320, 0.2, 'sine', 0.035); },
    shadow: function () { tone(240, 110, 0.22, 'triangle', 0.05); },
    quake: function () { tone(120, 42, 0.34, 'sawtooth', 0.075); noiseBurst(0.2, 0.06, 700, 0.7); }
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
  /* --- 通用表现原语（P4） --- */
  G.fxSlash = function (x, y, aim, range, arcDeg, color, core) {
    G.rings.push({ slash: true, x: x, y: y, aim: aim, r: range, a: arcDeg * Math.PI / 180, t: 0, dur: 0.18, color: color || '#ffe6a8', core: core || '#ffffff' });
  };
  G.fxBurst = function (x, y, n, color, spd) {
    G.effects.push({ type: 'burst', x: x, y: y, n: n || 8, color: color || '#ffd479', spd: spd || 120, t: 0, dur: 0.35 });
  };
  G.fxSigil = function (x, y, r, color, dur) {
    G.effects.push({ type: 'sigil', x: x, y: y, r: r || 60, color: color || '#9fd2ff', t: 0, dur: dur || 1 });
  };
  G.fxAura = function (o) {
    G.effects.push({ type: 'aura', x: 0, y: 0, r: (o && o.r) || 30, color: (o && o.color) || '#ffd479', t: 0, dur: (o && o.dur) || 6 });
  };
  G.fxTrail = function (x, y, ang, color) {
    G.effects.push({ type: 'trail', x: x, y: y, ang: ang || 0, color: color || '#cfe4ff', t: 0, dur: 0.3 });
  };
  G.after = function (t, fn) { G.effects.push({ type: 'delay', t: 0, delay: t, fn: fn }); };
  G.flash = function (a, color) { G.flashA = a || 0.35; G.flashC = color || '#ffffff'; G.flashT = 0.12; };
  G.hitStop = function (t) { G.hitStopT = Math.max(G.hitStopT || 0, t || 0.05); };

  /* ---------------- 玩家 ---------------- */
  function makePlayer(run) {
    var st = run.stats;
    return {
      x: 0, y: 0, r: 16, hp: run.hp, res: 0, hpMax: st.hpMax,
      st: 100 + (st.staminaMax || 0), stMax: 100 + (st.staminaMax || 0), stAcc: 0,
      aim: -Math.PI / 2, faceLeft: false, moving: false, walkPhase: 0,
      atkT: 0, atkDur: 0.3, atkCd: 0, charge: 0, charging: false,
      invuln: 0, dashT: 0, dashCd: 0, dashDir: 0, dashPower: 0,
      shield: 0, shieldT: 0, shields: [], buffs: [], hitFlash: 0, regenT: 0,
      blockCd: 0, nextHit: 0, nextHitT: 0, comboCount: 0, lowHpShieldCd: 0,
      drT: 0, drV: 0, shieldBreakInvuln: 0, resOnHit: 0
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
    if (out.atkPct) out.atk = out.atk * (1 + out.atkPct);
    if (out.apPct) out.ap = (out.ap || 0) * (1 + out.apPct);
    if (out.defPct) out.def = (out.def || 0) * (1 + out.defPct);
    if (out.critAdd) out.crit = (out.crit || 0) + out.critAdd;
    if (out.critDmgAdd) out.critDmg = (out.critDmg || 1.5) + out.critDmgAdd;
    if (G.run.flags.desperate && G.player.hp / G.player.hpMax < 0.3) out.dmgPct += (G.run.flags.desperate || 0.3);
    if (G.run.flags.boil && G.player.stacks > 0) out.dmgPct += Math.min(G.player.stacks, G.run.flags.boil) * 0.03;
    if (G.run.flags.lowdef && G.player.hp / G.player.hpMax < 0.35) out.def *= 1.3;
    return out;
  };

  /* ---------------- 战斗 ---------------- */
  function effAtk(st) { return st.atk; }

  G.basicDamage = function (e, mult) {
    var st = G.stats();
    mult = mult || 1;
    var pen = Math.min(0.9, st.basicPen || 0);
    var raw = st.atk * (1 + (st.basicBonus || 0));
    var dmg = raw * G.defMul(e, pen);
    dmg *= (1 + (st.dmgPct || 0)) * mult;
    if (G.run.flags.lowhp20 && e && e.hp / e.max < 0.35) dmg *= 1.2;
    var crit = Math.random() < st.crit;
    if (crit) {
      dmg *= st.critDmg;
      if (st.critHeal) G.heal(G.player.hpMax * st.critHeal);
      if (G.run.flags.critspd) { G.player.critSpdT = 3; G.player.critSpdStacks = Math.min(3, (G.player.critSpdStacks || 0) + 1); }
    }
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
    else dmg = atk * power * (1 + (st.skillDmgPct || 0)) * (1 + (st.dmgPct || 0)) * G.defMul(e, st.spellPen);
    if (G.run.flags.overflow && G.player.res >= st.resMax * 0.95) dmg *= (1 + G.run.flags.overflow);
    if (e.frostStacks) dmg *= (1 + 0.05 * e.frostStacks);
    var critChance = st.crit + ((G.run.flags.icefire && e.burnT > 0) ? 0.10 : 0);
    var crit = Math.random() < critChance;
    if (crit) {
      dmg *= st.critDmg;
      if (G.run.flags.critspd) { G.player.critSpdT = 3; G.player.critSpdStacks = Math.min(3, (G.player.critSpdStacks || 0) + 1); }
    }
    var ls = isMagic ? st.spellLifesteal : st.lifesteal;
    if (ls) G.heal(dmg * ls);
    G.hitEnemy(e, dmg, { crit: crit, skill: true, resGain: opts.resGain, resTick: opts.resTick });
    return dmg;
  };

  G.hitEnemy = function (e, dmg, opts) {
    opts = opts || {};
    if ((opts.basic || opts.skill) && e) {
    var _fs = G.stats();
    if (_fs.focusCap) {
      var _p = G.player;
      if (_p.focusUid !== e.uid) { _p.focusUid = e.uid; _p.focus = 1; }
      else _p.focus = Math.min(_fs.focusCap, (_p.focus || 0) + 1);
    }
  }
    if (!e || e.dead) return;
    if (!isFinite(dmg) || dmg <= 0) return;
    if (e.invuln > 0) return;
    var dotHit = !!opts.silent;   // 灼烧/中毒/毒气/射线等持续伤害
    var noNum = false;            // 格挡的 DoT 只飘「格挡」，不出数字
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
      var st0 = G.stats();
      if (st0.focusDmg && G.player.focus > 1) dmg *= 1 + Math.min(st0.focusCap, G.player.focus - 1) * st0.focusDmg;
      if (st0.highhp && e.max && e.hp / e.max >= 0.6) dmg *= 1 + st0.highhp;
      if (st0.weakamp && ((e.slowT || 0) > 0 || (e.stun || 0) > 0 || (e.frozenT || 0) > 0 || (e.freezeT || 0) > 0)) dmg *= 1 + st0.weakamp;
      if (fl0.resonance && e.burnT > 0 && ((e.slowT || 0) > 0 || (e.frozenT || 0) > 0 || (e.freezeT || 0) > 0)) dmg *= 1 + fl0.resonance;
      if (st0.arcanesurge && G.player.surge) dmg *= 1 + st0.arcanesurge * G.player.surge;
      if (opts.skill && fl0.twist) G.status(e, 'slow', 1.5, fl0.twist);
    }
    // 石像鬼正面减伤 / 盾卫正面格挡：从正面打折扣，绕后可破
    if (e.mon && (e.mon.frontDR || e.mon.frontBlock) && e.faceX != null) {
      var af = Math.atan2(G.player.y - e.y, G.player.x - e.x);
      var ff = Math.atan2(e.faceY || 0, e.faceX || 0);
      if (Math.abs(Math.atan2(Math.sin(af - ff), Math.cos(af - ff))) < 1.05) {
        if (e.mon.frontBlock) {
          dmg *= (1 - e.mon.frontBlock);
          if (!dotHit || !e.blkAt || G.time - e.blkAt >= 0.5) {
            G.text(e.x, e.y - e.r - 30, '格挡', '#9fd6ff', 12);
            if (dotHit) e.blkAt = G.time;
          }
          if (dotHit) noNum = true;
        } else if (e.mon.frontDR) { dmg *= (1 - e.mon.frontDR); G.text(e.x, e.y - e.r - 30, '硬甲', '#9fd6ff', 12); }
        if (dmg <= 0.5) { e.flash = 0.06; return; }
      }
    }
    if (e.guardT > 0) {
      dmg *= 0.12;
      if (!dotHit || !e.blkAt || G.time - e.blkAt >= 0.5) {
        G.text(e.x, e.y - e.r - 24, '格挡', '#9fd6ff', 12);
        if (dotHit) e.blkAt = G.time;
      }
      if (dotHit) noNum = true;
      if (opts.skill) { e.guardT = 0; e.stun = 0.6; G.text(e.x, e.y - e.r - 42, '破盾！', '#ffd479', 14); G.fxRing(e.x, e.y, e.r + 16, '#ffd479'); }
      if (dmg <= 0.5) { e.flash = 0.06; return; }
    }
    if (e.boss && e.castT > 0) { e.castD += dmg; if (e.castD >= e.castNeed) G.bossInterrupt(e); }
    if (e.elite && e.chanT > 0) { e.chanD += dmg; if (e.chanD >= e.chanNeed) { e.chanT = 0; e.stun = 2; G.text(e.x, e.y - e.r - 42, '打断！', '#ffd479', 14); G.fxRing(e.x, e.y, e.r + 18, '#7fd0ff'); } }
    if (e.shield > 0) {
      var ab = Math.min(e.shield, dmg); e.shield -= ab; dmg -= ab;
      if (!dotHit || !e.shieldAt || G.time - e.shieldAt >= 0.5) {
        G.text(e.x, e.y - e.r - 24, '盾 -' + Math.round(ab), '#7fd0ff', 12);
        if (dotHit) e.shieldAt = G.time;
      }
      if (dmg <= 0) { e.flash = dotHit ? 0.06 : 0.08; return; }
    }
    if (e.affix && e.affix.indexOf('thorn') >= 0) {
      var pd = Math.hypot(G.player.x - e.x, G.player.y - e.y);
      if (pd < e.r + G.player.r + 34) G.damagePlayer(dmg * 0.2, null, '毒气');
    }
    var hpBefore = e.hp + (e.shield || 0);
    e.hp -= dmg;
    if (!isFinite(e.hp)) e.hp = 0;
    if (hpBefore > e.hp + (e.shield || 0)) {
      if (opts.resGain != null) G.gainRes(opts.resGain);
      else if (opts.basic) G.gainRes(G.run.flags.basicRes || 1);
      else if (opts.skill) G.gainRes(opts.resTick ? 0.25 : 1);
    }
    if (opts.basic) {
      var lsB = (G.stats().lifesteal || 0) + (G.stats().basicLifesteal || 0);
      if (lsB > 0) G.heal(dmg * lsB);
    }
    e.flash = dotHit ? 0.07 : 0.12;
    e.aggro = true;
    if (!noNum) {
      if (opts.dotTick) {
        var _dcol = opts.dotKind === 2 ? '#8fe07f' : opts.dotKind === 4 ? '#ff8a72' : opts.dotKind === 1 ? '#ffa25c' : '#ffb27a';
        G.text(e.x + rnd(-4, 4), e.y - e.r - 14, Math.round(dmg), _dcol, 13);
        // DoT 数字寿命压到略短于结算间隔，避免前后两次数字叠在一起
        var _dtt = G.texts[G.texts.length - 1];
        if (_dtt) _dtt.dur = 0.55;
      } else if (dotHit) {
        e.dotAcc = (e.dotAcc || 0) + dmg;
        if (!e.dotAt || G.time - e.dotAt >= 0.5) {
          G.text(e.x + rnd(-6, 6), e.y - e.r - 14, Math.round(e.dotAcc), '#ffb27a', 13);
          e.dotAcc = 0; e.dotAt = G.time;
        }
      } else {
        G.text(e.x + rnd(-6, 6), e.y - e.r - 14, Math.round(dmg), opts.crit ? '#ffd479' : '#e8eef7', opts.crit ? 20 : 15);
      }
    }
    if (!opts.silent) { if (opts.crit) { G.sfx('crit'); G.shake(3); } else G.sfx('hit'); }
    if (e.hp <= 0) G.killEnemy(e);
  };

  G.killEnemy = function (e) {
    if (G.run && G.run.flags) {
      var _kr = G.player;
      if (G.run.flags.killrush) _kr.killrushT = 2;
      if (G.run.flags.hunterinstinct) { G.heal(_kr.hpMax * 0.02); G.gainRes(8); }
    }
    if (e.dead) return;
    e.dead = true;
    if (D.monDeath) D.monDeath(G, e);
    G.run.kills++;
    var st = G.stats();
    if (G.run.flags.killheal) G.heal(G.player.hpMax * (G.run.flags.killheal || 0));
    if (G.run.flags.stealthkill) { G.player.stealthT = 1.6; G.text(G.player.x, G.player.y - 40, '隐没', '#c8b6ff', 12); }
    if (G.run.flags.killstack) { var _p = G.player; _p.stacks = Math.min(10, (_p.stacks || 0) + 1); _p.stackT = 8; }
    if (st.killHeal) G.heal(G.player.hpMax * st.killHeal);
    if (st.killspeed) { G.addBuff({ atkSpdPct: st.killspeed }, 2); G.player.buffs[G.player.buffs.length - 1].name = '杀戮加速'; }
    // 击杀延长 buff（猎杀时刻 / 战吼）
    if (G.player) {
      G.player.buffs.forEach(function (b) {
        if (b.killExtend && b.t > 0) {
          var cap = b.dur + (b.killExtendMax || 0);
          if (b.t < cap) { b.t = Math.min(cap, b.t + b.killExtend); G.text(G.player.x, G.player.y - 58, '+' + b.killExtend.toFixed(1) + 's ' + (b.name || ''), '#ffb27a', 12); }
        }
      });
    }
    // 燃烧死亡扩散（技能燃烧）
    if (e.burnT > 0 && e.burnSpread) {
      var _sp = e.burnSpread, _spl = (e.burnDps || 0) * (e.burnSpreadMul || 0.5);
      G.enemiesInRadius(e.x, e.y, _sp).forEach(function (o) { if (o !== e && !o.dead) G.status(o, 'burn', 3, _spl); });
      G.fxRing(e.x, e.y, _sp, '#ff9a3c');
      G.text(e.x, e.y - 30, '扩散', '#ff9a5c', 12);
    }
    // 标记转移
    if (e.marked && e.markTransfer) {
      var _mt = G.nearestEnemy(e.x, e.y, 300);
      if (_mt && _mt !== e && !_mt.dead) {
        G.status(_mt, 'mark', Math.max(0.5, (e.markT || 0) * e.markTransfer), e.markAmp || 0.3);
        G.text(_mt.x, _mt.y - _mt.r - 20, '标记转移', '#ff8f5c', 12);
        G.fxLine(e.x, e.y, _mt.x, _mt.y, 'rgba(255,120,90,0.5)');
      }
    }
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
    if (e.mon && (e.mon.kind === 'bomber' || e.mon.kind === 'burster') && !e.explodedSelf) {
      var bombMul = e.mon.kind === 'burster' ? 2.4 : 1.4;
      G.startBomb(e.x, e.y, e.mon.boom || 74, e.atk * bombMul, e.mon.kind === 'burster' ? 1.2 : 1.5, false, e.mon.kind === 'burster');
    }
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
  G.startBomb = function (x, y, r, dmg, delay, fire, playerOnly) {
    G.bombs.push({ x: x, y: y, r: r, dmg: dmg, delay: delay || 1.5, t: 0, fire: !!fire, playerOnly: !!playerOnly });
    G.sfx('fuse');
  };
  function updateBombs(dt) {
    for (var i = G.bombs.length - 1; i >= 0; i--) {
      var b = G.bombs[i];
      b.t += dt;
      if (b.t >= b.delay) {
        G.explode(b.x, b.y, b.r, b.dmg, { playerOnly: b.playerOnly });
        if (b.fire) G.effects.push({ type: 'fire', x: b.x, y: b.y, r: b.r * 0.9, dur: 2, t: 0, dps: b.dmg * 0.4 });
        G.bombs.splice(i, 1);
      }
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
      var d = base * ratio * G.defMul(e, st.basicPen);
      var crit = Math.random() < st.crit;
      if (crit) d *= st.critDmg;
      G.hitEnemy(e, d, { crit: crit, basic: true });
    });
  };

  G.explode = function (x, y, r, dmg, opts) {
    opts = opts || {};
    G.fxNova(x, y, r, '#ff9a5c');
    G.shake(6);
    G.sfx('boom');
    if (!opts.playerOnly) {
      G.enemies.forEach(function (e) {
        if (e.dead) return;
        if (Math.hypot(e.x - x, e.y - y) < r + e.r) G.hitEnemy(e, dmg, {});
      });
    }
    if (!opts.noPlayer) {
      var pd = Math.hypot(G.player.x - x, G.player.y - y);
      if (pd < r + G.player.r) G.damagePlayer(dmg * 0.6, null, '炸弹');
    }
  };
  /* 技能爆炸：每个目标单独结算（吃防御 / 技能增伤 / 暴击），不伤玩家 */
  G.skillExplode = function (x, y, r, power, opts) {
    opts = opts || {};
    G.fxNova(x, y, r, opts.color || '#ffb066');
    G.fxRing(x, y, r * 0.5, '#fff0c8');
    G.fxBurst(x, y, Math.min(14, 6 + Math.round(r / 16)), opts.color || '#ffb066', 150);
    G.shake(opts.shake == null ? 6 : opts.shake);
    G.sfx('boom');
    if (opts.hitStop !== 0) G.hitStop(opts.hitStop || 0.05);
    G.enemiesInRadius(x, y, r).forEach(function (e) { G.skillDamage(e, power, { resGain: opts.resGain != null ? opts.resGain : 0.5 }); });
  };

  G.damagePlayer = function (n, src, label) {
    var p = G.player, st = G.stats();
    if (p.invuln > 0 || p.dashT > 0) return;
    var srcLabel = label || (src ? ((!src.boss && D.MON_MAP[src.kind] ? D.MON_MAP[src.kind].name : src.name) || src.kind || '敌人') : '陷阱');
    if (src && src.affix && src.affix.length) {
      srcLabel += ' · ' + src.affix.map(function (a) { return (D.AFFIX_MAP[a] || {}).name || a; }).join('/');
    }
    if (p.buffs.some(function (b) { return b.stats.undying; }) && p.hp - n < 1) n = Math.max(0, p.hp - 1);
    if (G.run.flags.undying && !p.undyingUsed && n >= p.hp) {
      p.undyingUsed = true;
      p.hp = 1; p.invuln = Math.max(p.invuln, 2);
      G.heal(p.hpMax * 0.3);
      G.text(p.x, p.y - 56, '不屈战魂', '#ffd479', 14);
      G.fxNova(p.x, p.y, 120, '#ffd479'); G.shake(8);
      n = 0;
    }
    if (Math.random() < st.dodge) { G.text(p.x, p.y - 30, '闪避', '#9fe6ff'); return; }
    if (p.shield > 0) {
      var absorb = 0;
      for (var _si2 = 0; _si2 < (p.shields || []).length && n > 0; _si2++) {
        var _sk = p.shields[_si2];
        var _take = Math.min(_sk.amt, n);
        _sk.amt -= _take; n -= _take; absorb += _take;
      }
      p.shields = (p.shields || []).filter(function (s) { return s.amt > 0; });
      syncShield(p);
      if (absorb > 0) G.text(p.x, p.y - 30, '-' + Math.round(absorb), '#7fd0ff');
      if (p.resOnHit) G.gainRes(p.resOnHit);
      if (p.shield <= 0 && p.shieldBreakInvuln > 0) {
        p.invuln = Math.max(p.invuln, p.shieldBreakInvuln);
        G.text(p.x, p.y - 46, '破碎 · 无敌', '#9fd6ff', 12);
        G.fxRing(p.x, p.y, 34, '#9fd6ff');
      }
    }
    if (st.managuard && p.res > 0) {
      var mg = Math.min(p.res, n * Math.min(0.5, st.managuard));
      p.res -= mg; n -= mg;
      if (mg > 0) G.text(p.x, p.y - 44, '法力格挡', '#8fd0ff', 12);
    }
    if (G.run.flags.manashield && p.res > 0) {
      var ab2 = Math.min(p.res, n * 0.4); p.res -= ab2; n -= ab2;
      if (ab2 > 0) G.text(p.x + rnd(-6, 6), p.y - 44, '法力护盾', '#7fd0ff', 12);
    }
    if (G.run.flags.block50 && Math.random() < 0.5) { n *= 0.5; G.text(p.x, p.y - 40, '格挡', '#9fd6ff', 12); }
    if (G.stance && G.stance.t > 0) {
      var _stc = G.stance;
      G.stance = null;
      var _cpow = _stc.counter != null ? _stc.counter : st.atk * 1.5;
      if (src) { G.hitEnemy(src, _cpow, { crit: false }); G.fxSlash(p.x, p.y, p.aim, 120, 70, '#ffd479'); }
      else { G.enemiesInRadius(p.x, p.y, 120).forEach(function (e2) { G.hitEnemy(e2, _cpow, { crit: false }); }); }
      if (_stc.id && G.cds) G.cds[_stc.id] = 0;
      G.text(p.x, p.y - 34, '格挡 · 反击', '#ffd479');
      G.shake(6);
      return;
    }
    if (st.def > 0 && n >= 1) n = Math.max(1, n - st.def);
    n *= (1 + (st.dmgTakenPct || 0));
    if (p.drT > 0 && p.drV > 0) { n *= (1 - p.drV); G.text(p.x, p.y - 52, '减伤', '#9fd6ff', 11); }
    var _bdr = Math.min(0.8, st.dr || 0);
    if (_bdr > 0 && n > 0) n *= (1 - _bdr);
    if (n <= 0) return;
    p.hp -= n;
    if (p.hp < 0) p.hp = 0;
    G.dmgLog = G.dmgLog || {};
    G.dmgLog[srcLabel] = (G.dmgLog[srcLabel] || 0) + n;
    G.lastHit = { label: srcLabel, n: n };
    if (src && src.affix) {
      if (src.affix.indexOf('leech') >= 0 && !src.dead) { src.hp = Math.min(src.max, src.hp + n * 0.3); G.text(src.x, src.y - src.r - 18, '+' + Math.round(n * 0.3), '#7ce0a0', 11); }
      if (src.affix.indexOf('frost') >= 0 && !G.isSlowImmune()) { p.slowT = 1.5; p.slowV = 0.3; G.text(p.x, p.y - 48, '霜寒', '#9fd6ff', 12); }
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

  G.effDef = function (e) {
    if (!e) return 0;
    var d = e.def || 0;
    if (e.defCutT > 0) d *= (1 + (e.defCut || 0));
    return Math.max(0, d);
  };

  /* 防御 = 百分比减伤：减伤率 = 防 / (防 + 80)
     穿透先把防御打折，再进公式；不再用「攻击 − 防御」的减法模型，
     所以防御再高也只会逼近但不等于 0 伤害。 */
  G.DEF_K = 80;
  G.defMul = function (e, pen) {
    var p = pen > 0 ? Math.min(0.9, pen) : 0;
    var d = G.effDef(e) * (1 - p);
    if (!(d > 0)) d = 0;
    return G.DEF_K / (G.DEF_K + d);
  };

  G.isSlowImmune = function () {
    return G.player.buffs.some(function (b) { return b.stats.slowImmune; });
  };

  G.heal = function (n) {
    var p = G.player;
    p.hp = Math.min(p.hpMax + (p.shield || 0), p.hp + n);
    if (n >= 1) G.text(p.x, p.y - 36, '+' + Math.round(n), '#8fe38f', 14);
  };

  function syncShield(p) {
    var tot = 0, mx = 0;
    (p.shields || []).forEach(function (s) {
      if (s.amt > 0) { tot += s.amt; if (s.t > mx) mx = s.t; }
    });
    p.shield = tot; p.shieldT = mx;
  }
  G.syncShield = function () { if (G.player) syncShield(G.player); };
  /* 叠加护盾：每次独立计时，受击按先到先扣 */
  G.addShield = function (n, dur) {
    if (!(n > 0)) return;
    var p = G.player;
    p.shields = p.shields || [];
    p.shields.push({ amt: n, t: dur || 6, dur: dur || 6 });
    syncShield(p);
  };
  G.shield = function (n, dur, opts) {
    opts = opts || {};
    if (!(n > 0)) return;
    G.player.shields = [{ amt: n, t: dur || 6, dur: dur || 6 }];
    syncShield(G.player);
    G.player.shieldBreakInvuln = opts.breakInvuln || 0;
    G.player.resOnHit = opts.resOnHit || 0;
    if (opts.dr) { G.player.drT = Math.max(G.player.drT || 0, dur); G.player.drV = opts.dr; }
    G.fxRing(G.player.x, G.player.y, 30, '#7fd0ff');
  };

  G.addBuff = function (stats, dur, scale, s) {
    var b = { stats: {}, t: dur, dur: dur, scale: scale || 1 };
    for (var k in stats) {
      var v = stats[k];
      if (typeof v === 'number' && k !== 'slowImmune' && k !== 'undying' && k !== 'dr' && k !== 'costMul' && k !== 'cdrPct') v = v * (scale || 1);
      b.stats[k] = v;
    }
    if (s && s.drain) b.drain = s.drain;
    if (s && s.healEnd) b.healEnd = s.healEnd;
    if (s && s.killExtend) { b.killExtend = s.killExtend; b.killExtendMax = s.killExtendMax || 0; }
    b.name = (s && s.name) || '强化';
    b.id = (s && s.id) || null;
    if (s && s.vis) b.vis = s.vis;
    G.player.buffs.push(b);
  };

  G.status = function (e, kind, dur, val, extra) {
    if (!e || e.dead) return;
    var _st = G.stats();
    if (e.boss) dur *= 0.5;
    if (_st.ccDurPct) dur *= 1 + _st.ccDurPct;
    var _dotMul = 1 + (_st.dotDmgPct || 0);
    if (kind === 'stun') e.stun = Math.max(e.stun || 0, dur);
    if (kind === 'freeze') {
      var _fzDur = dur * (1 + (G.run.flags.freezeamp || 0));
      e.freezeT = Math.max(e.freezeT || 0, _fzDur);
      G.text(e.x, e.y - e.r - 34, '冻结', '#9fd8ff', 13);
      G.fxRing(e.x, e.y, e.r + 14, '#9fd8ff');
      return;
    }
    if (kind === 'slow') { e.slowT = dur; e.slowV = Math.min(0.75, (val || 0.4) * (G.run.flags.slow50 ? 1.5 : 1)); }
    if (kind === 'burn') { e.burnT = dur; e.burnDps = (val || 0) * (G.run.flags.burndmg50 ? 1.5 : 1) * _dotMul; }
    if (kind === 'poison') {
      var maxSt = extra || 1;
      var prevSt = (e.poisonT > 0 ? (e.poisonStacks || 1) : 0);
      e.poisonStacks = Math.min(maxSt, prevSt + 1);
      e.poisonT = dur; e.poisonDps = (val || 0) * _dotMul;
      if (e.poisonStacks > 1) G.text(e.x, e.y - e.r - 30, '中毒 ' + e.poisonStacks + ' 层', '#8fe07f', 12);
    }
    if (kind === 'bleed') { e.bleedT = Math.max(e.bleedT || 0, dur); e.bleedDps = val || 0; }
    if (kind === 'mark') { e.marked = true; e.markT = dur; e.markAmp = val || 0.25; }
    if (kind === 'invuln') G.player.invuln = Math.max(G.player.invuln, dur);
  };

  G.gainRes = function (n) {
    if (!G.player || !G.run) return;
    var st = G.stats();
    var before = G.player.res;
    G.player.res = Math.min(st.resMax, G.player.res + n * (1 + (st.resRegenPct || 0)) + (G.player.resRegenBonus || 0));
    if (G.run.flags.overflow) {
      var over = Math.max(0, n - (G.player.res - before));
      if (over > 0) {
        // 法力溢出：每次溢出都按法强 60% 生成一层护盾，可叠加、独立 5s 计时
        var cap = G.player.hpMax * 0.15;
        var room = Math.max(0, cap - (G.player.shield || 0));
        var gain = Math.min(room, (st.ap || 0) * 0.6);
        if (gain > 0) G.addShield(gain, 5);
      }
    }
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
      if (fl < 3 && G.stageRng() > 0.5) return false;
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
    if (G.run.dead && G.run.checkpoint) { G.retryStage(); return; }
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
    G.stageRng = D.mulberry32(D.stageSeed(run.seed, run.layer, idx, type));
    if (!restore) run.checkpoint = D.snapshotRun(run);
    G.bossFight = type === 'boss';
    G.room = makeRoom(G.bossFight);
    G.enemies = []; G.shots = []; G.effects = []; G.traps = []; G.summons = []; G.texts = []; G.rings = []; G.strikes = []; G.bombs = [];
    G.player.stacks = 0; G.player.stackT = 0;
    G.cds = {}; G.ultUsed = 0; G.boss = null; G.stance = null; G.chargeShot = null;
    if (G.cheatNocd === undefined) G.cheatNocd = false;
    if (G.cheatNores === undefined) G.cheatNores = false;
    G.player.x = G.room.arena.x - G.room.arena.r * 0.55;
    G.player.y = G.room.arena.y;
    G.player.hp = Math.max(1, run.hp);
    G.player.res = Math.min(G.player.res, run.stats.resMax);
    G.player.shield = 0; G.player.buffs = [];
    G.pendingT = 0; G.wavesLeft = 0; G.spawnQ = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1;
    G.dmgLog = {}; G.lastHit = null; G.deathInfo = null;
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
    var waves = 2 + Math.floor(G.stageRng() * 3);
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
      var count = run.layer >= 5 ? (6 + Math.floor(G.stageRng() * 3) + Math.floor((run.layer - 1) * 1.2)) : (5 + Math.floor(G.stageRng() * 4) + (run.layer - 1));
      if (i === n - 1) count += 1;
      var theme = null;
      if (run.layer >= 3) {
        var pool = G.monsterPool();
        var cands = D.WAVE_THEMES.filter(function (t) {
          return t.min <= run.layer && t.kinds.every(function (k) { return pool.indexOf(k) >= 0; });
        });
        if (cands.length) {
          if (i === 0 || G.stageRng() < 0.55) theme = cands[Math.floor(G.stageRng() * cands.length)];
        }
      }
      G.waveQueue.push({ count: count, elite: elite && i === 0, spawned: 0, total: count, theme: theme });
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
    w.previewT = 1.5;
    var title = '下一波 · 混合怪群', sub = '共 ' + w.total + ' 只';
    if (w.theme) {
      title = '下一波 · ' + w.theme.name;
      var a = Math.round(w.total * 0.6), b = w.total - a;
      var n1 = (D.MON_MAP[w.theme.kinds[0]] || {}).name || w.theme.kinds[0];
      var n2 = (D.MON_MAP[w.theme.kinds[1]] || {}).name || '';
      sub = n2 ? (n1 + ' ×' + a + ' · ' + n2 + ' ×' + b) : (n1 + ' ×' + w.total);
    }
    w.previewTitle = title;
    D.UI.waveBanner(title, sub, 1.5);
    D.UI.renderHud();
  };

  G.spawnMonster = function (type, elite) {
    var run = G.run, L = run.layer, s = run.stage;
    var mon = D.MON_MAP[type] || D.MON_MAP.slime;
    var wd = mon.windup || 0.6;
    if (mon.id === 'skeleton') wd = Math.max(0.3, 0.6 - 0.03 * (L - 1));
    if (mon.id === 'bat') wd = Math.max(0.22, 0.35 - 0.01 * (L - 1));
    var baseHP = 300 * G.enemyHpRate(L, false) * (1 + 0.05 * s);
    var baseAtk = 26 * G.enemyAtkRate(L, false) * (1 + 0.03 * s) * (D.ENEMY_ATK_MUL || 1);
    var baseDef = G.enemyDefSlope(false) * (L - 1) + 1 * s;
    var hp = baseHP * mon.hp * (elite ? 2.5 : 1) * (1 + run.curses.enemyBuff);
    var atk = baseAtk * mon.atk * (elite ? 1.4 : 1);
    var def = baseDef * mon.def * (elite ? 1.5 : 1);
    var affix = elite ? pickAffix() : [];
    if (affix.indexOf('rage') >= 0) atk *= 1.35;
    if (affix.indexOf('shield') >= 0) hp *= 1.15;
    if (affix.indexOf('split') >= 0) hp *= 0.9;
    var a = G.room.arena;
    var ang = G.stageRng() * Math.PI * 2, rad = a.r * (0.55 + G.stageRng() * 0.38);
    var sx = Math.max(34 + mon.r, Math.min(G.room.w * T - 34 - mon.r, a.x + Math.cos(ang) * rad));
    var sy = Math.max(34 + mon.r, Math.min(G.room.h * T - 34 - mon.r, a.y + Math.sin(ang) * rad));
    var e = {
      kind: mon.id, mon: mon, x: sx, y: sy,
      r: mon.r, hp: hp, max: hp, atk: atk, def: def, spd: mon.spd,
      elite: !!elite, boss: false, dead: false, stun: 0, slowT: 0, slowV: 0,
      flash: 0, kx: 0, ky: 0, windup: 0, cd: rnd(0.3, 1.2), aggro: false,
      cone: mon.id === 'skeleton', hitR: mon.r + 34, lockAim: null,
      exp: elite ? 52 : 14, gold: elite ? (60 + 18 * (L - 1)) : (6 + 2 * (L - 1)), t: G.run.rng() * 6,
      uid: ++G.uid, atkT: 0, atkDur: wd, windupDur: wd,
      wob: G.run.rng() * 6, affix: affix, marked: false
    };
    e.atk = atk; e.hp = hp; e.max = hp;
    e.layer = L;
    e.mv = [];
    if (mon.tiers) for (var ti = 0; ti < mon.tiers.length; ti++) { var tr = mon.tiers[ti]; if (L >= tr.at) { tr.moves.forEach(function (m) { if (e.mv.indexOf(m) < 0) e.mv.push(m); }); } }
    e.eliteAct = elite ? ['reinforce', 'shieldcast', 'charge'][Math.floor(G.stageRng() * 3)] : null;
    if (elite && affix.indexOf('shield') >= 0) e.shield = hp * 0.25;
    if (run.flags.drill) {}
    for (var fi = 0; fi < G.effects.length; fi++) {
      if (G.effects[fi].type === 'stop') { e.frozenT = Math.max(0, G.effects[fi].dur - G.effects[fi].t); break; }
    }
    G.enemies.push(e);
    if (elite) { G.fxRing(e.x, e.y, e.r + 16, '#f0c060'); }
    return e;
  };

  function pickAffix() {
    var pool = ['rage', 'shield', 'split', 'leech', 'thorn', 'frost'];
    var one = pool[Math.floor(G.stageRng() * pool.length)];
    if (G.run.layer >= 5 && G.stageRng() < 0.4) {
      var two = pool[Math.floor(G.stageRng() * pool.length)];
      if (two !== one) return [one, two];
    }
    return [one];
  }

  G.startBoss = function () {
    var run = G.run;
    var finalProto = null;
    for (var bi = 0; bi < D.BOSSES.length; bi++) if (D.BOSSES[bi].final) finalProto = D.BOSSES[bi];
    var proto = (run.layer >= 7 && finalProto) ? finalProto : D.BOSSES[(run.layer - 1) % D.BOSSES.length];
    var L = run.layer, s = run.stage;
    var baseHP = 300 * G.enemyHpRate(L, true) * (1 + 0.05 * s);
    var baseAtk = 26 * G.enemyAtkRate(L, true) * (1 + 0.03 * s) * (D.ENEMY_ATK_MUL || 1);
    var baseDef = G.enemyDefSlope(true) * (L - 1) + 1 * s;
    var e = {
      kind: 'boss', mon: { name: proto.name, r: 26, color: '#6e4a5a' }, boss: true, name: proto.name,
      x: G.room.arena.x, y: G.room.arena.y - G.room.arena.r * 0.35, r: 26,
      hp: baseHP * proto.hpMul, max: baseHP * proto.hpMul,
      atk: baseAtk * proto.atkMul, def: baseDef + proto.defAdd, spd: 66,
      dead: false, stun: 0, flash: 0, kx: 0, ky: 0, windup: 0, cd: 2,
      exp: 345, gold: 220 + 80 * (L - 1), t: 0, phase: 1, moves: proto.phases[0].moves,
      proto: proto, tele: 0, teleType: null, teleR: 130, chargeT: 0,
      invuln: 0, summonDone: false, hitCharge: false, uid: ++G.uid, atkT: 0, atkDur: 0.6,
      castT: 0, castMove: null, castD: 0, castNeed: 0, fieldDone: false,
      phaseName: proto.phaseNames ? proto.phaseNames[0] : ''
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
    if (G.hitStopT > 0) { G.hitStopT -= dt; dt *= 0.3; }
    if (G.flashT > 0) G.flashT -= dt;
    var run = G.run, p = G.player, st = G.stats();

    run.elapsed = Math.floor((Date.now() - run.startedAt) / 1000);
    if (!G.chargeShot) G.charging = G.mouse.down;

    // 资源：只有造成伤害才会增长（见 hitEnemy），不再随时间回复
    p.buffs.forEach(function (b) {
      b.t -= dt;
      if (b.drain) p.res = Math.max(0, p.res - b.drain * dt);
      if (b.t <= 0 && b.healEnd && !b.healDone) {
        b.healDone = true;
        G.heal(p.hpMax * b.healEnd);
        G.text(p.x, p.y - 54, '背水一战 · 回血', '#ffd479', 14);
        G.fxNova(p.x, p.y, 90, '#ffd479');
      }
    });
    p.buffs = p.buffs.filter(function (b) { return b.t > 0; });
    // 强化技能的持续视觉反馈：取当前激活 buff 的 aura / eyes / trail
    var bv = null;
    for (var bi = 0; bi < p.buffs.length; bi++) {
      var bvis = p.buffs[bi].vis;
      if (!bvis) continue;
      if (!bv) bv = { aura: null, eyes: null, trail: null };
      if (!bv.aura && bvis.aura) bv.aura = bvis.aura;
      if (!bv.eyes && bvis.eyes) bv.eyes = bvis.eyes;
      if (!bv.trail && bvis.trail) bv.trail = bvis.trail;
    }
    p.buffVis = bv;
    p.eyeGlow = bv && bv.eyes ? bv.eyes : null;
    // 有专属人物特效的强化（大招级）
    var bigs = null;
    for (var bg = 0; bg < p.buffs.length; bg++) {
      var bbg = p.buffs[bg], vbg = bbg.vis;
      if (!vbg || !vbg.big) continue;
      if (!bigs) bigs = [];
      bigs.push({ kind: vbg.big, c: vbg.aura || vbg.eyes || '#ffd166', pct: Math.max(0, Math.min(1, bbg.t / (bbg.dur || 1))) });
    }
    p.buffBig = bigs;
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
    p.castRootT = Math.max(0, (p.castRootT || 0) - dt);
    p.atkCd = Math.max(0, p.atkCd - dt);
    if (G.stance && (G.stance.t -= dt) <= 0) {
      if (G.stance.id && G.cds[G.stance.id] > 0) { G.cds[G.stance.id] *= 0.7; G.text(G.player.x, G.player.y - 40, '姿态未触发 · 返还冷却', '#ffd479', 11); }
      G.stance = null;
    }
    if (p.shields && p.shields.length) {
      for (var _si = p.shields.length - 1; _si >= 0; _si--) {
        p.shields[_si].t -= dt;
        if (p.shields[_si].t <= 0 || p.shields[_si].amt <= 0) p.shields.splice(_si, 1);
      }
      syncShield(p);
    }
    if (p.hitFlash > 0) p.hitFlash -= dt;
    p.critSpdT = Math.max(0, (p.critSpdT || 0) - dt);
    p.killrushT = Math.max(0, (p.killrushT || 0) - dt);

    // 蓄力/攻击
    if (G.chargeShot) {
      G.chargeShot.t -= dt;
      if (G.chargeShot.t <= 0) {
        var cs = G.chargeShot; G.chargeShot = null;
        G.shotsFrom(p.x, p.y, p.aim, G.skillBase() * cs.s.power * cs.scale, 1, 0, 'arrow', cs.s, { snipe: true });
        // 终极狙击：出膛表现
        G.fxNova(p.x, p.y, 84, '#ffe9b0');
        G.fxRing(p.x, p.y, 46, '#fff6d8');
        G.fxBurst(p.x, p.y, 14, '#ffd479', 220);
        G.fxTrail(p.x, p.y, p.aim, '#ffcf7a');
        G.fxLine(p.x, p.y - 14, p.x + Math.cos(p.aim) * 900, p.y - 14 + Math.sin(p.aim) * 900, '#ffe9b0');
        G.shake(5);
        G.hitStop(0.04);
        G.flash(0.10, '#ffd79a');
      }
    }
    if (G.mouse.down && !p.charging) { p.charging = true; p.charge = 0; p.heavyReadyShown = false; }
    if (p.charging && G.mouse.down) {
      var _ccfg = G.chargeCfg();
      p.charge = Math.min(_ccfg.max, p.charge + dt);
      // 战士跨过重击阈值时给一次提示音与飘字
      if (G.run.cls === 'warrior') {
        var _rdy = p.charge >= _ccfg.max * 0.5;
        if (_rdy && !p.heavyReadyShown) {
          p.heavyReadyShown = true;
          G.text(p.x, p.y - 54, '重击就绪', '#ffd79a', 12);
          G.sfx('aim');
        } else if (!_rdy) p.heavyReadyShown = false;
      }
    }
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
    if ((p.castRootT || 0) > 0) { mx = 0; my = 0; }   // 立正吟唱（陨石）：完全不能动
    var chSlow = (p.channel && p.channel.s && p.channel.s.castSlow) || 0;   // 吟唱减速（火球）
    var len = Math.hypot(mx, my);
    p.moving = len > 0;
    var spd = st.spd * (1 + buffVal(p, 'spdPct')) * (1 - chSlow);
    if (p.slowT > 0) spd *= (1 - (p.slowV || 0.3));
    if (G.stance) spd *= 0.9;
    if (p.charging) {
      var chPen = G.chargeCfg().slow || 0.45;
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
            if (p.dashPower) {
              G.skillDamage(e, p.dashPower);
              G.hitStop(0.05, 0.75);
              G.fxSlash(e.x, e.y, p.dashDir, '#ffd9a0', 26);
            }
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
    if (G.aiming) G.updateAim(dt);

    // 攻击
    if (p.queuedAtk && p.atkCd <= 0 && p.atkT <= 0 && !p.channel) { p.queuedAtk = false; G.basicAttack(); }

    updateEnemies(dt);
    updateShots(dt);
    updateEffects(dt);
    updateBombs(dt);
    updateStrikes(dt);
    updateSummons(dt);
    updateSpawns(dt);


    // 体力：上限 100 + 天赋，0.2s 一跳、每秒回复 10
    var _stMax = 100 + ((G.run.stats && G.run.stats.staminaMax) || 0);
    if (p.stMax !== _stMax) { p.stMax = _stMax; if (p.st > p.stMax) p.st = p.stMax; }
    p.stAcc = (p.stAcc || 0) + dt;
    while (p.stAcc >= 0.2) { p.stAcc -= 0.2; p.st = Math.min(p.stMax, (p.st || 0) + 2); }
    if (G.player.slowT > 0) G.player.slowT -= dt;
    if (p.drT > 0) p.drT -= dt;
    if (p.nextHitT > 0) p.nextHitT -= dt;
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
    if (p.channel || (p.castRootT || 0) > 0) return;   // 吟唱/立正中不能普攻
    var c = D.CLASSES[G.run.cls];
    var cfg = G.chargeCfg();
    var heavy = p.charge >= cfg.max * 0.5;
    var heavyCost = c.heavyCost || 30;
    if (heavy && (p.st || 0) < heavyCost) { heavy = false; if (G.toast) G.toast('体力不足 · 无法重击'); }
    if (heavy) p.st = Math.max(0, (p.st || 0) - heavyCost);
    var chT = Math.max(0, Math.min(1, p.charge / cfg.max));
    var chMul = 1 + chT;                       // 满蓄 2.0×
    p.atkT = c.basicCd * (1 - Math.min(0.5, st.atkSpdPct || 0)) * 0.55 * (heavy ? 1.35 : 1);
    var _stackSpd = G.run.flags.killstack ? Math.min(0.5, (p.stacks || 0) * G.run.flags.killstack) : 0;
    var _tempSpd = (p.critSpdT > 0 ? 0.08 * (p.critSpdStacks || 0) : 0) + (p.killrushT > 0 ? 0.12 : 0);
    p.atkCd = (c.basicCd + (heavy ? cfg.recovery : 0)) * (1 - Math.min(0.85, (st.atkSpdPct || 0) + _stackSpd + _tempSpd));
    p.charging = false; p.charge = 0;
    p.comboCount = (p.comboCount || 0) + 1;
    p.attackN = (p.attackN || 0) + 1;
    var mbInt = G.run.flags.miniblast || 0;
    p.blastShot = mbInt > 0 && (p.attackN % mbInt === 0);
    var splash = buffVal(p, 'basicSplash');
    var _nh = (p.nextHitT > 0 && p.nextHit) ? (1 + p.nextHit) : 1;
    if (p.nextHitT > 0 && p.nextHit) { p.nextHitT = 0; p.nextHit = 0; G.text(p.x, p.y - 44, '蓄势一击', '#7be0c0', 12); }

    if (c.basic === 'arc') {
      var reach = (heavy ? (c.heavyRange || c.basicRange) : c.basicRange) * (1 + (st.rangePct || 0));
      var arcDeg = heavy ? (c.heavyArc || c.basicArc) : c.basicArc;
      var list = G.enemiesInArc(p.x, p.y, p.aim, reach, arcDeg);
      var hitAny = false;
      list.forEach(function (e) {
        var r = G.basicDamage(e, (heavy ? chMul * (1 + (st.heavyDmg || 0)) : 1) * _nh);
        G.hitEnemy(e, r.dmg, { crit: r.crit, basic: true });
        if (heavy && G.run.flags.aftershock) G.status(e, 'slow', 1.5, 0.25);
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
      var _avOn = !!(p.buffBig && p.buffBig.some(function (bb) { return bb.kind === 'avatar'; }));
      if (_avOn) {
        // 天神下凡：每一刀带三层金色圣光——宽外弧、快刃光、贴身细刃，外加地面圣环与扇形火星
        G.rings.push({ slash: true, x: p.x, y: p.y - 8, aim: p.aim - 0.13, r: reach * 1.18, a: 126 * Math.PI / 180, t: 0, dur: 0.24, color: '#ffb03f', core: '#ffe2a8' });
        G.rings.push({ slash: true, x: p.x, y: p.y - 8, aim: p.aim + 0.06, r: reach * 0.98, a: 104 * Math.PI / 180, t: 0, dur: 0.18, color: '#ffd479', core: '#fff4d2' });
        G.rings.push({ slash: true, x: p.x, y: p.y - 8, aim: p.aim + 0.21, r: reach * 0.78, a: 80 * Math.PI / 180, t: 0, dur: 0.13, color: '#fff0c2', core: '#ffffff' });
        G.fxRing(p.x, p.y - 8, reach * 0.72, '#ffd479', 0.3);
        G.fxRing(p.x, p.y - 8, reach * 1.05, '#ffe6a8', 0.22);
        G.fxBurst(p.x + Math.cos(p.aim) * reach * 0.52, p.y - 8 + Math.sin(p.aim) * reach * 0.52, 9, '#fff0c2', 190);
        for (var _ai = -2; _ai <= 2; _ai++) {
          var _aa = p.aim + _ai * 0.22;
          G.fxBurst(p.x + Math.cos(_aa) * reach * 0.42, p.y - 8 + Math.sin(_aa) * reach * 0.42, 2, '#ffe1a0', 120);
        }
        G.fxSigil(p.x, p.y - 2, reach * 0.5, '#ffd479', 0.24);
      }
      if (hitAny && heavy && st.heavyHeal) G.heal(G.player.hpMax * st.heavyHeal);
      if (heavy) {
        // 重击：更大更亮的错峰刀光 + 地面冲击环 + 边缘火星
        var _avH = !!(p.buffBig && p.buffBig.some(function (bb) { return bb.kind === 'avatar'; }));
        G.effects.push({
          type: 'soulcut', x: p.x, y: p.y - 8, aim: p.aim, range: reach, arc: arcDeg,
          t: 0, dur: 0.34, col: _avH ? '#ffd27a' : '#ffb060', core: _avH ? '#fffbe8' : '#fff2cf',
          layers: _avH ? 3 : 2, cracks: _avH ? 7 : 5
        });
        G.fxRing(p.x, p.y - 8, reach * 0.92, '#ffd79a', 0.3);
        G.fxBurst(p.x + Math.cos(p.aim) * reach * 0.52, p.y - 8 + Math.sin(p.aim) * reach * 0.52, 13, '#ffe6a8', 210);
        G.shake(5);
        G.hitStop(0.05);
        G.flash(0.05, '#ffd79a');
        G.sfx('slash_heavy');
      } else {
        G.fxArc(p.x, p.y - 8, p.aim, reach, arcDeg);
        G.sfx('slash');
      }
      p.charge = 0;
    } else if (c.basic === 'bolt' && heavy) {
      // 法师重击：蓄力越久，准心处的爆裂范围与法强系数越高
      var brad = CHARGE.radMin + (CHARGE.radMax - CHARGE.radMin) * chT;
      var bcoef = chMul * _nh * (1 + (st.heavyDmg || 0));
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
      var shotPower = st.atk * (heavy ? chMul : 1.0) * _nh;
      shotPower *= (heavy ? (1 + (st.heavyDmg || 0)) : 1);
      // 「狙击手」书：只在满蓄重击时加成伤害与穿透，不改变箭矢外观
      var fullChargeBook = heavy && chT >= 0.999 && G.run.flags.sniperbook;
      if (fullChargeBook) shotPower *= (1 + G.run.flags.sniperbook);
      var shotKind = c.basic === 'bolt' ? 'bolt' : 'arrow';
      if (G.run.flags.multishot && Math.random() < G.run.flags.multishot) shots++;
      // 多重射击：额外 1 箭，但每发按书的档位减伤（−25/20/15/10%）
      if (G.run.flags.multishotbook && Math.random() < G.run.flags.multishotbook) {
        // 多重射击：概率额外 1 箭，这一箭 −20% 伤害
        G.shotsFrom(p.x, p.y, p.aim, shotPower * 0.8, 1, 0, shotKind, null, { basic: true, heavy: heavy });
      }
      if (G.run.flags.double25 && Math.random() < 0.25) shots++;
      G.shotsFrom(p.x, p.y, p.aim, shotPower, shots, shots > 1 ? 8 : 0, shotKind, null, { basic: true, heavy: heavy, snipePierce: !!fullChargeBook });
      // 连射：每第 4 次普攻额外 1 箭（按天赋档位 60/80/100%）
      // 稍晚 0.055s、侧向 8px 出箭并染成金色，否则会和主箭完全重叠、看起来像没有触发
      if (G.run.flags.every4shot && p.comboCount % 4 === 0) {
        var e4 = G.run.flags.every4shot;
        var e4aim = p.aim + (p.comboCount % 8 === 0 ? 0.055 : -0.055);
        G.after(0.055, function () {
          if (G.state !== 'play') return;
          G.shotsFrom(p.x - Math.sin(p.aim) * 8, p.y + Math.cos(p.aim) * 8, e4aim,
            st.atk * e4 * (heavy ? 2.1 : 1.0), 1, 0, shotKind, null,
            { basic: true, heavy: heavy, tint: '#ffd479' });
          G.sfx('bow');
        });
      }
      if (st.volleyN && p.attackN % Math.max(2, st.volleyN) === 0) {
        G.shotsFrom(p.x, p.y, p.aim, st.atk * (st.volleyDmg || 0.6), 3, 24, shotKind, null, { basic: true, heavy: false, tint: '#9fd6ff' });
        G.text(p.x, p.y - 46, '追击', '#9fd6ff', 12);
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
    var sp = opts.power != null ? opts.power : null;   // 技能倍率：命中时才结算
    var base = sp != null ? 0 : Math.max(1, power);
    var spread = (spreadDeg || 0) * Math.PI / 180;
    for (var i = 0; i < count; i++) {
      var a = aim + (count > 1 ? (i - (count - 1) / 2) * (spread / Math.max(1, count - 1)) : 0);
      G.shots.push({
        x: x, y: y, vx: Math.cos(a), vy: Math.sin(a), a: a,
        dmg: base, sp: sp, life: (skill && skill.range ? skill.range : 420) / ((skill && skill.speed) || 900),
        speed: (skill && skill.speed) || 900,
        pierce: (skill && skill.pierce) || Math.max(opts.basic ? (G.run.flags.basicpierce || (G.run.flags.pierce1 ? 1 : 0)) + (G.run.flags.piercebook || 0) : 0, opts.heavy ? 2 : 0) + (opts.snipe ? 2 : 0) + (opts.snipePierce ? 2 : 0),
        hit: {}, kind: kind || 'arrow', skill: skill || null, tint: opts.tint || null,
        homing: skill && skill.homing, explode: skill && skill.explode,
        burn: skill && skill.burn, burnDur: skill && skill.burnDur,
        poison: (skill && skill.poison) || (opts.basic && (G.run.flags.basicpoison || (G.run.flags.poisonhit ? 0.3 : 0))),
        poisonStacks: (skill && skill.poisonStacks) || 1,
        bleed: (skill && skill.bleed) || 0, bleedDur: (skill && skill.bleedDur) || 3,
        nearBonus: (skill && skill.nearBonus) || 0, sameTarget: (skill && skill.sameTarget) || 0,
        slow: (skill && skill.slow) || (opts.basic && G.run.flags.basicslow) || 0,
        slowDur: (skill && skill.slowDur) || 2,
        burnOnHit: (opts.basic && G.run.flags.basicburn) || 0,
        basic: !!opts.basic, heavy: !!opts.heavy, snipe: !!opts.snipe, book: !!opts.snipePierce, tr: null,
        exPower: (skill && skill.explode) ? skill.explode.power * (opts.scale || 1) : 0,
        falloff: (skill && skill.falloff) || 0,
        decay: (skill && skill.falloff) ? 1 : 0,
        pierceChance: (skill && skill.pierceChance) || 0,
        stack: 0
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
            if (s.sp != null) {
              // 技能投射物：命中时统一走 skillDamage（吃防御/暴击/技能增伤/吸血）
              var spw = s.sp * (s.decay || 1);
              // 致命狙击：低血量斩杀
              if (s.skill && s.skill.executePct && e.hp / e.max < s.skill.executePct) {
                var capX = e.boss ? e.max * 0.05 : 1e9;
                G.skillDamage(e, 0, { fixed: Math.min(e.hp, capX) });
                G.text(e.x, e.y - e.r - 30, '斩杀', '#ff6a4d', 16);
                spw = 0;
              }
              // 散射：近距离目标每箭 +20%
              if (s.nearBonus && Math.hypot(G.player.x - e.x, G.player.y - e.y) < 150) spw *= (1 + s.nearBonus);
              // 奥术飞弹：同一目标第 2/3 发 +10%
              if (s.sameTarget) {
                var uid = e.uid || (e.uid = ++G.uid);
                var sg = G.sameTargetBuf;
                if (!sg || sg.uid !== uid || G.time - sg.t > 2.5) { sg = G.sameTargetBuf = { uid: uid, n: 0, t: G.time }; }
                if (sg.n > 0) spw *= (1 + s.sameTarget * Math.min(2, sg.n));
                sg.n++; sg.t = G.time;
              }
              G.skillDamage(e, spw);
              if (s.decay) s.decay = Math.max(0.7, s.decay - s.falloff);
              if (s.explode && s.exPower) G.skillExplode(s.x, s.y, s.explode.radius, s.exPower, { color: '#ff9a5c' });
              G.fxBurst(e.x, e.y, 5, s.kind === 'bolt' ? '#b98cff' : '#ffd79a', 90);
            } else {
              var skillShot = !!(s.skill || !s.basic);
              var pen2 = skillShot ? (stt.spellPen || 0) : (stt.basicPen || 0);
              // 普攻箭也要吃「普攻加成」与伤害增益（猎杀时刻等 buff）
              var rawShot = s.dmg * (skillShot ? 1 : (1 + (stt.basicBonus || 0))) * G.defMul(e, pen2);
              var dmg = rawShot * (1 + (stt.dmgPct || 0));
              if (skillShot) dmg *= (1 + (stt.skillDmgPct || 0));
              if (!skillShot && G.run.flags.lowhp20 && e.hp / e.max < 0.35) dmg *= 1.2;
              var crit = Math.random() < stt.crit;
              if (crit) dmg *= stt.critDmg;
              G.hitEnemy(e, dmg, { crit: crit, skill: !s.basic, basic: !!s.basic });
              if (s.explode) G.explode(s.x, s.y, s.explode.radius, s.dmg * s.explode.power, s.explode);
            }
            if (s.basic) G.tryKnock(e, !!s.heavy, s.a);
            if (s.miniBlast) G.miniBlast(s.x, s.y, s.dmg, e);
            if (s.burn) G.status(e, 'burn', s.burnDur || 3, (s.basic ? s.dmg : G.skillBase()) * s.burn);
            if (s.poison) G.status(e, 'poison', s.poisonDur || 4, (s.basic ? s.dmg : G.skillBase()) * s.poison, s.poisonStacks || 1);
            if (s.bleed) G.status(e, 'bleed', s.bleedDur || 3, G.skillBase() * s.bleed);
            if (s.slow) G.status(e, 'slow', s.slowDur || 3, s.slow);
            if (s.burnOnHit) G.status(e, 'burn', 3, Math.max(1, stt.atk * s.burnOnHit));
            if (s.snipe) {
              // 致命狙击命中：贯穿爆点
              G.effects.push({ type: 'snipehit', x: s.x, y: s.y, aim: s.a, t: 0, dur: 0.42 });
              G.fxBurst(s.x, s.y, 18, '#ffe6a8', 240);
              G.shake(8);
              G.flash(0.16, '#ffd79a');
              G.hitStop(0.07);
              G.sfx('boom');
            }
            if (s.book) {
              // 「狙击手」书：命中的一点金色爆点（纯表现，不加伤害）
              G.fxNova(s.x, s.y, 24, '#ffd79a');
              G.fxBurst(s.x, s.y, 4, '#fff0c2', 110);
            }
            if (s.pierce > 0) { s.pierce--; } else if (s.pierceChance && Math.random() < s.pierceChance) { /* 概率穿透：本次不消耗 */ }
            else hitAny = true;
            break;
          }
        }
        if (G.worldBlocked && G.worldBlocked(s.x, s.y)) { hitAny = true; }
      }
      if (s.heavy || s.snipe) {
        var tr = s.tr || (s.tr = []);
        tr.push(s.x, s.y);
        var trCap = s.snipe ? 120 : 48;
        if (tr.length > trCap) tr.splice(0, 2);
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
      if (s.t >= s.dur) {
        if (s.burst) {
          G.skillExplode(s.x, s.y, 100, s.burst, { color: s.kind === 'clone' ? '#8fe07f' : '#b98cff', shake: 8 });
          G.fxSigil(s.x, s.y, 100, s.kind === 'clone' ? '#8fe07f' : '#b98cff', 0.5);
        }
        s.dead = true; G.summons.splice(i, 1); continue;
      }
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
          G.skillExplode(f.x, f.y, f.r, f.power, { color: '#ff8a3c', shake: 14, hitStop: 0.09 });
          G.flash(0.20, '#ffb066');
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
            G.skillDamage(e, f.power, { resGain: 0.5 });
            G.status(e, 'burn', f.burnDur || 3, G.skillBase() * (f.burn || 0.25));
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
            var uid = e.uid || (e.uid = ++G.uid);
            var hm = f.hitMap || (f.hitMap = {});
            var cnt = hm[uid] || 0;
            hm[uid] = cnt + 1;
            G.skillDamage(e, f.power * Math.pow(1 - (f.repeatDecay || 0), cnt), { resTick: true });
            if (f.slow) G.status(e, 'slow', f.slowDur || 3, f.slow);
          });
          G.fxBurst(sx, sy, 5, '#bfe6ff', 110);
        });
        if (f.t >= f.dur) G.effects.splice(i, 1);
      } else if (f.type === 'beam') {
        f.tickT = (f.tickT || 0) + dt;
        if (f.t >= (f.delay || 0) && f.tickT >= 0.25) {
          f.tickT = 0;
          if (f.enemyBeam) {
            // Boss 激光：按 0.25s 一跳打玩家，避免逐帧小数值被防御段吞掉
            var bp = G.player;
            var bd = pointSeg(bp.x, bp.y, f.x, f.y, f.x + Math.cos(f.aim) * f.len, f.y + Math.sin(f.aim) * f.len);
            if (bp.hp > 0 && bd < bp.r + (f.width || 16) / 2) {
              G.damagePlayer((f.dps || 0) * 0.25, f.src || null, '激光');
              G.fxBurst(bp.x, bp.y, 3, '#ff9a5c', 120);
            }
          } else {
            G.enemies.forEach(function (e) {
              if (e.dead) return;
              if (pointSeg(e.x, e.y, f.x, f.y, f.x + Math.cos(f.aim) * f.len, f.y + Math.sin(f.aim) * f.len) < e.r + (f.width || 10) / 2) {
                G.skillDamage(e, f.power, { resTick: true });
                G.fxBurst(e.x, e.y, 3, '#dff1ff', 80);
              }
            });
          }
        }
        if (f.t >= f.dur + (f.delay || 0)) G.effects.splice(i, 1);
      } else if (f.type === 'zone') {
        f.tickT = (f.tickT || 0) + dt;
        if (f.follow) { f.x = G.player.x; f.y = G.player.y; }
        if (f.tickT >= (f.tick || 0.5)) {
          f.tickT = 0;
          G.enemiesInRadius(f.x, f.y, f.r).forEach(function (e) {
            G.skillDamage(e, f.power, { resTick: true });
            if (f.slow) G.status(e, 'slow', 2, f.slow);
            if (f.frostStack) { e.frostStacks = Math.min(10, (e.frostStacks || 0) + 1); e.frostT = f.frostHold || 6; }
          });
          if (f.vis === 'blizzard') G.fxBurst(f.x + rnd(-f.r * 0.6, f.r * 0.6), f.y + rnd(-f.r * 0.6, f.r * 0.6), 4, '#dff1ff', 60);
        }
        if (f.pull) {
          G.enemies.forEach(function (e) {
            var d = Math.hypot(e.x - f.x, e.y - f.y);
            if (d < f.r && d > 2) { e.x += (f.x - e.x) / d * 60 * dt; e.y += (f.y - e.y) / d * 60 * dt; }
          });
        }
        if (f.t >= f.dur) {
          if (f.burst) G.skillExplode(f.x, f.y, f.r, f.burst, { color: '#b98cff' });
          G.effects.splice(i, 1);
        }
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
              G.effects.push({ type: 'fall', x: fx, y: fy, t: 0, delay: (f.delay || 0.34) + rnd(0, 0.1), r: 40, power: f.power, slow: f.slow });
            } else {
              var tgt = G.enemies.filter(function (e) { return !e.dead; })[Math.floor(Math.random() * Math.max(1, G.enemies.filter(function (e) { return !e.dead; }).length))];
              if (!tgt) break;
              G.effects.push({ type: 'fall', x: tgt.x + rnd(-20, 20), y: tgt.y + rnd(-20, 20), t: 0, delay: 0.35, r: 40, power: f.power });
            }
          }
        }
        if (f.t >= f.dur) G.effects.splice(i, 1);
      } else if (f.type === 'fall') {
        if (f.t >= f.delay) {
          G.fxRing(f.x, f.y, f.r, '#ffd479');
          G.fxBurst(f.x, f.y, 4, '#ffd479', 70);
          G.enemiesInRadius(f.x, f.y, f.r).forEach(function (e) {
            G.skillDamage(e, f.power, { resTick: true });
            if (f.slow) G.status(e, 'slow', 2, f.slow);
          });
          G.effects.splice(i, 1);
        }
      } else if (f.type === 'goo') {
        if (Math.hypot(G.player.x - f.x, G.player.y - f.y) < f.r && !G.isSlowImmune()) { G.player.slowT = 0.2; G.player.slowV = f.slow || 0.4; }
        if (f.t >= f.dur) G.effects.splice(i, 1);
      } else if (f.type === 'fire') {
        if (Math.hypot(G.player.x - f.x, G.player.y - f.y) < f.r) G.damagePlayer(f.dps * dt, null);
        G.enemies.forEach(function (e) { if (!e.dead && Math.hypot(e.x - f.x, e.y - f.y) < f.r) G.hitEnemy(e, f.dps * dt, { silent: true }); });
        if (f.t >= f.dur) G.effects.splice(i, 1);
      } else if (f.type === 'hazard') {
        if (Math.hypot(G.player.x - f.x, G.player.y - f.y) < f.r) G.damagePlayer(f.dps * dt, null);
        if (f.t >= f.dur) G.effects.splice(i, 1);
      } else if (f.type === 'revive') {
        if (f.t >= f.dur) {
          var rv = G.spawnMonster(f.mon || 'corpse', false);
          rv.x = f.x; rv.y = f.y;
          rv.revived = true;   // 复活体只能再死一次，不再触发复活
          rv.hp = rv.max = Math.max(1, (f.max || rv.max) * (f.frac || 0.5));
          G.fxRing(f.x, f.y, 24, '#7ce0a0');
          G.text(f.x, f.y - 30, '复活！', '#7ce0a0', 14);
          G.effects.splice(i, 1);
        }
      } else if (f.type === 'gas') {
        G.enemies.forEach(function (e) { if (!e.dead && Math.hypot(e.x - f.x, e.y - f.y) < f.r) G.hitEnemy(e, f.dps * dt, { silent: true }); });
        if (Math.hypot(G.player.x - f.x, G.player.y - f.y) < f.r) G.damagePlayer(f.dps * dt * 0.5, null, '地脉');
        if (f.t >= f.dur) G.effects.splice(i, 1);
      } else if (f.type === 'stop') {
        if (f.t >= f.dur) {
          G.enemies.forEach(function (e) {
            if (e.dead) return;
            e.frozenT = 0; e.stun = 0;
            G.skillDamage(e, f.power || 3);
          });
          G.fxNova(G.player.x, G.player.y, 520, '#9fd2ff');
          G.flash(0.22, '#cfe9ff'); G.shake(12); G.sfx('boom');
          G.toast('时间恢复 · 冻结破碎');
          G.effects.splice(i, 1);
        }
      } else if (f.type === 'delay') {
        if (f.t >= f.delay) { G.effects.splice(i, 1); try { f.fn(); } catch (err) {} }
      } else if (f.type === 'burst' || f.type === 'sigil' || f.type === 'trail' || f.type === 'snipehit' || f.type === 'soulcut') {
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
      // 任意提前 return（stun / 隐身 / 特殊动作）之前先夹回房间，防止怪被推出场外导致波次永远清不掉
      if (!isFinite(e.x) || !isFinite(e.y)) { e.x = G.room.arena.x; e.y = G.room.arena.y; }
      e.x = clamp(e.x, 34 + e.r, G.room.w * T - 34 - e.r);
      e.y = clamp(e.y, 34 + e.r, G.room.h * T - 34 - e.r);
      e.t += dt;
      e.atkT = e.windup; e.atkDur = e.mon.windup || 0.6;
      if (e.flash > 0) e.flash -= dt;
      if (e.marked) { e.markT -= dt; if (e.markT <= 0) e.marked = false; }
      // 冰霜层数：离开暴风雪后保留 6s（Lv5 10s），随后每秒散 2 层
      if (e.frostStacks > 0) {
        e.frostT = (e.frostT || 0) - dt;
        if (e.frostT <= 0) { e.frostStacks = Math.max(0, e.frostStacks - 2); e.frostT = 1; }
      }
      // DoT（灼烧/中毒/流血）统一按 0.5s 汇总结算：伤害累加，到期一次性扣血 + 一次飘字 + 一次闪白
      var _dotDmg = 0, _dotKind = 0;
      if (e.burnT > 0) { e.burnT -= dt; _dotDmg += e.burnDps * dt; _dotKind |= 1; }
      if (e.poisonT > 0) { e.poisonT -= dt; _dotDmg += e.poisonDps * (e.poisonStacks || 1) * dt; _dotKind |= 2; }
      if (e.bleedT > 0) { e.bleedT -= dt; _dotDmg += e.bleedDps * dt; _dotKind |= 4; }
      if (e.poisonT <= 0 && e.poisonStacks) e.poisonStacks = 0;
      if (_dotDmg > 0) {
        e.dotAcc = (e.dotAcc || 0) + _dotDmg;
        if (e.dotNext == null) e.dotNext = 0.5 * (0.7 + Math.random() * 0.6);
      }
      if (e.dotAcc > 0) {
        e.dotNext -= dt;
        var _dotAlive = e.burnT > 0 || e.poisonT > 0 || e.bleedT > 0;
        if (e.dotNext <= 0 || !_dotAlive) {
          var _acc = e.dotAcc;
          e.dotAcc = 0; e.dotNext = 0.5;
          G.hitEnemy(e, _acc, { silent: true, dotTick: true, dotKind: _dotKind });
        }
      }
      if (e.frozenT > 0) { e.frozenT -= dt; if (e.frozenT <= 0) e.frozenT = 0; return; }
      if (e.freezeT > 0) {
        e.freezeT -= dt;
        if (e.freezeT <= 0) {
          e.freezeT = 0;
          if (G.run.flags.freezeamp) {
            G.skillDamage(e, 1.0 + 0.5 * (G.run.flags.freezeamp || 0), { silent: true });
            G.fxNova(e.x, e.y, 70, '#bfe6ff');
            G.text(e.x, e.y - e.r - 36, '解冻破碎', '#9fd8ff', 13);
          }
        }
        return;
      }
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
      var wantA = Math.atan2(dy, dx);
      if (e.mon.frontBlock) {
        // 盾卫转身有延迟：约 0.5s 转半圈，绕后能打出破绽
        if (e.faceA == null) e.faceA = wantA;
        var dA = Math.atan2(Math.sin(wantA - e.faceA), Math.cos(wantA - e.faceA));
        var stepA = Math.PI * 2 * dt;
        e.faceA += Math.max(-stepA, Math.min(stepA, dA));
        e.faceX = Math.cos(e.faceA); e.faceY = Math.sin(e.faceA);
      } else if (Math.abs(dx) + Math.abs(dy) > 1) { e.faceX = dx / d; e.faceY = dy / d; }
      if (e.boss) return updateBoss(e, dt);
      if (e.mon.kind === 'ranged') updateRanged(e, dt, d, dx, dy);
      else if (e.mon.kind === 'support') updateSupport(e, dt, d);
      else if (e.mon.kind === 'burster') updateBurster(e, dt, d, dx, dy);
      else {
        // 近战/坦克/自爆/ erratic
        if (D.monSpecial && D.monSpecial(G, e, dt, d, dx, dy)) return;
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
              if (dd2 <= reach + 16 && df2 <= 0.95) { G.damagePlayer(e.atk, e); e.landed = 0.2; }
              else G.text(e.x, e.y - e.r - 30, '落空', '#9fd6ff', 12);
            } else if (dd2 <= (e.hitR || e.r + 34)) {
              G.damagePlayer(e.atk, e); e.landed = 0.2;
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
  }

  function updateRanged(e, dt, d, dx, dy) {
    var p = G.player;
    if (D.monSpecial && D.monSpecial(G, e, dt, d, dx, dy)) return;
    if (d > 240) { e.x += dx / d * e.spd * dt; e.y += dy / d * e.spd * dt; }
    else if (d < 160) { e.x -= dx / d * e.spd * 0.6 * dt; e.y -= dy / d * e.spd * 0.6 * dt; }
    if (d < 360 && e.cd <= 0) {
      e.windup += dt;
      e.aimA = Math.atan2(dy, dx); e.aimT = Math.min(1, e.windup / (e.mon.windup || 0.9));
      if (e.windup >= (e.mon.windup || 0.9)) {
        e.windup = 0; e.cd = e.mon.cd || 2;
        var aspd = G.arrowSpeed();
        G.shots.push({
          x: e.x, y: e.y, vx: dx / d, vy: dy / d, a: Math.atan2(dy, dx),
          dmg: e.atk, life: 420 / aspd, speed: aspd, enemy: true, kind: 'enemy_arrow', hit: {}, pierce: 0
        });
        e.aimT = 0;
      }
    }
  }
  function updateSupport(e, dt, d) {
    var p = G.player;
    if (D.monSpecial && D.monSpecial(G, e, dt, d, 0, 0)) return;
    if (d < 220) { e.x -= (p.x - e.x) / d * e.spd * dt; e.y -= (p.y - e.y) / d * e.spd * dt; }
    if (e.cd <= 0) {
      e.cd = 6;
      var t = G.spawnMonster('slime', false);
      t.x = e.x + rnd(-30, 30); t.y = e.y + rnd(-30, 30);
      G.fxRing(e.x, e.y, 30, '#b98cff');
    }
  }
  function updateBurster(e, dt, d, dx, dy) {
    var p = G.player;
    if (D.monSpecial && D.monSpecial(G, e, dt, d, dx, dy)) return;
    if (e.fuse > 0) {
      e.fuse -= dt;
      if (e.fuse <= 0) {
        e.explodedSelf = true;
        G.explode(e.x, e.y, (e.mon.boom || 70) * 1.15, e.atk * 3.2, { playerOnly: true });
        if (!e.dead) G.killEnemy(e);
      }
      return;
    }
    var reach = e.r + p.r + 34;
    if (d > reach) { e.x += dx / d * e.spd * dt; e.y += dy / d * e.spd * dt; }
    else { e.fuse = 0.6; G.sfx('fuse'); }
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
      e.phaseName = e.proto.phaseNames ? e.proto.phaseNames[phase - 1] : '';
      if (phase >= 2 && !e.fieldDone && G.run.layer >= 3 && e.proto.field) spawnBossField(e);
      G.toast('『' + e.name + '』进入第 ' + phase + ' 阶段' + (e.phaseName ? ' · ' + e.phaseName : ''));
      G.shake(12);
    }
    e.invuln = Math.max(0, e.invuln - dt);
    if (e.castT > 0) {
      e.castT -= dt;
      if (e.castT <= 0) { var cm = e.castMove; e.castMove = null; resolveBossCast(e, cm); }
      return;
    }
    if (e.tele > 0) {
      e.tele -= dt;
      if (e.tele <= 0) G.bossStrike(e);
      return;
    }
    if (e.chargeT > 0) {
      e.chargeT -= dt;
      e.x += e.cvx * (e.chargeSpd || 620) * dt; e.y += e.cvy * (e.chargeSpd || 620) * dt;
      if (d < e.r + p.r + 8 && !e.hitCharge) { e.hitCharge = true; G.damagePlayer(e.atk + 6, e); }
      e.x = clamp(e.x, 34 + e.r, G.room.w * T - 34 - e.r);
      e.y = clamp(e.y, 34 + e.r, G.room.h * T - 34 - e.r);
      return;
    }
    var can = e.moves.slice();
    if (e.phase === 3 && G.run.layer <= 2) {
      can = can.slice().sort(function () { return G.run.rng() - 0.5; });
      ['bullet', 'rain', 'bonefan'].forEach(function (m) { if (can.indexOf(m) < 0) can.push(m); });
      e.p3moves = can.slice();
    }
    var tw = (G.run.layer === 2 ? 0.85 : 1);
    /* v0.4：Boss 出手节奏随层加快；L7 约为 L1 的 0.55 倍间隔 */
    var tempo = Math.max(0.55, 0.82 - 0.05 * (G.run.layer - 1));
    e.cds = e.cds || {};
    for (var mk in e.cds) { if (e.cds[mk] > 0) e.cds[mk] -= dt; }
    function mv(name, cdv) { if ((e.cds[name] || 0) > 0) return false; e.cds[name] = cdv * tempo; return true; }
    if (can.indexOf('slam') >= 0 && d < 160 && mv('slam', 2.6)) {
      e.tele = 0.75 * tw; e.teleType = 'slam'; e.teleR = 130;
      return;
    }
    if (can.indexOf('charge') >= 0 && d > 120 && d < 700 && mv('charge', 3.0)) {
      /* 冲锋：方向带随机抖动、速度/时长每次不同，落点不再贴脸 */
      var cAng = Math.atan2(p.y - e.y, p.x - e.x) + (G.run.rng() - 0.5) * 0.7;
      e.tele = 0.5 * tw * (0.85 + G.run.rng() * 0.3); e.teleType = 'charge';
      e.cvx = Math.cos(cAng); e.cvy = Math.sin(cAng);
      e.chargeSpd = 620 * (0.9 + G.run.rng() * 0.3);
      e.chargeDur = 0.32 + G.run.rng() * 0.3;
      return;
    }
    if (can.indexOf('summon') >= 0 && !e.summonDone && pct < 0.5) {
      e.summonDone = true; G.bossCast(e, 'summon'); return;
    }
    if (can.indexOf('blink') >= 0 && mv('blink', 6.5)) {
      if (d > 170) { e.pullT = 1.1; G.toast('『' + e.name + '』牵引虚空'); }
      else { bossBlink(e); }
      return;
    }
    if (can.indexOf('bullet') >= 0 && mv('bullet', 5)) { bossBullet(e); return; }
    if (can.indexOf('rain') >= 0 && mv('rain', 6)) { G.bossCast(e, 'rain'); return; }
    if (can.indexOf('bonefan') >= 0 && mv('bonefan', 4.5)) { bossFan(e); return; }
    if (can.indexOf('homing') >= 0 && mv('homing', 3.4)) { bossHoming(e); return; }
    if (can.indexOf('quake') >= 0 && d < 430 && mv('quake', 5)) { bossQuake(e); return; }
    if (can.indexOf('laser') >= 0 && mv('laser', 6.5)) { G.bossCast(e, 'laser'); return; }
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
      e.chargeT = e.chargeDur || 0.42; e.hitCharge = false;
    }
    e.teleType = null;
  };

  G.bossCast = function (e, name) {
    e.castMove = name; e.castT = 1.4; e.castD = 0; e.castNeed = e.max * 0.08;
    e.cds = e.cds || {};
    G.fxRing(e.x, e.y, e.r + 14, '#ffd479');
  };
  G.bossInterrupt = function (e) {
    if (!e.castMove) return;
    e.castMove = null; e.castT = 0; e.stun = 1.8;
    G.text(e.x, e.y - e.r - 40, '打断！', '#ffd479', 18);
    G.fxNova(e.x, e.y, 70, '#ffd479');
    G.shake(8); G.sfx('crit');
    G.toast('打断成功 · 硬直 1.8s');
  };
  function resolveBossCast(e, name) {
    if (name === 'summon') {
      /* v0.4：召唤池随层扩展——不再只有史莱姆 */
      var L = G.run.layer;
      var pool = ['slime', 'slime2'];
      if (L >= 2) pool.push('bat');
      if (L >= 3) pool.push('skeleton');
      if (L >= 4) pool.push('gargoyle', 'burster');
      var n = 3 + (L >= 5 ? 1 : 0);
      for (var i = 0; i < n; i++) {
        var t = pool[Math.floor(G.run.rng() * pool.length)];
        var m = G.spawnMonster(t, false);
        m.x = e.x + rnd(-70, 70); m.y = e.y + rnd(-70, 70);
      }
      G.toast('『' + e.name + '』召唤了仆从');
    } else if (name === 'rain') { bossRain(e); }
    else if (name === 'laser') { bossLaser(e); }
  }
  function spawnBossField(e) {
    e.fieldDone = true;
    var f = e.proto.field, a = G.room.arena;
    G.effects.push({ type: 'hazard', x: a.x + (G.run.rng() - 0.5) * a.r, y: a.y + (G.run.rng() - 0.5) * a.r, r: 120, dps: e.atk * 0.22, dur: 9999, t: 0, color: f.color, name: f.name });
    G.toast('场地 · ' + f.name);
    G.shake(10);
  }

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
    G.effects.push({ type: 'beam', x: e.x, y: e.y, aim: Math.atan2(p.y - e.y, p.x - e.x), len: 640, width: 16, dur: 1.2, dps: e.atk * 1.8, t: 0, enemyBeam: true, src: e });
  }

  /* ---------------- 刷怪 ---------------- */
  function updateSpawns(dt) {
    if (!G.curWave) return;
    if (G.curWave.previewT > 0) { G.curWave.previewT -= dt; return; }
    if (G.curWave.spawned < G.curWave.total) {
      G.spawnTimer -= dt;
      if (G.spawnTimer <= 0) {
        G.spawnTimer = 0.72;
        G.curWave.spawned++;
        var pool = G.monsterPool();
        var w = G.curWave;
        var type = (w.theme && w.theme.kinds && w.theme.kinds.length)
          ? w.theme.kinds[Math.floor(G.stageRng() * w.theme.kinds.length)]
          : pool[Math.floor(G.stageRng() * pool.length)];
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
    var reviving = (G.effects || []).some(function (f) { return f.type === 'revive'; });
    var waveDone = !G.curWave || G.curWave.spawned >= G.curWave.total;
    var hasMoreWaves = G.waveQueue && G.waveIdx < G.waveQueue.length - 1;
    if (alive === 0 && waveDone && !reviving) {
      G.pendingT += dt;
      if (G.pendingT > 2.5) { G.pendingT = 0; G.stageCleared(); return; }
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
      run.talentPoints = (run.talentPoints || 0) + 1;
      run.gold += 220;
      var bTier = Math.min(3, run.layer);
      var bPool = D.itemsOf(run.cls).filter(function (it) { return it.tier <= bTier; });
      if (bPool.length) { var bPick = bPool[Math.floor(G.stageRng() * bPool.length)]; D.equip(run, bPick); G.toast('守层者掉落：' + bPick.name); }
      run.hp = Math.min(run.stats.hpMax, G.player.hp + run.stats.hpMax * 0.3);
      D.saveRun(run);
      if (run.layer >= 7) {
        var meta = D.loadMeta();
        meta.clears = (meta.clears || 0) + 1; meta.bestLevel = Math.max(meta.bestLevel || 0, 7);
        meta.totalKills += run.kills; meta.bestKills = Math.max(meta.bestKills || 0, run.kills);
        meta.bestByClass[run.cls] = 7; D.saveMeta(meta); D.deleteSave(run.id);
        G.state = 'clear'; D.UI.showClear(); return;
      }
      run.lastStage = { type: 'Boss', kills: run.kills, time: D.fmtTime(run.elapsed || 0) };
      run.layer += 1; run.stage = 0;
      D.genLayer(run);
      G.state = 'interlude';
      D.UI.showInterlude();
      return;
    }
    run.hp = G.player.hp;
    run.lastStage = { type: (G.stageType || 'battle') === 'elite' ? '精英' : '战斗', kills: run.kills, time: D.fmtTime(run.elapsed || 0) };
    run.skillPoints += 1;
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
    G.state = 'interlude';
    D.UI.showInterlude();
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
      run.talentPoints = (run.talentPoints || 0) + 1;
      run.expNeed = D.expNeed(run.level);
      D.recalc(run);
      G.player.hpMax = run.stats.hpMax;
      G.player.hp = Math.min(run.stats.hpMax, G.player.hp + 20);
      G.text(G.player.x, G.player.y - 52, '+1 天赋点', '#ffd479', 12);
      G.sfx('level');
      D.saveRun(run);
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
    if (!(G.levelChoices || []).some(function (t) { return t.id === id; })) return;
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
    var log = G.dmgLog || {};
    var total = 0;
    for (var lk in log) total += log[lk];
    var top = Object.keys(log).map(function (k) { return { label: k, n: log[k] }; })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
    G.deathInfo = {
      killer: G.lastHit ? G.lastHit.label : '未知',
      top: top,
      total: total
    };
    G.state = 'dead';
    var meta = D.loadMeta();
    meta.runs++; meta.totalKills += run.kills;
    if (run.layer > meta.bestLevel) meta.bestLevel = run.layer;
    if (run.kills > meta.bestKills) meta.bestKills = run.kills;
    meta.bestByClass[run.cls] = Math.max(meta.bestByClass[run.cls] || 0, run.layer);
    meta.deathBy = meta.deathBy || {};
    if (G.deathInfo && G.deathInfo.killer) meta.deathBy[G.deathInfo.killer] = (meta.deathBy[G.deathInfo.killer] || 0) + 1;
    D.saveMeta(meta);
    run.dead = { layer: run.layer, stage: run.stage, retries: (run.retries || 0) };
    run.retries = (run.retries || 0) + 1;
    D.saveRun(run);
    D.UI.showDead();
  };

  G.retryStage = function () {
    var run = G.run, cp = run.checkpoint;
    if (!cp) return false;
    var snap = Object.assign({}, cp, { seed: run.seed, cls: run.cls, schemaVersion: D.SCHEMA || 4 });
    var next = D.loadSave({ id: run.id, data: snap });
    next.dead = run.dead; next.retries = run.retries;
    next.checkpoint = cp;
    G.run = next;
    G.player = makePlayer(G.run);
    G.enterStage(cp.stage, true);
    G.state = 'play';
    D.UI.show('play');
    D.UI.renderHud();
    return true;
  };

  G.abandon = function () {
    D.deleteSave(G.run.id);
    G.state = 'title';
    D.UI.showTitle();
  };

  G.exitToTitle = function () {
    if (G.run) { try { D.saveRun(G.run); } catch (e) {} }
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
  /* ---------------- 施法系统：按住预览 → 松开释放 ----------------
     mode: self 自身 / cone 扇形 / dir 方向 / ground 落点 / lock 锁定 / channel 吟唱 */
  G.castFailToast = function (id) {
    var sk = D.SKILL_MAP[id];
    if (!sk) return;
    if (!G.run.unlocked[id]) G.toast('『' + sk.name + '』尚未激活 · 按 K 分配技能点');
    else if ((G.cds[id] || 0) > 0) G.toast(sk.name + ' 冷却中 ' + Math.ceil(G.cds[id]) + 's');
    else if (sk.hpCost) G.toast('生命不足，无法施放');
    else if (D.skillCost(G, sk) > G.player.res) G.toast('资源不足（' + Math.ceil(G.player.res) + ' / ' + Math.ceil(D.skillCost(G, sk)) + '）');
    else G.toast('现在无法施放');
  };

  G.beginCast = function (slot) {
    if (G.state !== 'play' || !G.player) return;
    var id = G.run.loadout[slot];
    if (!id) return;
    var sk = D.SKILL_MAP[id];
    if (!sk) return;
    var p = G.player;
    // 吟唱中再按同一个键：主动取消，退还 50% 资源
    if (p.channel && p.channel.id === id) {
      var refund = (D.skillCost(G, sk) || 0) * 0.5;
      p.channel = null;
      p.res = Math.min(G.stats().resMax, p.res + refund);
      G.cds[id] = 2;
      G.toast('吟唱取消');
      return;
    }
    if (p.channel) { G.toast('吟唱中不能施法'); return; }
    if (G.aiming) {
      var same = G.aiming.slot === slot;
      G.aiming = null;
      if (same) return;
    }
    if (!D.canCast(G, id)) { G.castFailToast(id); return; }
    var mode = sk.mode || 'self';
    var mw = G.mouseWorld || { x: p.x + Math.cos(p.aim) * 200, y: p.y + Math.sin(p.aim) * 200 };
    if (mode === 'channel' || sk.instant) {
      D.castSkill(G, id, 0, { x: mw.x, y: mw.y, aim: p.aim, target: null });
      return;
    }
    G.aiming = { slot: slot, id: id, s: sk, mode: mode, x: mw.x, y: mw.y, aim: p.aim, target: null, t: 0, over: false };
    G.updateAim(0);
    G.sfx('aim');
  };

  G.updateAim = function (dt) {
    var a = G.aiming, p = G.player;
    if (!a || !p) return;
    a.t += dt || 0;
    var mw = G.mouseWorld || { x: p.x, y: p.y };
    var maxR = a.s.castRange || a.s.dist || 520;
    var dx = mw.x - p.x, dy = mw.y - p.y, d = Math.hypot(dx, dy) || 1;
    a.over = d > maxR;
    if (a.mode === 'dir') {
      a.aim = Math.atan2(dy, dx);
      var dd = Math.min(d, maxR);
      a.x = p.x + Math.cos(a.aim) * dd;
      a.y = p.y + Math.sin(a.aim) * dd;
    } else if (a.mode === 'ground') {
      var k = Math.min(1, maxR / d);
      a.x = p.x + dx * k;
      a.y = p.y + dy * k;
    } else if (a.mode === 'self') {
      a.aim = Math.atan2(dy, dx);
      a.x = p.x; a.y = p.y; a.over = false;
    } else if (a.mode === 'cone') {
      a.aim = Math.atan2(dy, dx);
      var cd2 = Math.min(d, maxR);
      a.x = p.x + Math.cos(a.aim) * cd2;
      a.y = p.y + Math.sin(a.aim) * cd2;
    } else if (a.mode === 'lock') {
      var t = a.target;
      if (!t || t.dead) t = (G.lockTarget && !G.lockTarget.dead) ? G.lockTarget : G.nearestEnemy(p.x, p.y, 560);
      a.target = t;
      if (t) {
        a.x = t.x; a.y = t.y;
        a.aim = Math.atan2(t.y - p.y, t.x - p.x);
      }
    }
  };

  G.releaseCast = function (slot) {
    var a = G.aiming;
    if (!a || (slot && a.slot !== slot)) return;
    G.aiming = null;
    if (G.state !== 'play') return;
    if (!D.canCast(G, a.id)) { G.castFailToast(a.id); return; }
    var ctx = { x: a.x, y: a.y, aim: a.aim || G.player.aim, target: a.target, held: a.t };
    if (a.mode === 'lock') {
      if (!a.target) { G.toast('没有可锁定的目标'); return; }
      ctx.x = a.target.x; ctx.y = a.target.y;
    }
    D.castSkill(G, a.id, 0, ctx);
  };

  G.cancelCast = function () {
    if (G.aiming) { G.aiming = null; return true; }
    if (G.player && G.player.channel) {
      var ch = G.player.channel;
      G.player.channel = null;
      if (ch.s && ch.s.cost) G.player.res = Math.min(G.stats().resMax, G.player.res + D.skillCost(G, ch.s) * 0.5);
      if (G.cds && ch.id) G.cds[ch.id] = 2;
      G.toast('吟唱取消');
      return true;
    }
    return false;
  };

  G.cycleTarget = function () {
    var p = G.player;
    var list = G.enemies.filter(function (e) { return !e.dead; });
    if (!list.length) { G.toast('附近没有可锁定的目标'); return; }
    list.sort(function (a, b) { return Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y); });
    var cur = G.aiming && G.aiming.target;
    var idx = cur ? list.indexOf(cur) : -1;
    var next = list[(idx + 1) % list.length];
    G.lockTarget = next;
    if (G.aiming) { G.aiming.target = next; G.updateAim(0); }
  };

  G.castSlot = function (slot) { G.beginCast(slot); };
  G.releaseSlot = function (slot) { G.releaseCast(slot); };
  G.tryDash = function () {
    var p = G.player;
    var _c = D.CLASSES[G.run.cls] || {};
    var _dashCost = _c.dashCost || 15;
    if (G.state !== 'play' || p.dashCd > 0) return;
    if ((p.st || 0) < _dashCost) { if (G.toast) G.toast('体力不足 · 无法闪避'); return; }
    p.st = Math.max(0, (p.st || 0) - _dashCost);
    var mx = (G.keys.d ? 1 : 0) - (G.keys.a ? 1 : 0);
    var my = (G.keys.s ? 1 : 0) - (G.keys.w ? 1 : 0);
    p.dashDir = (mx || my) ? Math.atan2(my, mx) : p.aim;
    p.dashCd = 1.05 * (G.run.flags.dashcd ? 0.7 : 1); p.dashT = 0.15; p.invuln = Math.max(p.invuln, 0.18);
    if (G.aiming) G.aiming = null;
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

  G.spawnSummon = function (kind, dur, s, scale) {
    s = s || {};
    var p = G.player;
    var sx = p.x - Math.cos(p.aim) * 38, sy = p.y - Math.sin(p.aim) * 38;
    var spot = G.freeSpot(sx, sy);
    var sum = {
      kind: kind || 'clone', x: spot.x, y: spot.y, t: 0, dur: dur || 6,
      aim: p.aim, rate: (s.shot && s.shot.rate) || 0.5, power: ((s.shot && s.shot.power) || 0.6) * (scale || 1),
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
