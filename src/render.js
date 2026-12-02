/* render.js — 画布渲染（房间/实体/特效/光照） */
(function () {
  var D = (window.DSC = window.DSC || {});
  var T = 48;
  var frameT = 0;   // 当前帧时间（供弹体动画用）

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
    frameT = G.time || 0;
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
        if (f.frostStack) {
          // 暴风雪：旋涡冰环 + 飞舞雪点 + 边缘冰刺
          var t2 = G.time;
          g.strokeStyle = 'rgba(180,226,255,0.5)'; g.lineWidth = 1.6;
          for (var ri = 0; ri < 3; ri++) {
            var rr = f.r * (0.42 + 0.22 * ri);
            var ra = t2 * (1.4 + ri * 0.5) + ri;
            g.beginPath(); g.arc(f.x, f.y, rr, ra, ra + 1.15); g.stroke();
            g.beginPath(); g.arc(f.x, f.y, rr, ra + Math.PI, ra + Math.PI + 1.15); g.stroke();
          }
          for (var si = 0; si < 14; si++) {
            var sa = t2 * 1.7 + si * 0.9;
            var sd = f.r * (0.2 + ((si * 37) % 100) / 125);
            var sx = f.x + Math.cos(sa) * sd, sy = f.y + Math.sin(sa * 1.3) * sd * 0.8;
            g.fillStyle = 'rgba(226,244,255,' + (0.35 + 0.4 * ((si % 3) / 2)) + ')';
            g.beginPath(); g.arc(sx, sy, 1.6 + (si % 3) * 0.6, 0, D.TAU); g.fill();
          }
          for (var ic = 0; ic < 8; ic++) {
            var ia = ic * Math.PI / 4 + 0.2;
            var ix = f.x + Math.cos(ia) * f.r * 0.94, iy = f.y + Math.sin(ia) * f.r * 0.94;
            g.fillStyle = 'rgba(200,235,255,0.75)';
            g.beginPath();
            g.moveTo(ix + Math.cos(ia) * 7, iy + Math.sin(ia) * 7);
            g.lineTo(ix + Math.cos(ia + 2.2) * 4, iy + Math.sin(ia + 2.2) * 4);
            g.lineTo(ix + Math.cos(ia - 2.2) * 4, iy + Math.sin(ia - 2.2) * 4);
            g.closePath(); g.fill();
          }
        }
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
        // 预警圈 + 逐渐填满的落点
        g.strokeStyle = 'rgba(255,150,90,' + (0.35 + 0.4 * k) + ')';
        g.lineWidth = 2; g.setLineDash([8, 6]);
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.stroke();
        g.setLineDash([]);
        g.fillStyle = 'rgba(255,120,60,' + (0.10 + 0.16 * k) + ')';
        g.beginPath(); g.arc(f.x, f.y, f.r * k, 0, D.TAU); g.fill();
        // 落下的陨石本体（最后 45% 时间内从高空砸下）
        if (k > 0.55) {
          var mk = (k - 0.55) / 0.45;
          var dropY = f.y - (1 - mk) * 340;
          var lead = Math.max(1, 22 * mk + 8);
          var tl = 130 + 90 * mk;
          var mg = g.createLinearGradient(f.x, dropY - tl, f.x, dropY);
          mg.addColorStop(0, 'rgba(255,120,40,0)');
          mg.addColorStop(0.45, 'rgba(255,150,60,0.42)');
          mg.addColorStop(1, 'rgba(255,214,150,0.78)');
          g.strokeStyle = mg; g.lineWidth = lead * 1.15; g.lineCap = 'round';
          g.beginPath(); g.moveTo(f.x, dropY - tl); g.lineTo(f.x, dropY); g.stroke();
          g.strokeStyle = 'rgba(255,246,214,0.55)'; g.lineWidth = Math.max(1.5, lead * 0.3);
          g.beginPath(); g.moveTo(f.x, dropY - tl * 0.7); g.lineTo(f.x, dropY); g.stroke();
          var rg = g.createRadialGradient(f.x, dropY, 1, f.x, dropY, lead * 1.25);
          rg.addColorStop(0, 'rgba(255,252,238,1)');
          rg.addColorStop(0.35, 'rgba(255,205,120,0.95)');
          rg.addColorStop(0.72, 'rgba(232,110,40,0.75)');
          rg.addColorStop(1, 'rgba(150,45,15,0)');
          g.save();
          g.translate(f.x, dropY); g.scale(0.82, 1.45);
          g.fillStyle = rg;
          g.beginPath(); g.arc(0, 0, lead, 0, D.TAU); g.fill();
          g.restore();
        }
        g.restore();
      } else if (f.type === 'stop') {
        g.save();
        var sc = G.player ? G.player : { x: f.x || 0, y: f.y || 0 };
        var sp = 0.5 + 0.5 * Math.sin(G.time * 3.2);
        var sg = g.createRadialGradient(sc.x, sc.y, 8, sc.x, sc.y, 300);
        sg.addColorStop(0, 'rgba(150,190,255,0.10)');
        sg.addColorStop(0.7, 'rgba(120,150,220,0.05)');
        sg.addColorStop(1, 'rgba(90,110,170,0)');
        g.fillStyle = sg;
        g.beginPath(); g.arc(sc.x, sc.y, 300, 0, D.TAU); g.fill();
        g.translate(sc.x, sc.y);
        g.strokeStyle = 'rgba(190,220,255,' + (0.30 + 0.25 * sp) + ')';
        g.lineWidth = 2; g.setLineDash([16, 12]);
        g.beginPath(); g.arc(0, 0, 120 + 6 * sp, 0, D.TAU); g.stroke();
        g.setLineDash([]);
        g.strokeStyle = 'rgba(210,235,255,0.55)';
        for (var ti = 0; ti < 12; ti++) {
          var ta = ti * Math.PI / 6 - G.time * 0.35;
          g.lineWidth = ti % 3 === 0 ? 3 : 1.4;
          g.beginPath();
          g.moveTo(Math.cos(ta) * 148, Math.sin(ta) * 148);
          g.lineTo(Math.cos(ta) * (ti % 3 === 0 ? 128 : 136), Math.sin(ta) * (ti % 3 === 0 ? 128 : 136));
          g.stroke();
        }
        g.fillStyle = 'rgba(205,230,255,' + (0.5 + 0.3 * sp) + ')';
        g.beginPath(); g.arc(0, 0, 3.4, 0, D.TAU); g.fill();
        g.restore();
        g.save();
        var gk = 1 - f.t / f.dur;
        g.fillStyle = 'rgba(110,190,110,' + (0.06 + 0.16 * gk) + ')';
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.fill();
        g.strokeStyle = 'rgba(140,220,140,' + (0.35 * gk) + ')';
        g.lineWidth = 1.5; g.setLineDash([6, 6]);
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.stroke();
        g.restore();
      } else if (f.type === 'fire') {
        g.save();
        var fk = 0.6 + 0.4 * Math.sin(G.time * 12 + f.x);
        g.fillStyle = 'rgba(255,120,50,' + (0.12 + 0.08 * fk) + ')';
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.fill();
        g.strokeStyle = 'rgba(255,170,90,' + (0.45 * fk) + ')';
        g.lineWidth = 2; g.setLineDash([5, 7]);
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.stroke();
        g.restore();
      } else if (f.type === 'hazard') {
        g.save();
        var hk = 0.5 + 0.5 * Math.sin(G.time * 3.2);
        g.fillStyle = 'rgba(140,60,120,' + (0.10 + 0.06 * hk) + ')';
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.fill();
        g.strokeStyle = f.color || '#ff5c8a';
        g.globalAlpha = 0.35 + 0.25 * hk;
        g.lineWidth = 2; g.setLineDash([14, 10]);
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.stroke();
        g.restore();
      } else if (f.type === 'revive') {
        g.save();
        var rk = Math.min(1, f.t / f.dur);
        g.strokeStyle = 'rgba(124,224,160,0.55)';
        g.lineWidth = 2; g.setLineDash([6, 6]);
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.stroke();
        g.setLineDash([]);
        g.strokeStyle = 'rgba(170,255,200,0.9)'; g.lineWidth = 3;
        g.beginPath(); g.arc(f.x, f.y, f.r, -Math.PI / 2, -Math.PI / 2 + D.TAU * rk); g.stroke();
        g.restore();
      } else if (f.type === 'gas') {
        g.save();
        g.fillStyle = 'rgba(110,160,90,' + (0.18 * (1 - f.t / f.dur)) + ')';
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, D.TAU); g.fill();
        g.restore();
      } else if (f.type === 'beam') {
        var bw2 = f.width || 20, bdel = f.delay || 0;
        g.save();
        g.translate(f.x, f.y); g.rotate(f.aim);
        if (f.enemyBeam) {
          var egr = g.createLinearGradient(0, 0, f.len, 0);
          egr.addColorStop(0, 'rgba(255,170,140,0.75)');
          egr.addColorStop(1, 'rgba(255,90,60,0)');
          g.fillStyle = egr;
          g.fillRect(0, -14, f.len, 28);
          g.restore();
          return;
        }
        g.globalCompositeOperation = 'lighter';
        g.lineCap = 'round';
        if (f.t < bdel) {
          // 蓄能：枪口聚能球 + 预亮细线 + 汇聚粒子
          var ck2 = Math.max(0, 1 + (f.t - bdel) / Math.max(0.01, bdel));
          var cg2 = g.createRadialGradient(0, 0, 2, 0, 0, 62 + 46 * ck2);
          cg2.addColorStop(0, 'rgba(240,232,255,' + (0.5 + 0.45 * ck2).toFixed(3) + ')');
          cg2.addColorStop(0.42, 'rgba(168,130,255,' + (0.22 + 0.28 * ck2).toFixed(3) + ')');
          cg2.addColorStop(1, 'rgba(90,60,200,0)');
          g.fillStyle = cg2;
          g.beginPath(); g.arc(0, 0, 62 + 46 * ck2, 0, D.TAU); g.fill();
          g.strokeStyle = 'rgba(214,198,255,' + (0.16 + 0.3 * ck2).toFixed(3) + ')';
          g.lineWidth = 1 + 2.6 * ck2;
          g.beginPath(); g.moveTo(0, 0); g.lineTo(f.len, 0); g.stroke();
          for (var cp2 = 0; cp2 < 10; cp2++) {
            var ca2 = cp2 / 10 * D.TAU + frameT * 2.4;
            var cr2 = 78 * (1 - ck2) + 9;
            g.fillStyle = 'rgba(216,198,255,' + (0.2 + 0.45 * ck2).toFixed(3) + ')';
            g.beginPath(); g.arc(Math.cos(ca2) * cr2, Math.sin(ca2) * cr2, 1.7, 0, D.TAU); g.fill();
          }
          g.restore();
          return;
        }
        var bk2 = Math.min(1, f.t - bdel);
        var fadeIn2 = Math.min(1, bk2 / 0.12);
        var pulse2 = 0.88 + 0.12 * Math.sin(frameT * 17);
        // 外层光晕
        g.strokeStyle = 'rgba(150,110,255,' + (0.075 * fadeIn2).toFixed(3) + ')';
        g.lineWidth = bw2 * 2.2 * pulse2;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(f.len, 0); g.stroke();
        // 中层主体
        var bg1 = g.createLinearGradient(0, 0, f.len, 0);
        bg1.addColorStop(0, 'rgba(206,188,255,' + (0.5 * fadeIn2).toFixed(3) + ')');
        bg1.addColorStop(0.72, 'rgba(150,110,250,' + (0.3 * fadeIn2).toFixed(3) + ')');
        bg1.addColorStop(1, 'rgba(120,90,220,0)');
        g.strokeStyle = bg1;
        g.lineWidth = bw2 * 0.82 * pulse2;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(f.len, 0); g.stroke();
        // 白芯
        g.strokeStyle = 'rgba(255,250,255,' + (0.8 * fadeIn2).toFixed(3) + ')';
        g.lineWidth = Math.max(1.6, bw2 * 0.13);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(f.len, 0); g.stroke();
        // 沿射线流动的能量脉冲
        for (var bp2 = 0; bp2 < 9; bp2++) {
          var bx3 = ((frameT * 620 + bp2 * f.len / 9) % f.len);
          var bgd = g.createRadialGradient(bx3, 0, 0, bx3, 0, bw2 * 0.9);
          bgd.addColorStop(0, 'rgba(255,255,255,0.22)');
          bgd.addColorStop(0.5, 'rgba(200,175,255,0.12)');
          bgd.addColorStop(1, 'rgba(150,110,255,0)');
          g.fillStyle = bgd;
          g.beginPath(); g.arc(bx3, 0, bw2 * 0.62, 0, D.TAU); g.fill();
        }
        // 边缘电弧
        for (var ba2 = 0; ba2 < 3; ba2++) {
          var bph2 = frameT * 9 + ba2 * 2.1;
          g.strokeStyle = 'rgba(214,196,255,' + ((0.16 + 0.1 * ba2) * fadeIn2).toFixed(3) + ')';
          g.lineWidth = 1.1;
          g.beginPath();
          for (var bxx = 0; bxx <= f.len; bxx += 34) {
            var offy2 = Math.sin(bxx * 0.042 + bph2) * (bw2 * 0.34 + 3) * (1 - bxx / f.len * 0.4);
            if (bxx === 0) g.moveTo(bxx, offy2); else g.lineTo(bxx, offy2);
          }
          g.stroke();
        }
        // 枪口 + 端点爆闪
        var mg2 = g.createRadialGradient(0, 0, 0, 0, 0, bw2 * 1.15);
        mg2.addColorStop(0, 'rgba(255,255,255,' + (0.34 * fadeIn2).toFixed(3) + ')');
        mg2.addColorStop(0.4, 'rgba(200,170,255,' + (0.18 * fadeIn2).toFixed(3) + ')');
        mg2.addColorStop(1, 'rgba(140,100,255,0)');
        g.fillStyle = mg2;
        g.beginPath(); g.arc(0, 0, bw2 * 0.8, 0, D.TAU); g.fill();
        g.beginPath(); g.arc(f.len, 0, bw2 * 1.1, 0, D.TAU); g.fill();
        g.restore();
      } else if (f.type === 'soulcut') {
        var sck = Math.min(1, f.t / f.dur);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.translate(f.x, f.y);
        var shalf = (f.arc * Math.PI / 180) / 2;
        // 主斩击：一条随扩散变薄变亮的宽带
        var srad2 = f.range * (0.62 + 0.56 * Math.min(1, sck * 1.9));
        // 三层错峰刀光：细而锐利，带渐隐残影
        var _sl = f.layers || 3;
        for (var sw3 = 0; sw3 < _sl; sw3++) {
          var sd = Math.max(0, sck - sw3 * 0.075);
          var sa2 = f.range * (0.62 + 0.56 * Math.min(1, sd * 1.9));
          var sb2 = Math.max(0, 1 - sd * 1.5);
          if (sb2 <= 0) continue;
          g.strokeStyle = hexA(f.core || '#ffe6a8', 0.62 * sb2);
          g.lineWidth = Math.max(1.2, (7 - sw3 * 1.8) * sb2);
          g.lineCap = 'round';
          g.beginPath(); g.arc(0, 0, sa2 - sw3 * 5, f.aim - shalf * (0.97 - sw3 * 0.04), f.aim + shalf * (0.97 - sw3 * 0.04)); g.stroke();
        }
        // 白热刃线 + 外缘辉光
        g.strokeStyle = 'rgba(255,255,248,' + (0.9 * (1 - sck)).toFixed(3) + ')';
        g.lineWidth = 2.2;
        g.beginPath(); g.arc(0, 0, srad2, f.aim - shalf * 0.9, f.aim + shalf * 0.9); g.stroke();
        g.strokeStyle = hexA(f.col || '#ffb060', 0.22 * (1 - sck));
        g.lineWidth = 16 * (1 - sck * 0.8);
        g.beginPath(); g.arc(0, 0, srad2, f.aim - shalf, f.aim + shalf); g.stroke();
        // 前缘亮刃
        for (var sw2 = 0; sw2 < 2; sw2++) {
          var ledA = f.aim + (sw2 ? shalf : -shalf);
          var lx = Math.cos(ledA) * srad2, ly = Math.sin(ledA) * srad2;
          var lr = 26 * (1 - sck);
          var lg3 = g.createRadialGradient(lx, ly, 0, lx, ly, lr * 1.8);
          lg3.addColorStop(0, 'rgba(255,255,240,0.85)');
          lg3.addColorStop(0.4, 'rgba(255,196,110,0.4)');
          lg3.addColorStop(1, 'rgba(255,150,60,0)');
          g.fillStyle = lg3;
          g.beginPath(); g.arc(lx, ly, lr * 1.8, 0, D.TAU); g.fill();
        }
        g.strokeStyle = 'rgba(255,180,120,' + (0.4 * (1 - sck)).toFixed(3) + ')';
        g.lineWidth = 1.6;
        var _crk = (f.cracks == null ? 9 : f.cracks);
        for (var ck3 = 0; ck3 < _crk; ck3++) {
          var ca3 = f.aim - shalf + (ck3 / Math.max(1, _crk - 1)) * shalf * 2;
          var r03 = f.range * (0.22 + 0.55 * sck), r13 = r03 + 24 + (ck3 % 3) * 16;
          g.beginPath();
          g.moveTo(Math.cos(ca3) * r03, Math.sin(ca3) * r03);
          g.lineTo(Math.cos(ca3) * r13, Math.sin(ca3) * r13);
          g.stroke();
        }
        g.restore();
      }
    });

    // 敌人
    var list = G.enemies.filter(function (e) { return !e.dead; });
    list.sort(function (a, b) { return a.y - b.y; });
    list.forEach(function (e) {
      drawEnemy(g, e, G); affixTags(g, e); drawCast(g, e);
      if (e.frozenT > 0 || e.freezeT > 0) {
        g.save();
        g.globalAlpha = e.freezeT > 0 ? 0.38 : 0.26;
        g.fillStyle = '#9fd2ff';
        g.beginPath(); g.arc(e.x, e.y - 10, e.r + 9, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;
        g.fillStyle = '#dff1ff';
        g.font = 'bold 12px system-ui, sans-serif';
        g.textAlign = 'center';
        g.fillText(e.freezeT > 0 ? '❄ 冻结' : '❄', e.x, e.y - e.r - 12);
        if (e.freezeT > 0) {
          g.globalAlpha = 0.85; g.strokeStyle = '#dff1ff'; g.lineWidth = 1.4;
          for (var fi = 0; fi < 3; fi++) {
            var fa = G.time * 0.6 + fi * 2.1, fr = e.r + 7;
            g.beginPath(); g.moveTo(e.x + Math.cos(fa) * fr * 0.6, e.y - 8 + Math.sin(fa) * fr * 0.6);
            g.lineTo(e.x + Math.cos(fa) * fr, e.y - 8 + Math.sin(fa) * fr); g.stroke();
          }
        }
        g.restore();
      }
    });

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

    // 致命狙击蓄力：贯穿瞄准线 + 蓄能环 + 汇聚粒子
    if (G.player && G.chargeShot && G.chargeShot.s) {
      var csg = G.chargeShot, csp = G.player;
      var cpr = Math.min(1, 1 - csg.t / (csg.s.charge || 1));
      var aimA = csp.aim;
      var len = Math.min(560, (csg.s.range || 900));
      var ox = csp.x + Math.cos(aimA) * 18, oy = csp.y - 16 + Math.sin(aimA) * 18;
      var ex = csp.x + Math.cos(aimA) * len, ey = csp.y - 16 + Math.sin(aimA) * len;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = 'rgba(255,180,80,' + (0.05 + 0.16 * cpr).toFixed(3) + ')';
      g.lineWidth = 7 + 9 * cpr;
      g.beginPath(); g.moveTo(ox, oy); g.lineTo(ex, ey); g.stroke();
      g.setLineDash([16, 12]); g.lineDashOffset = -frameT * 90;
      g.strokeStyle = 'rgba(255,214,140,' + (0.10 + 0.35 * cpr).toFixed(3) + ')';
      g.lineWidth = 1.2 + 2.6 * cpr;
      g.beginPath(); g.moveTo(ox, oy); g.lineTo(ex, ey); g.stroke();
      g.setLineDash([]);
      g.strokeStyle = 'rgba(255,250,236,' + (0.18 + 0.55 * cpr).toFixed(3) + ')';
      g.lineWidth = 0.8 + 1.1 * cpr;
      g.beginPath(); g.moveTo(ox, oy); g.lineTo(ex, ey); g.stroke();
      // 末端狙击镜分划
      g.strokeStyle = 'rgba(255,232,180,' + (0.30 + 0.45 * cpr).toFixed(3) + ')';
      g.lineWidth = 1.4;
      g.beginPath(); g.arc(ex, ey, 16 + 4 * cpr, 0, D.TAU); g.stroke();
      g.beginPath(); g.arc(ex, ey, 4.5, 0, D.TAU); g.stroke();
      g.beginPath(); g.moveTo(ex - 26, ey); g.lineTo(ex - 10, ey); g.stroke();
      g.beginPath(); g.moveTo(ex + 10, ey); g.lineTo(ex + 26, ey); g.stroke();
      g.beginPath(); g.moveTo(ex, ey - 26); g.lineTo(ex, ey - 10); g.stroke();
      g.beginPath(); g.moveTo(ex, ey + 10); g.lineTo(ex, ey + 26); g.stroke();
      g.strokeStyle = 'rgba(255,206,120,' + (0.35 + 0.45 * cpr).toFixed(3) + ')';
      g.lineWidth = 3;
      g.beginPath(); g.arc(csp.x, csp.y + 2, 30 + 6 * cpr, -Math.PI / 2, -Math.PI / 2 + D.TAU * cpr); g.stroke();
      g.strokeStyle = 'rgba(255,236,190,0.35)'; g.lineWidth = 1.2;
      g.setLineDash([6, 7]); g.lineDashOffset = frameT * 40;
      g.beginPath(); g.ellipse(csp.x, csp.y + 2, 40 + 10 * cpr, 14 + 4 * cpr, 0, 0, D.TAU); g.stroke();
      g.setLineDash([]);
      for (var ci = 0; ci < 12; ci++) {
        var cph = (frameT * 1.6 + ci / 12) % 1;
        var rad = (1 - cph) * (46 + 26 * cpr) + 10;
        var ca = ci * 1.9 + frameT * 2.4;
        var cxp = csp.x + Math.cos(ca) * rad, cyp = csp.y - 16 + Math.sin(ca) * rad * 0.8;
        g.fillStyle = 'rgba(255,' + (200 + Math.round(45 * cph)) + ',150,' + (0.8 * cph).toFixed(3) + ')';
        g.beginPath(); g.arc(cxp, cyp, 1.2 + 2.2 * cph, 0, D.TAU); g.fill();
      }
      var orbR = 4 + 9 * cpr;
      var og2 = g.createRadialGradient(csp.x + 14, csp.y - 18, 1, csp.x + 14, csp.y - 18, orbR * 2.2);
      og2.addColorStop(0, 'rgba(255,255,246,0.8)');
      og2.addColorStop(0.4, 'rgba(255,196,96,0.5)');
      og2.addColorStop(1, 'rgba(255,140,40,0)');
      g.fillStyle = og2;
      g.beginPath(); g.arc(csp.x + 14, csp.y - 18, orbR * 2.2, 0, D.TAU); g.fill();
      g.restore();
    }

    // 战士重击蓄力：扇形范围预览（随蓄力扩张，跨过重击阈值后转为琥珀色并脉冲）
    if (G.player && G.run && G.run.cls === 'warrior' && G.player.charging) {
      var cwr = D.CLASSES.warrior || {};
      var cwt = G.chargeT ? G.chargeT() : 0;
      var cwReady = cwt >= 0.5;
      var cwK = Math.min(1, cwt / 0.5);                    // 0..1 = 轻击范围 → 重击范围
      var cwR0 = cwr.basicRange || 88, cwR1 = cwr.heavyRange || 106;
      var cwA0 = (cwr.basicArc || 104) * Math.PI / 180, cwA1 = (cwr.heavyArc || 120) * Math.PI / 180;
      var cwR = cwR0 + (cwR1 - cwR0) * cwK;
      var cwA = cwA0 + (cwA1 - cwA0) * cwK;
      var cwPulse = cwReady ? 1 + 0.045 * Math.sin(G.time * 11) : 1;
      var cwRGB = cwReady ? '255,190,90' : '255,236,190';
      var cwAim = G.player.aim;
      g.save();
      g.translate(G.player.x, G.player.y - 8);
      // 扇形填充
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, cwR * cwPulse, cwAim - cwA / 2, cwAim + cwA / 2);
      g.closePath();
      g.fillStyle = 'rgba(' + cwRGB + ',' + (cwReady ? 0.15 : 0.08) + ')';
      g.fill();
      // 内缘一圈淡淡的过渡，避免色块直接压在地面上
      g.beginPath();
      g.arc(0, 0, cwR * cwPulse * 0.55, cwAim - cwA / 2, cwAim + cwA / 2);
      g.strokeStyle = 'rgba(' + cwRGB + ',0.16)';
      g.lineWidth = 1.4;
      g.stroke();
      // 外缘弧 + 两条边线
      g.strokeStyle = 'rgba(' + cwRGB + ',' + (cwReady ? 0.85 : 0.5) + ')';
      g.lineWidth = cwReady ? 2.8 : 1.8;
      g.beginPath();
      g.arc(0, 0, cwR * cwPulse, cwAim - cwA / 2, cwAim + cwA / 2);
      g.stroke();
      g.lineWidth = 1.2;
      [-1, 1].forEach(function (sgn) {
        g.beginPath();
        g.moveTo(Math.cos(cwAim + sgn * cwA / 2) * (cwR * 0.22), Math.sin(cwAim + sgn * cwA / 2) * (cwR * 0.22));
        g.lineTo(Math.cos(cwAim + sgn * cwA / 2) * cwR * cwPulse, Math.sin(cwAim + sgn * cwA / 2) * cwR * cwPulse);
        g.stroke();
      });
      // 就绪后：外弧加刻度 + 一圈脉冲扩散
      if (cwReady) {
        g.lineWidth = 1.6;
        for (var cwI = 0; cwI <= 6; cwI++) {
          var cwAng = cwAim - cwA / 2 + (cwI / 6) * cwA;
          g.beginPath();
          g.moveTo(Math.cos(cwAng) * cwR * cwPulse, Math.sin(cwAng) * cwR * cwPulse);
          g.lineTo(Math.cos(cwAng) * (cwR * cwPulse + 5), Math.sin(cwAng) * (cwR * cwPulse + 5));
          g.stroke();
        }
        var cwPh = (G.time * 1.6) % 1;
        g.strokeStyle = 'rgba(255,200,110,' + (0.35 * (1 - cwPh)) + ')';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(0, 0, cwR * (0.9 + 0.35 * cwPh), cwAim - cwA / 2, cwAim + cwA / 2);
        g.stroke();
      }
      g.restore();

      // 脚下两段式蓄力条：白→金（0~50%）/ 金（50%~100%）
      var pfx = G.player.x, pfy = G.player.y + 2;
      var cwGaugeR = 26;
      var cwS1 = Math.min(0.5, cwt) / 0.5;                 // 0→1：第一段（轻击范围蓄力）
      var cwS2 = Math.max(0, (cwt - 0.5) / 0.5);           // 0→1：第二段（重击超蓄）
      g.save();
      g.strokeStyle = 'rgba(40,48,58,0.55)';
      g.lineWidth = 3.2;
      g.beginPath(); g.arc(pfx, pfy, cwGaugeR, 0, D.TAU); g.stroke();
      g.strokeStyle = 'rgba(255,240,205,0.92)';
      g.lineWidth = 2.6;
      g.beginPath(); g.arc(pfx, pfy, cwGaugeR, -Math.PI / 2, -Math.PI / 2 + Math.PI * cwS1); g.stroke();
      if (cwS2 > 0) {
        g.strokeStyle = 'rgba(255,190,80,0.95)';
        g.lineWidth = 2.6;
        g.beginPath(); g.arc(pfx, pfy, cwGaugeR, Math.PI / 2, Math.PI / 2 + Math.PI * cwS2); g.stroke();
      }
      if (cwReady) {
        g.strokeStyle = 'rgba(255,210,130,' + (0.55 + 0.35 * Math.sin(G.time * 11)) + ')';
        g.lineWidth = 1.4;
        g.beginPath(); g.arc(pfx, pfy, cwGaugeR + 4, 0, D.TAU); g.stroke();
      }
      g.restore();
    }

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

    // 法阵 / 粒子 / 拖影 / 光环
    (G.effects || []).forEach(function (f) {
      var fk = f.dur ? Math.min(1, f.t / f.dur) : 0;
      if (f.type === 'sigil') {
        g.save();
        g.translate(f.x, f.y);
        g.globalCompositeOperation = 'lighter';
        var sr2 = f.r * (0.92 + 0.08 * Math.sin(G.time * 2));
        g.strokeStyle = f.color; g.globalAlpha = 0.5 * (1 - fk);
        g.lineWidth = 2; g.setLineDash([9, 7]); g.lineDashOffset = -G.time * 26;
        g.beginPath(); g.arc(0, 0, sr2, 0, D.TAU); g.stroke();
        g.setLineDash([]); g.lineDashOffset = 0;
        g.globalAlpha = 0.30 * (1 - fk); g.lineWidth = 1.2;
        g.beginPath(); g.arc(0, 0, sr2 * 0.62, 0, D.TAU); g.stroke();
        for (var si = 0; si < 8; si++) {
          var sa = si * D.TAU / 8 + G.time * 0.5;
          g.beginPath();
          g.moveTo(Math.cos(sa) * sr2 * 0.66, Math.sin(sa) * sr2 * 0.66);
          g.lineTo(Math.cos(sa) * sr2 * 0.98, Math.sin(sa) * sr2 * 0.98);
          g.stroke();
        }
        g.restore();
      } else if (f.type === 'burst') {
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = (1 - fk) * 0.9;
        g.strokeStyle = f.color; g.lineWidth = 2;
        for (var bi2 = 0; bi2 < f.n; bi2++) {
          var ba = bi2 * D.TAU / f.n + (f.seed || 0.7);
          var br0 = f.spd * fk * 0.55, br1 = f.spd * fk * 0.9 + 4;
          g.beginPath();
          g.moveTo(f.x + Math.cos(ba) * br0, f.y + Math.sin(ba) * br0 * 0.7);
          g.lineTo(f.x + Math.cos(ba) * br1, f.y + Math.sin(ba) * br1 * 0.7);
          g.stroke();
        }
        g.restore();
      } else if (f.type === 'trail') {
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = f.color; g.lineCap = 'round';
        for (var ti = 0; ti < 3; ti++) {
          var tOff = ti * 7;
          g.globalAlpha = (1 - fk) * (0.35 - ti * 0.09);
          g.lineWidth = 6 - ti * 1.6;
          g.beginPath();
          g.moveTo(f.x - Math.cos(f.ang) * tOff, f.y - Math.sin(f.ang) * tOff);
          g.lineTo(f.x - Math.cos(f.ang) * (tOff + 26), f.y - Math.sin(f.ang) * (tOff + 26));
          g.stroke();
        }
        g.restore();
      } else if (f.type === 'aura') {
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.22 * (1 - fk);
        g.strokeStyle = f.color; g.lineWidth = 2;
        g.beginPath(); g.arc(f.x, f.y, f.r * (0.9 + 0.08 * Math.sin(G.time * 3)), 0, D.TAU); g.stroke();
        g.restore();
      } else if (f.type === 'snipehit') {
        var sk2 = 1 - Math.pow(1 - fk, 2);
        g.save();
        g.translate(f.x, f.y);
        g.rotate(f.aim || 0);
        g.globalCompositeOperation = 'lighter';
        // 白热核心
        var scR = 36 * (1 - fk * 0.7) + 7;
        var scg = g.createRadialGradient(0, 0, 1, 0, 0, scR * 1.9);
        scg.addColorStop(0, 'rgba(255,255,250,' + (0.78 * (1 - fk)).toFixed(3) + ')');
        scg.addColorStop(0.4, 'rgba(255,226,160,' + (0.45 * (1 - fk)).toFixed(3) + ')');
        scg.addColorStop(1, 'rgba(255,150,60,0)');
        g.fillStyle = scg;
        g.beginPath(); g.arc(0, 0, scR * 1.7, 0, D.TAU); g.fill();
        // 沿箭向压扁的冲击波
        for (var sc = 0; sc < 2; sc++) {
          var scA = (1 - fk) * (sc ? 0.55 : 0.95);
          var scW = 34 + (sc ? 132 : 208) * sk2;
          var scH = 8 + (sc ? 34 : 60) * sk2;
          g.strokeStyle = 'rgba(255,' + (sc ? 232 : 248) + ',' + (sc ? 180 : 222) + ',' + scA.toFixed(3) + ')';
          g.lineWidth = (sc ? 1.6 : 3.6) + 3 * (1 - fk);
          g.beginPath(); g.ellipse(0, 0, scW, scH, 0, 0, D.TAU); g.stroke();
        }
        // 前后掠射光条
        g.lineCap = 'round';
        for (var sl = 0; sl < 14; sl++) {
          var sla = (sl / 13 - 0.5) * 0.95 + (sl % 3 - 1) * 0.1;
          var sl0 = 16 + 44 * sk2 + (sl % 4) * 15;
          var sl1 = sl0 + (56 + (sl % 5) * 36) * (1 - fk * 0.45);
          g.strokeStyle = 'rgba(255,' + (198 + (sl % 4) * 15) + ',' + (128 + (sl % 3) * 42) + ',' + ((1 - fk) * 0.55).toFixed(3) + ')';
          g.lineWidth = sl % 3 === 0 ? 2.4 : 1.2;
          g.beginPath();
          g.moveTo(Math.cos(sla) * sl0, Math.sin(sla) * sl0 * 0.55);
          g.lineTo(Math.cos(sla) * sl1, Math.sin(sla) * sl1 * 0.55);
          g.stroke();
        }
        // 纵向光柱
        var pilA = Math.max(0, 1 - fk * 2.2);
        if (pilA > 0) {
          var pilH = 240 * (0.35 + sk2 * 0.65);
          var pilG = g.createLinearGradient(-28, 0, 28, 0);
          pilG.addColorStop(0, 'rgba(255,216,150,0)');
          pilG.addColorStop(0.5, 'rgba(255,252,240,' + (0.5 * pilA).toFixed(3) + ')');
          pilG.addColorStop(1, 'rgba(255,216,150,0)');
          g.fillStyle = pilG;
          g.fillRect(-28, -pilH / 2, 56, pilH);
        }
        g.restore();
      }
    });

    // 施法瞄准预览（方向 / 落点 / 锁定）
    if (G.player) {
      var aimA = G.aiming, aimP = G.player;
      var mww = G.mouseWorld;
      if (aimA) {
        var ac = aimA.over ? 'rgba(255,120,100,' : 'rgba(255,224,160,';
        g.save();
        g.lineWidth = 1.8; g.setLineDash([7, 6]);
        if (aimA.mode === 'dir') {
          if (aimA.s && aimA.s.arc) {
            var secA = Math.atan2(aimA.y - aimP.y, aimA.x - aimP.x);
            var secR = aimA.s.range || 130;
            var secHalf = (aimA.s.arc * Math.PI / 180) / 2;
            g.fillStyle = ac + '0.13)';
            g.beginPath();
            g.moveTo(aimP.x, aimP.y);
            g.arc(aimP.x, aimP.y, secR, secA - secHalf, secA + secHalf);
            g.closePath();
            g.fill(); g.stroke();
            g.setLineDash([]);
            g.strokeStyle = ac + '0.9)'; g.lineWidth = 2.6;
            g.beginPath(); g.arc(aimP.x, aimP.y, secR, secA - secHalf, secA + secHalf); g.stroke();
            g.strokeStyle = ac + '0.35)'; g.lineWidth = 1.2;
            for (var seci = 1; seci <= 3; seci++) {
              g.beginPath();
              g.arc(aimP.x, aimP.y, secR * seci / 4, secA - secHalf, secA + secHalf);
              g.stroke();
            }
            g.setLineDash([7, 6]);
          }
          g.strokeStyle = ac + '0.55)';
          g.beginPath(); g.moveTo(aimP.x, aimP.y); g.lineTo(aimA.x, aimA.y); g.stroke();
          var da = Math.atan2(aimA.y - aimP.y, aimA.x - aimP.x);
          g.setLineDash([]);
          g.lineWidth = 2.4; g.strokeStyle = ac + '0.9)';
          g.beginPath(); g.arc(aimA.x, aimA.y, 11, 0, D.TAU); g.stroke();
          g.beginPath();
          g.moveTo(aimA.x + Math.cos(da) * 18, aimA.y + Math.sin(da) * 18);
          g.lineTo(aimA.x + Math.cos(da) * 8, aimA.y + Math.sin(da) * 8 + 7);
          g.moveTo(aimA.x + Math.cos(da) * 18, aimA.y + Math.sin(da) * 18);
          g.lineTo(aimA.x + Math.cos(da) * 8, aimA.y + Math.sin(da) * 8 - 7);
          g.stroke();
        } else if (aimA.mode === 'ground') {
          var grR = (aimA.s.radius || aimA.s.r || 90);
          g.strokeStyle = ac + '0.7)'; g.lineWidth = 2;
          g.beginPath(); g.arc(aimA.x, aimA.y, grR, 0, D.TAU); g.stroke();
          g.fillStyle = ac + '0.10)'; g.fill();
          g.setLineDash([]);
          g.strokeStyle = ac + '0.95)'; g.lineWidth = 1.6;
          g.beginPath(); g.arc(aimA.x, aimA.y, grR * (0.35 + 0.05 * Math.sin(G.time * 5)), 0, D.TAU); g.stroke();
          g.beginPath();
          g.moveTo(aimA.x - 12, aimA.y); g.lineTo(aimA.x + 12, aimA.y);
          g.moveTo(aimA.x, aimA.y - 12); g.lineTo(aimA.x, aimA.y + 12);
          g.stroke();
        } else if (aimA.mode === 'self') {
          // 自身范围：以玩家为圆心的实心圈
          var srR = aimA.s.radius || (aimA.s.dist ? 0 : 120);
          if (srR > 0) {
            g.setLineDash([]);
            g.fillStyle = ac + '0.10)';
            g.strokeStyle = ac + '0.75)'; g.lineWidth = 2;
            g.beginPath(); g.arc(aimP.x, aimP.y, srR, 0, D.TAU); g.fill(); g.stroke();
            g.strokeStyle = ac + '0.9)'; g.lineWidth = 1.6;
            g.beginPath(); g.arc(aimP.x, aimP.y, srR * (0.55 + 0.05 * Math.sin(G.time * 6)), 0, D.TAU); g.stroke();
            g.fillStyle = ac + '0.85)';
            for (var si4 = 0; si4 < 8; si4++) {
              var sa4 = si4 * D.TAU / 8 + G.time * 0.6;
              g.beginPath(); g.arc(aimP.x + Math.cos(sa4) * srR, aimP.y + Math.sin(sa4) * srR, 2.4, 0, D.TAU); g.fill();
            }
          }
        } else if (aimA.mode === 'cone') {
          // 扇形范围：朝准心的扇形填充 + 弧线
          var coA = Math.atan2(aimA.y - aimP.y, aimA.x - aimP.x);
          var coR = aimA.s.range || 130;
          var coH = ((aimA.s.arc || 100) * Math.PI / 180) / 2;
          g.setLineDash([]);
          g.fillStyle = ac + '0.12)';
          g.beginPath(); g.moveTo(aimP.x, aimP.y);
          g.arc(aimP.x, aimP.y, coR, coA - coH, coA + coH); g.closePath(); g.fill();
          g.strokeStyle = ac + '0.9)'; g.lineWidth = 2.4;
          g.beginPath(); g.arc(aimP.x, aimP.y, coR, coA - coH, coA + coH); g.stroke();
          g.strokeStyle = ac + '0.35)'; g.lineWidth = 1.2;
          for (var coi = 1; coi <= 3; coi++) {
            g.beginPath(); g.arc(aimP.x, aimP.y, coR * coi / 4, coA - coH, coA + coH); g.stroke();
          }
          g.strokeStyle = ac + '0.6)'; g.lineWidth = 1.6;
          g.beginPath(); g.moveTo(aimP.x, aimP.y); g.lineTo(aimP.x + Math.cos(coA) * coR, aimP.y + Math.sin(coA) * coR); g.stroke();
        } else if (aimA.mode === 'lock') {
          if (aimA.target) {
            var tg = aimA.target;
            g.setLineDash([]); g.strokeStyle = ac + '0.9)'; g.lineWidth = 2;
            g.beginPath(); g.arc(tg.x, tg.y, tg.r + 12, 0, D.TAU); g.stroke();
            g.strokeStyle = ac + '0.55)'; g.lineWidth = 1.4;
            g.beginPath(); g.moveTo(aimP.x, aimP.y); g.lineTo(tg.x, tg.y); g.stroke();
            g.fillStyle = ac + '1)';
            for (var q = 0; q < 4; q++) {
              var qa = q * D.TAU / 4 + Math.PI / 4;
              g.beginPath();
              g.arc(tg.x + Math.cos(qa) * (tg.r + 16), tg.y + Math.sin(qa) * (tg.r + 16), 2.2, 0, D.TAU); g.fill();
            }
          } else if (mww) {
            g.setLineDash([5, 5]); g.strokeStyle = 'rgba(255,120,100,0.7)'; g.lineWidth = 1.8;
            g.beginPath(); g.arc(mww.x, mww.y, 20, 0, D.TAU); g.stroke();
          }
        }
        g.restore();
      }
      // 吟唱投送范围：火球等吟唱技能在准心显示落点圈
      var chp = G.player.channel;
      if (chp && chp.s) {
        var chR = chp.s.radius || 90;
        var chK = Math.min(1, chp.t / chp.dur);
        g.save();
        g.fillStyle = 'rgba(255,154,60,0.10)';
        g.strokeStyle = 'rgba(255,196,120,0.8)'; g.lineWidth = 2;
        g.beginPath(); g.arc(chp.x, chp.y, chR, 0, D.TAU); g.fill(); g.stroke();
        g.strokeStyle = 'rgba(255,236,190,0.95)'; g.lineWidth = 3;
        g.beginPath(); g.arc(chp.x, chp.y, chR + 6, -Math.PI / 2, -Math.PI / 2 + D.TAU * chK); g.stroke();
        g.fillStyle = 'rgba(255,180,90,0.9)';
        g.beginPath(); g.arc(chp.x, chp.y, 3 + 3 * chK, 0, D.TAU); g.fill();
        g.restore();
      }
      // 准星
      if (mww && G.state === 'play') {
        g.save();
        g.globalAlpha = 0.55;
        g.strokeStyle = '#e8f1ff'; g.lineWidth = 1.2;
        g.beginPath(); g.arc(mww.x, mww.y, 9, 0, D.TAU); g.stroke();
        g.beginPath();
        g.moveTo(mww.x - 14, mww.y); g.lineTo(mww.x - 5, mww.y);
        g.moveTo(mww.x + 5, mww.y); g.lineTo(mww.x + 14, mww.y);
        g.moveTo(mww.x, mww.y - 14); g.lineTo(mww.x, mww.y - 5);
        g.moveTo(mww.x, mww.y + 5); g.lineTo(mww.x, mww.y + 14);
        g.stroke();
        g.restore();
      }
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
      } else if (r.slash) {
        // 刀光：外沿粗描边 + 内侧亮线，随时间收窄变淡
        var sw = Math.max(0.5, (1 - k) * 3.9), sr = r.r * (0.62 + 0.38 * (1 - k * 0.3));
        g.globalCompositeOperation = 'lighter';
        g.lineCap = 'round';
        g.strokeStyle = r.color; g.globalAlpha = (1 - k) * 0.5; g.lineWidth = sw * 2.1;
        g.beginPath(); g.arc(r.x, r.y, sr, r.aim - r.a / 2, r.aim + r.a / 2); g.stroke();
        g.globalAlpha = (1 - k) * 0.9; g.lineWidth = sw;
        g.beginPath(); g.arc(r.x, r.y, sr, r.aim - r.a / 2, r.aim + r.a / 2); g.stroke();
        g.globalAlpha = (1 - k) * 0.55; g.lineWidth = Math.max(0.7, sw * 0.28);
        g.strokeStyle = r.core || '#ffffff';
        g.beginPath(); g.arc(r.x, r.y, sr - sw * 0.55, r.aim - r.a / 2, r.aim + r.a / 2); g.stroke();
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

    // 屏幕闪光（重击 / 大招 / 受击）
    if (G.flashT > 0) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = Math.min(0.55, (G.flashA || 0.3) * (G.flashT / 0.12));
      g.fillStyle = G.flashC || '#ffffff';
      g.fillRect(0, 0, W, H);
      g.restore();
    }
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
  var pTrail = [], pTrailTick = 0;

  function hexA(c, a) {
    if (!c) return 'rgba(255,255,255,' + a + ')';
    if (c.charAt(0) !== '#') return c;
    var h = c.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function drawPuppet(g, G, view) {
    if (G.run.cls === 'ranger') D.drawRanger(g, view);
    else if (G.run.cls === 'mage') D.drawMage(g, view);
    else D.drawHero(g, view);
  }

  /* 强化状态：脚下光环 + 余烬粒子 */
  function drawBuffAura(g, p, c, time) {
    var pul = 0.72 + 0.28 * Math.sin(time * 5.2);
    g.save();
    g.globalCompositeOperation = 'lighter';
    var rg = g.createRadialGradient(p.x, p.y - 12, 3, p.x, p.y - 12, 42);
    rg.addColorStop(0, hexA(c, (0.30 * pul).toFixed(3)));
    rg.addColorStop(0.55, hexA(c, (0.13 * pul).toFixed(3)));
    rg.addColorStop(1, hexA(c, 0));
    g.fillStyle = rg;
    g.beginPath(); g.ellipse(p.x, p.y - 12, 40, 30, 0, 0, D.TAU); g.fill();
    g.restore();
    // 地面旋转双环
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = hexA(c, 0.55); g.lineWidth = 1.8;
    g.setLineDash([7, 6]); g.lineDashOffset = time * 26;
    g.beginPath(); g.ellipse(p.x, p.y, 27, 10.5, 0, 0, D.TAU); g.stroke();
    g.strokeStyle = hexA(c, 0.28); g.lineWidth = 1.1;
    g.setLineDash([3, 5]); g.lineDashOffset = -time * 18;
    g.beginPath(); g.ellipse(p.x, p.y, 20, 7.6, 0, 0, D.TAU); g.stroke();
    g.setLineDash([]);
    // 上升余烬
    for (var i = 0; i < 4; i++) {
      var ph = (time * 0.9 + i * 0.25) % 1;
      var ang = time * 1.6 + i * 1.57;
      var ex = p.x + Math.cos(ang) * (12 + 8 * ph);
      var ey = p.y - 4 - ph * 30;
      g.fillStyle = hexA(c, (0.75 * (1 - ph)).toFixed(3));
      g.beginPath(); g.arc(ex, ey, 1.6 - ph * 0.9, 0, D.TAU); g.fill();
    }
    g.restore();
  }

  function drawBigBuff(g, G, p, view, time, phase) {
    var bigs = p.buffBig;
    for (var i = 0; i < bigs.length; i++) {
      var b = bigs[i], c = b.c || '#ffd166';
      g.save();
      g.globalCompositeOperation = 'lighter';
      if (phase === 'under') {
        if (b.kind === 'avatar') {
          // 天神下凡：金色天光柱 + 地面光环
          var pg2 = g.createLinearGradient(p.x - 44, 0, p.x + 44, 0);
          pg2.addColorStop(0, hexA(c, 0));
          pg2.addColorStop(0.5, hexA(c, 0.11));
          pg2.addColorStop(1, hexA(c, 0));
          g.fillStyle = pg2;
          g.fillRect(p.x - 44, p.y - 168, 88, 168);
          g.strokeStyle = hexA(c, 0.24); g.lineWidth = 2.0;
          g.beginPath();
          g.ellipse(p.x, p.y, 42 + 2.4 * Math.sin(time * 3.2), 13, 0, 0, D.TAU);
          g.stroke();
        } else if (b.kind === 'laststand') {
          // 背水一战：赤红地火 + 龟裂地纹
          var rg3 = g.createRadialGradient(p.x, p.y, 4, p.x, p.y, 64);
          rg3.addColorStop(0, hexA(c, 0.17));
          rg3.addColorStop(1, hexA(c, 0));
          g.fillStyle = rg3;
          g.beginPath(); g.arc(p.x, p.y, 64, 0, D.TAU); g.fill();
          g.strokeStyle = hexA(c, 0.24); g.lineWidth = 1.6;
          for (var cr3 = 0; cr3 < 8; cr3++) {
            var ca4 = cr3 / 8 * D.TAU + 0.34;
            var rr4 = 16 + (cr3 % 3) * 8;
            g.beginPath();
            g.moveTo(p.x + Math.cos(ca4) * rr4, p.y + Math.sin(ca4) * rr4 * 0.42);
            g.lineTo(p.x + Math.cos(ca4 + 0.2) * (rr4 + 26), p.y + Math.sin(ca4 + 0.2) * (rr4 + 26) * 0.42);
            g.stroke();
          }
          for (var fl = 0; fl < 7; fl++) {
            var fa = fl / 7 * D.TAU + time * 1.4;
            var fr = 26 + (fl % 3) * 8;
            var fh = 22 + 12 * Math.sin(time * 9 + fl);
            var fx3 = p.x + Math.cos(fa) * fr, fy3 = p.y + Math.sin(fa) * fr * 0.42;
            var fg = g.createLinearGradient(fx3, fy3, fx3, fy3 - fh);
            fg.addColorStop(0, hexA(c, 0.24));
            fg.addColorStop(1, hexA(c, 0));
            g.fillStyle = fg;
            g.beginPath();
            g.moveTo(fx3 - 4, fy3);
            g.quadraticCurveTo(fx3, fy3 - fh, fx3 + 4, fy3);
            g.closePath(); g.fill();
          }
        } else if (b.kind === 'stop') {
          // 时间静止：脚下钟面
          g.strokeStyle = hexA(c, 0.55); g.lineWidth = 2;
          g.beginPath(); g.ellipse(p.x, p.y, 50, 20, 0, 0, D.TAU); g.stroke();
          g.beginPath(); g.ellipse(p.x, p.y, 42, 17, 0, 0, D.TAU); g.stroke();
          for (var tk = 0; tk < 12; tk++) {
            var ta = tk / 12 * D.TAU;
            var tl = tk % 3 === 0 ? 8 : 5;
            g.beginPath();
            g.moveTo(p.x + Math.cos(ta) * 42, p.y + Math.sin(ta) * 17);
            g.lineTo(p.x + Math.cos(ta) * (42 + tl), p.y + Math.sin(ta) * (17 + tl * 0.4));
            g.stroke();
          }
        } else {
          // 元素共鸣：紫罗兰双光柱 + 六芒法阵
          var vg3 = g.createLinearGradient(p.x - 56, 0, p.x + 56, 0);
          vg3.addColorStop(0, hexA(c, 0));
          vg3.addColorStop(0.5, hexA(c, 0.22));
          vg3.addColorStop(1, hexA(c, 0));
          g.fillStyle = vg3;
          g.fillRect(p.x - 56, p.y - 156, 112, 156);
          g.strokeStyle = hexA(c, 0.5); g.lineWidth = 2;
          g.beginPath(); g.ellipse(p.x, p.y, 54, 21, 0, 0, D.TAU); g.stroke();
          g.beginPath();
          for (var hx3 = 0; hx3 < 6; hx3++) {
            var ha3 = hx3 / 6 * D.TAU - Math.PI / 2 + time * 0.7;
            var px3 = p.x + Math.cos(ha3) * 54, py3 = p.y + Math.sin(ha3) * 21;
            if (hx3 === 0) g.moveTo(px3, py3); else g.lineTo(px3, py3);
          }
          g.closePath(); g.stroke();
          g.strokeStyle = hexA(c, 0.3); g.lineWidth = 1.4;
          g.beginPath();
          for (var hx4 = 0; hx4 < 6; hx4++) {
            var ha4 = hx4 / 6 * D.TAU + Math.PI / 2 - time * 0.9;
            var px4 = p.x + Math.cos(ha4) * 38, py4 = p.y + Math.sin(ha4) * 15;
            if (hx4 === 0) g.moveTo(px4, py4); else g.lineTo(px4, py4);
          }
          g.closePath(); g.stroke();
        }
      } else {
        var pulse3 = 0.72 + 0.28 * Math.sin(time * (b.kind === 'laststand' ? 11 : 6));
        if (b.kind === 'avatar') {
          for (var ring2 = 0; ring2 < 2; ring2++) {
            g.strokeStyle = hexA(c, (0.14 + 0.11 * pulse3) * (ring2 ? 0.75 : 1));
            g.lineWidth = ring2 ? 1.6 : 2.6;
            g.setLineDash([10, 12]);
            g.lineDashOffset = -time * 26 * (ring2 ? -1 : 1);
            g.beginPath();
            g.ellipse(p.x, p.y - 24, ring2 ? 40 : 58, ring2 ? 17 : 24, 0, 0, D.TAU);
            g.stroke();
          }
          g.setLineDash([]); g.lineDashOffset = 0;
        }
        if (b.kind === 'resonance') {
          for (var ob = 0; ob < 3; ob++) {
            var oa2 = time * 1.5 + ob * D.TAU / 3;
            var ox2 = p.x + Math.cos(oa2) * 40, oy2 = p.y - 26 + Math.sin(oa2) * 16;
            var og3 = g.createRadialGradient(ox2, oy2, 0, ox2, oy2, 11);
            og3.addColorStop(0, 'rgba(240,232,255,0.95)');
            og3.addColorStop(0.35, hexA(c, 0.7));
            og3.addColorStop(1, hexA(c, 0));
            g.fillStyle = og3;
            g.beginPath(); g.arc(ox2, oy2, 11, 0, D.TAU); g.fill();
            g.fillStyle = 'rgba(255,255,255,0.85)';
            g.beginPath(); g.arc(ox2, oy2, 2.2, 0, D.TAU); g.fill();
          }
        }
        if (b.kind === 'stop') {
          // 指针 + 外圈刻度
          var hs = time * 1.6;
          g.strokeStyle = hexA(c, 0.8); g.lineWidth = 2.4;
          g.beginPath(); g.moveTo(p.x, p.y - 24); g.lineTo(p.x + Math.cos(hs) * 26, p.y - 24 + Math.sin(hs) * 10); g.stroke();
          g.strokeStyle = hexA(c, 0.45); g.lineWidth = 1.4;
          g.beginPath(); g.moveTo(p.x, p.y - 24); g.lineTo(p.x + Math.cos(hs * 3) * 16, p.y - 24 + Math.sin(hs * 3) * 6); g.stroke();
          g.strokeStyle = hexA(c, 0.3); g.lineWidth = 1.6;
          g.setLineDash([6, 10]); g.lineDashOffset = time * 18;
          g.beginPath(); g.ellipse(p.x, p.y - 20, 62, 26, 0, 0, D.TAU); g.stroke();
          g.setLineDash([]); g.lineDashOffset = 0;
        }
        var pn2 = b.kind === 'laststand' ? 10 : 7;
        for (var pi2 = 0; pi2 < pn2; pi2++) {
          var ph2 = (time * 0.85 + pi2 / pn2) % 1;
          var ppx2 = p.x + Math.sin(pi2 * 2.7 + time * 2.1) * (12 + pi2 * 1.6);
          var ppy2 = p.y - 6 - ph2 * 78;
          g.fillStyle = hexA(c, ((1 - ph2) * 0.55).toFixed(3));
          g.beginPath(); g.arc(ppx2, ppy2, 1.4 + (1 - ph2) * 1.7, 0, D.TAU); g.fill();
        }
        if (b.kind === 'laststand') {
          // 背水一战：双眼烧起红光
          var eyY = p.y - 49;
          var eOffs = view.faceLeft ? [1.6, -4.5] : [-1.6, 4.5];
          var eFl = 0.78 + 0.22 * Math.sin(time * 15);
          for (var ei = 0; ei < 2; ei++) {
            var egx = p.x + eOffs[ei];
            var erg2 = g.createRadialGradient(egx, eyY, 0, egx, eyY, 3.8 * eFl);
            erg2.addColorStop(0, 'rgba(255,86,52,0.9)');
            erg2.addColorStop(0.38, 'rgba(255,44,22,0.62)');
            erg2.addColorStop(1, 'rgba(255,30,12,0)');
            g.fillStyle = erg2;
            g.beginPath(); g.arc(egx, eyY, 3.8 * eFl, 0, D.TAU); g.fill();
            var ffh = 6.5 + 3 * Math.sin(time * 12 + ei * 2.1);
            var fg2 = g.createLinearGradient(egx, eyY + 1, egx, eyY + 1 - ffh);
            fg2.addColorStop(0, 'rgba(255,96,44,0.8)');
            fg2.addColorStop(1, 'rgba(255,60,30,0)');
            g.fillStyle = fg2;
            g.beginPath();
            g.moveTo(egx - 2.4, eyY + 1);
            g.quadraticCurveTo(egx - 3.4, eyY + 1 - ffh * 0.6, egx + (ei ? 1.6 : -1.6), eyY + 1 - ffh);
            g.quadraticCurveTo(egx + 2.6, eyY + 1 - ffh * 0.45, egx + 2.4, eyY + 1);
            g.closePath(); g.fill();
          }
        }
        // 注意：这里不要再叠一次 drawPuppet——加法混合会把人物糊成一团白光
        var gl2 = g.createRadialGradient(p.x, p.y - 22, 6, p.x, p.y - 22, 46);
        gl2.addColorStop(0, hexA(c, (0.08 * pulse3).toFixed(3)));
        gl2.addColorStop(1, hexA(c, 0));
        g.fillStyle = gl2;
        g.beginPath(); g.arc(p.x, p.y - 22, 46, 0, D.TAU); g.fill();
      }
      g.restore();
    }
  }

  function drawPlayer(g, G) {
    var p = G.player, run = G.run, time = G.time;
    var vis = p.buffVis;
    var view = {
      x: p.x, y: p.y, time: time, aim: p.aim, faceLeft: p.faceLeft,
      moving: p.moving, walkPhase: p.walkPhase,
      atkT: p.atkT, atkDur: p.atkDur, charge: p.charge, charging: p.charging,
      scale: 1.06, flash: p.hitFlash, eyeGlow: p.eyeGlow || null,
      pal: run.cls === 'ranger' ? D.PAL.ranger : run.cls === 'mage' ? D.PAL.mage : D.PAL.hero
    };
    if (vis && vis.aura) drawBuffAura(g, p, vis.aura, time);
    if (p.buffBig && p.buffBig.length) drawBigBuff(g, G, p, view, time, 'under');

    // 残影拖尾：沿路径的渐隐光带（每 3 帧采样一次，保留约 0.6s）
    var ghost = vis && vis.trail;
    if (ghost) {
      if ((pTrailTick++ % 3) === 0) {
        pTrail.push({ x: p.x, y: p.y });
        if (pTrail.length > 13) pTrail.shift();
      }
      if (pTrail.length > 1) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.lineCap = 'round';
        for (var gi = 1; gi < pTrail.length; gi++) {
          var a1 = pTrail[gi - 1], a2 = pTrail[gi];
          var f = gi / (pTrail.length - 1);           // 越靠人物越亮
          g.strokeStyle = hexA(ghost, (0.04 + 0.20 * f * f).toFixed(3));
          g.lineWidth = 1.2 + 6.2 * f;
          g.beginPath();
          g.moveTo(a1.x, a1.y - 16);
          g.lineTo(a2.x, a2.y - 16);
          g.stroke();
        }
        var hx = p.x, hy = p.y - 16;
        var rg2 = g.createRadialGradient(hx, hy, 0, hx, hy, 17);
        rg2.addColorStop(0, hexA(ghost, 0.22));
        rg2.addColorStop(1, hexA(ghost, 0));
        g.fillStyle = rg2;
        g.beginPath(); g.arc(hx, hy, 17, 0, D.TAU); g.fill();
        g.restore();
      }
    } else if (pTrail.length) { pTrail.length = 0; pTrailTick = 0; }

    if (p.invuln > 0) g.globalAlpha = 0.7;
    drawPuppet(g, G, view);
    g.globalAlpha = 1;
    if (p.buffBig && p.buffBig.length) drawBigBuff(g, G, p, view, time, 'over');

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
    if (e.boss) { drawBoss(g, e, G); drawStatus(g, e, t); return; }
    drawMonsterBody(g, e, t);
    drawStatus(g, e, t);
  }

  /* 敌人状态可视：冻结/燃烧/减速/标记/眩晕/冰霜层数 */
  function drawStatus(g, e, t) {
    if (e.dead) return;
    g.save();
    if (e.freeze > 0 || e.stun > 0) {
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = e.freeze > 0 ? 'rgba(140,210,255,0.20)' : 'rgba(255,240,180,0.16)';
      g.beginPath(); g.ellipse(e.x, e.y - e.r * 0.2, e.r * 1.1, e.r * 1.15, 0, 0, D.TAU); g.fill();
      if (e.freeze > 0) {
        g.strokeStyle = 'rgba(190,235,255,0.75)'; g.lineWidth = 1.4;
        for (var c = 0; c < 4; c++) {
          var ca = c * D.TAU / 4 + 0.4;
          g.beginPath();
          g.moveTo(e.x + Math.cos(ca) * e.r * 0.4, e.y - e.r * 0.3 + Math.sin(ca) * e.r * 0.45);
          g.lineTo(e.x + Math.cos(ca) * e.r * 1.15, e.y - e.r * 0.3 + Math.sin(ca) * e.r * 1.25);
          g.stroke();
        }
      }
    }
    if (e.burnT > 0) {
      g.globalCompositeOperation = 'lighter';
      for (var b2 = 0; b2 < 3; b2++) {
        var ph = t * 7 + b2 * 2.1;
        var fx2 = e.x + Math.sin(ph) * e.r * 0.55;
        var fy2 = e.y - e.r * 0.7 - (ph % 1) * e.r * 1.3;
        var fr = 4 + 2.5 * Math.sin(ph * 1.7);
        var fg = g.createRadialGradient(fx2, fy2, 0, fx2, fy2, fr);
        fg.addColorStop(0, 'rgba(255,238,170,0.85)');
        fg.addColorStop(0.55, 'rgba(255,140,50,0.5)');
        fg.addColorStop(1, 'rgba(200,50,10,0)');
        g.fillStyle = fg;
        g.beginPath(); g.arc(fx2, fy2, fr, 0, D.TAU); g.fill();
      }
    }
    if (e.slowT > 0) {
      g.strokeStyle = 'rgba(130,190,255,0.55)'; g.lineWidth = 1.6; g.setLineDash([5, 6]);
      g.lineDashOffset = t * 18;
      g.beginPath(); g.ellipse(e.x, e.y + e.r * 0.55, e.r * 0.95, e.r * 0.34, 0, 0, D.TAU); g.stroke();
      g.setLineDash([]); g.lineDashOffset = 0;
    }
    if (e.markT > 0) {
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = 'rgba(255,140,100,' + (0.55 + 0.3 * Math.sin(t * 6)) + ')';
      g.lineWidth = 2;
      g.beginPath(); g.arc(e.x, e.y - e.r - 14, 7, 0, D.TAU); g.stroke();
      g.beginPath(); g.arc(e.x, e.y - e.r - 14, 3.2, 0, D.TAU); g.stroke();
    }
    if (e.frostStacks > 0) {
      for (var fs = 0; fs < Math.min(5, e.frostStacks); fs++) {
        g.fillStyle = 'rgba(170,225,255,0.8)';
        g.beginPath();
        var fx3 = e.x - 10 + fs * 5, fy3 = e.y + e.r + 8;
        g.moveTo(fx3, fy3 - 4); g.lineTo(fx3 + 2.4, fy3); g.lineTo(fx3, fy3 + 4); g.lineTo(fx3 - 2.4, fy3);
        g.closePath(); g.fill();
      }
    }
    g.restore();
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

  function drawCast(g, e) {
    if (e.castT > 0) {
      var k = 1 - e.castT / 1.4;
      g.save();
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(e.x - 45, e.y - e.r - 64, 90, 7);
      g.fillStyle = '#ffd479';
      g.fillRect(e.x - 45, e.y - e.r - 64, 90 * k, 7);
      g.fillStyle = '#ffe9b0'; g.font = '10px sans-serif'; g.textAlign = 'center';
      g.fillText('读条 · 可打断', e.x, e.y - e.r - 70);
      g.restore();
    }
    if (e.chanT > 0) {
      var ck = 1 - e.chanT / 3;
      g.save();
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(e.x - 30, e.y - e.r - 52, 60, 6);
      g.fillStyle = '#7fd0ff';
      g.fillRect(e.x - 30, e.y - e.r - 52, 60 * ck, 6);
      g.restore();
    }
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
    if (e.aimT > 0 && !e.iconMode) {
      var aa = e.aimA || 0;
      g.save();
      g.strokeStyle = 'rgba(255,90,70,' + (0.25 + 0.45 * e.aimT) + ')';
      g.lineWidth = 1.6; g.setLineDash([8, 6]);
      g.beginPath(); g.moveTo(e.x + Math.cos(aa) * 14, e.y + Math.sin(aa) * 14);
      g.lineTo(e.x + Math.cos(aa) * 320, e.y + Math.sin(aa) * 320); g.stroke();
      g.setLineDash([]);
      g.restore();
    }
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
    var fusing = (e.fuse || 0) > 0;
    var charging = fusing || (e.windup > 0 && e.atkT > 0);
    var glow = fusing ? (1 - e.fuse / 0.6) : (charging ? (1 - e.atkT / (e.atkDur || 1)) : 0);
    if (fusing) {
      var boomR = (e.mon && e.mon.boom ? e.mon.boom : 78) * 1.15;
      var k = 1 - e.fuse / 0.6;
      g.save();
      g.globalAlpha = 0.09 + 0.14 * Math.abs(Math.sin(e.fuse * 26));
      g.fillStyle = '#ff5a3c'; g.beginPath(); g.arc(e.x, e.y, boomR, 0, D.TAU); g.fill();
      g.globalAlpha = 0.55; g.strokeStyle = 'rgba(255,120,90,0.85)'; g.lineWidth = 1.5;
      g.setLineDash([7, 6]); g.lineDashOffset = -e.fuse * 40;
      g.beginPath(); g.arc(e.x, e.y, boomR, 0, D.TAU); g.stroke(); g.setLineDash([]);
      g.globalAlpha = 0.85; g.strokeStyle = '#ffb08a'; g.lineWidth = 2.4;
      g.beginPath(); g.arc(e.x, e.y, Math.max(4, boomR * (1 - k)), 0, D.TAU); g.stroke();
      g.restore();
    }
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

  /* 致命狙击：贯穿光带（世界坐标，画在弹体旋转之前） */
  function drawSnipeTrail(g, s) {
    if (!s.tr || s.tr.length < 6) return;
    var n = s.tr.length;
    var tx = s.tr[0], ty = s.tr[1];
    var hx = s.tr[n - 2], hy = s.tr[n - 1];
    var fl = 0.88 + 0.12 * Math.sin(frameT * 34);
    g.save();
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.globalCompositeOperation = 'lighter';
    g.beginPath();
    g.moveTo(tx, ty);
    for (var i = 2; i < n; i += 2) g.lineTo(s.tr[i], s.tr[i + 1]);
    g.lineTo(s.x, s.y);
    var layers = [[36, 0.14], [19, 0.26], [9, 0.44], [3.4, 0.8]];
    for (var l = 0; l < layers.length; l++) {
      var la = layers[l][1] * fl;
      var lg = g.createLinearGradient(tx, ty, hx, hy);
      lg.addColorStop(0, 'rgba(255,140,40,0)');
      lg.addColorStop(0.45, 'rgba(255,168,70,' + (la * 0.45).toFixed(3) + ')');
      lg.addColorStop(0.82, 'rgba(255,214,130,' + (la * 0.85).toFixed(3) + ')');
      lg.addColorStop(1, 'rgba(255,252,236,' + la.toFixed(3) + ')');
      g.strokeStyle = lg; g.lineWidth = layers[l][0]; g.stroke();
    }
    // 高亮核心线
    var coreG = g.createLinearGradient(tx, ty, hx, hy);
    coreG.addColorStop(0, 'rgba(255,220,160,0)');
    coreG.addColorStop(0.7, 'rgba(255,246,220,0.55)');
    coreG.addColorStop(1, 'rgba(255,255,255,0.95)');
    g.strokeStyle = coreG; g.lineWidth = 1.6; g.stroke();
    // 沿线飞散的火星
    for (var mi = 0; mi < 5; mi++) {
      var mp = (frameT * 2.2 + mi * 0.2) % 1;
      var idx = Math.floor(mp * (n - 2) / 2) * 2;
      var mx = s.tr[idx] + Math.sin(frameT * 9 + mi * 2.1) * 9;
      var my = s.tr[idx + 1] + Math.cos(frameT * 7 + mi * 1.7) * 9;
      g.fillStyle = 'rgba(255,214,150,' + (0.5 * (1 - mp)).toFixed(3) + ')';
      g.beginPath(); g.arc(mx, my, 1.6, 0, D.TAU); g.fill();
    }
    g.restore();
  }

  /* 致命狙击：巨型贯穿箭（局部坐标，+x 为飞行方向） */
  function drawSnipeShot(g, s) {
    var pulse = 0.86 + 0.14 * Math.sin(frameT * 22);
    g.save();
    g.globalCompositeOperation = 'lighter';
    var gr = g.createRadialGradient(0, 0, 2, 0, 0, 34 * pulse);
    gr.addColorStop(0, 'rgba(255,250,228,0.95)');
    gr.addColorStop(0.34, 'rgba(255,196,92,0.55)');
    gr.addColorStop(1, 'rgba(255,140,40,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, 34 * pulse, 0, D.TAU); g.fill();
    // 长枪主体（三层）
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,150,50,0.8)'; g.lineWidth = 16;
    g.beginPath(); g.moveTo(-44, 0); g.lineTo(38, 0); g.stroke();
    g.strokeStyle = '#ffe0a0'; g.lineWidth = 8;
    g.beginPath(); g.moveTo(-42, 0); g.lineTo(39, 0); g.stroke();
    g.strokeStyle = '#fffdf4'; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(-36, 0); g.lineTo(39, 0); g.stroke();
    // 十字光晕（镜头耀斑）
    var fg2 = g.createLinearGradient(0, -30, 0, 30);
    fg2.addColorStop(0, 'rgba(255,220,150,0)');
    fg2.addColorStop(0.5, 'rgba(255,248,224,0.55)');
    fg2.addColorStop(1, 'rgba(255,220,150,0)');
    g.fillStyle = fg2;
    g.fillRect(6, -30, 30, 60);
    var fg3 = g.createLinearGradient(-46, 0, 20, 0);
    fg3.addColorStop(0, 'rgba(255,220,150,0)');
    fg3.addColorStop(0.8, 'rgba(255,248,224,0.5)');
    fg3.addColorStop(1, 'rgba(255,255,255,0.6)');
    g.fillStyle = fg3;
    g.fillRect(-46, -2.6, 66, 5.2);
    // 双螺旋能量绸带
    for (var rb = 0; rb < 2; rb++) {
      var sgn = rb ? 1 : -1;
      g.strokeStyle = 'rgba(255,' + (rb ? 214 : 176) + ',' + (rb ? 150 : 96) + ',0.5)';
      g.lineWidth = rb ? 1.6 : 2.4;
      g.beginPath();
      for (var px3 = -60; px3 <= 0; px3 += 4) {
        var wy = Math.sin(px3 * 0.11 + frameT * 12 + rb * Math.PI) * (3.4 + px3 * -0.02) * sgn;
        if (px3 === -60) g.moveTo(px3, wy); else g.lineTo(px3, wy);
      }
      g.stroke();
    }
    // 旋转能量环
    for (var ri = 0; ri < 3; ri++) {
      var rx = -18 + ri * 13;
      var rw = (7 - ri * 1.4) * (0.9 + 0.1 * Math.sin(frameT * 12 + ri));
      g.strokeStyle = 'rgba(255,236,190,' + (0.55 - ri * 0.12).toFixed(3) + ')';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(rx, 0, 4.4, rw, frameT * (5 + ri) % D.TAU, 0, D.TAU);
      g.stroke();
    }
    g.restore();
    // 箭头（带暗边，避免糊成一团）
    g.beginPath();
    g.moveTo(60, 0); g.lineTo(34, -14); g.lineTo(41, 0); g.lineTo(34, 14);
    g.closePath();
    g.fillStyle = '#fff8e2'; g.fill();
    g.strokeStyle = 'rgba(140,70,16,0.55)'; g.lineWidth = 1.6; g.stroke();
    g.fillStyle = '#ffbe57';
    g.beginPath(); g.moveTo(41, -12.5); g.lineTo(25, -20); g.lineTo(31, -6); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(41, 12.5); g.lineTo(25, 20); g.lineTo(31, 6); g.closePath(); g.fill();
    // 尾羽
    g.fillStyle = '#ffd479';
    g.beginPath(); g.moveTo(-44, 0); g.lineTo(-58, -9); g.lineTo(-52, 0); g.lineTo(-58, 9); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,246,216,0.9)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(-30, -4); g.lineTo(-40, -6); g.stroke();
    g.beginPath(); g.moveTo(-30, 4); g.lineTo(-40, 6); g.stroke();
  }

  // 「狙击手」书强化过的满蓄重击箭：细长能量梭镖（不是大招皮肤，也不是一支铅笔）
  function drawBookArrow(g) {
    g.save();
    // 柔和外光
    g.globalCompositeOperation = 'lighter';
    var halo = g.createRadialGradient(2, 0, 1, 2, 0, 17);
    halo.addColorStop(0, 'rgba(255,196,110,0.34)');
    halo.addColorStop(1, 'rgba(255,160,60,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(2, 0, 17, 0, D.TAU); g.fill();
    g.restore();

    // 尾羽：两片后掠的能量翼
    g.fillStyle = 'rgba(255,186,88,0.92)';
    g.beginPath(); g.moveTo(-14, 0); g.lineTo(-25, -5.6); g.lineTo(-19.5, -1.1); g.lineTo(-21, 0); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-14, 0); g.lineTo(-25, 5.6); g.lineTo(-19.5, 1.1); g.lineTo(-21, 0); g.closePath(); g.fill();

    // 梭镖主体：中段最宽、前后收尖
    var bg = g.createLinearGradient(0, -3.6, 0, 3.6);
    bg.addColorStop(0, '#fff6da');
    bg.addColorStop(0.42, '#ffcb6e');
    bg.addColorStop(1, '#d98a2c');
    g.fillStyle = bg;
    g.beginPath();
    g.moveTo(24, 0);
    g.lineTo(8, -3.7);
    g.lineTo(-5, -3.2);
    g.lineTo(-14, 0);
    g.lineTo(-5, 3.2);
    g.lineTo(8, 3.7);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(122,58,12,0.8)'; g.lineWidth = 1.1; g.stroke();

    // 白热芯 + 三道能量刻线
    g.strokeStyle = 'rgba(255,252,232,0.95)'; g.lineWidth = 1.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-10, 0); g.lineTo(19, 0); g.stroke();
    g.strokeStyle = 'rgba(255,240,200,0.55)'; g.lineWidth = 0.9;
    for (var bk = 0; bk < 3; bk++) {
      var bx = -8 + bk * 6;
      g.beginPath(); g.moveTo(bx, -2.2); g.quadraticCurveTo(bx + 1.6, 0, bx, 2.2); g.stroke();
    }

    // 尖端高光
    g.fillStyle = '#fffdf2';
    g.beginPath(); g.arc(17, 0, 1.4, 0, D.TAU); g.fill();
  }

  function drawShot(g, s) {
    if (s.kind === 'arrow' && s.snipe) drawSnipeTrail(g, s);
    else if (s.kind === 'arrow' && s.heavy) drawHeavyTrail(g, s);
    g.save();
    g.translate(s.x, s.y);
    g.rotate(s.a);
    if (s.kind === 'arrow') {
      if (s.snipe) {
        drawSnipeShot(g, s);
      } else if (s.heavy) {
        // 重击箭：炽金色能量箭（拖尾由 drawHeavyTrail 在世界坐标里画）
        if (s.book) {
          drawBookArrow(g);
        } else {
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
        }
      } else if (s.tint) {
        // 连射多出来的那一箭：金色发光，和普通箭区分开
        g.save();
        g.shadowColor = 'rgba(255,208,110,0.95)'; g.shadowBlur = 8;
        g.strokeStyle = '#8a5a12'; g.lineWidth = 3.6; g.lineCap = 'round';
        g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke();
        g.strokeStyle = s.tint; g.lineWidth = 2.2;
        g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke();
        g.restore();
        g.fillStyle = '#fff2c8';
        g.beginPath(); g.moveTo(12, 0); g.lineTo(6, -3); g.lineTo(6, 3); g.fill();
      } else {
        g.strokeStyle = '#d9c9a0'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(-8, 0); g.lineTo(8, 0); g.stroke();
        g.fillStyle = '#e8dcc0';
        g.beginPath(); g.moveTo(10, 0); g.lineTo(5, -2.5); g.lineTo(5, 2.5); g.fill();
      }
    } else if (s.kind === 'axe') {
      // 投掷战斧：旋转的斧头 + 速度残影（不再画成蓝白光球）
      g.save();
      g.rotate((frameT * 13) % D.TAU);
      g.strokeStyle = 'rgba(200,220,255,0.26)'; g.lineWidth = 2;
      g.beginPath(); g.arc(0, 0, 13, 0.5, 2.7); g.stroke();
      // 斧柄
      g.strokeStyle = '#6b4a2c'; g.lineWidth = 3.8; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-11, 0); g.lineTo(9, 0); g.stroke();
      g.strokeStyle = '#a67945'; g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(-10, -1); g.lineTo(8, -1); g.stroke();
      // 斧刃
      var ag = g.createLinearGradient(3, -10, 12, 10);
      ag.addColorStop(0, '#f4f8ff'); ag.addColorStop(0.45, '#c2cede'); ag.addColorStop(1, '#7e8a9b');
      g.fillStyle = ag;
      g.beginPath();
      g.moveTo(4, -6.2);
      g.quadraticCurveTo(15.5, -9.4, 16.5, -0.6);
      g.quadraticCurveTo(15.5, 7.4, 4, 7.0);
      g.quadraticCurveTo(7.4, 0.2, 4, -6.2);
      g.fill();
      g.strokeStyle = '#4a5361'; g.lineWidth = 1.1; g.stroke();
      g.fillStyle = '#f0c264';
      g.beginPath(); g.arc(5.6, 0, 1.8, 0, D.TAU); g.fill();
      g.fillStyle = '#5a6472';
      g.beginPath(); g.moveTo(-12, -3.2); g.lineTo(-16.5, 0); g.lineTo(-12, 3.2); g.closePath(); g.fill();
      g.restore();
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
