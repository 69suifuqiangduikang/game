/* 下潜 / DESCENT — class key art.
   Ships three painted anime full-body portraits (alpha cutouts) as local image
   assets and composes them into the class-select canvases. The in-game puppets
   stay in art.js. */
var DSC = DSC || {};

(function (D) {
  'use strict';

  var SOURCES = {
    warrior: 'assets/portraits/warrior.webp',
    ranger: 'assets/portraits/ranger.webp',
    mage: 'assets/portraits/mage.webp'
  };

  /* top / bottom backdrop, aura colour, aura strength */
  var MOOD = {
    warrior: ['#241a10', '#07090e', '240,164,60', 0.20],
    ranger: ['#0e1a13', '#070a0f', '86,196,140', 0.17],
    mage: ['#171632', '#080a12', '126,150,255', 0.20]
  };

  var cache = {};

  /* static dust specks: [x, y, radius, alpha] in canvas fractions */
  var MOTES = {
    warrior: [[0.2, 0.34, 0.008, 0.5], [0.28, 0.2, 0.005, 0.34], [0.79, 0.3, 0.006, 0.38],
              [0.72, 0.55, 0.0045, 0.3], [0.15, 0.62, 0.005, 0.26], [0.86, 0.68, 0.007, 0.24]],
    ranger: [[0.24, 0.28, 0.007, 0.42], [0.16, 0.44, 0.005, 0.3], [0.8, 0.24, 0.006, 0.34],
             [0.86, 0.46, 0.005, 0.28], [0.7, 0.66, 0.0045, 0.24], [0.32, 0.7, 0.006, 0.2]],
    mage: [[0.22, 0.3, 0.006, 0.46], [0.31, 0.18, 0.0045, 0.32], [0.77, 0.26, 0.007, 0.44],
           [0.83, 0.5, 0.005, 0.3], [0.18, 0.58, 0.005, 0.28], [0.68, 0.72, 0.0045, 0.22]]
  };

  function moodOf(cls) { return MOOD[cls] || MOOD.warrior; }

  function paint(g, rec, W, H) {
    var img = rec.img;
    var m = moodOf(rec.cls);
    var cx = W * 0.5;
    var floorY = H * 0.985;

    /* backdrop */
    var base = g.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, m[0]);
    base.addColorStop(0.62, m[1]);
    base.addColorStop(1, '#05070b');
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);

    /* halo behind the figure */
    var halo = g.createRadialGradient(cx, H * 0.44, 0, cx, H * 0.5, H * 0.58);
    halo.addColorStop(0, 'rgba(' + m[2] + ',' + (m[3] * 1.5) + ')');
    halo.addColorStop(0.5, 'rgba(' + m[2] + ',' + (m[3] * 0.35) + ')');
    halo.addColorStop(1, 'rgba(' + m[2] + ',0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, W, H);

    /* figure, feet planted just above the bottom edge */
    var k = Math.min((W * 0.98) / img.naturalWidth, (H * 0.93) / img.naturalHeight);
    var dw = img.naturalWidth * k;
    var dh = img.naturalHeight * k;
    var dx = cx - dw * 0.5;
    var dy = floorY - dh;

    /* floor pad + contact shadow */
    var pad = g.createRadialGradient(cx, floorY, 0, cx, floorY, dw * 0.62);
    pad.addColorStop(0, 'rgba(' + m[2] + ',0.22)');
    pad.addColorStop(1, 'rgba(' + m[2] + ',0)');
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = pad;
    g.beginPath();
    g.ellipse(cx, floorY - H * 0.01, dw * 0.62, H * 0.09, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();

    g.save();
    g.beginPath();
    g.ellipse(cx, floorY - H * 0.005, dw * 0.26, H * 0.022, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(4,6,10,0.55)';
    g.filter = 'blur(2px)';
    g.fill();
    g.restore();

    g.save();
    g.imageSmoothingEnabled = true;
    g.drawImage(img, dx, dy, dw, dh);
    g.restore();

    /* unite the three moods */
    var vig = g.createRadialGradient(cx, H * 0.5, H * 0.26, cx, H * 0.5, H * 0.82);
    vig.addColorStop(0, 'rgba(6,8,13,0)');
    vig.addColorStop(1, 'rgba(6,8,13,0.72)');
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);

    var bottom = g.createLinearGradient(0, H * 0.86, 0, H);
    bottom.addColorStop(0, 'rgba(7,9,14,0)');
    bottom.addColorStop(1, 'rgba(7,9,14,0.5)');
    g.fillStyle = bottom;
    g.fillRect(0, H * 0.86, W, H * 0.14);

    var top = g.createLinearGradient(0, 0, 0, H * 0.12);
    top.addColorStop(0, 'rgba(6,8,13,0.4)');
    top.addColorStop(1, 'rgba(6,8,13,0)');
    g.fillStyle = top;
    g.fillRect(0, 0, W, H * 0.12);

    /* a little dust in the light so the plate does not look pasted */
    var motes = MOTES[rec.cls] || MOTES.warrior;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (var i = 0; i < motes.length; i++) {
      var q = motes[i];
      var r = Math.max(0.9, W * q[2]);
      g.beginPath();
      g.arc(W * q[0], H * q[1], r, 0, Math.PI * 2);
      g.fillStyle = 'rgba(' + m[2] + ',' + q[3] + ')';
      g.fill();
    }
    g.restore();
  }

  function repaintPending(rec) {
    var p = rec.pending;
    rec.pending = null;
    if (!p || !p.g) return;
    p.g.save();
    p.g.clearRect(0, 0, p.W, p.H);
    paint(p.g, rec, p.W, p.H);
    p.g.restore();
  }

  D.drawClassPortrait = function (g, cls, W, H, t) {
    if (!SOURCES[cls] || typeof Image === 'undefined') return false;
    var rec = cache[cls];
    if (!rec) {
      var img = new Image();
      rec = cache[cls] = { cls: cls, img: img, ready: false, failed: false, pending: null };
      img.onload = function () { rec.ready = true; repaintPending(rec); };
      img.onerror = function () { rec.failed = true; };
      img.src = SOURCES[cls];
    }
    if (rec.failed) { delete cache[cls]; return false; }
    if (rec.ready && rec.img.naturalWidth) {
      paint(g, rec, W, H);
    } else {
      rec.pending = { g: g, W: W, H: H };
      var m = moodOf(cls);
      var base = g.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, m[0]);
      base.addColorStop(1, m[1]);
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);
    }
    return true;
  };
})(DSC);
