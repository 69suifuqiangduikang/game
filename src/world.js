/* 下潜 / DESCENT — world generation, collision, fog of war. */
var DSC = DSC || {};

(function (D) {
  'use strict';

  D.TILE = 48;

  function World(seed, levelIndex) {
    this.seed = seed;
    this.level = levelIndex;
    var rng = D.mulberry32(seed);
    var T = D.TILE;

    this.size = Math.min(240, 58 + (levelIndex - 1) * 10);
    this.tiles = new Uint8Array(this.size * this.size); // 0 wall, 1 floor
    this.explored = new Uint8Array(this.size * this.size);
    this.vis = new Uint8Array(this.size * this.size);

    var size = this.size;

    // ---- start chamber
    var sm = 9;
    var sx = Math.floor(D.rand(rng, sm, size * 0.45));
    var sy = Math.floor(D.rand(rng, sm, size * 0.45));
    this.start = { tx: sx, ty: sy, x: (sx + 0.5) * T, y: (sy + 0.5) * T };
    this.carveDisc(sx, sy, 2.6);

    // ---- arenas
    var count = Math.min(5, 3 + (levelIndex >= 2 ? 1 : 0) + (rng() < 0.55 ? 1 : 0));
    var arenas = [];
    for (var i = 0; i < count; i++) {
      var rt = 5.2 + rng() * 1.5;
      var placed = null;
      for (var tries = 0; tries < 400 && !placed; tries++) {
        var ax = D.rand(rng, 10, size - 10);
        var ay = D.rand(rng, 10, size - 10);
        if (D.dist(ax, ay, sx, sy) < 15) continue;
        var ok = true;
        for (var j = 0; j < arenas.length; j++) {
          var o = arenas[j];
          if (D.dist(ax, ay, o.tx, o.ty) < rt + o.rt + 6) { ok = false; break; }
        }
        if (ok) placed = { tx: ax, ty: ay };
      }
      if (!placed) placed = { tx: D.rand(rng, 12, size - 12), ty: D.rand(rng, 12, size - 12) };
      arenas.push({
        id: i,
        tx: placed.tx,
        ty: placed.ty,
        rt: rt,
        x: (placed.tx + 0.5) * T,
        y: (placed.ty + 0.5) * T,
        r: rt * T,
        state: 'idle',
        waves: [],
        waveIndex: 0,
        spawnLeft: 0,
        spawnTimer: 0,
        waveDelay: 0,
        clearT: 0,
        boss: false,
        bossSpawned: false,
        bossRef: null,
        bossDead: false
      });
    }

    // ---- chain: nearest-neighbour walk from start
    var order = [];
    var cur = { tx: sx, ty: sy };
    var left = arenas.slice();
    var prev = cur;
    while (left.length) {
      var best = 0, bd = 1e9;
      for (var q = 0; q < left.length; q++) {
        var dd = D.dist2(prev.tx, prev.ty, left[q].tx, left[q].ty);
        if (dd < bd) { bd = dd; best = q; }
      }
      var nx = left.splice(best, 1)[0];
      order.push(nx);
      prev = nx;
    }
    this.arenas = order;
    this.exitArena = order[order.length - 1];

    // ---- boss floor: every third floor the chain ends in a warden arena
    this.isBoss = (levelIndex % 3 === 0);
    if (this.isBoss) {
      this.exitArena.boss = true;
      this.exitArena.bossSpawned = false;
      this.exitArena.bossRef = null;
      this.exitArena.bossDead = false;
    }

    // ---- carve corridors + arenas
    var from = { tx: sx, ty: sy };
    for (var c = 0; c < order.length; c++) {
      var a = order[c];
      this.carveCorridor(from.tx, from.ty, a.tx, a.ty, rng);
      this.carveDisc(a.tx, a.ty, a.rt);
      from = a;
    }

    // ---- waves recipe
    for (var w = 0; w < order.length; w++) {
      var ar = order[w];
      var waveN = 2 + (rng() < 0.6 ? 1 : 0) + (levelIndex >= 3 && rng() < 0.4 ? 1 : 0);
      for (var v = 0; v < waveN; v++) {
        ar.waves.push({
          count: D.randInt(rng, 7, 10) + Math.min(5, levelIndex - 1) + (v === waveN - 1 ? 1 : 0),
          interval: 0.72,
          elite: (levelIndex >= 2 && v === waveN - 1) || (v > 0 && rng() < 0.25),
          mix: Math.min(0.55, 0.15 + levelIndex * 0.08)
        });
      }
      if (ar.boss) {
        ar.waves.length = 1;
        ar.waves[0].count = 5 + Math.min(4, levelIndex);
        ar.waves[0].elite = false;
      }
    }

    this.portal = { x: this.exitArena.x, y: this.exitArena.y, active: false, t: 0 };
    this.visionTiles = 7.4;
  }

  World.prototype.idx = function (tx, ty) { return ty * this.size + tx; };

  World.prototype.solidTile = function (tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.size || ty >= this.size) return true;
    return this.tiles[ty * this.size + tx] === 0;
  };

  World.prototype.solidAt = function (x, y) {
    return this.solidTile(Math.floor(x / D.TILE), Math.floor(y / D.TILE));
  };

  World.prototype.carveDisc = function (cx, cy, r) {
    var x0 = Math.floor(cx - r), x1 = Math.ceil(cx + r);
    var y0 = Math.floor(cy - r), y1 = Math.ceil(cy + r);
    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        if (x < 1 || y < 1 || x >= this.size - 1 || y >= this.size - 1) continue;
        var dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) this.tiles[y * this.size + x] = 1;
      }
    }
  };

  World.prototype.carveCorridor = function (x0, y0, x1, y1, rng) {
    var horizFirst = rng() < 0.5;
    if (horizFirst) {
      this.stampLine(x0, y0, x1, y0);
      this.stampLine(x1, y0, x1, y1);
    } else {
      this.stampLine(x0, y0, x0, y1);
      this.stampLine(x0, y1, x1, y1);
    }
  };

  World.prototype.stampLine = function (x0, y0, x1, y1) {
    var dist = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    var steps = Math.max(1, Math.ceil(dist * 2));
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      this.carveDisc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 1.25);
    }
  };

  /* circle vs tile-grid collision */
  World.prototype.blocks = function (x, y, r) {
    var T = D.TILE;
    var x0 = Math.floor((x - r) / T), x1 = Math.floor((x + r) / T);
    var y0 = Math.floor((y - r) / T), y1 = Math.floor((y + r) / T);
    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) {
        if (!this.solidTile(tx, ty)) continue;
        var rx = tx * T, ry = ty * T;
        var cx = D.clamp(x, rx, rx + T);
        var cy = D.clamp(y, ry, ry + T);
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) < r * r) return true;
      }
    }
    return false;
  };

  /* move with per-axis resolution, returns {x,y} */
  World.prototype.moveCircle = function (x, y, r, dx, dy) {
    var nx = x + dx;
    if (!this.blocks(nx, y, r)) x = nx;
    var ny = y + dy;
    if (!this.blocks(x, ny, r)) y = ny;
    return { x: x, y: y };
  };

  World.prototype.updateVision = function (px, py) {
    var size = this.size;
    var R = this.visionTiles;
    var ptx = Math.floor(px / D.TILE), pty = Math.floor(py / D.TILE);
    var x0 = Math.max(0, Math.floor(ptx - R - 1)), x1 = Math.min(size - 1, Math.ceil(ptx + R + 1));
    var y0 = Math.max(0, Math.floor(pty - R - 1)), y1 = Math.min(size - 1, Math.ceil(pty + R + 1));

    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) this.vis[ty * size + tx] = 0;
    }

    for (var ty2 = y0; ty2 <= y1; ty2++) {
      for (var tx2 = x0; tx2 <= x1; tx2++) {
        var ddx = tx2 + 0.5 - ptx - 0.5, ddy = ty2 + 0.5 - pty - 0.5;
        if (ddx * ddx + ddy * ddy > R * R) continue;
        if (this.lineClear(px, py, (tx2 + 0.5) * D.TILE, (ty2 + 0.5) * D.TILE, tx2, ty2)) {
          this.vis[ty2 * size + tx2] = 1;
          this.explored[ty2 * size + tx2] = 1;
        }
      }
    }
  };

  World.prototype.lineClear = function (x0, y0, x1, y1, ttx, tty) {
    var T = D.TILE;
    var d = Math.hypot(x1 - x0, y1 - y0);
    var steps = Math.max(1, Math.ceil(d / (T * 0.34)));
    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      var sx = Math.floor((x0 + (x1 - x0) * t) / T);
      var sy = Math.floor((y0 + (y1 - y0) * t) / T);
      if (sx === ttx && sy === tty) break;
      if (this.solidTile(sx, sy)) return false;
    }
    return true;
  };

  /* random point inside an arena that is not solid */
  World.prototype.arenaPoint = function (arena, rng, inset) {
    inset = inset == null ? 1.4 : inset;
    for (var i = 0; i < 24; i++) {
      var a = rng() * D.TAU;
      var rr = (arena.rt - inset) * Math.sqrt(rng());
      var x = arena.x + Math.cos(a) * rr * D.TILE;
      var y = arena.y + Math.sin(a) * rr * D.TILE;
      if (!this.solidAt(x, y)) return { x: x, y: y };
    }
    return { x: arena.x, y: arena.y };
  };

  D.World = World;

})(DSC);
