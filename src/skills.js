/* skills.js — 技能施放与效果编排（具体伤害/特效由 game.js 的 G 提供） */
(function () {
  var D = (window.DSC = window.DSC || {});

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
    var pt = aimPoint(G, p, s.range || 520, p.aim);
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

  function cost(G, s) {
    var p = G.player;
    if (s.hpCost) {
      var c = p.hp * s.hpCost;
      if (p.hp - c < 1) return '生命不足';
      p.hp -= c;
      return null;
    }
    var _cost = s.cost * (G.run.flags.overload ? 1.2 : 1);
    if (_cost > 0 && !(G.run.flags.freecast15 && Math.random() < 0.15)) {
      if (p.res < _cost) return '资源不足';
      p.res -= _cost;
    }
    return null;
  }

  D.canCast = function (G, id) {
    var s = D.SKILL_MAP[id];
    if (!s) return false;
    if (G.player && G.player.channel) return false;   // 吟唱中不能再施法
    if (!G.run.unlocked[id]) return false;
    if ((G.cds[id] || 0) > 0) return false;
    if (s.hpCost) { if (G.player.hp * s.hpCost >= G.player.hp - 1) return false; }
    else if (G.player.res < s.cost * (G.run.flags.overload ? 1.2 : 1) && !G.run.flags.freecast15) return false;
    return true;
  };

  D.castSkill = function (G, id, echoScale) {
    var base = G.skillBase ? G.skillBase() : 1;
    var s = D.SKILL_MAP[id];
    if (!s) return false;
    if (!echoScale && !D.canCast(G, id)) return false;
    if (!echoScale) {
      var err = cost(G, s);
      if (err) { G.toast(err); return false; }
      G.cds[id] = s.cd * (1 - (G.run.stats.cdrPct || 0));
    }
    var lv = G.run.skillLv[id] || 1;
    var mult = 1 + 0.15 * (lv - 1);
    var scale = (echoScale || 1) * mult;
    var p = G.player, aim = p.aim;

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
        G.fxNova(p.x, p.y, s.radius, s.slow ? '#8fd4ff' : '#ffd479');
        G.shake(4);
        break;
      }
      case 'arc': {
        var list2 = G.enemiesInArc(p.x, p.y, aim, s.range, s.arc || 100);
        list2.forEach(function (e) {
          var pw = s.power;
          if (s.powerLow && e.hp / e.max < (s.lowPct || 0.35)) pw = s.powerLow;
          if (s.executePct && e.hp / e.max < s.executePct) {
            var cap = e.boss ? e.max * (s.bossCap || 0.15) : 999999;
            G.skillDamage(e, 0, { fixed: Math.min(e.hp, cap) });
          } else G.skillDamage(e, pw * scale);
          if (s.stun) G.status(e, 'stun', s.stun);
          if (s.debuff) { e.defCut = s.debuff.defPct; e.defCutT = s.debuff.dur; }
        });
        G.fxArc(p.x, p.y, aim, s.range, s.arc || 100);
        G.shake(5);
        break;
      }
      case 'dash': {
        var dir = s.back ? aim + Math.PI : aim;
        G.startDash(dir, s.dist, { power: s.power, knock: s.knock, dr: s.dr, invuln: s.invuln });
        if (s.shot) G.shotsFrom(p.x, p.y, aim, base * s.shot.power * scale, s.shot.count || 1, 10, 'arrow');
        break;
      }
      case 'buff': {
        G.addBuff(s.buff, s.dur, scale, s);
        break;
      }
      case 'shield': {
        G.shield(G.run.stats.hpMax * s.shield * (1 + (G.run.stats.shieldPct || 0)) * scale, s.dur);
        G.fxRing(p.x, p.y, 26, '#7fd0ff');
        break;
      }
      case 'channel': {
        var cpt0 = aimPoint(G, p, s.range || 520, aim);
        p.channel = { id: id, s: s, scale: scale, t: 0, dur: s.channel || 1.5, x: cpt0.x, y: cpt0.y };
        if (p.charging) { p.charging = false; p.charge = 0; }
        G.sfx('cast');
        break;
      }
      case 'icefall': {
        var cpt1 = aimPoint(G, p, s.range || 420, aim);
        var n = s.spikes || 5, list3 = [];
        for (var ii = 0; ii < n; ii++) {
          // 优先砸在圈内敌人身上，让单体也能吃到多段
          var inz = G.enemies.filter(function (e) { return !e.dead && Math.hypot(e.x - cpt1.x, e.y - cpt1.y) <= (s.radius || 120); });
          var tgt = inz.length ? inz[Math.floor(Math.random() * inz.length)] : null;
          var sdx, sdy;
          if (tgt) {
            var ta = Math.random() * D.TAU, trr = Math.random() * (s.spikeR || 44) * 0.4;
            sdx = tgt.x - cpt1.x + Math.cos(ta) * trr;
            sdy = tgt.y - cpt1.y + Math.sin(ta) * trr;
          } else {
            var ang = Math.random() * D.TAU, rad = Math.sqrt(Math.random()) * (s.radius || 120);
            sdx = Math.cos(ang) * rad; sdy = Math.sin(ang) * rad;
          }
          list3.push({ dx: sdx, dy: sdy, r: s.spikeR || 44, delay: 0.14 + ii * 0.12, done: false });
        }
        G.effects.push({
          type: 'icefall', x: cpt1.x, y: cpt1.y, r: s.radius || 120, power: s.power * scale,
          spikes: list3, slow: s.slow, slowDur: s.slowDur, t: 0, dur: 0.14 + n * 0.12 + 0.5
        });
        G.sfx('cast');
        break;
      }
      case 'shot': {
        if (s.charge) { G.chargeShot = { id: id, t: s.charge, s: s, scale: scale }; break; }
        G.shotsFrom(p.x, p.y, aim, base * s.power * scale, s.count || 1, s.spread || 0, 'arrow', s);
        break;
      }
      case 'dot': {
        var t = G.nearestEnemy(p.x, p.y, (s.radius || 120) + 80);
        if (t) { G.status(t, 'burn', s.dur, base * s.power * scale); G.skillDamage(t, 0.2 * scale); }
        break;
      }
      case 'trap': {
        var _tm = 1 + (G.run.flags.trapmaster || 0);
        G.traps.push({ x: p.x + Math.cos(aim) * 60, y: p.y + Math.sin(aim) * 60, r: s.radius * _tm, t: s.dur, power: s.power * scale * _tm, root: s.root, arm: 0.3 });
        break;
      }
      case 'chain': {
        var first = G.nearestEnemy(p.x, p.y, 420);
        if (first) {
          var hit = [first], cur = first;
          G.skillDamage(first, s.power * scale);
          for (var i = 1; i < s.count; i++) {
            var next = null, best = 1e9;
            G.enemies.forEach(function (e) {
              if (hit.indexOf(e) >= 0 || e.dead) return;
              var dd = Math.hypot(e.x - cur.x, e.y - cur.y);
              if (dd < s.radius + 120 && dd < best) { best = dd; next = e; }
            });
            if (!next) break;
            G.fxLine(cur.x, cur.y, next.x, next.y, '#a6e3ff');
            G.skillDamage(next, s.power * scale);
            hit.push(next); cur = next;
          }
        }
        break;
      }
      case 'meteor': {
        var mx = G.mouseWorld.x, my = G.mouseWorld.y;
        G.effects.push({ type: 'meteor', x: mx, y: my, r: s.radius, power: base * s.power * scale, delay: s.delay, t: 0 });
        break;
      }
      case 'beam': {
        G.effects.push({ type: 'beam', x: p.x, y: p.y, aim: aim, len: s.length, dur: s.dur, dps: s.dps * scale, t: 0, tick: 0 });
        break;
      }
      case 'zone': {
        G.effects.push({
          type: 'zone', vis: s.vis || null, x: p.x, y: p.y, r: s.radius, power: s.power * scale,
          dur: s.dur, tick: s.tick, t: 0, follow: !!s.self, slow: s.slow || 0,
          pull: s.pull || 0, spdPct: s.spdPct || 0, owner: 'player'
        });
        break;
      }
      case 'rain': {
        var rn = { type: 'rain', dur: s.dur, tick: s.tick, t: 0, count: s.count, power: s.power * scale };
        if (s.atCursor) {
          var mw = G.mouseWorld || { x: p.x, y: p.y };
          var rdx = mw.x - p.x, rdy = mw.y - p.y, rdd = Math.hypot(rdx, rdy);
          var rmax = s.range || 430;
          if (rdd > rmax) { mw = { x: p.x + rdx / rdd * rmax, y: p.y + rdy / rdd * rmax }; }
          rn.x = mw.x; rn.y = mw.y; rn.r = s.radius || 120; rn.radius = rn.r;
          G.fxRing(rn.x, rn.y, rn.r, '#ffd479');
        }
        G.effects.push(rn);
        break;
      }
      case 'summon': {
        G.spawnSummon(s.kind, s.dur, s);
        break;
      }
      case 'blink': {
        var d = Math.min(s.dist, 260);
        var nx = p.x + Math.cos(aim) * d, ny = p.y + Math.sin(aim) * d;
        var spot = G.freeSpot(nx, ny);
        G.fxRing(p.x, p.y, 18, '#b98cff');
        p.x = spot.x; p.y = spot.y;
        if (s.invuln) G.statusPlayer('invuln', s.invuln);
        if (s.shot) G.shotsFrom(p.x, p.y, aim, base * s.shot.power * scale, 1, 0, 'arrow');
        break;
      }
      case 'mark': {
        var target = G.nearestEnemy(p.x, p.y, 520);
        if (target) { G.status(target, 'mark', s.dur, s.amp); G.fxRing(target.x, target.y - 10, 22, '#ff8f5c'); }
        break;
      }
      case 'stance': {
        G.stance = { t: s.dur, counter: s.counter * scale };
        G.fxRing(p.x, p.y, 30, '#ffd479');
        break;
      }
      case 'stop': {
        G.effects.push({ type: 'stop', t: s.dur, bossDur: s.bossDur || 1.5 });
        G.enemies.forEach(function (e) { if (e.boss && !e.dead) e.stun = Math.max(e.stun || 0, s.bossDur || 1.5); });
        break;
      }
      case 'execute': {
        var tt = G.nearestEnemy(p.x, p.y, 140);
        if (tt) G.skillDamage(tt, s.power * scale);
        break;
      }
      default: break;
    }

    // 咒术回响：概率二次施放
    if (!echoScale && (G.run.flags.echo || 0) > 0 && Math.random() < (G.run.flags.echo || 0.1)) {
      setTimeout(function () { D.castSkill(G, id, 0.5); }, 180);
    }
    G.sfx('cast');
    return true;
  };
})();
