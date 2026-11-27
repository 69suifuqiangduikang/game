/* render.js — 画布渲染（房间/实体/特效/光照） */
(function () {
  var D = (window.DSC = window.DSC || {});
  var T = 48;

  function rnd(a, b) { if (b === undefined) { b = a; a = 0; } return a + Math.random() * (b - a); }

  /* 图鉴用：在 (x, y) 画一只静止的怪物，不画血条/词缀/起手圈 */
  D.drawMonsterIcon = function (g, kind, x, y, t, sc) {
    var mon = D.MON_MAP[kind] || D.MON_MAP.slime;
    var e = {
      x: x, y: y, r: (mon.r || 14) * (sc || 1), kind: kind, mon: mon,
      hp: 1, max: 1, flash: 0, elite: false, iconMode: true, phase: t || 0,
      aimX: 10, aimY: 2, atkT: -1, atkDur: mon.windup || 0.6, windupDur: mon.windup || 0.6
    };
    drawMonsterBody(g, e, t || 0);
    return e;
  };

  D.Render = function (G) {
    var g = D.ctx, W = D.W, H = D.H;
    if (!g) return;
    var dp = D.dpr || 1;
    g.setTransform(dp, 0, 0, dp, 0, 0);
    g.fillStyle = '#070a0e';
    g.fillRect(0, 0, W, H);

    var sx = 0, sy = 0;
    if (G.shakeT > 0) { sx = (Math.random() - 0.5) * G.shakeA; sy = (Math.random() - 0.5) * G.shakeA; }

    var room = G.room;
    var camX = G.cam.x, camY = G.cam.y;
    if (G.clampCam) { var vc = G.clampCam(camX, camY); camX = vc.x; camY = vc.y; }
    else if (room) {
      var vw = W / G.zoom, vh = H / G.zoom, rw = room.w * T, rh = room.h * T;
      camX = vw >= rw ? rw / 2 : Math.min(Math.max(camX, vw / 2), rw - vw / 2);
      camY = vh >= rh ? rh / 2 : Math.min(Math.max(camY, vh / 2), rh - vh / 2);
    }

    g.save();
    g.translate(W / 2 - camX * G.zoom + sx, H / 2 - camY * G.zoom + sy);
    g.scale(G.zoom, G.zoom);

    if (room) drawRoom(g, room, G);

    // 陷阱
    (G.traps || []).forEach(function (tr) {
      g.save();
      g.strokeStyle = 'rgba(200,162,255,' + (0.35 + 0.3 * Math.sin(G.time * 6)) + ')';
      g.lineWidth = 2; g.setLineDash([6, 5]);
      g.beginPath(); g.arc(tr.x, tr.y, tr.r, 0, D.TAU); g.stroke();
      g.restore();
    });

    // 引信：地面警示圈，1.5s 后爆炸（敌我通吃）
    (G.bombs || []).forEach(function (b) {
      var k = Math.min(1, b.t / b.delay);
      g.save();
      g.fillStyle = 'rgba(255,120,60,' + (0.10 + 0.16 * k) + ')';
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, D.TAU); g.fill();
      g.strokeStyle = 'rgba(255,150,90,' + (0.45 + 0.4 * k) + ')';
      g.lineWidth = 2; g.setLineDash([10, 7]);
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, D.TAU); g.stroke();
      g.setLineDash([]);
      g.strokeStyle = 'rgba(255,220,160,0.95)'; g.lineWidth = 3;
      g.beginPath(); g.arc(b.x, b.y, b.r * k, 0, D.TAU); g.stroke();
      g.restore();
    });

    // 效果地面层
    (G.effects || []).forEach(function (f) {
      if (f.type === 'zone' && f.vis === 'blades') {
        // 剑刃风暴：贴地金光 + 旋转的三道刀光
        g.save();
        var bt = G.time, br = f.r;
        var bp = 0.5 + 0.5 * Math.sin(bt * 9);
        var bg = g.createRadialGradient(f.x, f.y, br * 0.15, f.x, f.y, br);
        bg.addColorStop(0, 'rgba(255,214,130,0.04)');
        bg.addColorStop(0.7, 'rgba(255,190,90,' + (0.08 + 0.05 * bp) + ')');
        bg.addColorStop(1, 'rgba(255,170,60,0)');
        g.fillStyle = bg;
        g.beginPath(); g.arc(f.x, f.y, br, 0, D.TAU); g.fill();
        g.strokeStyle = 'rgba(255,214,130,' + (0.28 + 0.22 * bp) + ')';
        g.lineWidth = 2;
        g.setLineDash([16, 12]);
        g.lineDashOffset = -bt * 70;
        g.beginPath(); g.arc(f.x, f.y, br * 0.95, 0, D.TAU); g.stroke();
        g.setLineDash([]); g.lineDashOffset = 0;
        g.lineCap = 'round';
        for (var bi = 0; bi < 3; bi++) {
          var ba = bt * 7 + bi * (D.TAU / 3);
          var brad = br * (0.60 + 0.05 * Math.sin(bt * 5 + bi));
          for (var bk = 0; bk < 4; bk++) {
            var tail = 0.62 - bk * 0.15;
            var al = (0.42 - bk * 0.09) * (0.75 + 0.25 * bp);
            g.strokeStyle = 'rgba(255,' + (238 - bk * 10) + ',' + (190 - bk * 22) + ',' + al + ')';
            g.lineWidth = 7 - bk * 1.4;
            g.beginPath(); g.arc(f.x, f.y, brad, ba - tail, ba + 0.62); g.stroke();
          }
          g.strokeStyle = 'rgba(255,255,255,' + (0.7 + 0.25 * bp) + ')';
          g.lineWidth = 1.5;
          g.beginPath(); g.arc(f.x, f.y, brad + 3.5, ba + 0.30, ba + 0.62); g.stroke();
          g.fillStyle = 'rgba(255,246,214,' + (0.55 + 0.35 * bp) + ')';
          g.beginPath(); g.arc(f.x + Math.cos(ba + 0.62) * brad, f.y + Math.sin(ba + 0.62) * brad, 2.4, 0, D.TAU); g.fill();
        }
        g.restore();
      } else if (f.type === 'zone') {
        g.save();
        var a = 0.16 + 0.1 * Math.sin(G.time * 5);
        g.fillStyle = 'rgba(150,200,255,' + a + ')';
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.fill();
        g.strokeStyle = 'rgba(190,225,255,0.55)'; g.lineWidth = 2;
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.stroke();
        g.restore();
      } else if (f.type === 'rain') {
        g.save();
        var rk = 0.5 + 0.5 * Math.sin(G.time * 6);
        g.strokeStyle = 'rgba(255,212,121,' + (0.30 + 0.25 * rk) + ')';
        g.lineWidth = 2;
        g.setLineDash([9, 7]);
        g.beginPath(); g.arc(f.x, f.y, f.r || 110, 0, D.TAU); g.stroke();
        g.setLineDash([]);
        g.fillStyle = 'rgba(255,212,121,0.045)';
        g.beginPath(); g.arc(f.x, f.y, f.r || 110, 0, D.TAU); g.fill();
        g.restore();
      } else if (f.type === 'blast') {
        g.save();
        if (!f.fired) {
          var bk = Math.min(1, f.t / f.delay);
          g.strokeStyle = 'rgba(150,210,255,' + (0.35 + 0.45 * bk) + ')';
          g.lineWidth = 2.2; g.setLineDash([7, 5]);
          g.beginPath(); g.arc(f.x, f.y, f.r * (1.25 - 0.25 * bk), 0, D.TAU); g.stroke();
          g.setLineDash([]);
          g.fillStyle = 'rgba(150,210,255,' + (0.10 + 0.14 * bk) + ')';
          g.beginPath(); g.arc(f.x, f.y, f.r * 0.55, 0, D.TAU); g.fill();
        } else {
          var ek = Math.min(1, f.t2 / 0.26);
          var fade = 1 - ek;
          // 核心闪光
          var coreR = f.r * (0.30 + 0.40 * ek);
          var eg = g.createRadialGradient(f.x, f.y, 1, f.x, f.y, Math.max(2, coreR));
          eg.addColorStop(0, 'rgba(255,255,255,' + (0.95 * fade) + ')');
          eg.addColorStop(0.4, 'rgba(190,232,255,' + (0.6 * fade) + ')');
          eg.addColorStop(1, 'rgba(110,170,255,0)');
          g.fillStyle = eg;
          g.beginPath(); g.arc(f.x, f.y, Math.max(1, coreR), 0, D.TAU); g.fill();
          // 双层冲击环
          var ringR = f.r * (0.55 + 0.45 * ek);
          g.strokeStyle = 'rgba(235,248,255,' + (0.85 * fade) + ')';
          g.lineWidth = 3.4 * fade + 0.7;
          g.beginPath(); g.arc(f.x, f.y, Math.max(1, ringR), 0, D.TAU); g.stroke();
          g.strokeStyle = 'rgba(130,195,255,' + (0.5 * fade) + ')';
          g.lineWidth = 6.5 * fade + 0.8;
          g.beginPath(); g.arc(f.x, f.y, Math.max(1, ringR * 0.78), 0, D.TAU); g.stroke();
          // 放射状法术裂片
          var spokeN = 8, spokeBase = (f.x * 0.017 + f.y * 0.031) % D.TAU;
          g.strokeStyle = 'rgba(200,236,255,' + (0.55 * fade) + ')';
          g.lineWidth = 2.0 * fade + 0.4;
          for (var sp = 0; sp < spokeN; sp++) {
            var sa = spokeBase + sp / spokeN * D.TAU;
            var r0 = f.r * (0.28 + 0.42 * ek), r1 = f.r * (0.5 + 0.48 * ek);
            g.beginPath();
            g.moveTo(f.x + Math.cos(sa) * r0, f.y + Math.sin(sa) * r0);
            g.lineTo(f.x + Math.cos(sa) * r1, f.y + Math.sin(sa) * r1);
            g.stroke();
          }
        }
        g.restore();
      } else if (f.type === 'fireball') {
        g.save();
        if (!f.fired) {
          var fk = Math.min(1, f.t / f.delay);
          g.fillStyle = 'rgba(255,150,60,' + (0.10 + 0.16 * fk) + ')';
          g.beginPath(); g.arc(f.x, f.y, f.r * fk, 0, D.TAU); g.fill();
          g.strokeStyle = 'rgba(255,196,120,' + (0.55 + 0.35 * fk) + ')';
          g.lineWidth = 2.4; g.setLineDash([9, 6]);
          g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.stroke();
          g.setLineDash([]);
          var fby = f.y - 260 * (1 - fk);
          var fbg = g.createRadialGradient(f.x, fby, 2, f.x, fby, 28);
          fbg.addColorStop(0, 'rgba(255,246,214,0.95)');
          fbg.addColorStop(0.45, 'rgba(255,168,60,0.85)');
          fbg.addColorStop(1, 'rgba(255,90,20,0)');
          g.fillStyle = fbg;
          g.beginPath(); g.arc(f.x, fby, 28, 0, D.TAU); g.fill();
        } else {
          var fek = Math.min(1, f.t2 / 0.34), ffade = 1 - fek;
          var fcore = f.r * (0.34 + 0.5 * fek);
          var fg2 = g.createRadialGradient(f.x, f.y, 1, f.x, f.y, Math.max(2, fcore));
          fg2.addColorStop(0, 'rgba(255,250,224,' + (0.95 * ffade) + ')');
          fg2.addColorStop(0.4, 'rgba(255,170,70,' + (0.7 * ffade) + ')');
          fg2.addColorStop(1, 'rgba(200,60,10,0)');
          g.fillStyle = fg2;
          g.beginPath(); g.arc(f.x, f.y, Math.max(1, fcore), 0, D.TAU); g.fill();
          var frr = f.r * (0.6 + 0.42 * fek);
          g.strokeStyle = 'rgba(255,214,150,' + (0.8 * ffade) + ')';
          g.lineWidth = 3.6 * ffade + 0.6;
          g.beginPath(); g.arc(f.x, f.y, Math.max(1, frr), 0, D.TAU); g.stroke();
          for (var mi = 0; mi < 10; mi++) {
            var ma = (f.x * 0.013 + f.y * 0.021) + mi / 10 * D.TAU;
            var m0 = f.r * (0.3 + 0.5 * fek), m1 = f.r * (0.55 + 0.5 * fek) * (0.9 + 0.2 * Math.sin(mi));
            g.strokeStyle = 'rgba(255,190,110,' + (0.55 * ffade) + ')';
            g.lineWidth = 2 * ffade + 0.4;
            g.beginPath();
            g.moveTo(f.x + Math.cos(ma) * m0, f.y + Math.sin(ma) * m0);
            g.lineTo(f.x + Math.cos(ma) * m1, f.y + Math.sin(ma) * m1);
            g.stroke();
          }
        }
        g.restore();
      } else if (f.type === 'icefall') {
        g.save();
        g.strokeStyle = 'rgba(150,220,255,' + (0.30 + 0.16 * Math.sin(G.time * 7)) + ')';
        g.lineWidth = 2; g.setLineDash([10, 8]);
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.stroke();
        g.setLineDash([]);
        g.fillStyle = 'rgba(120,200,255,0.05)';
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.fill();
        for (var si2 = 0; si2 < f.spikes.length; si2++) {
          var sp2 = f.spikes[si2], sx2 = f.x + sp2.dx, sy2 = f.y + sp2.dy;
          if (!sp2.done) {
            g.strokeStyle = 'rgba(150,220,255,0.35)';
            g.lineWidth = 1.4;
            g.beginPath(); g.arc(sx2, sy2, sp2.r * 0.42, 0, D.TAU); g.stroke();
            var lead = Math.max(0, sp2.delay - f.t);
            var fall = Math.min(1, 1 - lead / 0.3);
            if (fall > 0.02) {
              var hy = sy2 - 170 * (1 - fall);
              g.strokeStyle = 'rgba(200,240,255,0.9)';
              g.lineWidth = 3.4;
              g.beginPath(); g.moveTo(sx2, hy - 30); g.lineTo(sx2, hy); g.stroke();
              g.fillStyle = 'rgba(235,250,255,0.95)';
              g.beginPath(); g.moveTo(sx2 - 5.5, hy); g.lineTo(sx2 + 5.5, hy); g.lineTo(sx2, hy + 18); g.closePath(); g.fill();
            }
          } else {
            var age2 = f.t - sp2.delay;
            if (age2 < 0.32) {
              var fade3 = 1 - age2 / 0.32;
              g.fillStyle = 'rgba(215,245,255,' + (0.45 * fade3) + ')';
              g.beginPath(); g.arc(sx2, sy2, sp2.r * (0.35 + 0.45 * (1 - fade3)), 0, D.TAU); g.fill();
              g.strokeStyle = 'rgba(160,225,255,' + (0.7 * fade3) + ')';
              g.lineWidth = 2;
              g.beginPath(); g.arc(sx2, sy2, sp2.r * (0.6 + 0.5 * (1 - fade3)), 0, D.TAU); g.stroke();
            }
          }
        }
        g.restore();
      } else if (f.type === 'meteor') {
        var k = Math.min(1, f.t / f.delay);
        g.save();
        g.strokeStyle = 'rgba(255,150,90,' + (0.35 + 0.4 * k) + ')';
        g.lineWidth = 2; g.setLineDash([8, 6]);
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.stroke();
        g.fillStyle = 'rgba(255,120,60,0.18)';
        g.beginPath(); g.arc(f.x, f.y, f.r * k, 0, D.TAU); g.fill();
        g.restore();
      } else if (f.type === 'gas') {
        g.save();
        g.fillStyle = 'rgba(110,160,90,' + (0.18 * (1 - f.t / f.dur)) + ')';
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.fill();
        g.restore();
      } else if (f.type === 'beam') {
        g.save();
        g.translate(f.x, f.y); g.rotate(f.aim);
        var gr = g.createLinearGradient(0, 0, f.len, 0);
        gr.addColorStop(0, 'rgba(190,230,255,0.75)');
        gr.addColorStop(1, 'rgba(120,170,255,0)');
        g.fillStyle = gr;
        g.fillRect(0, -f.enemyBeam ? 14 : 10, f.len, f.enemyBeam ? 28 : 20);
        g.restore();
      }
    });

    // 敌人
    var list = G.enemies.filter(function (e) { return !e.dead; });
    list.sort(function (a, b) { return a.y - b.y; });
    list.forEach(function (e) { drawEnemy(g, e, G); affixTags(g, e); });

    // 玩家
    (G.summons || []).forEach(function (sm) {
      var pal = sm.kind === 'clone' ? (D.PAL.hero || null) : (D.PAL.mage || null);
      g.save();
      g.globalAlpha = 0.34 + 0.10 * Math.sin(G.time * 6 + sm.x);
      var v = { x: sm.x, y: sm.y, time: G.time, aim: sm.aim, faceLeft: Math.cos(sm.aim) < 0, moving: false, walkPhase: 0, atkT: 0, atkDur: 0.3, scale: sm.scale, flash: 0, pal: pal };
      if (sm.kind === 'clone') D.drawHero(g, v); else D.drawMage(g, v);
      g.globalAlpha = 1;
      g.strokeStyle = sm.kind === 'clone' ? 'rgba(143,224,127,0.5)' : 'rgba(185,140,255,0.55)';
      g.lineWidth = 2;
      g.beginPath(); g.arc(sm.x, sm.y - 16, 26, 0, D.TAU); g.stroke();
      g.restore();
    });

    if (G.player) drawPlayer(g, G);

    // 法师重击蓄力：准心处预示爆裂范围
    if (G.player && G.run && G.run.cls === 'mage' && G.player.charging && G.player.charge >= 0.45 && G.mouseWorld) {
      var pw = G.player, mw = G.mouseWorld;
      var pdx = mw.x - pw.x, pdy = mw.y - pw.y, pdist = Math.hypot(pdx, pdy);
      var pmax = ((D.CLASSES.mage || {}).basicRange || 330) * 1.2;
      var px2 = pw.x + pdx, py2 = pw.y + pdy;
      if (pdist > pmax) { px2 = pw.x + pdx / pdist * pmax; py2 = pw.y + pdy / pdist * pmax; }
      var CC = G.CHARGE || { heavy: 0.45, max: 1.35, radMin: 42, radMax: 84 };
      var ck = G.chargeT ? G.chargeT() : Math.min(1, (pw.charge - 0.45) / 0.55);
      var prad = CC.radMin + (CC.radMax - CC.radMin) * ck;
      g.save();
      g.strokeStyle = 'rgba(150,210,255,' + (0.5 + 0.35 * ck) + ')';
      g.lineWidth = 2;
      g.setLineDash([8, 6]);
      g.beginPath(); g.arc(px2, py2, prad, 0, D.TAU); g.stroke();
      g.setLineDash([]);
      g.fillStyle = 'rgba(140,200,255,' + (0.06 + 0.12 * ck) + ')';
      g.beginPath(); g.arc(px2, py2, prad, 0, D.TAU); g.fill();
      g.strokeStyle = 'rgba(220,242,255,' + (0.55 + 0.3 * ck) + ')';
      g.lineWidth = 1.6;
      g.beginPath(); g.arc(px2, py2, 5 + 2 * ck, 0, D.TAU); g.stroke();
      g.restore();
    }

    // 法师吟唱：准心法阵 + 脚下进度环
    if (G.player && G.player.channel) {
      var chp = G.player.channel;
      var cprog = Math.min(1, chp.t / chp.dur);
      var crR = (chp.s && chp.s.radius) || 100;
      var cp2 = G.player;
      g.save();
      g.strokeStyle = 'rgba(255,190,110,' + (0.42 + 0.4 * cprog) + ')';
      g.lineWidth = 2.4; g.setLineDash([12, 9]);
      g.beginPath(); g.arc(chp.x, chp.y, crR, 0, D.TAU); g.stroke();
      g.setLineDash([]);
      g.fillStyle = 'rgba(255,150,60,' + (0.05 + 0.10 * cprog) + ')';
      g.beginPath(); g.arc(chp.x, chp.y, crR, 0, D.TAU); g.fill();
      g.strokeStyle = 'rgba(255,226,170,' + (0.5 + 0.4 * cprog) + ')';
      g.lineWidth = 1.6;
      g.beginPath(); g.arc(chp.x, chp.y, crR * (0.2 + 0.5 * cprog), 0, D.TAU); g.stroke();
      g.strokeStyle = 'rgba(255,205,140,0.85)';
      g.lineWidth = 4;
      g.beginPath(); g.arc(cp2.x, cp2.y + 4, 26, -Math.PI / 2, -Math.PI / 2 + D.TAU * cprog); g.stroke();
      g.strokeStyle = 'rgba(120,90,60,0.45)';
      g.beginPath(); g.arc(cp2.x, cp2.y + 4, 26, 0, D.TAU); g.stroke();
      g.restore();
    }

    // 箭雨落箭
    (G.effects || []).forEach(function (f) {
      if (f.type !== 'fall') return;
      var fk = Math.min(1, f.t / f.delay);
      var tipY = f.y, startY = f.y - 240 * (1 - fk);
      g.save();
      g.globalAlpha = 0.92;
      g.strokeStyle = 'rgba(255,236,190,' + (0.45 + 0.4 * fk) + ')';
      g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(f.x, startY); g.lineTo(f.x, tipY - 2); g.stroke();
      g.fillStyle = '#ffe9b0';
      g.beginPath(); g.moveTo(f.x, tipY + 2); g.lineTo(f.x - 4.5, tipY - 9); g.lineTo(f.x + 4.5, tipY - 9); g.closePath(); g.fill();
      g.globalAlpha = 0.12 + 0.3 * fk;
      g.fillStyle = '#ffd479';
      g.beginPath(); g.arc(f.x, f.y, 5 + 4 * fk, 0, D.TAU); g.fill();
      g.restore();
    });

    // 弹道
    (G.shots || []).forEach(function (s) { drawShot(g, s); });

    // 环/线
    (G.rings || []).forEach(function (r) {
      var k = Math.min(1, r.t / r.dur);
      g.save();
      g.globalAlpha = 1 - k;
      g.strokeStyle = r.color; g.fillStyle = r.color;
      if (r.line) {
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(r.x1, r.y1); g.lineTo(r.x2, r.y2); g.stroke();
      } else if (r.arc) {
        g.lineWidth = 3;
        g.beginPath(); g.arc(r.x, r.y, r.r * (1 - k * 0.1), r.aim - r.a / 2, r.aim + r.a / 2); g.stroke();
      } else {
        g.lineWidth = r.wide ? 4 : 2;
        g.beginPath(); g.arc(r.x, r.y, r.r * (0.6 + k * 0.6), 0, D.TAU); g.stroke();
      }
      g.restore();
    });

    // 文字
    (G.texts || []).forEach(function (t) {
      var k = Math.min(1, t.t / t.dur);
      g.save();
      g.globalAlpha = 1 - k * k;
      g.font = '700 ' + t.size + 'px ui-sans-serif, system-ui, sans-serif';
      g.textAlign = 'center';
      g.lineWidth = 3; g.strokeStyle = 'rgba(4,7,11,0.9)';
      g.strokeText(t.s, t.x, t.y);
      g.fillStyle = t.color;
      g.fillText(t.s, t.x, t.y);
      g.restore();
    });

    // 玩家火把光
    if (G.player) {
      var pl = G.player, fl = 0.9 + 0.1 * Math.sin(G.time * 7.3) * Math.sin(G.time * 2.1);
      var lg = g.createRadialGradient(pl.x, pl.y - 12, 6, pl.x, pl.y - 12, 330 * fl);
      lg.addColorStop(0, 'rgba(255,196,120,0.16)');
      lg.addColorStop(0.45, 'rgba(255,170,90,0.07)');
      lg.addColorStop(1, 'rgba(255,150,60,0)');
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = lg;
      g.beginPath(); g.arc(pl.x, pl.y - 12, 330 * fl, 0, D.TAU); g.fill();
      g.restore();
    }

    g.restore();

    // 光照暗角
    var vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(2,4,7,0.66)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
  };

  /* ---------------- 房间 ---------------- */
  function drawRoom(g, room, G) {
    var a = room.arena;
    // 地板
    g.fillStyle = '#10161d';
    g.fillRect(0, 0, room.w * T, room.h * T);
    // 石砖
    for (var y = 0; y < room.h; y++) {
      for (var x = 0; x < room.w; x++) {
        var h = D.hash2(x * 7 + 3, y * 11 + 7);
        g.fillStyle = h > 0.94 ? '#2a333f' : (h > 0.5 ? '#232c37' : '#1e2630');
        g.fillRect(x * T + 1, y * T + 1, T - 2, T - 2);
        g.fillStyle = 'rgba(255,255,255,0.02)';
        g.fillRect(x * T + 1, y * T + 1, T - 2, 2);
      }
    }
    // 竞技场地面
    var grd = g.createRadialGradient(a.x, a.y, 10, a.x, a.y, a.r);
    grd.addColorStop(0, 'rgba(62,78,96,0.55)');
    grd.addColorStop(0.75, 'rgba(40,52,66,0.35)');
    grd.addColorStop(1, 'rgba(24,32,42,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(a.x, a.y, a.r, 0, D.TAU); g.fill();

    // 场地边界
    g.save();
    g.strokeStyle = 'rgba(240,164,60,0.28)';
    g.lineWidth = 2; g.setLineDash([30, 22]);
    g.beginPath(); g.arc(a.x, a.y, a.r, 0, D.TAU); g.stroke();
    g.restore();

    // 墙
    g.fillStyle = '#0a0f15';
    g.fillRect(0, 0, room.w * T, 28);
    g.fillRect(0, room.h * T - 28, room.w * T, 28);
    g.fillRect(0, 0, 28, room.h * T);
    g.fillRect(room.w * T - 28, 0, 28, room.h * T);
    g.strokeStyle = '#2f3d4d'; g.lineWidth = 2;
    g.strokeRect(28, 28, room.w * T - 56, room.h * T - 56);

    // 四角火盆
    var corners = [[a.x - a.r * 0.92, a.y - a.r * 0.92], [a.x + a.r * 0.92, a.y - a.r * 0.92], [a.x - a.r * 0.92, a.y + a.r * 0.92], [a.x + a.r * 0.92, a.y + a.r * 0.92]];
    corners.forEach(function (c) {
      var f = 0.85 + 0.15 * Math.sin(G.time * 7 + c[0]);
      var rg = g.createRadialGradient(c[0], c[1], 2, c[0], c[1], 90 * f);
      rg.addColorStop(0, 'rgba(255,190,110,0.30)');
      rg.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = rg;
      g.beginPath(); g.arc(c[0], c[1], 90 * f, 0, D.TAU); g.fill();
      g.fillStyle = '#3a2a18';
      g.beginPath(); g.arc(c[0], c[1], 6, 0, D.TAU); g.fill();
    });
  }

  /* ---------------- 玩家 ---------------- */
  function drawPlayer(g, G) {
    var p = G.player, run = G.run, time = G.time;
    var view = {
      x: p.x, y: p.y, time: time, aim: p.aim, faceLeft: p.faceLeft,
      moving: p.moving, walkPhase: p.walkPhase,
      atkT: p.atkT, atkDur: p.atkDur, charge: p.charge, charging: p.charging,
      scale: 1.06, flash: p.hitFlash,
      pal: G.run.cls === 'ranger' ? D.PAL.ranger : G.run.cls === 'mage' ? D.PAL.mage : D.PAL.hero
    };
    if (p.invuln > 0) g.globalAlpha = 0.7;
    if (run.cls === 'ranger') D.drawRanger(g, view);
    else if (run.cls === 'mage') D.drawMage(g, view);
    else D.drawHero(g, view);
    g.globalAlpha = 1;

    // 护盾
    if (p.shield > 0) {
      g.save();
      g.strokeStyle = 'rgba(127,208,255,' + (0.5 + 0.25 * Math.sin(time * 6)) + ')';
      g.lineWidth = 2;
      g.beginPath(); g.arc(p.x, p.y - 18, 30, 0, D.TAU); g.stroke();
      g.restore();
    }
    // 蓄力指示
    if (p.charging && G.run.cls !== 'warrior') {
      g.save();
      g.strokeStyle = 'rgba(255,220,150,0.55)'; g.lineWidth = 3;
      g.beginPath(); g.arc(p.x, p.y - 20, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p.charge / 0.45)); g.stroke();
      g.restore();
    }
  }

  /* ---------------- 敌人 ---------------- */
  function drawMonsterBody(g, e, t) {
    if (e.kind === 'slime' || e.kind === 'slime2') { var r1 = D.drawSlime(g, e, t); hpBar(g, e); affixTags(g, e); windRing(g, e); return r1; }
    if (e.kind === 'skeleton') { e.scale = 0.8; var r2 = D.drawSkeleton(g, e, t); hpBar(g, e); affixTags(g, e); windRing(g, e); return r2; }
    if (e.kind === 'archer') return drawArcher(g, e, t);
    if (e.kind === 'bat') return drawBat(g, e, t);
    if (e.kind === 'gargoyle') return drawGargoyle(g, e, t);
    if (e.kind === 'corpse') return drawCorpse(g, e, t);
    if (e.kind === 'warlock') return drawWarlock(g, e, t);
    if (e.kind === 'shield') return drawShield(g, e, t);
    if (e.kind === 'burster') return drawBurster(g, e, t);
    return D.drawSlime(g, e, t);
  }

  function drawEnemy(g, e, G) {
    var t = G.time;
    if (e.boss) return drawBoss(g, e, G);
    return drawMonsterBody(g, e, t);
  }

  function shadow(g, w, a) {
    g.save();
    var gr = g.createRadialGradient(0, 4, 0, 0, 4, w);
    gr.addColorStop(0, 'rgba(0,0,0,' + (a || 0.35) + ')');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(0, 4, w, w * 0.42, 0, 0, D.TAU); g.fill();
    g.restore();
  }

  function hpBar(g, e) {
    if (e.iconMode) return;
    if (e.hp >= e.max) return;
    var bw = e.boss ? 70 : 44, bh = 5;
    var by = e.y - e.r - 26;
    var pct = Math.max(0, Math.min(1, e.hp / e.max));
    g.fillStyle = 'rgba(0,0,0,0.62)';
    g.fillRect(e.x - bw / 2 - 1, by - 1, bw + 2, bh + 2);
    g.fillStyle = e.elite ? '#f0a43c' : (pct > 0.5 ? '#68d985' : pct > 0.25 ? '#e8c65a' : '#e2574c');
    g.fillRect(e.x - bw / 2, by, bw * pct, bh);
  }

  function affixTags(g, e) {
    if (e.iconMode) return;
    if (!e.affix || !e.affix.length) return;
    var y = e.y - e.r - 40;
    e.affix.forEach(function (id, i) {
      var a = D.AFFIX_MAP[id]; if (!a) return;
      var x = e.x - (e.affix.length - 1) * 7 + i * 14;
      g.fillStyle = a.color;
      g.beginPath(); g.arc(x, y, 3.4, 0, D.TAU); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.72)';
      g.font = '8px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(a.name.slice(0, 1), x, y + 0.5);
    });
  }

  function windRing(g, e) {
    if (e.iconMode) return;
    if (!e.windup || e.windup <= 0) return;
    var k = Math.min(1, e.windup / (e.windupDur || e.mon.windup || 0.6));
    g.save();
    if (e.cone) {
      var aim2 = e.lockAim == null ? Math.atan2(G.player.y - e.y, G.player.x - e.x) : e.lockAim;
      var rr = e.r + 46, half = 0.95;
      g.fillStyle = 'rgba(255,130,80,' + (0.20 + 0.14 * k) + ')';
      g.beginPath(); g.moveTo(e.x, e.y); g.arc(e.x, e.y, rr, aim2 - half, aim2 + half); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,160,110,' + (0.55 + 0.4 * k) + ')';
      g.lineWidth = 3;
      g.beginPath(); g.arc(e.x, e.y, rr, aim2 - half, aim2 - half + half * 2 * k); g.stroke();
    } else {
      var R = e.hitR || (e.r + 34);
      g.fillStyle = 'rgba(255,120,80,' + (0.10 + 0.10 * k) + ')';
      g.beginPath(); g.arc(e.x, e.y + 4, R, 0, D.TAU); g.fill();
      g.strokeStyle = 'rgba(255,120,90,' + (0.35 + 0.45 * k) + ')';
      g.lineWidth = 2.5;
      g.beginPath(); g.arc(e.x, e.y + 4, R, 0, D.TAU); g.stroke();
      g.strokeStyle = 'rgba(255,220,170,0.95)'; g.lineWidth = 3;
      g.beginPath(); g.arc(e.x, e.y + 4, R, -Math.PI / 2, -Math.PI / 2 + D.TAU * k); g.stroke();
    }
    g.restore();
  }

  function body(g, e, fill, r) {
    g.save();
    g.translate(e.x, e.y);
    shadow(g, (r || e.r) * 1.7, 0.4);
    g.fillStyle = e.flash > 0 ? '#ffffff' : fill;
    g.beginPath(); g.ellipse(0, -e.r * 0.8, e.r, e.r * 1.05, 0, 0, D.TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.beginPath(); g.ellipse(-e.r * 0.3, -e.r * 1.25, e.r * 0.35, e.r * 0.22, -0.4, 0, D.TAU); g.fill();
    g.restore();
  }

  function G_aimX(e) { if (e.aimX != null) return e.aimX; var p = D.game.player; return p ? p.x - e.x : 1; }
  function G_aimY(e) { if (e.aimY != null) return e.aimY; var p = D.game.player; return p ? p.y - e.y : 0; }
  function eyeGlow(g, x, y, r, color) {
    g.save(); g.shadowColor = color; g.shadowBlur = 6;
    g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, D.TAU); g.fill(); g.restore();
  }

  function drawArcher(g, e, t) {
    var r = e.r, bob = Math.sin(t * 3) * 1;
    g.save(); g.translate(e.x, e.y);
    shadow(g, r * 1.6, 0.35);
    var flash = e.flash > 0;
    // 兜帽与斗篷
    g.fillStyle = flash ? '#fff' : '#3f3a31';
    g.beginPath(); g.moveTo(-r * 0.9, 2); g.quadraticCurveTo(-r * 1.0, -r * 1.7, 0, -r * 2.0);
    g.quadraticCurveTo(r * 1.0, -r * 1.7, r * 0.9, 2); g.closePath(); g.fill();
    // 骷髅头
    g.fillStyle = flash ? '#fff' : '#d6cdb6';
    g.beginPath(); g.ellipse(0, -r * 1.45 + bob, r * 0.52, r * 0.58, 0, 0, D.TAU); g.fill();
    g.fillStyle = '#241f18';
    g.beginPath(); g.ellipse(-r * 0.2, -r * 1.5 + bob, r * 0.13, r * 0.16, 0, 0, D.TAU); g.fill();
    g.beginPath(); g.ellipse(r * 0.2, -r * 1.5 + bob, r * 0.13, r * 0.16, 0, 0, D.TAU); g.fill();
    eyeGlow(g, -r * 0.2, -r * 1.5 + bob, r * 0.07, '#ff6a3d');
    eyeGlow(g, r * 0.2, -r * 1.5 + bob, r * 0.07, '#ff6a3d');
    // 肋骨
    g.strokeStyle = flash ? '#fff' : 'rgba(214,205,182,0.75)'; g.lineWidth = 1.2;
    for (var i = 0; i < 3; i++) {
      g.beginPath(); g.moveTo(-r * 0.42, -r * 0.85 + i * r * 0.22); g.lineTo(r * 0.42, -r * 0.85 + i * r * 0.22); g.stroke();
    }
    // 弓
    var aim = Math.atan2(G_aimY(e), G_aimX(e));
    g.save(); g.translate(Math.cos(aim) * r * 0.5, -r * 0.7 + Math.sin(aim) * r * 0.2); g.rotate(aim);
    g.strokeStyle = flash ? '#fff' : '#8a6b3f'; g.lineWidth = 2.4;
    g.beginPath(); g.arc(0, 0, r * 0.95, -1.15, 1.15); g.stroke();
    g.strokeStyle = 'rgba(230,225,205,0.85)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(r * 0.4, -r * 0.86); g.lineTo(r * 0.4, r * 0.86); g.stroke();
    g.strokeStyle = '#cbbf9a'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(-r * 0.5, 0); g.lineTo(r * 0.55, 0); g.stroke();
    g.restore();
    // 背箭袋
    g.fillStyle = flash ? '#fff' : '#4a3a26';
    g.save(); g.translate(-r * 0.55, -r * 1.1); g.rotate(-0.5); g.fillRect(-r * 0.16, -r * 0.4, r * 0.32, r * 0.8); g.restore();
    g.restore();
    hpBar(g, e); affixTags(g, e); windRing(g, e);
  }

  function drawBat(g, e, t) {
    var r = e.r, flap = Math.sin(t * 16);
    g.save(); g.translate(e.x, e.y - 10 + Math.sin(t * 8) * 3);
    shadow(g, r * 1.3, 0.25);
    var flash = e.flash > 0;
    // 翅膀（膜 + 指骨）
    [-1, 1].forEach(function (s) {
      g.fillStyle = flash ? '#fff' : 'rgba(96,72,112,0.92)';
      g.beginPath(); g.moveTo(s * r * 0.4, -r * 0.2);
      g.quadraticCurveTo(s * (r * 1.6 + flap * 6), -r * 1.5, s * (r * 2.1 + flap * 8), -r * 0.1);
      g.quadraticCurveTo(s * r * 1.5, r * 0.35, s * r * 0.4, r * 0.15);
      g.closePath(); g.fill();
      g.strokeStyle = flash ? '#fff' : 'rgba(60,44,74,0.9)'; g.lineWidth = 1;
      for (var i = 1; i <= 2; i++) {
        g.beginPath(); g.moveTo(s * r * 0.45, 0);
        g.lineTo(s * (r * 1.2 + i * 0.35 * r + flap * 3), -r * (0.2 + i * 0.35)); g.stroke();
      }
    });
    // 身体与头
    g.fillStyle = flash ? '#fff' : '#6d4f7c';
    g.beginPath(); g.ellipse(0, 0, r * 0.62, r * 0.52, 0, 0, D.TAU); g.fill();
    g.beginPath(); g.ellipse(0, -r * 0.5, r * 0.34, r * 0.3, 0, 0, D.TAU); g.fill();
    // 耳朵
    g.beginPath();
    g.moveTo(-r * 0.3, -r * 0.72); g.lineTo(-r * 0.16, -r * 1.2); g.lineTo(-r * 0.02, -r * 0.76); g.fill();
    g.beginPath();
    g.moveTo(r * 0.3, -r * 0.72); g.lineTo(r * 0.16, -r * 1.2); g.lineTo(r * 0.02, -r * 0.76); g.fill();
    eyeGlow(g, -r * 0.15, -r * 0.55, r * 0.09, '#ff5b3d');
    eyeGlow(g, r * 0.15, -r * 0.55, r * 0.09, '#ff5b3d');
    // 牙
    g.fillStyle = '#f2ead6';
    g.beginPath(); g.moveTo(-r * 0.12, -r * 0.4); g.lineTo(-r * 0.07, -r * 0.2); g.lineTo(-r * 0.02, -r * 0.4); g.fill();
    g.beginPath(); g.moveTo(r * 0.12, -r * 0.4); g.lineTo(r * 0.07, -r * 0.2); g.lineTo(r * 0.02, -r * 0.4); g.fill();
    g.restore();
    hpBar(g, e); affixTags(g, e);
  }

  function drawGargoyle(g, e, t) {
    var r = e.r;
    g.save(); g.translate(e.x, e.y);
    shadow(g, r * 1.8, 0.4);
    var flash = e.flash > 0;
    var sway = Math.sin(t * 1.6) * 2;
    // 背后收拢的石翼
    g.fillStyle = flash ? '#fff' : '#4d554f';
    [-1, 1].forEach(function (s) {
      g.beginPath(); g.moveTo(s * r * 0.55, -r * 0.9);
      g.quadraticCurveTo(s * r * 2.0, -r * 1.9 + sway, s * r * 1.55, -r * 0.35);
      g.quadraticCurveTo(s * r * 1.0, -r * 0.45, s * r * 0.55, -r * 0.15);
      g.closePath(); g.fill();
    });
    // 身躯
    g.fillStyle = flash ? '#fff' : '#6d7480';
    g.beginPath(); g.ellipse(0, -r * 0.85, r * 0.95, r * 1.05, 0, 0, D.TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.beginPath(); g.ellipse(-r * 0.3, -r * 1.35, r * 0.3, r * 0.2, -0.4, 0, D.TAU); g.fill();
    // 头、角
    g.fillStyle = flash ? '#fff' : '#7b828d';
    g.beginPath(); g.ellipse(0, -r * 1.95, r * 0.42, r * 0.36, 0, 0, D.TAU); g.fill();
    g.fillStyle = flash ? '#fff' : '#5a616c';
    g.beginPath(); g.moveTo(-r * 0.3, -r * 2.1); g.quadraticCurveTo(-r * 0.62, -r * 2.65, -r * 0.15, -r * 2.35); g.fill();
    g.beginPath(); g.moveTo(r * 0.3, -r * 2.1); g.quadraticCurveTo(r * 0.62, -r * 2.65, r * 0.15, -r * 2.35); g.fill();
    // 裂纹
    g.strokeStyle = 'rgba(30,36,42,0.55)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(-r * 0.5, -r * 0.2); g.lineTo(-r * 0.15, -r * 0.7); g.lineTo(-r * 0.25, -r * 1.15); g.stroke();
    g.beginPath(); g.moveTo(r * 0.55, -r * 0.55); g.lineTo(r * 0.2, -r * 1.0); g.stroke();
    eyeGlow(g, -r * 0.16, -r * 1.95, r * 0.08, '#ffcf6a');
    eyeGlow(g, r * 0.16, -r * 1.95, r * 0.08, '#ffcf6a');
    // 爪子
    g.fillStyle = flash ? '#fff' : '#8b93a0';
    g.beginPath(); g.ellipse(-r * 0.7, -r * 0.1, r * 0.26, r * 0.18, 0.3, 0, D.TAU); g.fill();
    g.beginPath(); g.ellipse(r * 0.7, -r * 0.1, r * 0.26, r * 0.18, -0.3, 0, D.TAU); g.fill();
    g.restore();
    hpBar(g, e); affixTags(g, e); windRing(g, e);
  }

  function drawCorpse(g, e, t) {
    var r = e.r, sway = Math.sin(t * 2) * 1.5;
    g.save(); g.translate(e.x, e.y);
    shadow(g, r * 1.6, 0.38);
    var flash = e.flash > 0;
    // 破烂斗篷
    g.fillStyle = flash ? '#fff' : '#45503c';
    g.beginPath(); g.moveTo(-r * 0.85, 2); g.quadraticCurveTo(-r * 0.9, -r * 1.6, 0, -r * 1.75);
    g.quadraticCurveTo(r * 0.9, -r * 1.6, r * 0.85, 2); g.closePath(); g.fill();
    g.fillStyle = flash ? '#fff' : '#566048';
    g.beginPath(); g.moveTo(-r * 0.85, 2); g.lineTo(-r * 0.55, -r * 0.35); g.lineTo(-r * 0.3, 2); g.fill();
    // 头
    g.fillStyle = flash ? '#fff' : '#8fa47a';
    g.beginPath(); g.ellipse(0, -r * 1.55 + sway * 0.3, r * 0.42, r * 0.46, 0.12, 0, D.TAU); g.fill();
    // 一只红眼 + 一只空洞
    eyeGlow(g, r * 0.14, -r * 1.6, r * 0.09, '#ff5b3d');
    g.fillStyle = '#1c2416';
    g.beginPath(); g.ellipse(-r * 0.16, -r * 1.6, r * 0.1, r * 0.12, 0, 0, D.TAU); g.fill();
    // 肋骨
    g.strokeStyle = flash ? '#fff' : 'rgba(200,190,160,0.8)'; g.lineWidth = 1.3;
    for (var i = 0; i < 3; i++) {
      g.beginPath(); g.moveTo(-r * 0.34, -r * 1.05 + i * r * 0.2); g.lineTo(r * 0.3, -r * 1.0 + i * r * 0.2); g.stroke();
    }
    // 垂下的手臂
    g.strokeStyle = flash ? '#fff' : '#8fa47a'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(-r * 0.5, -r * 0.9); g.quadraticCurveTo(-r * 0.8, -r * 0.4 + sway, -r * 0.62, r * 0.2); g.stroke();
    g.beginPath(); g.moveTo(r * 0.5, -r * 0.9); g.quadraticCurveTo(r * 0.78, -r * 0.35 - sway, r * 0.58, r * 0.25); g.stroke();
    // 毒气
    if (e.dead || (e.hp / e.max) < 0.6) {
      g.fillStyle = 'rgba(120,200,110,0.10)';
      g.beginPath(); g.ellipse(0, -r * 0.4, r * 1.1, r * 0.8, 0, 0, D.TAU); g.fill();
    }
    g.restore();
    hpBar(g, e); affixTags(g, e); windRing(g, e);
  }

  function drawWarlock(g, e, t) {
    var r = e.r, float = Math.sin(t * 2.5) * 3;
    g.save(); g.translate(e.x, e.y);
    shadow(g, r * 1.7, 0.42);
    var flash = e.flash > 0;
    // 长袍
    var grd = g.createLinearGradient(0, -r * 2.6, 0, 2);
    grd.addColorStop(0, flash ? '#ffffff' : '#5a3a70');
    grd.addColorStop(1, flash ? '#ffffff' : '#2e1c3c');
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(-r * 1.0, 2 + float); g.quadraticCurveTo(-r * 0.85, -r * 2.2 + float, 0, -r * 2.4 + float);
    g.quadraticCurveTo(r * 0.85, -r * 2.2 + float, r * 1.0, 2 + float);
    g.quadraticCurveTo(r * 0.4, r * 0.5 + float, 0, 2 + float);
    g.quadraticCurveTo(-r * 0.4, r * 0.5 + float, -r * 1.0, 2 + float);
    g.closePath(); g.fill();
    // 金色滚边
    g.strokeStyle = flash ? '#fff' : 'rgba(200,160,80,0.75)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(-r * 0.9, 1 + float); g.quadraticCurveTo(0, r * 0.2 + float, r * 0.9, 1 + float); g.stroke();
    // 兜帽内黑腔
    g.fillStyle = '#140b1c';
    g.beginPath(); g.ellipse(0, -r * 1.8 + float, r * 0.52, r * 0.62, 0, 0, D.TAU); g.fill();
    eyeGlow(g, -r * 0.16, -r * 1.85 + float, r * 0.09, '#c78cff');
    eyeGlow(g, r * 0.16, -r * 1.85 + float, r * 0.09, '#c78cff');
    // 兜帽尖
    g.fillStyle = flash ? '#fff' : '#4a2e5e';
    g.beginPath(); g.moveTo(-r * 0.45, -r * 2.1 + float); g.quadraticCurveTo(-r * 0.1, -r * 2.9 + float, r * 0.15, -r * 2.2 + float); g.fill();
    // 法杖
    g.strokeStyle = flash ? '#fff' : '#6a4a33'; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(r * 0.95, 2 + float); g.lineTo(r * 1.15, -r * 2.5 + float); g.stroke();
    var pulse = 0.45 + 0.25 * Math.sin(t * 3);
    g.save(); g.shadowColor = 'rgba(170,110,255,0.9)'; g.shadowBlur = 12;
    g.fillStyle = 'rgba(200,150,255,' + pulse + ')';
    g.beginPath(); g.arc(r * 1.15, -r * 2.6 + float, r * 0.2, 0, D.TAU); g.fill();
    g.restore();
    g.restore();
    hpBar(g, e); affixTags(g, e); windRing(g, e);
  }

  function drawShield(g, e, t) {
    var r = e.r, dir = Math.atan2(G_aimY(e), G_aimX(e));
    g.save(); g.translate(e.x, e.y);
    shadow(g, r * 1.7, 0.4);
    var flash = e.flash > 0;
    // 躯干（重甲）
    g.fillStyle = flash ? '#fff' : '#6b5c3c';
    g.beginPath(); g.ellipse(0, -r * 0.9, r * 0.85, r * 1.0, 0, 0, D.TAU); g.fill();
    // 头盔
    g.fillStyle = flash ? '#fff' : '#8a7a55';
    g.beginPath(); g.ellipse(0, -r * 2.0, r * 0.42, r * 0.4, 0, 0, D.TAU); g.fill();
    g.fillStyle = '#1b1710';
    g.fillRect(-r * 0.3, -r * 2.06, r * 0.6, r * 0.1);
    eyeGlow(g, -r * 0.14, -r * 2.02, r * 0.06, '#ffcf6a');
    eyeGlow(g, r * 0.14, -r * 2.02, r * 0.06, '#ffcf6a');
    // 大盾（朝玩家方向）
    g.save(); g.translate(Math.cos(dir) * r * 1.0, -r * 0.9 + Math.sin(dir) * r * 0.55); g.rotate(dir);
    g.fillStyle = flash ? '#fff' : '#5d4f33';
    g.beginPath(); g.moveTo(-r * 0.35, -r * 0.95); g.lineTo(r * 0.35, -r * 0.95);
    g.lineTo(r * 0.42, r * 0.05); g.quadraticCurveTo(0, r * 0.95, -r * 0.42, r * 0.05); g.closePath(); g.fill();
    g.strokeStyle = flash ? '#fff' : 'rgba(220,190,120,0.85)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-r * 0.28, -r * 0.85); g.lineTo(r * 0.28, -r * 0.85);
    g.lineTo(r * 0.34, 0); g.quadraticCurveTo(0, r * 0.8, -r * 0.34, 0); g.closePath(); g.stroke();
    g.fillStyle = flash ? '#fff' : 'rgba(240,200,110,0.9)';
    g.beginPath(); g.arc(0, -r * 0.42, r * 0.12, 0, D.TAU); g.fill();
    g.restore();
    g.restore();
    hpBar(g, e); affixTags(g, e); windRing(g, e);
  }

  function drawBurster(g, e, t) {
    var r = e.r;
    var charging = e.windup > 0 && e.atkT > 0;
    var glow = charging ? (1 - e.atkT / (e.atkDur || 1)) : 0;
    g.save(); g.translate(e.x, e.y);
    shadow(g, r * 1.5, 0.35);
    var flash = e.flash > 0;
    // 腿
    g.strokeStyle = flash ? '#fff' : '#6e2f22'; g.lineWidth = 1.6;
    for (var s = -1; s <= 1; s += 2) {
      for (var i = 0; i < 3; i++) {
        var aa = s * (0.5 + i * 0.32);
        g.beginPath(); g.moveTo(s * r * 0.3, -r * 0.5);
        g.lineTo(s * r * 0.3 + Math.sin(aa) * r * 1.0, -r * 0.5 + Math.cos(aa) * r * 0.5 + r * 0.35); g.stroke();
      }
    }
    // 甲壳
    var grd = g.createLinearGradient(0, -r * 1.7, 0, 0);
    grd.addColorStop(0, flash ? '#ffffff' : (charging ? '#ffc07a' : '#c25b3a'));
    grd.addColorStop(1, flash ? '#ffffff' : (charging ? '#ff8a4a' : '#7c3320'));
    g.fillStyle = grd;
    g.beginPath(); g.ellipse(0, -r * 0.85, r * 0.95, r * 1.05, 0, 0, D.TAU); g.fill();
    // 甲壳分节
    g.strokeStyle = 'rgba(40,16,10,0.55)'; g.lineWidth = 1.2;
    for (var k = 1; k <= 2; k++) {
      g.beginPath(); g.ellipse(0, -r * 0.85, r * 0.95 * (0.35 + k * 0.22), r * 1.05 * (0.35 + k * 0.22), 0, 0.4, Math.PI - 0.4); g.stroke();
    }
    // 尖刺
    g.fillStyle = flash ? '#fff' : '#e8b06a';
    for (var j = 0; j < 2; j++) {
      var side = j === 0 ? -1 : 1;
      g.beginPath(); g.moveTo(side * r * 0.6, -r * 1.5); g.lineTo(side * r * 1.35, -r * 1.95); g.lineTo(side * r * 0.55, -r * 1.15); g.fill();
    }
    // 熔火裂缝
    g.strokeStyle = 'rgba(255,190,90,' + (0.45 + 0.5 * glow) + ')'; g.lineWidth = 2;
    g.save(); g.shadowColor = '#ffb44a'; g.shadowBlur = 8 + 8 * glow;
    g.beginPath(); g.moveTo(-r * 0.5, -r * 1.15); g.lineTo(-r * 0.1, -r * 0.5); g.lineTo(-r * 0.35, -r * 0.15); g.lineTo(r * 0.15, -r * 0.75); g.stroke();
    g.restore();
    // 眼
    eyeGlow(g, -r * 0.3, -r * 1.35, r * 0.07, '#ffd479');
    eyeGlow(g, r * 0.3, -r * 1.35, r * 0.07, '#ffd479');
    g.restore();
    hpBar(g, e); affixTags(g, e); windRing(g, e);
  }

  function drawBoss(g, e, G) {
    // 红晕
    g.save();
    var gr = g.createRadialGradient(e.x, e.y, 10, e.x, e.y, 110);
    gr.addColorStop(0, 'rgba(190,50,60,0.22)');
    gr.addColorStop(1, 'rgba(190,50,60,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(e.x, e.y, 110, 0, D.TAU); g.fill();
    g.restore();

    D.drawHero(g, {
      x: e.x, y: e.y, time: G.time, aim: Math.atan2(G.player.y - e.y, G.player.x - e.x),
      faceLeft: false, moving: false, walkPhase: 0, atkT: 0, atkDur: 0.4,
      scale: 2.15, flash: e.flash, pal: D.PAL.boss, boss: true
    });

    // 前摇 telegraph
    if (e.tele > 0) {
      var k = 1 - e.tele / (e.teleType === 'slam' ? 0.75 : 0.5);
      g.save();
      if (e.teleType === 'slam') {
        g.fillStyle = 'rgba(230,60,50,' + (0.12 + 0.28 * k) + ')';
        g.beginPath(); g.arc(e.x, e.y, e.teleR, 0, D.TAU); g.fill();
        g.strokeStyle = 'rgba(255,120,90,' + (0.5 + 0.4 * k) + ')';
        g.lineWidth = 3;
        g.beginPath(); g.arc(e.x, e.y, e.teleR, 0, D.TAU); g.stroke();
      } else {
        g.strokeStyle = 'rgba(255,90,70,' + (0.35 + 0.45 * k) + ')';
        g.lineWidth = 26; g.lineCap = 'round';
        g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(e.x + e.cvx * 300, e.y + e.cvy * 300); g.stroke();
      }
      g.restore();
    }
  }

  /* ---------------- 弹道 ---------------- */
  /* 重击箭拖尾：必须用世界坐标画（在 rotate 之前），否则轨迹会被二次旋转成“分叉” */
  function drawHeavyTrail(g, s) {
    if (!s.tr || s.tr.length < 6) return;
    var n = s.tr.length;
    var tx = s.tr[0], ty = s.tr[1];
    var hx = s.tr[n - 2], hy = s.tr[n - 1];
    g.save();
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(tx, ty);
    for (var i = 2; i < n; i += 2) g.lineTo(s.tr[i], s.tr[i + 1]);
    g.lineTo(s.x, s.y);
    g.shadowColor = 'rgba(255,140,40,0.75)'; g.shadowBlur = 10;
    var layers = [[8.4, 0.10], [3.9, 0.24], [1.5, 0.34]];
    for (var l = 0; l < layers.length; l++) {
      var lg = g.createLinearGradient(tx, ty, hx, hy);
      var la = layers[l][1];
      lg.addColorStop(0, 'rgba(255,145,50,0)');
      lg.addColorStop(0.55, 'rgba(255,178,85,' + (la * 0.5).toFixed(3) + ')');
      lg.addColorStop(1, 'rgba(255,232,175,' + la.toFixed(3) + ')');
      g.strokeStyle = lg; g.lineWidth = layers[l][0]; g.stroke();
    }
    g.restore();
  }

  function drawShot(g, s) {
    if (s.kind === 'arrow' && s.heavy) drawHeavyTrail(g, s);
    g.save();
    g.translate(s.x, s.y);
    g.rotate(s.a);
    if (s.kind === 'arrow') {
      if (s.heavy) {
        // 重击箭：炽金色能量箭（拖尾由 drawHeavyTrail 在世界坐标里画）
        g.save();
        g.shadowColor = 'rgba(255,150,50,0.95)'; g.shadowBlur = 9;
        g.strokeStyle = '#7a3a12'; g.lineWidth = 4.6; g.lineCap = 'round';
        g.beginPath(); g.moveTo(-12, 0); g.lineTo(11, 0); g.stroke();
        g.strokeStyle = '#ffc257'; g.lineWidth = 2.9;
        g.beginPath(); g.moveTo(-12, 0); g.lineTo(11, 0); g.stroke();
        g.restore();
        g.fillStyle = '#fff0c2';
        g.beginPath(); g.moveTo(17.5, 0); g.lineTo(10, -4.4); g.lineTo(10, 4.4); g.fill();
        g.fillStyle = '#ff9a3c';
        g.beginPath(); g.moveTo(-12, 0); g.lineTo(-16.5, -3.6); g.lineTo(-16.5, 3.6); g.fill();
      } else {
        g.strokeStyle = '#d9c9a0'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(-8, 0); g.lineTo(8, 0); g.stroke();
        g.fillStyle = '#e8dcc0';
        g.beginPath(); g.moveTo(10, 0); g.lineTo(5, -2.5); g.lineTo(5, 2.5); g.fill();
      }
    } else if (s.kind === 'enemy_arrow' || s.kind === 'bone') {
      g.fillStyle = s.kind === 'bone' ? '#cfd8c8' : '#c9b8a0';
      g.fillRect(-7, -1.5, 14, 3);
    } else if (s.kind === 'orb') {
      var gr = g.createRadialGradient(0, 0, 1, 0, 0, 8);
      gr.addColorStop(0, 'rgba(230,180,255,1)');
      gr.addColorStop(1, 'rgba(140,80,220,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(0, 0, 8, 0, D.TAU); g.fill();
    } else {
      var g2 = g.createRadialGradient(0, 0, 1, 0, 0, 9);
      g2.addColorStop(0, 'rgba(200,240,255,1)');
      g2.addColorStop(1, 'rgba(90,150,255,0)');
      g.fillStyle = g2;
      g.beginPath(); g.arc(0, 0, 9, 0, D.TAU); g.fill();
    }
    g.restore();
  }
})();
