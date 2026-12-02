/* skills.js — 技能施放与效果编排（具体伤害/特效由 game.js 的 G 提供）
   施法模式（s.mode）：self 自身 / cone 扇形 / dir 方向 / ground 落点 / lock 锁定 / channel 吟唱
   所有伤害统一走 G.skillDamage（属性 × power × (1+技能增伤) − 防御，再滚暴击）。 */
(function () {
  var D = (window.DSC = window.DSC || {});

  /* 命中 N 个目标时的额外护盾（成长系数已在 D.skillAt 里按等级算好）：
     shieldIfCur   → 当前生命的百分比（盾击 20% → 30%）
     shieldAp      → 法强的百分比（冰霜新星 150% → 250%）
     shieldIfVal>1 → 绝对点数；≤1 → 最大生命百分比 */
  function shieldIfAmt(s, st, p) {
    if (s.shieldIfCur) return (p ? p.hp : st.hpMax) * s.shieldIfCur;
    if (s.shieldAp) return (st.ap || 0) * s.shieldAp;
    var v = (s.shieldIfVal == null) ? 0.15 : s.shieldIfVal;
    return v > 1 ? v : st.hpMax * v;
  }

  function aimPoint(G, p, maxDist, aim) {
    var mw = G.mouseWorld;
    var x = mw ? mw.x : p.x + Math.cos(aim) * 220;
    var y = mw ? mw.y : p.y + Math.sin(aim) * 220;
    var dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    if (d > maxDist && d > 0.001) { x = p.x + dx / d * maxDist; y = p.y + dy / d * maxDist; }
    return { x: x, y: y };
  }

  /* 吟唱结束：在准心投送法术 */
  D.resolveChannel = function (G, ch) {
    var s = ch.s, p = G.player;
    if (!s || !p) return;
    var pt = { x: ch.x, y: ch.y };
    if (s.id === 'm_fireball') {
      G.effects.push({
        type: 'fireball', x: pt.x, y: pt.y, r: s.radius || 105, power: s.power * ch.scale,
        burn: s.burn, burnDur: s.burnDur, t: 0, delay: 0.22, fired: false, t2: 0
      });
      G.sfx('cast_heavy');
    } else {
      G.effects.push({ type: 'blast', x: pt.x, y: pt.y, r: s.radius || 90, coef: s.power * ch.scale, magic: true, t: 0, delay: 0.1, fired: false, t2: 0, aim: p.aim });
    }
  };

  /* 技能实际耗资：基础耗资 × 元素共鸣等 buff 的 costMul × 超载惩罚 */
  D.skillCost = function (G, s) {
    if (typeof s === 'string') s = D.SKILL_MAP[s];
    if (!s || s.hpCost) return 0;
    var st = G.stats ? G.stats() : (G.run.stats || {});
    var mul = (st.costMul != null ? st.costMul : 1) * (G.run.flags.overload ? 1.2 : 1);
    return Math.max(0, (s.cost || 0) * mul);
  };

  function cost(G, s) {
    var p = G.player;
    if (G.cheatNores) return null;
    if (s.hpCost) {
      var c = p.hp * s.hpCost;
      if (p.hp - c < 1) return '生命不足';
      p.hp -= c;
      return null;
    }
    var _cost = D.skillCost(G, s);
    if (_cost > 0 && !(G.run.flags.freecast15 && Math.random() < 0.15)) {
      if (p.res < _cost) return '资源不足';
      p.res -= _cost;
    }
    return null;
  }

  D.canCast = function (G, id) {
    var s = D.SKILL_MAP[id];
    if (!s) return false;
    if (G.player && G.player.channel) return false;
    if (!G.run.unlocked[id]) return false;
    if ((G.cds[id] || 0) > 0 && !G.cheatNocd) return false;
    if (s.hpCost) { if (G.player.hp * s.hpCost >= G.player.hp - 1) return false; }
    else if (!G.cheatNores && G.player.res < D.skillCost(G, s) && !G.run.flags.freecast15) return false;
    return true;
  };

  function kindOf(s) { return s.vis === 'arcane' ? 'orb' : (s.vis === 'axe' ? 'axe' : 'arrow'); }

  // 音效按技能类型分配，不再是所有技能共用 cast
  var TYPE_SFX = {
    nova: 'boom', arc: 'slash_heavy', dash: 'dash', buff: 'holy', shield: 'holy', dot: 'fire',
    shot: 'bow_heavy', trap: 'pop', chain: 'thunder', meteor: 'boom', beam: 'cast_heavy',
    zone: 'quake', rain: 'bow', summon: 'shadow', blink: 'shadow', mark: 'aim',
    stance: 'holy', stop: 'time', channel: 'fire', icefall: 'ice'
  };

  D.castSkill = function (G, id, echoScale, ctx) {
    var s = D.SKILL_MAP[id];
    if (!s) return false;
    if (!echoScale && !D.canCast(G, id)) return false;
    if (!echoScale) {
      var err = cost(G, s);
      if (err) { G.toast(err); return false; }
      if (s.gainRes) G.gainRes(s.gainRes);
      var _cdr = Math.min(0.85, (G.stats().cdrPct || 0));
      G.cds[id] = G.cheatNocd ? 0 : s.cd * (1 - _cdr);
    }
    ctx = ctx || {};
    var lv = G.run.skillLv[id] || 1;
    // 成长曲线统一由 data.js 计算；技能可用 grow 覆盖（默认 +15%/级）
    var mult = D.skillMult ? D.skillMult(s, lv) : 1;
    var scale = (echoScale || 1) * mult;
    // 蓄力类：按住时间不足时按 0.6~1.0 缩放
    if (ctx.held && s.charge) {
      var hr = Math.min(1, ctx.held / s.charge);
      scale *= (s.type === 'shot') ? (0.7 + 0.7 * hr) : (0.6 + 0.4 * hr);
    }
    // 等级 → 机制成长（半径 / 持续 / 数量 / 控制时长），返回副本，不污染技能表
    s = D.skillAt ? D.skillAt(s, lv) : s;
    var p = G.player;
    var _st = G.stats();
    if (_st.radiusPct) {
      ['radius', 'r', 'r1', 'r2', 'width'].forEach(function (k) { if (typeof s[k] === 'number') s[k] *= (1 + _st.radiusPct); });
    }
    if (G.run.flags.arcanesurge) {
      scale *= (1 + G.run.flags.arcanesurge * (p.surge || 0));
      p.surge = Math.min(5, Math.floor((s.cost || 0) / 10));
    }
    var aim = (ctx.aim != null) ? ctx.aim : p.aim;
    var pt = (ctx.x != null) ? { x: ctx.x, y: ctx.y } : aimPoint(G, p, s.castRange || s.range || 520, aim);
    var target = ctx.target || null;
    var base = G.skillBase();

    switch (s.type) {
      case 'nova': {
        var list = G.enemiesInRadius(p.x, p.y, s.radius);
        list.forEach(function (e) {
          G.skillDamage(e, s.power * scale);
          if (s.knock) G.knock(e, s.knock, aim);
          if (s.stun) G.status(e, 'stun', s.stun);
          if (s.freeze) G.status(e, 'freeze', s.freeze);
          if (s.slow) G.status(e, 'slow', s.slowDur || 3, s.slow);
        });
        if (s.shieldIf && list.length >= s.shieldIf) {
          G.shield(shieldIfAmt(s, G.stats(), p), 6);
          G.text(p.x, p.y - 46, '护盾', '#7fd0ff', 13);
        }
        G.fxSlash(p.x, p.y, 0, s.radius, 360, s.slow ? '#bfe6ff' : '#ffe6a8');
        G.fxNova(p.x, p.y, s.radius, s.slow ? '#8fd4ff' : '#ffd479');
        G.fxBurst(p.x, p.y, 10, s.slow ? '#bfe6ff' : '#ffd479', 140);
        G.fxSigil(p.x, p.y, s.radius * 0.8, s.slow ? '#7fd0ff' : '#ffcf7a', 0.5);
        if (s.field) {
          G.effects.push({
            type: 'zone', x: p.x, y: p.y, r: s.radius, power: s.field * scale, dur: s.fieldDur || 2,
            tick: 0.5, t: 0, slow: s.slow || 0, vis: 'quake'
          });
        }
        G.shake(6); G.hitStop(0.04);
        break;
      }
      case 'arc': {
        var list2 = G.enemiesInArc(p.x, p.y, aim, s.range, s.arc || 100);
        list2.forEach(function (e) {
          var pw = s.power;
          if (s.powerLow && e.hp / e.max < (s.lowPct || 0.35)) pw = s.powerLow;
          if (s.executePct && e.hp / e.max < s.executePct) {
            var cap = e.boss ? e.max * (s.bossCap || 0.15) : 1e9;
            G.skillDamage(e, 0, { fixed: Math.min(e.hp, cap) });
            G.text(e.x, e.y - e.r - 30, '斩杀', '#ff6a4d', 16);
          } else {
            var bonus = (s.vsCut && e.defCutT > 0) ? (1 + s.vsCut) : 1;
            G.skillDamage(e, pw * scale * bonus);
          }
          if (s.stun) G.status(e, 'stun', s.stun);
          if (s.debuff) { e.defCut = s.debuff.defPct; e.defCutT = s.debuff.dur; }
        });
        if (s.shieldIf && list2.length >= s.shieldIf) G.shield(shieldIfAmt(s, G.stats(), p), 6);
        // 扇形刀光：按技能区分配色与表现，不再四个技能共用一套
        var ax = Math.cos(aim), ay = Math.sin(aim);
        var arcs = {
          w_soulcut: { col: '#fff6d8', core: '#ffe6a8', dur: 0.55, layers: 3, cracks: 9, shake: 14, stop: s.charge ? 0.11 : 0.07, flash: 0.14, big: true },
          w_bash: { col: '#ffe9c4', core: '#ffd79a', dur: 0.34, layers: 1, cracks: 0, shake: 9, stop: 0.05, flash: 0.06 },
          w_break: { col: '#ffb08a', core: '#ffdcc4', dur: 0.36, layers: 2, cracks: 4, shake: 10, stop: 0.05, flash: 0.08 },
          w_execute: { col: '#ff8a6a', core: '#ffd0b8', dur: 0.42, layers: 2, cracks: 6, shake: 12, stop: 0.07, flash: 0.10 }
        };
        var av = arcs[s.id] || { col: '#fff6d8', core: '#ffe6a8', dur: 0.42, layers: 1, cracks: 2, shake: 10, stop: 0.06, flash: 0.08 };
        G.effects.push({
          type: 'soulcut', x: p.x, y: p.y, aim: aim, range: s.range, arc: s.arc || 100,
          t: 0, dur: av.dur, col: av.col, core: av.core, layers: av.layers, cracks: av.cracks
        });
        G.fxSlash(p.x, p.y, aim, s.range, (s.arc || 100) * 0.94, av.core);
        G.fxBurst(p.x + ax * s.range * 0.45, p.y + ay * s.range * 0.45, av.layers >= 2 ? 12 : 6, av.core, 190);
        if (av.layers >= 3) G.fxBurst(p.x + ax * s.range * 0.85, p.y + ay * s.range * 0.85, 9, '#fff2cf', 150);
        G.shake(av.shake); G.hitStop(av.stop); G.flash(av.flash, av.col);
        break;
      }
      case 'dash': {
        var dir = s.back ? aim + Math.PI : aim;
        G.startDash(dir, s.dist, { power: s.power ? s.power * scale : 0, knock: s.knock, dr: s.dr, invuln: s.invuln || 0.16 });
        G.fxSlash(p.x, p.y, aim, s.dist, 26, '#cfe4ff');
        if (s.endR) {
          var ex = p.x + Math.cos(dir) * s.dist, ey = p.y + Math.sin(dir) * s.dist;
          G.after(0.16, function () {
            G.fxNova(ex, ey, s.endR, '#ffd479');
            G.enemiesInRadius(ex, ey, s.endR).forEach(function (e) { G.skillDamage(e, s.power * scale * 0.4); });
            G.shake(8); G.hitStop(0.05);
          });
        }
        if (s.shot) {
          G.after(0.12, function () {
            for (var i = 0; i < (s.shot.count || 1); i++) {
              G.shotsFrom(G.player.x, G.player.y, aim, 0, 1, 0, 'arrow', s, { power: s.shot.power * scale, scale: scale });
            }
          });
        }
        break;
      }
      case 'buff': {
        G.addBuff(s.buff, s.dur, scale, s);
        if (s.buff && s.buff.nextHit) { p.nextHit = s.buff.nextHit * scale; p.nextHitT = s.dur + 6; }
        if (s.buff && s.buff.killExtend) { /* 由 addBuff 记录 */ }
        G.fxSigil(p.x, p.y, 52, '#ffcf7a', 0.8);
        G.fxNova(p.x, p.y, 46, '#ffd479');
        G.fxBurst(p.x, p.y, 10, '#ffcf7a', 90);
        if (s.buff && s.buff.undying) G.flash(0.25, '#ff5a3c');
        break;
      }
      case 'shield': {
        G.shield(G.stats().hpMax * s.shield * (1 + (G.run.stats.shieldPct || 0)) * scale, s.dur,
          { breakInvuln: s.breakInvuln || 0, resOnHit: s.resOnHit || 0, dr: s.dr || 0 });
        G.fxSigil(p.x, p.y, 46, '#7fd0ff', s.dur * 0.6);
        G.fxRing(p.x, p.y, 26, '#7fd0ff');
        G.fxBurst(p.x, p.y, 8, '#bfe6ff', 80);
        break;
      }
      case 'channel': {
        p.channel = { id: id, s: s, scale: scale, t: 0, dur: s.channel || 1.5, x: pt.x, y: pt.y };
        if (p.charging) { p.charging = false; p.charge = 0; }
        G.fxSigil(p.x, p.y, 40, '#ff9a3c', (s.channel || 1.5) + 0.1);
        G.sfx('cast');
        break;
      }
      case 'icefall': {
        var n = s.spikes || 5, list3 = [];
        for (var ii = 0; ii < n; ii++) {
          var inz = G.enemies.filter(function (e) { return !e.dead && Math.hypot(e.x - pt.x, e.y - pt.y) <= (s.radius || 120); });
          var tgt = inz.length ? inz[Math.min(ii, inz.length - 1)] : null;
          var sdx, sdy;
          if (tgt && Math.random() < 0.75) {
            var ta = Math.random() * D.TAU, trr = Math.random() * (s.spikeR || 44) * 0.4;
            sdx = tgt.x - pt.x + Math.cos(ta) * trr;
            sdy = tgt.y - pt.y + Math.sin(ta) * trr;
          } else {
            var ang = Math.random() * D.TAU, rad = Math.sqrt(Math.random()) * (s.radius || 120);
            sdx = Math.cos(ang) * rad; sdy = Math.sin(ang) * rad;
          }
          list3.push({ dx: sdx, dy: sdy, r: s.spikeR || 44, delay: 0.14 + ii * 0.12, done: false });
        }
        G.fxSigil(pt.x, pt.y, s.radius || 120, '#9fd8ff', 0.7);
        G.effects.push({
          type: 'icefall', x: pt.x, y: pt.y, r: s.radius || 120, power: s.power * scale,
          spikes: list3, slow: s.slow, slowDur: s.slowDur, repeatDecay: s.repeatDecay || 0, t: 0, dur: 0.14 + n * 0.12 + 0.5
        });
        G.sfx('ice');
        break;
      }
      case 'shot': {
        if (s.charge && !ctx.held) {
          G.chargeShot = { id: id, t: s.charge, s: s, scale: scale };
          G.sfx('cast');
          break;
        }
        var cnt = s.count || 1;
        var kind = kindOf(s);
        var opts = { power: s.power * scale, scale: scale, snipe: !!s.charge };
        if (s.stagger && cnt > 1) {
          for (var si = 0; si < cnt; si++) {
            (function (idx) {
              G.after(idx * s.stagger, function () {
                if (!G.player) return;
                var off = (idx - (cnt - 1) / 2) * (s.spread || 0) * Math.PI / 180;
                G.shotsFrom(G.player.x, G.player.y, aim + off, 0, 1, 0, kind, s, opts);
                G.fxTrail(G.player.x, G.player.y, aim, '#ffcf7a');
              });
            })(si);
          }
          G.fxSlash(p.x, p.y, aim, 40, 30, '#ffcf7a');
        } else {
          G.shotsFrom(p.x, p.y, aim, 0, cnt, s.spread || 0, kind, s, opts);
          G.fxSlash(p.x, p.y, aim, 46, s.spread ? s.spread : 26, '#ffcf7a');
        }
        break;
      }
      case 'dot': {
        var t = target || G.nearestEnemy(p.x, p.y, 560);
        if (!t) { G.toast('没有可锁定的目标'); if (!echoScale) G.cds[id] = 0; return false; }
        G.status(t, 'burn', s.dur, base * s.power * scale * (1 + (G.stats().skillDmgPct || 0)) * 0.5);
        t.burnSpread = s.spread || 0;
        t.burnSpreadMul = s.spreadTime || 0.5;
        G.fxRing(t.x, t.y, 26, '#ff9a3c');
        G.fxSigil(t.x, t.y, 40, '#ff9a3c', s.dur);
        G.sfx('fire');
        break;
      }
      case 'trap': {
        var _tm = 1 + (G.run.flags.trapmaster || 0);
        G.traps.push({
          x: pt.x, y: pt.y, r: (s.radius || 80) * _tm, t: s.dur, power: s.power * scale * _tm,
          root: s.root, arm: 0.25, maxTargets: s.maxTargets || 3
        });
        G.fxSigil(pt.x, pt.y, (s.radius || 80), '#9fe07f', s.dur);
        break;
      }
      case 'chain': {
        var first = target || G.nearestEnemy(p.x, p.y, 560);
        if (!first) { G.toast('没有可锁定的目标'); if (!echoScale) G.cds[id] = 0; return false; }
        var hit = [first], cur = first;
        var jump = function (e, k) {
          var pw = s.power * Math.pow(1 - (s.decay || 0), k);
          if (s.vsSlow && (e.slowT > 0 || e.stun > 0 || e.freezeT > 0)) pw *= (1 + s.vsSlow);
          G.skillDamage(e, pw * scale);
          G.fxBurst(e.x, e.y, 5, '#a6e3ff', 110);
        };
        jump(first, 0);
        G.fxLine(p.x, p.y, first.x, first.y, '#a6e3ff');
        for (var i = 1; i < s.count; i++) {
          // 后续跳：从当前节点选最近的、没被电过的敌人
          var next = null, best = 1e9;
          G.enemies.forEach(function (e) {
            if (hit.indexOf(e) >= 0 || e.dead) return;
            var dd = Math.hypot(e.x - cur.x, e.y - cur.y);
            if (dd < (s.radius || 200) && dd < best) { best = dd; next = e; }
          });
          if (next) {
            G.fxLine(cur.x, cur.y, next.x, next.y, '#a6e3ff');
            jump(next, i);
            hit.push(next); cur = next;
            continue;
          }
          // 没有敌人可跳：闪电反噬自己，只受该跳 10% 的伤害后终止
          var selfPw = s.power * Math.pow(1 - (s.decay || 0), i) * (s.selfJump || 0.10) * scale;
          G.fxLine(cur.x, cur.y, p.x, p.y, '#a6e3ff');
          G.fxBurst(p.x, p.y, 6, '#a6e3ff', 90);
          G.damagePlayer(selfPw * base, null, '闪电反噬');
          break;
        }
        G.shake(5);
        break;
      }
      case 'meteor': {
        var mw = s.windup || 0;
        var dropAt = { x: pt.x, y: pt.y };
        var drop = function () {
          if (!G.player) return;
          G.effects.push({ type: 'meteor', x: dropAt.x, y: dropAt.y, r: s.radius, power: s.power * scale, delay: s.delay || 0.5, t: 0 });
          G.fxSigil(dropAt.x, dropAt.y, s.radius, '#ff9a3c', s.delay || 0.5);
        };
        if (mw > 0) {
          // 立正吟唱：陨石释放期间玩家不能移动（也不能普攻），落地位置在此刻锁定
          p.castRootT = Math.max(p.castRootT || 0, mw);
          G.fxSigil(p.x, p.y, 46, '#ff9a3c', mw);
          G.fxRing(p.x, p.y, 46, '#ff9a3c');
          G.sfx('cast');
          G.after(mw, drop);
        } else {
          drop();
        }
        break;
      }
      case 'beam': {
        G.effects.push({
          type: 'beam', x: p.x, y: p.y, aim: aim, len: s.length, dur: s.dur,
          power: s.dps * 0.25 * scale, width: s.width || 10, t: 0, tickT: 0,
          delay: s.windup || 0, burnT: 0
        });
        G.fxSlash(p.x, p.y, aim, s.length, 12, '#dff1ff');
        G.fxSigil(p.x, p.y, 46, '#b98cff', (s.windup || 0) + 0.2);
        G.fxRing(p.x, p.y, 34, '#cbb2ff', 0.4);
        G.fxBurst(p.x, p.y - 12, 16, '#d7c3ff', 210);
        G.shake(9); G.flash(0.18, '#b98cff'); G.hitStop(0.05);
        break;
      }
      case 'zone': {
        var zx = s.atCursor ? pt.x : p.x, zy = s.atCursor ? pt.y : p.y;
        G.effects.push({
          type: 'zone', vis: s.vis || null, x: zx, y: zy, r: s.radius, power: s.power * scale,
          dur: s.dur, tick: s.tick, t: 0, follow: !!s.self && !s.atCursor && s.type === 'zone' && s.vis === 'blades',
          slow: s.slow || 0, frostStack: s.frostStack || 0, frostHold: s.frostStack ? 6 + (lv - 1) : 0, burst: (s.burst || 0) * scale,
          pull: s.pull || 0, spdPct: s.spdPct || 0, owner: 'player'
        });
        G.fxSigil(zx, zy, s.radius, s.slow ? '#7fd0ff' : '#b98cff', s.dur);
        break;
      }
      case 'rain': {
        var rn = { type: 'rain', dur: s.dur, tick: s.tick, t: 0, count: s.count, power: s.power * scale, slow: s.slow || 0 };
        if (s.atCursor) {
          rn.x = pt.x; rn.y = pt.y; rn.r = s.radius || 120; rn.radius = rn.r;
          G.fxRing(rn.x, rn.y, rn.r, '#ffd479');
          G.fxSigil(rn.x, rn.y, rn.r, '#ffcf7a', s.dur);
        }
        G.effects.push(rn);
        break;
      }
      case 'summon': {
        G.spawnSummon(s.kind, s.dur, s, scale);
        var sm = G.summons[G.summons.length - 1];
        if (s.burst) sm.burst = s.burst * scale;
        var scCol = (G.run.cls === 'mage') ? '#b98cff' : '#8fe3a8';
        G.fxSigil(sm.x, sm.y, 46, scCol, 0.5);
        G.fxBurst(sm.x, sm.y, 12, scCol, 150);
        G.fxRing(sm.x, sm.y, 26, scCol);
        break;
      }
      case 'blink': {
        var d = Math.min(s.dist, 420);
        var nx = p.x + Math.cos(aim) * d, ny = p.y + Math.sin(aim) * d;
        var spot = G.freeSpot(nx, ny);
        G.fxTrail(p.x, p.y, aim, '#b98cff');
        G.fxRing(p.x, p.y, 18, '#b98cff');
        p.x = spot.x; p.y = spot.y;
        G.fxBurst(spot.x, spot.y, 10, '#b98cff', 130);
        G.fxSigil(spot.x, spot.y, 34, '#b98cff', 0.35);
        if (s.invuln) G.statusPlayer('invuln', s.invuln);
        if (s.landPower) {
          G.enemiesInRadius(spot.x, spot.y, s.landR || 60).forEach(function (e) {
            G.skillDamage(e, s.landPower * scale);
            G.knock(e, 80, Math.atan2(e.y - spot.y, e.x - spot.x));
          });
        }
        if (s.shot) G.shotsFrom(p.x, p.y, aim, 0, 1, 0, 'arrow', s, { power: s.shot.power * scale, scale: scale });
        break;
      }
      case 'mark': {
        var mt = target || G.nearestEnemy(p.x, p.y, 560);
        if (!mt) { G.toast('没有可锁定的目标'); if (!echoScale) G.cds[id] = 0; return false; }
        G.status(mt, 'mark', s.dur, s.amp * (1 + 0.10 * (lv - 1)));
        mt.markTransfer = s.transfer || 0.5;
        G.fxRing(mt.x, mt.y - 10, 22, '#ff8f5c');
        G.fxLine(p.x, p.y, mt.x, mt.y, 'rgba(255,120,90,0.55)');
        break;
      }
      case 'stance': {
        G.stance = { t: s.dur, counter: s.counter * scale, id: id };
        G.fxRing(p.x, p.y, 30, '#ffd479');
        G.fxSigil(p.x, p.y, 30, '#ffd479', s.dur);
        break;
      }
      case 'stop': {
        var stopDur = s.dur || 6, stopBossDur = s.bossDur || 4;
        var _fz = 1 + (G.run.flags.freezeamp || 0);
        stopDur *= _fz; stopBossDur *= _fz;
        G.effects.push({ type: 'stop', t: 0, dur: stopDur, bossDur: stopBossDur, power: (s.power || 3) * scale * (1 + 0.3 * (G.run.flags.freezeamp || 0)) });
        G.enemies.forEach(function (e) {
          if (e.dead) return;
          e.frozenT = e.boss ? stopBossDur : stopDur;
          e.stun = 0;
        });
        G.addBuff({ atkSpdPct: 0.20 }, stopDur, 1, { name: '时间静止', id: id, vis: { aura: '#9fd2ff', eyes: '#cfe9ff', big: 'stop' } });
        G.flash(0.35, '#8f9bb3');
        G.fxNova(p.x, p.y, 420, '#9fd2ff');
        G.fxRing(p.x, p.y, 90, '#dff1ff', 0.7);
        G.fxRing(p.x, p.y, 260, '#9fd2ff', 0.9);
        G.fxSigil(p.x, p.y, 120, '#9fd2ff', 0.9);
        G.fxBurst(p.x, p.y - 20, 20, '#dff1ff', 260);
        G.shake(10); G.hitStop(0.08);
        G.sfx('time');
        break;
      }
      default: break;
    }

    // 咒术回响：概率二次施放
    if (!echoScale && (G.run.flags.echo || 0) > 0 && Math.random() < (G.run.flags.echo || 0.1)) {
      setTimeout(function () { D.castSkill(G, id, 0.5); }, 180);
    }
    if (s.type !== 'channel' && s.type !== 'stop') G.sfx(s.sfx || TYPE_SFX[s.type] || 'cast');
    return true;
  };
})();
