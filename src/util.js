/* 下潜 / DESCENT — shared helpers. Classic script, no modules. */
var DSC = DSC || {};

(function (D) {
  'use strict';

  D.TAU = Math.PI * 2;
  D.TILE = 48;

  D.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  D.lerp = function (a, b, t) { return a + (b - a) * t; };
  D.easeOutCubic = function (x) { return 1 - Math.pow(1 - x, 3); };
  D.easeOutQuad = function (x) { return 1 - (1 - x) * (1 - x); };

  D.dist = function (ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    return Math.sqrt(dx * dx + dy * dy);
  };
  D.dist2 = function (ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    return dx * dx + dy * dy;
  };

  /* smallest signed difference a-b, in (-PI, PI] */
  D.angDiff = function (a, b) {
    var d = (a - b + Math.PI) % (Math.PI * 2);
    if (d < 0) d += Math.PI * 2;
    return d - Math.PI;
  };

  D.mulberry32 = function (seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  D.rand = function (rng, a, b) { return a + rng() * (b - a); };
  D.randInt = function (rng, a, b) { return Math.floor(a + rng() * (b - a + 1)); };
  D.pick = function (rng, arr) { return arr[Math.floor(rng() * arr.length)]; };

  D.hash2 = function (x, y) {
    var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return h - Math.floor(h);
  };

  D.fmt = function (n) { return Math.round(n).toString(); };

  D.expNeed = function (level) {
    return Math.floor(20 + 12 * Math.pow(level, 1.35));
  };

})(DSC);
