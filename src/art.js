/* 下潜 / DESCENT — procedural art. All vector, no assets. */
var DSC = DSC || {};

(function (D) {
  'use strict';

  D.PAL = {
    /* the three player classes -- style locked to the key art:
       silver hair + black/gold plate knight, green-hooded huntress, violet mage */
    hero: {
      plate: '#2f3542', plateLight: '#4d5668', plateDark: '#171a22',
      silver: '#e2e9f2', gold: '#f0c264', goldDark: '#b98a33',
      cape: '#cf3a2e', capeDark: '#7d1c15',
      legs: '#2a2e3a',
      blade: '#e8f1fb', bladeDark: '#9fb0c6',
      glow: '#ffd79a',
      hair: '#e7eef8', hairLight: '#f6f9ff', hairDark: '#a9b8cc',
      skin: '#f6d3b8', eye: '#f0a03c'
    },
    ranger: {
      cloak: '#2f5a41', cloakLight: '#437a58', cloakDark: '#1c3a29',
      leather: '#7a5330', leatherLight: '#a1713f', leatherDark: '#4a3220',
      pants: '#4a3a28', bootCuff: '#6b4a2c',
      bootRed: '#9c3626', bootRedLight: '#bd5038', bootRedDark: '#5e1e13',
      wood: '#8a5a2e', woodLight: '#c08a4a', woodDark: '#4e3319',
      scarf: '#c75c2e', scarfDark: '#8e3d1c',
      accent: '#e8b45c', eye: '#5f8f4a', hair: '#a8703f', skin: '#efc39c',
      glow: '#d6f2c8'
    },
    mage: {
      robe: '#4a3f86', robeLight: '#6b5cae', robeDark: '#2b2650',
      panel: '#8f7fd0', trim: '#e6c46e', accent: '#7fd0ff',
      wood: '#5b4630', woodLight: '#8a6c48',
      hair: '#c8ddf5', hairLight: '#eaf4ff', hairDark: '#8fa8c8',
      skin: '#f2cbb2', glow: '#9fd8ff',
      bootDark: '#574a9c', bootLight: '#a79de0', heel: '#eef2fc'
    },
    /* 堕甲者 -- the fallen knight boss reuses the hero silhouette */
    boss: {
      plate: '#3a2d3a', plateLight: '#5b4759', plateDark: '#241c26',
      silver: '#9c8fa8', gold: '#8c6a52', goldDark: '#5a4133',
      cape: '#6e1f2a', capeDark: '#43121a',
      legs: '#241c26',
      blade: '#d9d2e4', bladeDark: '#8a7f96',
      glow: '#ff6a4d',
      hair: '#4a3a4a', hairLight: '#6b5468', hairDark: '#2e2230',
      skin: '#1a1420', eye: '#ff6a4d'
    }
  };

  function shadow(g, r, a) {
    g.fillStyle = 'rgba(0,0,0,' + a + ')';
    g.beginPath();
    g.ellipse(0, 0, r, r * 0.36, 0, 0, D.TAU);
    g.fill();
  }

  /* 颜色 + alpha：'#rrggbb' / '#rgb' / 'rgba(...)' -> rgba 字符串 */
  function tint(c, a) {
    if (!c) return 'rgba(255,255,255,' + a + ')';
    if (c.charAt(0) !== '#') return c;
    var h = c.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* 强化状态下的眼睛辉光（p.eyeGlow 来自 buff 的 vis.eyes） */
  function eyeGlow(g, p, cx, cy, r) {
    var c = p.eyeGlow;
    if (!c) return;
    var pulse = 0.7 + 0.22 * Math.sin((p.time || 0) * 9);
    g.save();
    g.globalCompositeOperation = 'lighter';
    var gd = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gd.addColorStop(0, tint(c, (0.6 * pulse).toFixed(3)));
    gd.addColorStop(0.45, tint(c, (0.24 * pulse).toFixed(3)));
    gd.addColorStop(1, tint(c, 0));
    g.fillStyle = gd;
    g.beginPath(); g.arc(cx, cy, r, 0, D.TAU); g.fill();
    g.restore();
  }

  /* ---------------------------------------------------------------- hero
     Drawn with feet at origin, pointing "up" before aim rotation.
     p: {time, aim, faceLeft, moving, walkPhase, atkT, atkDur, scale, flash, pal} */
  D.drawHero = function (g, p) {
    var pal = p.pal || D.PAL.hero;
    var t = p.time || 0;
    var s = p.scale || 0.84;
    var walkP = p.moving ? Math.sin(p.walkPhase) : 0;
    var bob = (p.moving ? Math.abs(walkP) * 1.9 : Math.sin(t * 2.4) * 1.1) * s;

    g.save();
    g.translate(p.x, p.y);
    shadow(g, 17 * s, 0.34);
    if (p.flash > 0) {
      var fg = g.createRadialGradient(0, -24 * s, 4, 0, -24 * s, 38 * s);
      fg.addColorStop(0, 'rgba(255,120,110,' + (0.45 * p.flash).toFixed(3) + ')');
      fg.addColorStop(1, 'rgba(255,80,70,0)');
      g.fillStyle = fg;
      g.beginPath(); g.arc(0, -24 * s, 38 * s, 0, D.TAU); g.fill();
    }
    g.scale(s, s);
    g.translate(0, -bob);
    if (p.faceLeft) g.scale(-1, 1);

    var la = p.faceLeft ? Math.PI - p.aim : p.aim;
    var sway = Math.sin(t * 2.6) * 2 + (p.moving ? 5 : 0);

    /* ---- cape: crimson, gold hem ---------------------------------- */
    g.beginPath();
    g.moveTo(-2, -43);
    g.quadraticCurveTo(-19 - sway * 0.45, -31, -17 - sway, -5);
    g.quadraticCurveTo(-14 - sway, -12, -8, -18);
    g.quadraticCurveTo(-4, -30, 5, -42);
    g.closePath();
    var cg = g.createLinearGradient(-16, -34, 2, -8);
    cg.addColorStop(0, pal.cape);
    cg.addColorStop(1, pal.capeDark);
    g.fillStyle = cg; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.stroke();
    g.strokeStyle = pal.gold; g.lineWidth = 1.1; g.globalAlpha = 0.85;
    g.beginPath();
    g.moveTo(-16.4 - sway, -7);
    g.quadraticCurveTo(-13 - sway, -13, -8.4, -18.4);
    g.stroke();
    g.globalAlpha = 1;

    /* ---- legs: dark suit, gold thigh boots ------------------------ */
    var swing = p.moving ? walkP * 6 : 0;
    g.lineCap = 'round';
    // thigh (dark plate) with a silver knee cop
    g.strokeStyle = pal.legs; g.lineWidth = 5.2;
    g.beginPath(); g.moveTo(-4.4, -20); g.lineTo(-4.4 - swing * 0.5, -12.2); g.stroke();
    g.beginPath(); g.moveTo(4.4, -20); g.lineTo(4.4 + swing * 0.5, -12.2); g.stroke();
    var boot = function (x, sw) {
      // gold boot shaft
      g.strokeStyle = pal.goldDark; g.lineWidth = 6.0;
      g.beginPath(); g.moveTo(x, -13.4); g.lineTo(x + sw, -3.2); g.stroke();
      g.strokeStyle = pal.gold; g.lineWidth = 4.6;
      g.beginPath(); g.moveTo(x, -13.0); g.lineTo(x + sw, -3.4); g.stroke();
      // cuff plate at the boot top
      g.fillStyle = pal.gold; g.beginPath();
      g.ellipse(x, -13.6, 3.5, 1.8, 0, 0, D.TAU); g.fill();
      g.fillStyle = pal.goldDark; g.beginPath();
      g.ellipse(x, -12.6, 3.1, 0.8, 0, 0, D.TAU); g.fill();
      // sabaton
      g.fillStyle = pal.gold;
      g.beginPath(); g.ellipse(x + sw, -2.3, 3.8, 2.2, 0, 0, D.TAU); g.fill();
      g.fillStyle = pal.goldDark;
      g.beginPath(); g.ellipse(x + sw, -1.0, 3.6, 1.0, 0, 0, D.TAU); g.fill();
      g.fillStyle = 'rgba(255,244,214,0.65)';
      g.beginPath(); g.ellipse(x + sw - 0.5, -3.1, 1.9, 0.8, 0, 0, D.TAU); g.fill();
    };
    boot(-4.4, -swing); boot(4.4, swing);

    /* ---- torso: black plate, gold centre line -------------------- */
    g.beginPath();
    g.moveTo(-8, -20);
    g.lineTo(-9.6, -37);
    g.quadraticCurveTo(0, -43.5, 9.6, -37);
    g.lineTo(8, -20);
    g.closePath();
    var tg = g.createLinearGradient(-9, -41, 9, -20);
    tg.addColorStop(0, pal.plateLight);
    tg.addColorStop(0.5, pal.plate);
    tg.addColorStop(1, pal.plateDark);
    g.fillStyle = tg; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 1.1; g.stroke();

    // silver bib over the upper chest
    g.beginPath();
    g.moveTo(-7.8, -39.2);
    g.quadraticCurveTo(0, -42.2, 7.8, -39.2);
    g.lineTo(6.6, -32.4);
    g.quadraticCurveTo(0, -34.6, -6.6, -32.4);
    g.closePath();
    var sbg = g.createLinearGradient(-7, -41, 7, -32);
    sbg.addColorStop(0, pal.silver);
    sbg.addColorStop(1, '#97a4b8');
    g.fillStyle = sbg; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.9; g.stroke();

    // gold breastplate strap + silver plate seams
    g.fillStyle = pal.gold;
    g.fillRect(-1.1, -40, 2.2, 15);
    g.fillStyle = 'rgba(255,246,214,0.6)';
    g.fillRect(-1.1, -40, 0.8, 15);
    g.strokeStyle = 'rgba(190,205,225,0.45)'; g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(-6.4, -37.6); g.quadraticCurveTo(-7.4, -29, -7.0, -21.4); g.stroke();
    g.beginPath(); g.moveTo(6.4, -37.6); g.quadraticCurveTo(7.4, -29, 7.0, -21.4); g.stroke();
    g.globalAlpha = 0.9;
    g.fillStyle = pal.gold;
    g.fillRect(-7.6, -37.6, 6, 1.6);
    g.fillRect(1.6, -37.6, 6, 1.6);
    g.globalAlpha = 1;
    g.fillStyle = pal.plateDark;
    g.fillRect(-8.2, -25.6, 16.4, 4.6);
    g.fillStyle = pal.gold;
    g.fillRect(-3, -25.6, 6, 4.6);
    g.fillStyle = 'rgba(255,240,205,0.65)';
    g.fillRect(-2.4, -25.1, 1.4, 3.6);
    // chest gem
    g.fillStyle = pal.cape;
    g.beginPath();
    g.moveTo(0, -34.4); g.lineTo(2.4, -31.6); g.lineTo(0, -28.8); g.lineTo(-2.4, -31.6);
    g.closePath(); g.fill();
    g.strokeStyle = pal.gold; g.lineWidth = 0.9; g.stroke();

    // tassets
    g.fillStyle = pal.plateLight;
    g.beginPath();
    g.moveTo(-8, -21.4); g.lineTo(-4.6, -21.4); g.lineTo(-4.2, -14); g.lineTo(-7.6, -13.6);
    g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(8, -21.4); g.lineTo(4.6, -21.4); g.lineTo(4.2, -14); g.lineTo(7.6, -13.6);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(-6.2, -21.4); g.lineTo(-6, -14); g.stroke();
    g.beginPath(); g.moveTo(6.2, -21.4); g.lineTo(6, -14); g.stroke();

    // gorget
    g.beginPath(); g.ellipse(0, -38.6, 8.4, 3.2, 0, 0, D.TAU);
    g.fillStyle = pal.silver; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1; g.stroke();
    g.fillStyle = pal.gold;
    g.fillRect(-1.2, -41.4, 2.4, 3.2);

    /* ---- pauldrons: silver plate with gold rim -------------------- */
    var pad = function (x, rot) {
      g.save();
      g.translate(x, -37.4);
      g.rotate(rot);
      g.beginPath(); g.ellipse(0, 0, 6.4, 5.6, 0, 0, D.TAU);
      var pg = g.createLinearGradient(-5, -5, 4, 5);
      pg.addColorStop(0, pal.silver);
      pg.addColorStop(0.6, pal.plateLight);
      pg.addColorStop(1, pal.plateDark);
      g.fillStyle = pg; g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1.1; g.stroke();
      g.strokeStyle = pal.gold; g.lineWidth = 1.2;
      g.beginPath(); g.arc(0, 0, 5.6, -2.1, 0.5); g.stroke();
      g.restore();
    };
    pad(-10, 0.32);
    pad(10, -0.32);

    /* ---- shield on the back arm ----------------------------------- */
    g.save();
    g.strokeStyle = pal.plateDark; g.lineWidth = 5.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-7.4, -35); g.lineTo(-11.4, -26); g.stroke();
    g.translate(-13.4, -29.2);
    g.rotate(-0.2);
    g.scale(0.92, 0.92);
    g.beginPath();
    g.moveTo(0, -9.4);
    g.quadraticCurveTo(7.2, -6.4, 6.6, 1.6);
    g.quadraticCurveTo(5.4, 7, 0, 9.6);
    g.quadraticCurveTo(-5.4, 7, -6.6, 1.6);
    g.quadraticCurveTo(-7.2, -6.4, 0, -9.4);
    g.closePath();
    var sg = g.createLinearGradient(-6, -8, 6, 8);
    sg.addColorStop(0, pal.cape);
    sg.addColorStop(1, pal.capeDark);
    g.fillStyle = sg; g.fill();
    g.strokeStyle = pal.gold; g.lineWidth = 1.8; g.stroke();
    g.fillStyle = pal.silver;
    g.beginPath();
    g.moveTo(0, -6.4); g.lineTo(1.1, -1.2); g.lineTo(6, -1.2); g.lineTo(2, 1.6);
    g.lineTo(3.4, 6); g.lineTo(0, 3.4); g.lineTo(-3.4, 6); g.lineTo(-2, 1.6);
    g.lineTo(-6, -1.2); g.lineTo(-1.1, -1.2);
    g.closePath(); g.fill();
    g.restore();

    /* ---- head ---------------------------------------------------- */
    g.save();
    g.translate(0.6, -48);

    if (p.boss) {
      // ---- boss: helmed silhouette with burning visor ------------
      g.beginPath(); g.arc(0, 0, 7.9, 0, D.TAU);
      g.fillStyle = pal.plate || '#3a2d3a'; g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1.2; g.stroke();
      g.beginPath(); g.arc(0, 0, 7.5, 0.2, Math.PI - 0.2);
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fill();
      g.fillStyle = '#0a0d13';
      g.beginPath();
      g.moveTo(-5.4, -1.8); g.lineTo(5.4, -1.8); g.lineTo(5, -0.2); g.lineTo(-5, -0.2);
      g.closePath(); g.fill();
      g.save();
      g.shadowColor = 'rgba(255,80,50,0.95)'; g.shadowBlur = 9;
      g.fillStyle = 'rgba(255,96,60,0.95)';
      g.fillRect(-4.4, -1.6, 2.2, 1.2);
      g.fillRect(2.2, -1.6, 2.2, 1.2);
      g.restore();
      g.strokeStyle = pal.plateLight || '#5b4759'; g.lineWidth = 3.6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-5, -5.6); g.quadraticCurveTo(-12, -12, -15.6, -20); g.stroke();
      g.beginPath(); g.moveTo(5, -5.6); g.quadraticCurveTo(12, -12, 15.6, -20); g.stroke();
      g.fillStyle = 'rgba(255,90,60,0.9)';
      g.beginPath(); g.arc(-15.6, -20, 1.6, 0, D.TAU); g.fill();
      g.beginPath(); g.arc(15.6, -20, 1.6, 0, D.TAU); g.fill();
      g.restore();
    } else {
      // ---- hair: silver, parted mass with pointed locks --------------
      g.beginPath();
      g.moveTo(-8.4, -1.6);
      g.quadraticCurveTo(-10.8, -9.6, -1.6, -10.8);
      g.quadraticCurveTo(7.2, -11.2, 9.6, -4.8);
      g.quadraticCurveTo(11.0, 1.6, 9.4, 8.2);
      g.lineTo(7.4, 15.6);
      g.lineTo(4.8, 7.0);
      g.lineTo(2.6, 13.6);
      g.lineTo(0.6, 5.4);
      g.lineTo(-2.2, 12.4);
      g.lineTo(-4.0, 4.4);
      g.lineTo(-7.4, 12.8);
      g.lineTo(-8.4, 3.2);
      g.closePath();
      var hg = g.createLinearGradient(-9, -11, 9, 13);
      hg.addColorStop(0, pal.hairLight);
      hg.addColorStop(0.5, pal.hair);
      hg.addColorStop(1, pal.hairDark);
      g.fillStyle = hg; g.fill();
      g.strokeStyle = 'rgba(126,138,156,0.6)'; g.lineWidth = 0.9; g.stroke();

      // shade the far side of the hair mass so it is not a flat blob
      g.beginPath();
      g.moveTo(3.6, -10.4);
      g.quadraticCurveTo(9.4, -8.6, 10.0, -1.6);
      g.quadraticCurveTo(10.6, 4.0, 9.4, 8.2);
      g.lineTo(7.4, 15.6);
      g.lineTo(4.8, 7.0);
      g.quadraticCurveTo(6.4, 1.0, 5.6, -4.4);
      g.closePath();
      g.fillStyle = 'rgba(150,168,192,0.42)'; g.fill();

      // locks + shine
      g.strokeStyle = 'rgba(150,162,180,0.55)'; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(-6.6, -6.8); g.quadraticCurveTo(-8.8, 0.2, -7.8, 11.4); g.stroke();
      g.beginPath(); g.moveTo(6.0, -6.2); g.quadraticCurveTo(8.6, 0.6, 7.6, 13.2); g.stroke();
      g.beginPath(); g.moveTo(-2.4, -9.2); g.quadraticCurveTo(-3.4, -1.0, -2.6, 11.0); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(-6.4, -7.6); g.quadraticCurveTo(-2.0, -10.2, 1.6, -9.6); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(3.4, -8.6); g.quadraticCurveTo(7.4, -6.4, 8.6, -1.2); g.stroke();

      // face
      g.beginPath(); g.ellipse(0.4, 1.0, 4.9, 5.5, 0, 0, D.TAU);
      g.fillStyle = pal.skin; g.fill();
      g.fillStyle = 'rgba(198,132,112,0.24)';
      g.beginPath(); g.ellipse(-2.7, 2.0, 2.1, 3.4, 0.1, 0, D.TAU); g.fill();

      // fringe over the brow
      g.beginPath();
      g.moveTo(-6.0, -0.4);
      g.quadraticCurveTo(-6.2, -7.8, 0, -8.0);
      g.quadraticCurveTo(6.2, -7.6, 6.0, 0.2);
      g.quadraticCurveTo(4.0, -3.4, 1.6, -1.2);
      g.quadraticCurveTo(0.2, -3.6, -1.8, -1.4);
      g.quadraticCurveTo(-4.0, -3.4, -6.0, -0.4);
      g.closePath();
      g.fillStyle = pal.hair; g.fill();
      g.strokeStyle = 'rgba(120,132,150,0.5)'; g.lineWidth = 0.7; g.stroke();

      // eyes: amber, anime style
      var eye = function (x, y, w, h) {
        g.fillStyle = '#f8f4ef';
        g.beginPath(); g.ellipse(x, y, w, h, 0, 0, D.TAU); g.fill();
        g.fillStyle = p.eyeGlow || pal.eye;
        g.beginPath(); g.ellipse(x + 0.2, y + 0.2, w * 0.72, h * 0.86, 0, 0, D.TAU); g.fill();
        g.fillStyle = '#2a1a12';
        g.beginPath(); g.ellipse(x + 0.3, y + 0.3, w * 0.36, h * 0.5, 0, 0, D.TAU); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.92)';
        g.beginPath(); g.arc(x - w * 0.32, y - h * 0.42, w * 0.34, 0, D.TAU); g.fill();
        g.strokeStyle = '#3d3a44'; g.lineWidth = 0.85; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x - w, y - h * 0.86); g.quadraticCurveTo(x, y - h * 1.5, x + w, y - h * 0.9); g.stroke();
      };
      eye(-2.1, 1.4, 1.9, 2.0);
      eye(3.6, 1.4, 1.8, 1.9);
      eyeGlow(g, p, -2.1, 1.4, 2.7);
      eyeGlow(g, p, 3.6, 1.4, 2.7);

      // brows + mouth
      g.strokeStyle = 'rgba(150,158,172,0.9)'; g.lineWidth = 0.8; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-3.6, -1.4); g.lineTo(-0.8, -2.0); g.stroke();
      g.beginPath(); g.moveTo(2.4, -2.0); g.lineTo(5.0, -1.4); g.stroke();
      g.strokeStyle = 'rgba(150,86,80,0.8)'; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(0.4, 4.4); g.quadraticCurveTo(1.7, 5.0, 2.8, 4.4); g.stroke();

      // gold circlet + gem
      g.strokeStyle = pal.gold; g.lineWidth = 1.5;
      g.beginPath(); g.arc(0.4, -2.2, 5.4, -2.66, -0.5); g.stroke();
      g.fillStyle = pal.cape;
      g.beginPath();
      g.moveTo(0.4, -7.4); g.lineTo(1.7, -6.2); g.lineTo(0.4, -5.0); g.lineTo(-0.9, -6.2);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,220,190,0.8)';
      g.beginPath(); g.arc(0.4, -7.0, 0.45, 0, D.TAU); g.fill();
      g.restore();
    }

    /* ---- sword arm ----------------------------------------------- */
    var u = p.atkT > 0 ? 1 - p.atkT / p.atkDur : 0;
    var sw = 0;
    if (u > 0) {
      if (u < 0.22) sw = -0.85 * (u / 0.22);
      else sw = -0.85 + 1.85 * D.easeOutCubic(Math.min(1, (u - 0.22) / 0.78));
    }
    var armA = la + sw;

    g.save();
    g.translate(6, -37.4);
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 4.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(armA) * 10.5, Math.sin(armA) * 10.5);
    g.stroke();
    g.strokeStyle = pal.plateLight;
    g.lineWidth = 3.6;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(armA) * 10.5, Math.sin(armA) * 10.5);
    g.stroke();
    g.strokeStyle = 'rgba(214,226,244,0.55)';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(Math.cos(armA) * 1.6, Math.sin(armA) * 1.6);
    g.lineTo(Math.cos(armA) * 9.8, Math.sin(armA) * 9.8);
    g.stroke();
    g.strokeStyle = 'rgba(190,206,228,0.6)';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(-Math.sin(armA) * 1.0, Math.cos(armA) * 1.0);
    g.lineTo(Math.cos(armA) * 9.6 - Math.sin(armA) * 1.0, Math.sin(armA) * 9.6 + Math.cos(armA) * 1.0);
    g.stroke();
    // elbow joint plate
    g.fillStyle = pal.plateDark;
    g.beginPath();
    g.ellipse(Math.cos(armA) * 6.4, Math.sin(armA) * 6.4, 1.9, 1.7, armA, 0, D.TAU);
    g.fill();
    // gold vambrace cuff
    g.strokeStyle = pal.gold; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(Math.cos(armA) * 7.4, Math.sin(armA) * 7.4);
    g.lineTo(Math.cos(armA) * 8.6, Math.sin(armA) * 8.6);
    g.stroke();

    g.translate(Math.cos(armA) * 10.5, Math.sin(armA) * 10.5);
    g.rotate(armA);

    // grip: short dark leather with gold wraps
    g.fillStyle = '#4a3420';
    g.fillRect(-1.5, -3.7, 3.0, 7.4);
    g.fillStyle = pal.gold;
    g.fillRect(-1.6, -3.3, 3.2, 0.9);
    g.fillRect(-1.6, -0.45, 3.2, 0.9);
    g.fillRect(-1.6, 2.4, 3.2, 0.9);
    // crossguard: wide gold bar with flared tips
    g.fillStyle = pal.gold;
    g.beginPath();
    g.moveTo(3.0, -5.4); g.lineTo(4.8, -4.2); g.lineTo(4.8, 4.2); g.lineTo(3.0, 5.4);
    g.closePath(); g.fill();
    g.fillStyle = pal.goldDark;
    g.fillRect(3.0, -4.6, 1.0, 9.2);
    g.fillStyle = 'rgba(255,246,214,0.7)';
    g.fillRect(3.5, -4.2, 0.7, 8.4);
    // pommel
    g.fillStyle = pal.goldDark;
    g.beginPath(); g.arc(-2.5, 0, 2.0, 0, D.TAU); g.fill();
    g.fillStyle = pal.gold;
    g.beginPath(); g.arc(-2.5, -0.5, 1.5, 0, D.TAU); g.fill();
    // gauntlet hand around the grip
    g.fillStyle = pal.goldDark;
    g.beginPath(); g.ellipse(0.4, 0, 2.6, 2.2, 0, 0, D.TAU); g.fill();
    g.fillStyle = pal.gold;
    g.beginPath(); g.ellipse(0.4, -0.5, 2.0, 1.5, 0, 0, D.TAU); g.fill();
    g.strokeStyle = 'rgba(120,80,30,0.55)'; g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(1.4, -1.6); g.lineTo(2.5, -1.1); g.stroke();
    g.beginPath(); g.moveTo(1.4, 0.6); g.lineTo(2.5, 0.9); g.stroke();

    var bl = 27;
    var bg = g.createLinearGradient(0, -3.4, 0, 3.4);
    bg.addColorStop(0, '#f7fbff');
    bg.addColorStop(0.45, pal.blade);
    bg.addColorStop(1, pal.bladeDark);
    g.beginPath();
    g.moveTo(5.0, -3.4); g.lineTo(bl, -2.2); g.lineTo(bl + 6, 0);
    g.lineTo(bl, 2.2); g.lineTo(5.0, 3.4);
    g.closePath();
    g.fillStyle = bg; g.fill();
    g.strokeStyle = 'rgba(66,80,104,0.75)'; g.lineWidth = 0.8; g.stroke();
    g.strokeStyle = 'rgba(190,215,245,0.85)'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(6.6, 0.2); g.lineTo(bl + 1, 0.2); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(6.6, -1.8); g.lineTo(bl - 2, -1.2); g.stroke();
    g.restore();

    // slash arc
    if (u > 0.18 && u < 0.78) {
      var k = (u - 0.18) / 0.60;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = (1 - k) * 2.0;
      g.strokeStyle = pal.glow;
      g.lineWidth = 8 - 4.6 * k;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(2, -33, 34 + 10 * k, la - 0.85, la + 0.85);
      g.stroke();
      g.restore();
    }

    g.restore();
  };

  /* ---------------------------------------------------------------- ranger */
  D.drawRanger = function (g, p) {
    var pal = p.pal || D.PAL.ranger;
    var t = p.time || 0;
    var s = p.scale || 0.84;
    var walkP = p.moving ? Math.sin(p.walkPhase) : 0;
    var bob = (p.moving ? Math.abs(walkP) * 1.9 : Math.sin(t * 2.2 + 1) * 1.2) * s;

    g.save();
    g.translate(p.x, p.y);
    shadow(g, 16 * s, 0.32);
    if (p.flash > 0) {
      var fg = g.createRadialGradient(0, -24 * s, 4, 0, -24 * s, 38 * s);
      fg.addColorStop(0, 'rgba(255,120,110,' + (0.45 * p.flash).toFixed(3) + ')');
      fg.addColorStop(1, 'rgba(255,80,70,0)');
      g.fillStyle = fg;
      g.beginPath(); g.arc(0, -24 * s, 38 * s, 0, D.TAU); g.fill();
    }
    g.scale(s, s);
    g.translate(0, -bob);
    if (p.faceLeft) g.scale(-1, 1);

    var la = p.faceLeft ? Math.PI - p.aim : p.aim;

    /* ---- long cloak, jagged hem ---------------------------------- */
    var sway = Math.sin(t * 2.4) * 2 + (p.moving ? 6 : 0);
    g.beginPath();
    g.moveTo(-2, -41);
    g.quadraticCurveTo(-21 - sway * 0.4, -30, -18 - sway, -3);
    g.lineTo(-14.2 - sway, -9.2);
    g.lineTo(-10.6 - sway * 0.8, -2.6);
    g.lineTo(-7.2 - sway * 0.6, -11.2);
    g.lineTo(-4.4 - sway * 0.4, -6.4);
    g.quadraticCurveTo(-1, -24, 3.5, -39);
    g.closePath();
    var cg = g.createLinearGradient(-18, -32, 2, -3);
    cg.addColorStop(0, pal.cloakLight);
    cg.addColorStop(0.45, pal.cloak);
    cg.addColorStop(1, pal.cloakDark);
    g.fillStyle = cg; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.42)'; g.lineWidth = 1; g.stroke();
    g.strokeStyle = pal.accent; g.lineWidth = 1.1; g.globalAlpha = 0.7;
    g.beginPath();
    g.moveTo(-16.2 - sway, -5.6);
    g.quadraticCurveTo(-10 - sway * 0.7, -12, -5, -22);
    g.stroke();
    g.globalAlpha = 1;

    /* ---- quiver + fletched arrows -------------------------------- */
    g.save();
    g.translate(-9.2, -28.4); g.rotate(-0.52); g.scale(0.92, 0.92);
    // arrows first, so the quiver mouth hides their shafts
    for (var q = -1; q <= 1; q++) {
      g.strokeStyle = '#d8c49a'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(q * 1.9, -4); g.lineTo(q * 2.9, -15.4); g.stroke();
      g.fillStyle = q === 0 ? '#c2452f' : '#efe4cb';
      g.beginPath();
      g.moveTo(q * 2.9, -18.2);
      g.lineTo(q * 2.9 - 2.2, -14.2);
      g.lineTo(q * 2.9 + 1.4, -14.9);
      g.closePath(); g.fill();
    }
    // leather tube
    var qg = g.createLinearGradient(-3.4, 0, 3.4, 0);
    qg.addColorStop(0, pal.leatherDark);
    qg.addColorStop(0.45, pal.leather);
    qg.addColorStop(1, pal.leatherDark);
    g.fillStyle = qg;
    g.beginPath();
    g.moveTo(-3.2, -5.6); g.lineTo(3.2, -5.6); g.lineTo(2.6, 9.4);
    g.quadraticCurveTo(0, 11.2, -2.6, 9.4);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.9; g.stroke();
    // gold bands
    g.strokeStyle = pal.accent; g.lineWidth = 1.0;
    g.beginPath(); g.moveTo(-3.1, -0.6); g.lineTo(3.1, -0.6); g.stroke();
    g.beginPath(); g.moveTo(-2.9, 5.2); g.lineTo(2.9, 5.2); g.stroke();
    // mouth rim
    g.fillStyle = 'rgba(28,18,10,0.9)';
    g.beginPath(); g.ellipse(0, -5.6, 3.2, 1.2, 0, 0, D.TAU); g.fill();
    g.fillStyle = pal.leatherLight;
    g.beginPath(); g.ellipse(0, -5.4, 3.2, 1.1, 0, 0, D.TAU); g.fill();
    g.fillStyle = 'rgba(28,18,10,0.92)';
    g.beginPath(); g.ellipse(0, -5.4, 2.4, 0.7, 0, 0, D.TAU); g.fill();
    g.restore();

    /* ---- legs: bare thighs + tall crimson boots ------------------- */
    var swing = p.moving ? walkP * 6 : 0;
    var bsw = swing * 0.18;
    g.lineCap = 'round';
    // bare thigh (skin)
    g.strokeStyle = 'rgba(96,52,32,0.5)'; g.lineWidth = 6.2;
    g.beginPath(); g.moveTo(-4.2, -18.6); g.lineTo(-4.2 - swing * 0.85, -10.6); g.stroke();
    g.beginPath(); g.moveTo(4.2, -18.6); g.lineTo(4.2 + swing * 0.85, -10.6); g.stroke();
    g.strokeStyle = pal.skin; g.lineWidth = 5.2;
    g.beginPath(); g.moveTo(-4.2, -18.6); g.lineTo(-4.2 - swing * 0.85, -10.6); g.stroke();
    g.beginPath(); g.moveTo(4.2, -18.6); g.lineTo(4.2 + swing * 0.85, -10.6); g.stroke();
    // inner-thigh shading
    g.strokeStyle = 'rgba(188,128,94,0.32)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(-2.5, -16.2); g.lineTo(-2.5 - swing * 0.8, -11.2); g.stroke();
    g.beginPath(); g.moveTo(5.9, -16.2); g.lineTo(5.9 + swing * 0.8, -11.2); g.stroke();
    var boot = function (x, sw) {
      var top = -10.6, ankle = -2.8;
      var bx = x + sw * 2.0;
      var ax = bx * 0.55 + x * 0.45;
      g.strokeStyle = 'rgba(30,10,6,0.55)'; g.lineWidth = 5.8;
      g.beginPath(); g.moveTo(x, top); g.lineTo(ax, ankle); g.stroke();
      g.strokeStyle = pal.bootRed; g.lineWidth = 4.8;
      g.beginPath(); g.moveTo(x, top); g.lineTo(ax, ankle); g.stroke();
      g.strokeStyle = pal.bootRedLight; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x - 1.5, top + 1.0); g.lineTo(ax - 1.5, ankle + 0.4); g.stroke();
      g.strokeStyle = pal.bootRedDark; g.lineWidth = 5.6;
      g.beginPath(); g.moveTo(x, top + 0.2); g.lineTo(x + sw * 0.4, top + 1.9); g.stroke();
      g.strokeStyle = pal.accent; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(x - 1.9, top + 1.95); g.lineTo(x + 1.9 + sw * 0.4, top + 2.1); g.stroke();
      g.fillStyle = pal.bootRedDark;
      g.beginPath();
      g.moveTo(ax - 2.6, -3.0);
      g.lineTo(ax + 2.2, -2.7);
      g.quadraticCurveTo(ax + 4.6, -1.5, ax + 4.0, -0.2);
      g.quadraticCurveTo(ax + 1.6, 1.0, ax - 2.2, 0.8);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.42)'; g.lineWidth = 0.7; g.stroke();
      g.fillStyle = pal.bootRed;
      g.beginPath(); g.ellipse(ax + 1.2, -1.1, 2.1, 1.0, -0.12, 0, D.TAU); g.fill();
      g.fillStyle = 'rgba(26,10,6,0.85)';
      g.fillRect(ax - 2.3, 0.55, 6.1, 0.8);
      g.fillStyle = 'rgba(255,226,198,0.32)';
      g.beginPath(); g.ellipse(ax + 2.7, -0.9, 1.0, 0.45, -0.15, 0, D.TAU); g.fill();
    };
    boot(-4.2 - swing, -bsw);
    boot(4.2 + swing, bsw);

    /* ---- jerkin -------------------------------------------------- */
    g.beginPath();
    g.moveTo(-7.2, -20);
    g.lineTo(-8.8, -36);
    g.quadraticCurveTo(0, -42, 8.8, -36);
    g.lineTo(7.2, -20);
    g.closePath();
    var tg = g.createLinearGradient(-8, -39, 8, -20);
    tg.addColorStop(0, pal.leatherLight);
    tg.addColorStop(0.55, pal.leather);
    tg.addColorStop(1, pal.leatherDark);
    g.fillStyle = tg; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.42)'; g.lineWidth = 1.1; g.stroke();

    // lacing down the chest
    g.strokeStyle = pal.accent; g.lineWidth = 0.9;
    for (var l = 0; l < 4; l++) {
      var ly = -33.4 + l * 3.4;
      g.beginPath(); g.moveTo(-1.8, ly); g.lineTo(1.8, ly + 1.6); g.stroke();
      g.beginPath(); g.moveTo(1.8, ly); g.lineTo(-1.8, ly + 1.6); g.stroke();
    }

    // belt, buckle, pouch
    g.fillStyle = pal.leatherDark;
    g.fillRect(-7.8, -25, 15.6, 4.8);
    g.fillStyle = pal.accent;
    g.fillRect(-2.8, -25, 5.6, 4.8);
    g.fillStyle = 'rgba(255,240,200,0.55)';
    g.fillRect(-2.2, -24.5, 1.2, 3.6);
    g.fillStyle = pal.leather;
    g.beginPath();
    g.moveTo(6.4, -23.8); g.lineTo(10.2, -23.4); g.lineTo(9.8, -17.6); g.lineTo(6.2, -18);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.8; g.stroke();

    // baldric
    g.strokeStyle = pal.leatherDark; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(-7.4, -37.4); g.lineTo(6.2, -25.6); g.stroke();
    g.strokeStyle = pal.accent; g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(-6.8, -36.6); g.lineTo(5.6, -25.2); g.stroke();

    // jerkin hem flaps over the hips
    g.fillStyle = pal.leather;
    g.beginPath();
    g.moveTo(-7.6, -21.4);
    g.lineTo(-9.0, -13.8);
    g.quadraticCurveTo(-6.4, -11.8, -3.4, -12.8);
    g.lineTo(-2.4, -20.4);
    g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(7.6, -21.4);
    g.lineTo(8.8, -14.2);
    g.quadraticCurveTo(6.2, -12.2, 3.4, -13.0);
    g.lineTo(2.4, -20.4);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(-8.8, -13.9); g.quadraticCurveTo(-6.2, -12.0, -3.6, -12.9); g.stroke();
    g.beginPath(); g.moveTo(8.6, -14.3); g.quadraticCurveTo(6.0, -12.4, 3.6, -13.1); g.stroke();

    // shoulder cap
    g.fillStyle = pal.cloak;
    g.beginPath(); g.ellipse(9.6, -36.4, 5.6, 4.8, -0.3, 0, D.TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1; g.stroke();
    g.strokeStyle = pal.accent; g.lineWidth = 1.1;
    g.beginPath(); g.arc(9.6, -36.4, 5.0, -2.2, 0.4); g.stroke();

    /* ---- scarf: big, knotted, trailing --------------------------- */
    g.fillStyle = pal.scarf;
    g.beginPath();
    g.moveTo(-7.2, -39.4);
    g.quadraticCurveTo(0, -44, 7.6, -39.2);
    g.quadraticCurveTo(4.4, -34.2, 0, -34.8);
    g.quadraticCurveTo(-4.4, -34.4, -7.2, -39.4);
    g.closePath(); g.fill();
    var ssw = Math.sin(t * 3) * 2.4;
    g.beginPath();
    g.moveTo(-5.6, -38.6);
    g.quadraticCurveTo(-12.6, -35 + ssw, -15.6, -26.4 + ssw);
    g.quadraticCurveTo(-14.2, -21.4 + ssw, -12.4, -25.6 + ssw);
    g.quadraticCurveTo(-10.4, -32.4, -3.6, -37);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(-6.2, -38);
    g.quadraticCurveTo(-11.6, -33 + ssw, -13.6, -27 + ssw);
    g.stroke();
    g.fillStyle = pal.scarfDark;
    g.beginPath(); g.ellipse(-5.4, -37.8, 2.6, 2.2, -0.3, 0, D.TAU); g.fill();

    /* ---- head + hood --------------------------------------------- */
    g.save();
    g.translate(0.6, -46.4);

    // hood shell
    g.beginPath();
    g.moveTo(0, -9.6);
    g.quadraticCurveTo(8.4, -8.4, 8.0, 0.6);
    g.quadraticCurveTo(7.2, 8.4, 0, 9.2);
    g.quadraticCurveTo(-7.2, 8.4, -8.0, 0.6);
    g.quadraticCurveTo(-8.4, -8.4, 0, -9.6);
    g.closePath();
    var hog = g.createLinearGradient(-8, -9, 8, 9);
    hog.addColorStop(0, pal.cloakLight);
    hog.addColorStop(0.6, pal.cloak);
    hog.addColorStop(1, pal.cloakDark);
    g.fillStyle = hog; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1.1; g.stroke();

    // pointed hood peak swept back
    g.beginPath();
    g.moveTo(-6.2, -5.6);
    g.quadraticCurveTo(-13.6, -3.4, -15.2, 4.2);
    g.quadraticCurveTo(-10.4, 2.4, -6.4, 0.6);
    g.closePath();
    g.fillStyle = pal.cloak; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.9; g.stroke();

    // inner shadow of the cowl
    g.beginPath();
    g.ellipse(0.8, 1.6, 5.4, 6.1, 0, 0, D.TAU);
    g.fillStyle = 'rgba(12,20,14,0.92)'; g.fill();

    // face
    g.beginPath(); g.ellipse(1.2, 2.2, 4.1, 4.4, 0, 0, D.TAU);
    g.fillStyle = pal.skin; g.fill();
    g.fillStyle = 'rgba(180,120,96,0.22)';
    g.beginPath(); g.ellipse(-1.4, 3.0, 1.9, 3.0, 0.1, 0, D.TAU); g.fill();

    // fringe under the hood rim
    g.fillStyle = pal.hair;
    g.beginPath();
    g.moveTo(-3.8, -1.6);
    g.quadraticCurveTo(-3.4, -4.6, 1.2, -4.4);
    g.quadraticCurveTo(5.2, -4.2, 5.2, -0.8);
    g.quadraticCurveTo(3.2, -2.6, 1.0, -1.4);
    g.quadraticCurveTo(-1.4, -2.8, -3.8, -1.6);
    g.closePath(); g.fill();

    // eyes
    g.fillStyle = '#1c2a20';
    g.beginPath();
    g.ellipse(-0.6, 1.4, 1.15, 1.5, 0, 0, D.TAU);
    g.ellipse(3.4, 1.4, 1.15, 1.5, 0, 0, D.TAU);
    g.fill();
    g.fillStyle = p.eyeGlow || pal.eye;
    g.beginPath();
    g.ellipse(-0.5, 1.7, 0.8, 1.0, 0, 0, D.TAU);
    g.ellipse(3.5, 1.7, 0.8, 1.0, 0, 0, D.TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.arc(-0.9, 1.1, 0.45, 0, D.TAU); g.fill();
    g.beginPath(); g.arc(3.1, 1.1, 0.45, 0, D.TAU); g.fill();
    eyeGlow(g, p, -0.5, 1.7, 2.5);
    eyeGlow(g, p, 3.5, 1.7, 2.5);
    g.strokeStyle = 'rgba(60,44,30,0.85)'; g.lineWidth = 0.75; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-1.7, 0.2); g.lineTo(0.5, -0.1); g.stroke();
    g.beginPath(); g.moveTo(2.4, -0.1); g.lineTo(4.5, 0.2); g.stroke();
    g.strokeStyle = 'rgba(150,80,70,0.8)'; g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(1.0, 4.0); g.quadraticCurveTo(1.9, 4.5, 2.7, 4.0); g.stroke();

    // hood rim highlight
    g.strokeStyle = 'rgba(210,232,206,0.5)'; g.lineWidth = 1.1;
    g.beginPath(); g.arc(0, 0.4, 7.4, -2.5, -1.05); g.stroke();
    g.restore();

    /* ---- bow arm ------------------------------------------------- */
    var u = p.atkT > 0 ? 1 - p.atkT / p.atkDur : 0;
    var pull = u > 0 ? Math.min(1, u / 0.35) : 0;
    var armA = la;

    g.save();
    g.translate(5, -36.4);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 4.6;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(armA) * 6.2, Math.sin(armA) * 6.2); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 3.6;
    g.beginPath(); g.moveTo(Math.cos(armA) * 6.0, Math.sin(armA) * 6.0); g.lineTo(Math.cos(armA) * 11.8, Math.sin(armA) * 11.8); g.stroke();
    g.strokeStyle = pal.leather; g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(armA) * 6.2, Math.sin(armA) * 6.2); g.stroke();
    g.strokeStyle = pal.leatherLight; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(Math.cos(armA) * 6.0, Math.sin(armA) * 6.0); g.lineTo(Math.cos(armA) * 11.8, Math.sin(armA) * 11.8); g.stroke();
    // leather bracer at the wrist
    g.strokeStyle = pal.leatherDark; g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(Math.cos(armA) * 8.6, Math.sin(armA) * 8.6);
    g.lineTo(Math.cos(armA) * 10.4, Math.sin(armA) * 10.4);
    g.stroke();
    g.strokeStyle = pal.accent; g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(Math.cos(armA) * 9.4, Math.sin(armA) * 9.4);
    g.lineTo(Math.cos(armA) * 9.6, Math.sin(armA) * 9.6);
    g.stroke();
    g.strokeStyle = pal.leatherLight; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(Math.cos(armA) * 2.0, Math.sin(armA) * 2.0); g.lineTo(Math.cos(armA) * 10.4, Math.sin(armA) * 10.4); g.stroke();
    g.translate(Math.cos(armA) * 11.8, Math.sin(armA) * 11.8);
    g.rotate(armA);

    // bow stave: dark outline + wood core
    g.strokeStyle = 'rgba(30,20,10,0.85)'; g.lineWidth = 4.0;
    g.beginPath(); g.arc(2, 0, 12.8, -1.18, 1.18); g.stroke();
    var wg = g.createLinearGradient(0, -11, 0, 11);
    wg.addColorStop(0, pal.woodLight);
    wg.addColorStop(0.5, pal.wood);
    wg.addColorStop(1, pal.woodDark);
    g.strokeStyle = wg; g.lineWidth = 2.4;
    g.beginPath(); g.arc(2, 0, 12.8, -1.18, 1.18); g.stroke();
    // recurve tips
    g.strokeStyle = pal.accent; g.lineWidth = 1.6;
    g.beginPath(); g.arc(2, 0, 12.8, -1.26, -1.02); g.stroke();
    g.beginPath(); g.arc(2, 0, 12.8, 1.02, 1.26); g.stroke();
    // string + nocked arrow
    g.strokeStyle = 'rgba(240,235,215,0.85)'; g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(2 + Math.cos(-1.18) * 12.8, Math.sin(-1.18) * 12.8);
    g.lineTo(2 + 7 - pull * 7.4, 0);
    g.lineTo(2 + Math.cos(1.18) * 12.8, Math.sin(1.18) * 12.8);
    g.stroke();
    if (pull > 0.2) {
      g.strokeStyle = '#e8dcc2'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(2 + 7 - pull * 7.4, 0); g.lineTo(22, 0); g.stroke();
      g.fillStyle = '#ffe6b0';
      g.beginPath(); g.moveTo(25, 0); g.lineTo(20.4, -2.4); g.lineTo(20.4, 2.4); g.closePath(); g.fill();
      g.fillStyle = '#d8c49a';
      g.beginPath(); g.moveTo(2 + 7 - pull * 7.4, 0); g.lineTo(4 + 7 - pull * 7.4, -2.4); g.lineTo(4 + 7 - pull * 7.4, 2.4); g.closePath(); g.fill();
    }
    // grip wrap on the stave + bow hand
    g.fillStyle = pal.leather;
    g.fillRect(9.0, -4.4, 3.8, 8.8);
    g.strokeStyle = pal.accent; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(9.2, -1.9); g.lineTo(12.6, -1.9); g.stroke();
    g.beginPath(); g.moveTo(9.2, 1.9); g.lineTo(12.6, 1.9); g.stroke();
    g.fillStyle = pal.skin;
    g.beginPath(); g.ellipse(10.9, 0, 2.1, 1.9, 0, 0, D.TAU); g.fill();
    g.strokeStyle = 'rgba(120,80,50,0.6)'; g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(11.2, -1.2); g.lineTo(12.8, -0.8); g.stroke();
    g.beginPath(); g.moveTo(11.2, 0.6); g.lineTo(12.8, 0.8); g.stroke();
    // drawing hand at the nock
    if (pull > 0.15) {
      var nx = 2 + 7 - pull * 7.4;
      g.fillStyle = pal.skin;
      g.beginPath(); g.ellipse(nx, 0, 1.9, 1.6, 0, 0, D.TAU); g.fill();
      g.strokeStyle = 'rgba(120,80,50,0.5)'; g.lineWidth = 0.6;
      g.beginPath(); g.moveTo(nx + 0.4, -1.2); g.lineTo(nx + 1.9, -0.7); g.stroke();
    }
    g.restore();

    // release flash
    if (u > 0.3 && u < 0.6) {
      g.save(); g.globalAlpha = (0.6 - u) * 1.6;
      g.strokeStyle = pal.glow; g.lineWidth = 2;
      g.beginPath(); g.arc(6, -31, 24, la - 0.5, la + 0.5); g.stroke();
      g.restore();
    }

    g.restore();
  };

  /* ----------------------------------------------------------------- mage */
  D.drawMage = function (g, p) {
    var pal = p.pal || D.PAL.mage;
    var t = p.time || 0;
    var s = p.scale || 0.84;
    var walkP = p.moving ? Math.sin(p.walkPhase) : 0;
    var float = Math.sin(t * 1.9 + 0.6) * 1.4;
    var bob = (p.moving ? Math.abs(walkP) * 1.6 : float) * s;

    g.save();
    g.translate(p.x, p.y);
    shadow(g, 17 * s, 0.34);
    if (p.flash > 0) {
      var fg = g.createRadialGradient(0, -24 * s, 4, 0, -24 * s, 38 * s);
      fg.addColorStop(0, 'rgba(255,120,110,' + (0.45 * p.flash).toFixed(3) + ')');
      fg.addColorStop(1, 'rgba(255,80,70,0)');
      g.fillStyle = fg;
      g.beginPath(); g.arc(0, -24 * s, 38 * s, 0, D.TAU); g.fill();
    }
    g.scale(s, s);
    g.translate(0, -bob);
    if (p.faceLeft) g.scale(-1, 1);

    var la = p.faceLeft ? Math.PI - p.aim : p.aim;
    var sway = Math.sin(t * 2.2) * 1.6 + (p.moving ? 4 : 0);

    /* ---- long robe ------------------------------------------------- */
    g.beginPath();
    g.moveTo(-6.6, -24);
    g.quadraticCurveTo(-13 - sway, -10, -15.4 - sway, 0.6);
    g.quadraticCurveTo(-8, 3.4, -2.4, 2.6);
    g.quadraticCurveTo(0, 3.6, 2.6, 2.6);
    g.quadraticCurveTo(8.4, 3.4, 15.4 + sway, 0.6);
    g.quadraticCurveTo(12 + sway, -10, 6.6, -24);
    g.closePath();
    var rg = g.createLinearGradient(-14, -20, 13, 3);
    rg.addColorStop(0, pal.robeLight);
    rg.addColorStop(0.5, pal.robe);
    rg.addColorStop(1, pal.robeDark);
    g.fillStyle = rg; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.42)'; g.lineWidth = 1.1; g.stroke();

    // lighter front panel
    g.beginPath();
    g.moveTo(-4.4, -23);
    g.quadraticCurveTo(-6.4, -8, -6.6 - sway * 0.4, 1.6);
    g.quadraticCurveTo(0, 3.4, 6.6 + sway * 0.4, 1.6);
    g.quadraticCurveTo(6.4, -8, 4.4, -23);
    g.closePath();
    g.fillStyle = pal.panel; g.globalAlpha = 0.55; g.fill(); g.globalAlpha = 1;

    // fold shading
    g.strokeStyle = 'rgba(20,16,44,0.45)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(-8.4, -18); g.quadraticCurveTo(-10.6, -7, -10.4 - sway * 0.5, 1.2); g.stroke();
    g.beginPath(); g.moveTo(8.4, -18); g.quadraticCurveTo(10.6, -7, 10.4 + sway * 0.5, 1.2); g.stroke();

    // gold hem trim
    g.strokeStyle = pal.trim; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-14.4 - sway, 0.2);
    g.quadraticCurveTo(-8, 2.8, -2.4, 2.0);
    g.quadraticCurveTo(0, 3.0, 2.6, 2.0);
    g.quadraticCurveTo(8.4, 2.8, 14.4 + sway, 0.2);
    g.stroke();

    // rune sigils on the hem
    g.fillStyle = pal.accent;
    var rune = function (x, y, r) {
      g.globalAlpha = 0.5 + 0.25 * Math.sin(t * 2 + x);
      g.beginPath();
      g.moveTo(x, y - r); g.lineTo(x + r * 0.75, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.75, y);
      g.closePath(); g.fill();
      g.globalAlpha = 1;
    };
    rune(-7.6, -2.4, 1.5);
    rune(0, -1.2, 1.7);
    rune(7.6, -2.4, 1.5);

    /* ---- torso wrap + sash ---------------------------------------- */
    g.beginPath();
    g.moveTo(-6.6, -24);
    g.lineTo(-7.8, -37);
    g.quadraticCurveTo(0, -42, 7.8, -37);
    g.lineTo(6.6, -24);
    g.closePath();
    var tg = g.createLinearGradient(-7, -40, 7, -24);
    tg.addColorStop(0, pal.robeLight);
    tg.addColorStop(0.55, pal.robe);
    tg.addColorStop(1, pal.robeDark);
    g.fillStyle = tg; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1; g.stroke();

    // gold sash
    g.fillStyle = pal.trim;
    g.fillRect(-6.8, -27.4, 13.6, 3.0);
    g.fillStyle = 'rgba(255,246,214,0.55)';
    g.fillRect(-7.4, -27.2, 1.2, 2.4);
    g.fillStyle = pal.robeDark;
    g.beginPath();
    g.moveTo(-8.0, -27.4); g.lineTo(-11.4, -22.4 + sway * 0.5); g.lineTo(-7.8, -23.8);
    g.closePath(); g.fill();
    g.fillStyle = pal.trim;
    g.beginPath();
    g.moveTo(2.6, -24.6); g.lineTo(4.4, -24.3); g.lineTo(4.0, -17.2); g.lineTo(3.4, -16.0);
    g.lineTo(2.2, -16.6); g.lineTo(2.0, -24.5);
    g.closePath(); g.fill();
    g.fillStyle = pal.trim;
    g.beginPath();
    g.moveTo(0.4, -27.2); g.lineTo(1.9, -26.0); g.lineTo(0.4, -24.8); g.lineTo(-1.1, -26.0);
    g.closePath(); g.fill();

    // brooch
    g.fillStyle = pal.trim;
    g.beginPath();
    g.moveTo(0, -37.4); g.lineTo(2.0, -34.6); g.lineTo(0, -31.8); g.lineTo(-2.0, -34.6);
    g.closePath(); g.fill();
    g.fillStyle = pal.accent;
    g.beginPath(); g.arc(0, -34.6, 1.0, 0, D.TAU); g.fill();

    // shoulder mantle
    g.fillStyle = pal.robeDark;
    g.beginPath();
    g.moveTo(-9.4, -38.6);
    g.quadraticCurveTo(0, -43.4, 9.4, -38.6);
    g.quadraticCurveTo(6.4, -34.4, 0, -35.2);
    g.quadraticCurveTo(-6.4, -34.4, -9.4, -38.6);
    g.closePath(); g.fill();
    g.strokeStyle = pal.trim; g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(-9.0, -38.2);
    g.quadraticCurveTo(0, -42.6, 9.0, -38.2);
    g.stroke();

    /* ---- left arm: bell sleeve, hand resting at the hip ------------- */
    g.strokeStyle = pal.robeDark; g.lineWidth = 5.8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-7.2, -36.2); g.quadraticCurveTo(-12.6, -31.6, -13.0, -25.6); g.stroke();
    g.strokeStyle = pal.robeLight; g.lineWidth = 3.4;
    g.beginPath(); g.moveTo(-7.6, -35.0); g.quadraticCurveTo(-11.8, -31.4, -12.2, -26.8); g.stroke();
    // bell cuff
    g.fillStyle = pal.robe;
    g.beginPath();
    g.moveTo(-16.4, -27.6);
    g.quadraticCurveTo(-13.4, -20.8, -8.8, -23.8);
    g.lineTo(-11.4, -28.4);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.9; g.stroke();
    g.strokeStyle = pal.trim; g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(-15.9, -27.2); g.quadraticCurveTo(-13.2, -21.4, -9.2, -24.0); g.stroke();
    g.fillStyle = pal.skin;
    g.beginPath(); g.arc(-11.4, -23.4, 1.9, 0, D.TAU); g.fill();
    g.fillStyle = 'rgba(196,132,120,0.35)';
    g.beginPath(); g.arc(-11.8, -23.8, 1.1, 0, D.TAU); g.fill();

    /* ---- front slit: bare legs + tall boots ----------------------- */
    var msw = p.moving ? walkP * 2.6 : 0;
    // slit opening (inner robe shadow)
    g.beginPath();
    g.moveTo(-4.2, -19.4);
    g.lineTo(4.2, -19.4);
    g.quadraticCurveTo(3.8, -6, 5.4, 2.9);
    g.lineTo(-5.4, 2.9);
    g.quadraticCurveTo(-3.8, -6, -4.2, -19.4);
    g.closePath();
    g.fillStyle = 'rgba(14,10,30,0.5)'; g.fill();
    g.strokeStyle = pal.trim; g.lineWidth = 0.9; g.globalAlpha = 0.75;
    g.beginPath(); g.moveTo(-4.2, -19.4); g.quadraticCurveTo(-3.8, -6, -5.4, 2.9); g.stroke();
    g.beginPath(); g.moveTo(4.2, -19.4); g.quadraticCurveTo(3.8, -6, 5.4, 2.9); g.stroke();
    g.globalAlpha = 1;
    // legs
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(150,96,72,0.45)'; g.lineWidth = 4.2;
    g.beginPath(); g.moveTo(-1.9, -19.0); g.lineTo(-1.9 - msw, -12.4); g.stroke();
    g.beginPath(); g.moveTo(1.9, -19.0); g.lineTo(1.9 + msw, -12.4); g.stroke();
    g.strokeStyle = pal.skin; g.lineWidth = 3.6;
    g.beginPath(); g.moveTo(-1.9, -19.0); g.lineTo(-1.9 - msw, -12.4); g.stroke();
    g.beginPath(); g.moveTo(1.9, -19.0); g.lineTo(1.9 + msw, -12.4); g.stroke();
    // knee shading
    g.strokeStyle = 'rgba(196,140,116,0.35)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(-3.1, -14.6); g.lineTo(-3.1 - msw, -12.8); g.stroke();
    g.beginPath(); g.moveTo(3.1, -14.6); g.lineTo(3.1 + msw, -12.8); g.stroke();
    var mBoot = function (x, sw) {
      var top = -12.2, ankle = -1.6, bx = x + sw;
      g.strokeStyle = 'rgba(10,6,26,0.6)'; g.lineWidth = 4.9;
      g.beginPath(); g.moveTo(x, top); g.lineTo(bx, ankle); g.stroke();
      g.strokeStyle = pal.bootDark; g.lineWidth = 4.0;
      g.beginPath(); g.moveTo(x, top); g.lineTo(bx, ankle); g.stroke();
      g.strokeStyle = pal.bootLight; g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(x - 1.2, top + 0.8); g.lineTo(bx - 1.2, ankle + 0.3); g.stroke();
      // cuff
      g.strokeStyle = pal.bootLight; g.lineWidth = 4.8;
      g.beginPath(); g.moveTo(x, top + 0.2); g.lineTo(x + sw * 0.3, top + 1.5); g.stroke();
      // foot + heel
      g.fillStyle = pal.bootDark;
      g.beginPath();
      g.moveTo(bx - 2.1, -2.2);
      g.lineTo(bx + 1.8, -1.9);
      g.quadraticCurveTo(bx + 3.4, -0.4, bx + 2.7, 1.2);
      g.quadraticCurveTo(bx + 0.7, 2.3, bx - 1.9, 1.9);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.7; g.stroke();
      g.fillStyle = pal.heel;
      g.fillRect(bx - 2.2, 1.6, 5.2, 0.85);
      g.fillStyle = 'rgba(226,234,252,0.55)';
      g.beginPath(); g.ellipse(bx + 1.4, -1.0, 1.4, 0.6, -0.1, 0, D.TAU); g.fill();
    };
    mBoot(-2.0, -msw * 0.6);
    mBoot(2.0, msw * 0.6);

    /* ---- head: cowl, pale hair, glowing eyes ---------------------- */
    g.save();
    g.translate(0.6, -45.4);

    // cowl shell behind
    g.beginPath();
    g.moveTo(0, -10.2);
    g.quadraticCurveTo(8.8, -8.8, 8.4, 0.8);
    g.quadraticCurveTo(7.6, 8.8, 0, 9.6);
    g.quadraticCurveTo(-7.6, 8.8, -8.4, 0.8);
    g.quadraticCurveTo(-8.8, -8.8, 0, -10.2);
    g.closePath();
    var hg = g.createLinearGradient(-8, -10, 8, 9);
    hg.addColorStop(0, pal.robeLight);
    hg.addColorStop(0.6, pal.robe);
    hg.addColorStop(1, pal.robeDark);
    g.fillStyle = hg; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.42)'; g.lineWidth = 1.1; g.stroke();

    // cowl inner shadow
    g.beginPath();
    g.ellipse(0.8, 1.2, 5.8, 6.4, 0, 0, D.TAU);
    g.fillStyle = 'rgba(14,12,32,0.9)'; g.fill();

    // pale blue hair framing the face
    g.beginPath();
    g.moveTo(-4.6, -4.4);
    g.quadraticCurveTo(-7.4, 0.4, -6.6, 7.2);
    g.quadraticCurveTo(-4.6, 3.6, -3.2, -0.4);
    g.quadraticCurveTo(-1.6, 4.4, -0.6, 8.0);
    g.quadraticCurveTo(1.0, 4.0, 1.2, -0.6);
    g.quadraticCurveTo(3.0, 4.6, 5.2, 7.4);
    g.quadraticCurveTo(6.4, 1.0, 4.6, -4.2);
    g.quadraticCurveTo(0, -7.6, -4.6, -4.4);
    g.closePath();
    var hairG = g.createLinearGradient(-6, -6, 6, 8);
    hairG.addColorStop(0, pal.hairLight);
    hairG.addColorStop(0.6, pal.hair);
    hairG.addColorStop(1, pal.hairDark);
    g.fillStyle = hairG; g.fill();

    // face
    g.beginPath(); g.ellipse(0.6, 1.2, 4.0, 4.4, 0, 0, D.TAU);
    g.fillStyle = pal.skin; g.fill();
    g.fillStyle = 'rgba(176,120,120,0.22)';
    g.beginPath(); g.ellipse(-1.8, 2.0, 1.8, 2.8, 0.1, 0, D.TAU); g.fill();

    // bangs across the brow
    g.fillStyle = pal.hair;
    g.beginPath();
    g.moveTo(-4.2, -2.4);
    g.quadraticCurveTo(-4.0, -6.2, 0.6, -6.4);
    g.quadraticCurveTo(4.8, -6.2, 4.8, -2.0);
    g.quadraticCurveTo(3.0, -3.8, 1.2, -2.4);
    g.quadraticCurveTo(0.2, -4.2, -1.4, -2.6);
    g.quadraticCurveTo(-2.9, -4.0, -4.2, -2.4);
    g.closePath(); g.fill();

    // glowing eyes
    g.save();
    g.shadowColor = p.eyeGlow || 'rgba(120,215,255,0.95)';
    g.shadowBlur = p.eyeGlow ? 10 : 6;
    g.fillStyle = p.eyeGlow || pal.accent;
    g.beginPath();
    g.ellipse(-1.0, 1.2, 1.25, 1.5, 0, 0, D.TAU);
    g.ellipse(2.6, 1.2, 1.25, 1.5, 0, 0, D.TAU);
    g.fill();
    g.restore();
    eyeGlow(g, p, -1.0, 1.2, 2.7);
    eyeGlow(g, p, 2.6, 1.2, 2.7);
    g.fillStyle = '#f2fbff';
    g.beginPath(); g.arc(-1.3, 0.8, 0.5, 0, D.TAU); g.fill();
    g.beginPath(); g.arc(2.3, 0.8, 0.5, 0, D.TAU); g.fill();
    g.strokeStyle = 'rgba(28,34,66,0.9)'; g.lineWidth = 0.75; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-2.3, -0.1); g.lineTo(0.1, -0.4); g.stroke();
    g.beginPath(); g.moveTo(1.6, -0.4); g.lineTo(3.9, -0.1); g.stroke();
    g.strokeStyle = 'rgba(160,96,110,0.85)'; g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(0.2, 3.0); g.quadraticCurveTo(1.1, 3.5, 1.9, 3.0); g.stroke();

    // gold circlet over the bangs
    g.strokeStyle = pal.trim; g.lineWidth = 1.3;
    g.beginPath(); g.arc(0.6, -1.6, 4.6, -2.66, -0.48); g.stroke();
    g.fillStyle = pal.accent;
    g.beginPath();
    g.moveTo(0.6, -6.4); g.lineTo(1.7, -5.3); g.lineTo(0.6, -4.2); g.lineTo(-0.5, -5.3);
    g.closePath(); g.fill();
    g.restore();

    /* ---- staff arm ------------------------------------------------ */
    var u = p.atkT > 0 ? 1 - p.atkT / p.atkDur : 0;
    var raise = u > 0 ? Math.sin(Math.min(1, u * 2.2) * Math.PI) * 0.5 : 0;
    var armA = la - 0.15 - raise;

    g.save();
    g.translate(5.4, -34.6);
    // bell sleeve
    g.strokeStyle = pal.robeDark; g.lineWidth = 5.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(armA) * 8.6, Math.sin(armA) * 8.6); g.stroke();
    g.strokeStyle = pal.robeLight; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(Math.cos(armA) * 3.6, Math.sin(armA) * 3.6); g.lineTo(Math.cos(armA) * 7.8, Math.sin(armA) * 7.8); g.stroke();
    g.translate(Math.cos(armA) * 8.6, Math.sin(armA) * 8.6);
    g.rotate(armA);
    // hold the staff upright: tilt it back ~60deg from the arm line
    g.rotate(-1.3);

    // sleeve cuff
    g.fillStyle = pal.trim;
    g.beginPath(); g.ellipse(-1.2, 0, 2.6, 3.6, 0, 0, D.TAU); g.fill();
    g.fillStyle = pal.robeDark;
    g.beginPath(); g.ellipse(-2.0, 0, 2.0, 3.0, 0, 0, D.TAU); g.fill();
    // hand
    g.fillStyle = pal.skin;
    g.beginPath(); g.arc(-1.6, 0, 2.4, 0, D.TAU); g.fill();
    g.fillStyle = 'rgba(196,132,120,0.35)';
    g.beginPath(); g.arc(-2.1, 0.8, 1.3, 0, D.TAU); g.fill();

    // staff: dark wood with gold rings, butt spike below the hand
    g.strokeStyle = 'rgba(24,18,10,0.9)'; g.lineWidth = 3.6;
    g.beginPath(); g.moveTo(-36, 0); g.lineTo(27, 0); g.stroke();
    g.strokeStyle = pal.wood; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(-36, 0); g.lineTo(27, 0); g.stroke();
    g.strokeStyle = pal.woodLight; g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(-35, -0.7); g.lineTo(26, -0.7); g.stroke();
    g.fillStyle = pal.trim;
    g.fillRect(6, -1.8, 1.8, 3.6);
    g.fillRect(17, -1.8, 1.8, 3.6);
    // forked head cradling the crystal
    g.strokeStyle = pal.woodLight; g.lineWidth = 1.9;
    g.beginPath(); g.moveTo(25, 0); g.quadraticCurveTo(30, -3.4, 31.6, -7.4); g.stroke();
    g.beginPath(); g.moveTo(25, 0); g.quadraticCurveTo(30, 3.4, 31.6, 7.4); g.stroke();
    // butt spike
    g.fillStyle = pal.trim;
    g.beginPath(); g.moveTo(-36, -1.3); g.lineTo(-38.8, 0); g.lineTo(-36, 1.3); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,246,214,0.5)';
    g.beginPath(); g.moveTo(-36, -0.9); g.lineTo(-38.0, 0); g.lineTo(-36, 0.1); g.closePath(); g.fill();

    // crystal orb
    var pulse = 0.72 + Math.sin(t * 4) * 0.28 + (u > 0 ? 0.5 : 0);
    var og = g.createRadialGradient(28, 0, 1, 28, 0, 13);
    og.addColorStop(0, 'rgba(240,252,255,' + (0.95 * pulse).toFixed(3) + ')');
    og.addColorStop(0.35, 'rgba(150,215,255,' + (0.7 * pulse).toFixed(3) + ')');
    og.addColorStop(1, 'rgba(110,140,255,0)');
    g.fillStyle = og;
    g.beginPath(); g.arc(28, 0, 13, 0, D.TAU); g.fill();
    g.fillStyle = 'rgba(226,246,255,0.95)';
    g.beginPath();
    g.moveTo(28, -6.2); g.lineTo(32.8, -1.6); g.lineTo(30.8, 4.8); g.lineTo(25.2, 4.8);
    g.lineTo(23.2, -1.6);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(120,190,255,0.85)';
    g.beginPath();
    g.moveTo(28, -5.4); g.lineTo(28, 4.2); g.lineTo(32.0, -1.4);
    g.closePath(); g.fill();
    g.strokeStyle = pal.trim; g.lineWidth = 1.3;
    g.beginPath(); g.arc(28, 0, 7.8, 0, D.TAU); g.stroke();
    g.save();
    g.globalAlpha = 0.5 + 0.3 * Math.sin(t * 3.4);
    g.strokeStyle = pal.accent; g.lineWidth = 0.9;
    g.beginPath(); g.arc(28, 0, 10.6, -0.6, 1.8); g.stroke();
    g.restore();
    g.restore();

    // cast arc
    if (u > 0.2 && u < 0.7) {
      var k = (u - 0.2) / 0.5;
      g.save(); g.globalAlpha = (1 - k) * 0.7;
      g.strokeStyle = pal.glow; g.lineWidth = 2.4;
      g.beginPath(); g.arc(4, -31, 30 + k * 16, la - 0.6, la + 0.6); g.stroke();
      g.restore();
    }

    g.restore();
  };

  /* ---------------------------------------------------------------- slime */
  D.drawSlime = function (g, s, t) {
    var sc = (s.scale || 0.62);
    var wob = Math.sin(t * 3.2 + (s.phase || 0));
    var yellow = s.kind === 'slime2';
    var wind = s.atkT > 0 ? 1 - s.atkT / (s.atkDur || 0.6) : 0;
    var puff = wind > 0 ? Math.sin(D.clamp(wind, 0, 1) * Math.PI) : 0;
    g.save();
    g.translate(s.x, s.y);
    shadow(g, 24 * sc, 0.32);
    g.translate(0, -2);
    g.scale(sc, sc);
    g.scale(1 + wob * 0.05 + puff * 0.17, 1 - wob * 0.05 + puff * 0.09);

    var body = g.createRadialGradient(-7, -30, 4, 0, -18, 32);
    if (s.flash > 0) {
      body.addColorStop(0, '#ffffff'); body.addColorStop(1, '#d8ffe2');
    } else if (s.elite) {
      body.addColorStop(0, '#ffd08a'); body.addColorStop(0.55, '#c96a2a'); body.addColorStop(1, '#5e2a12');
    } else if (yellow) {
      body.addColorStop(0, '#fff3c2'); body.addColorStop(0.55, '#e2a92c'); body.addColorStop(1, '#7a5312');
    } else {
      body.addColorStop(0, '#86e394'); body.addColorStop(0.55, '#3f9a5c'); body.addColorStop(1, '#255c39');
    }
    g.fillStyle = body;
    g.beginPath(); g.ellipse(0, -18, 23, 20, 0, 0, D.TAU); g.fill();

    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath(); g.ellipse(-8, -27, 7, 5, -0.5, 0, D.TAU); g.fill();

    if (yellow) {
      var em = 0.6 + 0.4 * Math.sin(t * 9 + (s.phase || 0));
      g.save();
      g.shadowColor = 'rgba(255,150,40,0.9)';
      g.shadowBlur = 10 * em;
      g.fillStyle = 'rgba(255,170,60,' + (0.5 + 0.4 * em) + ')';
      g.beginPath(); g.arc(0, -45, 3.2 + em * 1.3, 0, D.TAU); g.fill();
      g.fillStyle = 'rgba(255,240,190,' + em + ')';
      g.beginPath(); g.arc(0, -45, 1.4, 0, D.TAU); g.fill();
      g.restore();
    }
    if (wind > 0.3) {
      g.save();
      g.strokeStyle = yellow ? 'rgba(255,214,120,' + (0.3 + 0.55 * wind) + ')'
        : 'rgba(190,255,205,' + (0.25 + 0.5 * wind) + ')';
      g.lineWidth = 3;
      g.shadowColor = yellow ? 'rgba(255,170,60,0.85)' : 'rgba(150,255,180,0.7)';
      g.shadowBlur = 10 * wind;
      g.beginPath(); g.ellipse(0, -18, 26, 23, 0, 0, D.TAU); g.stroke();
      g.restore();
    }
    g.fillStyle = yellow ? '#2a1c06' : '#0d1a12';
    g.beginPath();
    g.arc(-7.5, -22, 3.4, 0, D.TAU);
    g.arc(7.5, -22, 3.4, 0, D.TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.arc(-8.6, -23.2, 1.2, 0, D.TAU);
    g.arc(6.4, -23.2, 1.2, 0, D.TAU);
    g.fill();
    g.restore();
  };

  /* ------------------------------------------------------------- skeleton */
  D.drawSkeleton = function (g, s, t) {
    var sc = (s.scale || 0.8);
    var walkP = s.moving ? Math.sin(s.walkPhase || 0) : 0;
    var bob = Math.abs(walkP) * 1.6 + Math.sin(t * 2 + (s.phase || 0)) * 0.8;
    var bone = s.flash > 0 ? '#ffffff' : '#cfc8b6';
    var boneDark = s.flash > 0 ? '#ffffff' : '#8e8774';

    g.save();
    g.translate(s.x, s.y);
    shadow(g, 15 * sc, 0.32);
    g.scale(sc, sc);
    g.translate(0, -bob);
    if (s.faceLeft) g.scale(-1, 1);

    var aim = s.faceLeft ? Math.PI - (s.aim || 0) : (s.aim || 0);

    // tattered shroud behind
    g.beginPath();
    g.moveTo(-2, -34);
    g.quadraticCurveTo(-19, -18, -15, 0);
    g.lineTo(-6, -6);
    g.lineTo(2, -32);
    g.closePath();
    g.fillStyle = s.flash > 0 ? '#ffffff' : '#2b2f3a';
    g.fill();

    // legs
    g.strokeStyle = boneDark;
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(-3.5, -14); g.lineTo(-3.5 - walkP * 4, -1); g.stroke();
    g.beginPath(); g.moveTo(3.5, -14); g.lineTo(3.5 + walkP * 4, -1); g.stroke();

    // pelvis + ribcage
    g.fillStyle = bone;
    g.beginPath(); g.ellipse(0, -15, 5.5, 3.4, 0, 0, D.TAU); g.fill();
    g.beginPath();
    g.moveTo(-6.5, -17);
    g.quadraticCurveTo(-8.5, -30, -4.5, -35);
    g.quadraticCurveTo(0, -38, 4.5, -35);
    g.quadraticCurveTo(8.5, -30, 6.5, -17);
    g.quadraticCurveTo(0, -13.5, -6.5, -17);
    g.closePath();
    g.fillStyle = s.flash > 0 ? '#ffffff' : '#3a352c'; g.fill();
    g.strokeStyle = boneDark; g.lineWidth = 1.2; g.stroke();

    g.strokeStyle = bone; g.lineWidth = 1.5;
    for (var i = 0; i < 3; i++) {
      var ry = -30 + i * 4;
      g.beginPath();
      g.moveTo(-5.6 + i * 0.5, ry);
      g.quadraticCurveTo(0, ry + 2.2, 5.6 - i * 0.5, ry);
      g.stroke();
    }

    // shoulder + arm blade
    g.fillStyle = bone;
    g.beginPath(); g.arc(7, -33, 3.2, 0, D.TAU); g.fill();

    var swing = 0;
    if (s.atkT > 0) swing = -0.9 + 1.9 * D.easeOutCubic(1 - s.atkT / (s.atkDur || 0.4));
    var aa = aim + swing;
    g.save();
    g.translate(7, -33);
    g.strokeStyle = boneDark; g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(aa) * 13, Math.sin(aa) * 13);
    g.stroke();
    g.translate(Math.cos(aa) * 13, Math.sin(aa) * 13);
    g.rotate(aa);
    // rusty cleaver
    g.fillStyle = s.flash > 0 ? '#ffffff' : '#6d5a44';
    g.beginPath();
    g.moveTo(0, -2.4); g.lineTo(21, -3.6); g.lineTo(24, -1); g.lineTo(21, 2.2); g.lineTo(0, 2.4);
    g.closePath(); g.fill();
    g.strokeStyle = '#3c3126'; g.lineWidth = 1; g.stroke();
    g.restore();

    // skull
    g.save();
    g.translate(0, -42);
    g.fillStyle = bone;
    g.beginPath(); g.arc(0, 0, 6.4, 0, D.TAU); g.fill();
    g.strokeStyle = boneDark; g.lineWidth = 1; g.stroke();
    g.fillStyle = bone;
    g.fillRect(-3.4, 4.2, 6.8, 3.6);
    // eye sockets
    g.fillStyle = s.flash > 0 ? '#ffffff' : '#12100c';
    g.beginPath();
    g.arc(-2.7, -0.6, 2.1, 0, D.TAU);
    g.arc(2.7, -0.6, 2.1, 0, D.TAU);
    g.fill();
    if (s.flash <= 0) {
      g.fillStyle = '#ff5b3d';
      g.beginPath();
      g.arc(-2.7, -0.6, 1.05, 0, D.TAU);
      g.arc(2.7, -0.6, 1.05, 0, D.TAU);
      g.fill();
    }
    // teeth
    g.strokeStyle = boneDark; g.lineWidth = 0.8;
    for (var k = -2; k <= 2; k++) {
      g.beginPath(); g.moveTo(k * 1.3, 5.0); g.lineTo(k * 1.3, 7.4); g.stroke();
    }
    g.restore();

    g.restore();
  };

  /* ------------------------------------------------------------- enemies */
  D.drawEnemy = function (g, e, t) {
    if (e.atkT > 0 && e.kind !== 'boss') {
      var wk = 1 - e.atkT / (e.atkDur || 0.5);
      var wc = e.kind === 'slime2' ? '255,190,80' : e.kind === 'skeleton' ? '255,120,90' : '170,255,190';
      g.save();
      g.strokeStyle = 'rgba(' + wc + ',' + (0.3 + 0.55 * wk) + ')';
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(e.x, e.y + 6, 34 + 12 * wk, 13 + 4 * wk, 0, 0, D.TAU);
      g.stroke();
      g.restore();
    }
    if (e.kind === 'skeleton') D.drawSkeleton(g, e, t);
    else D.drawSlime(g, e, t);

    if (e.hp < e.max) {
      var bw = 44, bh = 5;
      var by = e.y - (e.kind === 'skeleton' ? 54 : 42);
      var pct = D.clamp(e.hp / e.max, 0, 1);
      g.fillStyle = 'rgba(0,0,0,0.62)';
      g.fillRect(e.x - bw / 2 - 1, by - 1, bw + 2, bh + 2);
      g.fillStyle = e.elite ? '#f0a43c' : (pct > 0.5 ? '#68d985' : pct > 0.25 ? '#e8c65a' : '#e2574c');
      g.fillRect(e.x - bw / 2, by, bw * pct, bh);
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.fillRect(e.x - bw / 2, by, bw * pct, 1.5);
    }
  };

  /* --------------------------------------------------------------- props */
  D.drawPortal = function (g, p, t) {
    var pulse = 0.5 + Math.sin(t * 3) * 0.5;
    g.save();
    g.translate(p.x, p.y);
    var grd = g.createRadialGradient(0, 0, 4, 0, 0, 54);
    grd.addColorStop(0, 'rgba(255,226,160,' + (0.5 + pulse * 0.3) + ')');
    grd.addColorStop(0.5, 'rgba(240,164,60,0.28)');
    grd.addColorStop(1, 'rgba(240,164,60,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(0, 0, 54, 0, D.TAU); g.fill();

    g.strokeStyle = 'rgba(255,214,140,' + (0.65 + pulse * 0.35) + ')';
    g.lineWidth = 3;
    g.beginPath(); g.ellipse(0, 0, 28, 12, 0, 0, D.TAU); g.stroke();
    g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(0, 0, 18, 7, 0, 0, D.TAU); g.stroke();

    for (var i = 0; i < 5; i++) {
      var a = t * 1.6 + i * 1.256;
      g.fillStyle = 'rgba(255,226,160,' + (0.35 + pulse * 0.4) + ')';
      g.beginPath();
      g.arc(Math.cos(a) * 22, Math.sin(a) * 8 - 8 - Math.sin(t * 2 + i) * 6, 2.2, 0, D.TAU);
      g.fill();
    }
    g.restore();
  };

})(DSC);
