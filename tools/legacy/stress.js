/* Stress the arena loop across seeds: any soft-lock, walls, unreachable enemies. */
'use strict';
const { DSC, step, getEl } = require('./boot');

const canvasEl = getEl('cv');
function aimAtNearest() {
  const p = DSC.game.player();
  let best = null, bd = 1e18;
  for (const e of DSC.game.enemies()) {
    if (e.dead) continue;
    const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d < bd) { bd = d; best = e; }
  }
  if (!best) return;
  const sp = DSC.game.screen(best.x, best.y);
  (canvasEl._listeners.mousemove || []).forEach((f) => f({ clientX: sp.x, clientY: sp.y }));
}
function resolveCards() {
  let g = 0;
  while (g++ < 80) {
    const st = DSC.game.state();
    const box = st === 'levelup' ? getEl('lu-cards') : st === 'reward' ? getEl('rw-cards') : null;
    if (!box) break;
    const cards = box.children;
    if (!cards.length) break;
    cards[0].click();
  }
}

const report = [];
const from = Number(process.argv[2] || 101);
const to = Number(process.argv[3] || 118);
for (let seed = from; seed <= to; seed++) {
  DSC.game.start(seed);
  const world = DSC.game.world();
  const player = DSC.game.player();
  player.hpMax = 4000; player.hp = 4000;
  let fail = null;

  for (const arena of world.arenas) {
    DSC.game.teleport(arena.x, arena.y);
    for (let i = 0; i < 900; i++) {
      resolveCards();
      if (DSC.game.state() !== 'play') break;
      player.atk = 900; player.crit = 1; player.critDmg = 6;
      player.hp = player.hpMax;
      aimAtNearest();
      DSC.game.setMouse(true);
      for (let k = 0; k < 4; k++) DSC.game.update(1 / 60);
      DSC.game.setMouse(false);
      for (let k = 0; k < 4; k++) DSC.game.update(1 / 60);
      if (arena.state === 'cleared') break;
    }
    if (arena.state !== 'cleared') {
      const alive = DSC.game.enemies().filter((e) => !e.dead && e.arenaId === arena.id);
      fail = {
        arena: arena.id, phase: arena.phase, wave: arena.waveIndex,
        spawnLeft: arena.spawnLeft, alive: alive.length,
        enemies: alive.slice(0, 4).map((e) => ({
          kind: e.kind, d: Math.round(Math.hypot(e.x - player.x, e.y - player.y)),
          hp: Math.round(e.hp), inWall: world.tiles[Math.floor(e.y / DSC.TILE) * world.size + Math.floor(e.x / DSC.TILE)] !== 1
        }))
      };
      break;
    }
  }
  report.push({ seed, ok: !fail, fail, level: player.level });
  console.log(seed, fail ? 'FAIL ' + JSON.stringify(fail) : 'ok');
}
console.log('passed', report.filter((r) => r.ok).length, '/', report.length);
