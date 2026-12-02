/* 怪物 / 精英 / Boss 的进化行为 —— 由 data.js 的 tiers 驱动
   约定：D.monSpecial 返回 true 表示本帧已接管该怪的移动与攻击，调用方直接 return。 */
(function () {
  var D = window.DSC;

  function has(e, m) { return e.mv && e.mv.indexOf(m) >= 0; }
  function tx(G, e, msg, col) { G.text(e.x, e.y - e.r - 26, msg, col || '#ffd479', 12); }
  function clampRoom(G, e) {
    var T = D.TILE || 48;
    if (!isFinite(e.x) || !isFinite(e.y)) { e.x = G.room.arena.x; e.y = G.room.arena.y; }
    e.x = Math.max(34 + e.r, Math.min(G.room.w * T - 34 - e.r, e.x));
    e.y = Math.max(34 + e.r, Math.min(G.room.h * T - 34 - e.r, e.y));
  }
  function faceTo(e, x, y) {
    var d = Math.hypot(x - e.x, y - e.y) || 1;
    e.faceX = (x - e.x) / d; e.faceY = (y - e.y) / d;
    return d;
  }

  /* ---------------- 精英专属动作 ---------------- */
  D.eliteAct = function (G, e, dt, d) {
    if (e.chanT > 0) {
      e.chanT -= dt;
      if (e.chanT <= 0) {
        e.shield = (e.shield || 0) + e.max * 0.20;
        G.fxRing(e.x, e.y, e.r + 20, '#7fd0ff');
        tx(G, e, '护盾成形', '#7fd0ff');
      }
      return true;
    }
    if (e.chargeW > 0) {
      e.chargeW -= dt;
      if (e.chargeW <= 0) { e.chargeT = 0.36; e.chargeHit = false; }
      return true;
    }
    if (e.chargeT > 0) {
      e.chargeT -= dt;
      e.x += e.chargeA.x * 760 * dt; e.y += e.chargeA.y * 760 * dt;
      if (!e.chargeHit && Math.hypot(G.player.x - e.x, G.player.y - e.y) < e.r + G.player.r + 12) {
        e.chargeHit = true; G.damagePlayer(e.atk * 1.2, e);
      }
      var nx = e.x, ny = e.y;
      clampRoom(G, e);
      if (nx !== e.x || ny !== e.y) { e.chargeT = 0; e.stun = 1.2; tx(G, e, '撞墙', '#9fd6ff'); }
      return true;
    }

    if (e.eliteAct === 'reinforce' && e.hp / e.max < 0.5 && !e.reinfDone) {
      e.reinfDone = true;
      for (var i = 0; i < 2; i++) {
        var m = G.spawnMonster(G.run.layer >= 3 ? 'skeleton' : 'slime', false);
        m.x = e.x + (i ? 40 : -40); m.y = e.y + (i ? -20 : 20);
      }
      G.fxRing(e.x, e.y, e.r + 24, '#f0c060');
      tx(G, e, '呼唤援军', '#f0c060');
      return false;
    }
    if (e.eliteAct === 'shieldcast' && e.hp / e.max < 0.72 && !e.chanDone) {
      e.chanDone = true; e.chanT = 3; e.chanD = 0; e.chanNeed = e.max * 0.10;
      tx(G, e, '读条 · 护盾（可打断）', '#7fd0ff');
      return true;
    }
    if (e.eliteAct === 'charge') {
      e.eliteCd = (e.eliteCd || 0) - dt;
      if (e.eliteCd <= 0 && d > 160 && d < 480) {
        e.eliteCd = 6.5;
        e.chargeW = 0.6;
        var dd = Math.hypot(G.player.x - e.x, G.player.y - e.y) || 1;
        e.chargeA = { x: (G.player.x - e.x) / dd, y: (G.player.y - e.y) / dd };
        tx(G, e, '冲锋蓄力', '#ff9a5c');
        return true;
      }
    }
    return false;
  };

  /* ---------------- 主分派 ---------------- */
  D.monSpecial = function (G, e, dt, d, dx, dy) {
    var p = G.player;
    var landed = e.landed > 0;
    if (e.landed > 0) e.landed -= dt;
    if (e.cd > 0) e.cd -= dt;
    ['diveCd', 'guardCd', 'slamCd', 'bashCd', 'kiteCd', 'comboCd', 'gooCd', 'eliteCd'].forEach(function (k) {
      if (e[k] > 0) e[k] -= dt;
    });

    if (e.elite && D.eliteAct(G, e, dt, d)) return true;

    /* --- 骷髅战士：二连斩 / 举盾 --- */
    if (e.mon.id === 'skeleton') {
      if (e.comboT > 0) {
        e.comboT -= dt;
        if (e.comboT <= 0) {
          var reach0 = e.r + p.r + 26;
          var dd0 = Math.hypot(p.x - e.x, p.y - e.y);
          var ad0 = Math.atan2(p.y - e.y, p.x - e.x);
          var df0 = Math.abs(Math.atan2(Math.sin(ad0 - (e.comboAim || 0)), Math.cos(ad0 - (e.comboAim || 0))));
          if (dd0 <= reach0 + 18 && df0 <= 0.9) { G.damagePlayer(e.atk * 0.85, e); tx(G, e, '连斩', '#ff9a5c'); }
          else tx(G, e, '落空', '#9fd6ff');
        }
        return true;
      }
      if (landed && has(e, 'combo') && (e.comboCd || 0) <= 0) {
        e.comboCd = 3; e.comboT = 0.35;
        e.comboAim = Math.atan2(p.y - e.y, p.x - e.x);
        e.landed = 0;
      }
      if (has(e, 'guard')) {
        if (e.guardT > 0) {
          e.guardT -= dt;
          return true;
        }
        if (d < 160 && (e.guardCd || 0) <= 0) {
          e.guardT = 0.8; e.guardCd = 7;
          tx(G, e, '举盾', '#9fd6ff');
          return true;
        }
      }
      return false;
    }

    /* --- 绿史莱姆：黏液 --- */
    if (e.mon.id === 'slime') {
      if (landed && has(e, 'goo') && (e.gooCd || 0) <= 0) {
        e.gooCd = 2.5;
        G.effects.push({ type: 'goo', x: p.x, y: p.y, r: 56, dur: 2, t: 0, slow: 0.4 });
        tx(G, e, '黏液', '#7ce0a0');
      }
      return false;
    }

    /* --- 黄史莱姆：连投 / 火圈 --- */
    if (e.mon.kind === 'bomber') {
      if (d < 190) { e.x -= dx / d * e.spd * dt; e.y -= dy / d * e.spd * dt; }
      else if (d > 300) { e.x += dx / d * e.spd * dt; e.y += dy / d * e.spd * dt; }
      if (e.cd <= 0 && d < 470 && G.bombs.length < 6) {
        var n = has(e, 'triplebomb') ? 3 : 1;
        e.cd = (n === 3 ? 6.4 : 5.4) + G.run.rng() * 1.2;
        if (n === 1) {
          G.startBomb(p.x, p.y, e.mon.boom || 74, e.atk * 0.9, 1.25, has(e, 'firebomb'));
        } else {
          var pts = [[0, -70], [-70, 50], [70, 50]];
          for (var i2 = 0; i2 < 3; i2++) {
            G.startBomb(p.x + pts[i2][0], p.y + pts[i2][1], (e.mon.boom || 74) * 0.72, e.atk * 0.62, 1.25, has(e, 'firebomb'));
          }
        }
        tx(G, e, '投弹！', '#ffb45c');
      }
      return true;
    }

    /* --- 蝙蝠：俯冲 / 盘旋 --- */
    if (e.mon.id === 'bat') {
      if (e.diveT > 0) {
        e.diveT -= dt;
        e.x += e.diveA.x * 700 * dt; e.y += e.diveA.y * 700 * dt;
        if (Math.hypot(p.x - e.x, p.y - e.y) < e.r + p.r + 6 && !e.diveHit) {
          e.diveHit = true; G.damagePlayer(e.atk, e);
        }
        var px0 = e.x, py0 = e.y; clampRoom(G, e);
        if (px0 !== e.x || py0 !== e.y) { e.diveT = 0; e.stun = 1.5; tx(G, e, '撞墙', '#9fd6ff'); }
        if (e.diveT <= 0 && has(e, 'orbit')) e.orbitT = 1.0;
        return true;
      }
      if (e.diveW > 0) {
        e.diveW -= dt;
        if (e.diveW <= 0) {
          e.diveT = 0.42; e.diveHit = false;
          e.diveA = { x: (p.x - e.x) / (Math.hypot(p.x - e.x, p.y - e.y) || 1), y: (p.y - e.y) / (Math.hypot(p.x - e.x, p.y - e.y) || 1) };
        }
        return true;
      }
      if (e.orbitT > 0) {
        e.orbitT -= dt;
        var oa = Math.atan2(e.y - p.y, e.x - p.x) + dt * 3.2;
        e.x = p.x + Math.cos(oa) * 70; e.y = p.y + Math.sin(oa) * 70;
        return true;
      }
      if (d < 300 && (e.diveCd || 0) <= 0) {
        e.diveCd = 4.5; e.diveW = 0.5;
        tx(G, e, '俯冲', '#c8b6ff');
        return true;
      }
      return false;
    }

    /* --- 石像鬼：跳跃砸地 / 碎裂狂暴 --- */
    if (e.mon.id === 'gargoyle') {
      if (has(e, 'berserk') && !e.berserk && e.hp / e.max < 0.45) {
        e.berserk = true; e.mon.frontDR = 0; e.spd *= 1.15; e.cdScale = 0.6;
        tx(G, e, '碎裂狂暴', '#ff7a5c');
        G.fxRing(e.x, e.y, e.r + 20, '#ff7a5c');
      }
      if (e.slamT > 0) {
        e.slamT -= dt;
        if (e.slamT <= 0) {
          G.fxNova(e.slamX, e.slamY, 100, '#ffb45c');
          G.shake(8);
          if (Math.hypot(p.x - e.slamX, p.y - e.slamY) < 100) G.damagePlayer(e.atk * 1.15, e);
        }
        return true;
      }
      if (d < 220 && (e.slamCd || 0) <= 0) {
        e.slamCd = 5.5; e.slamT = 0.7; e.slamX = p.x; e.slamY = p.y;
        tx(G, e, '砸地', '#ffb45c');
        return true;
      }
      return false;
    }

    /* --- 盾卫：盾击 / 破盾狂怒 --- */
    if (e.mon.id === 'shield') {
      if (has(e, 'ragebreak') && !e.raged && e.hp / e.max < 0.5) {
        e.raged = true; e.spd *= 1.4; e.mon.frontBlock = 0;
        tx(G, e, '断盾狂怒', '#ff7a5c');
      }
      if (e.bashT > 0) {
        e.bashT -= dt;
        if (e.bashT <= 0) {
          var dd1 = Math.hypot(p.x - e.x, p.y - e.y) || 1;
          if (dd1 < e.r + p.r + 60) {
            G.damagePlayer(e.atk * 1.2, e);
            p.x += (p.x - e.x) / dd1 * 140; p.y += (p.y - e.y) / dd1 * 140;
            p.slowT = 0.6; p.slowV = 0.5;
            tx(G, e, '盾击', '#ffd479');
          }
        }
        return true;
      }
      if (d < 100 && (e.bashCd || 0) <= 0) { e.bashCd = 6; e.bashT = 0.5; tx(G, e, '盾击蓄力', '#ffd479'); return true; }
      return false;
    }

    /* --- 骷髅弓手：后跳三连 --- */
    if (e.mon.kind === 'ranged') {
      if (has(e, 'kite') && d < 130 && (e.kiteCd || 0) <= 0) {
        e.kiteCd = 5;
        e.x -= dx / d * 120; e.y -= dy / d * 120;
        clampRoom(G, e);
        for (var k = -1; k <= 1; k++) {
          var aa = Math.atan2(dy, dx) + k * 0.16;
          var aspd = G.arrowSpeed();
          G.shots.push({ x: e.x, y: e.y, vx: Math.cos(aa), vy: Math.sin(aa), a: aa, dmg: e.atk * 0.8, life: 420 / aspd, speed: aspd, enemy: true, kind: 'enemy_arrow', hit: {}, pierce: 0 });
        }
        G.fxRing(e.x, e.y, 16, '#c8bfa6');
        tx(G, e, '后跃', '#c8bfa6');
        return true;
      }
      return false;
    }

    /* --- 腐尸：无主动技（毒气回血、复活在别处处理） --- */
    if (e.mon.id === 'corpse') return false;

    /* --- 邪术师：护盾 / 复生 --- */
    if (e.mon.kind === 'support') {
      if (d < 230) { e.x -= dx / d * e.spd * dt; e.y -= dy / d * e.spd * dt; }
      if (e.cd <= 0) {
        e.cd = 7;
        if (has(e, 'reanimate') && G.run.layer >= 5) {
          var rm = G.spawnMonster(G.run.layer >= 6 && G.run.rng() < 0.5 ? 'shield' : 'skeleton', false);
          rm.x = e.x + (G.run.rng() < 0.5 ? -40 : 40); rm.y = e.y + 20;
          tx(G, e, '复生', '#b98cff');
        } else if (has(e, 'shieldally')) {
          var ally = null;
          for (var ai = 0; ai < G.enemies.length; ai++) {
            var o = G.enemies[ai];
            if (!o.dead && o !== e && !o.boss) { ally = o; break; }
          }
          if (ally) {
            ally.shield = (ally.shield || 0) + ally.max * 0.15;
            G.fxRing(ally.x, ally.y, ally.r + 12, '#7fd0ff');
            tx(G, e, '护盾', '#7fd0ff');
          }
        } else {
          var sl = G.spawnMonster('slime', false);
          sl.x = e.x + 30; sl.y = e.y + 20;
        }
        return true;
      }
      return false;
    }

    /* --- 自爆虫 / 其他：无主动技 --- */
    return false;
  };

  /* ---------------- 死亡触发 ---------------- */
  D.monDeath = function (G, e) {
    if (!e.mv || e.boss) return;
    if (has(e, 'splitling') && !e.splitChild && e.mon.id === 'slime') {
      for (var i = 0; i < 2; i++) {
        var m = G.spawnMonster('slime', false);
        m.x = e.x + (i ? 26 : -26); m.y = e.y + (i ? 12 : -12);
        m.hp = m.max = Math.max(1, e.max * 0.5);
        m.splitChild = true; m.mv = [];
        G.fxRing(m.x, m.y, 14, '#7ce0a0');
      }
      G.text(e.x, e.y - 26, '分裂！', '#7ce0a0', 14);
    }
    if (e.mon.kind === 'burster') {
      if (has(e, 'chain') && !e.explodedSelf) {
        G.enemies.forEach(function (o) {
          if (o !== e && !o.dead && o.mon.kind === 'burster' && !o.explodedSelf &&
              Math.hypot(o.x - e.x, o.y - e.y) < 160) {
            o.fuse = Math.max(o.fuse || 0, 1.2);
            G.text(o.x, o.y - 24, '连锁', '#ff9a5c', 12);
          }
        });
      }
      if (has(e, 'split') && !e.splitChild && !e.explodedSelf) {
        for (var s = 0; s < 2; s++) {
          var b = G.spawnMonster('burster', false);
          b.x = e.x + (s ? 24 : -24); b.y = e.y + (s ? 10 : -10);
          b.hp = b.max = Math.max(1, e.max * 0.4);
          b.mon = Object.assign({}, e.mon, { boom: (e.mon.boom || 78) * 0.55 });
          b.splitChild = true; b.mv = [];
        }
        G.text(e.x, e.y - 26, '分裂！', '#ff9a5c', 14);
      }
    }
    if (has(e, 'revive') && !e.revived) {
      e.revived = true;
      G.effects.push({ type: 'revive', x: e.x, y: e.y, r: 40, dur: 3, t: 0, mon: e.mon.id, frac: 0.5 });
      G.text(e.x, e.y - 26, '尸身蠕动…', '#7ce0a0', 12);
    }
  };
})();
