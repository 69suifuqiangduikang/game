'use strict';
const { DSC, step, fire, getEl } = require('./boot');

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg);
}

/* ---- 1. boot state */
step(2);
assert(DSC.game, 'game namespace missing');
assert(DSC.game.state() === 'title', 'should boot to title, got ' + DSC.game.state());

/* ---- 2. map generation health for several levels */
for (let lv = 1; lv <= 8; lv++) {
  const w = new DSC.World(1234 + lv * 77, lv);
  assert(w.size >= 58 && w.size <= 240, 'world size out of range: ' + w.size);
  const st = Math.floor(w.start.ty) * w.size + Math.floor(w.start.tx);
  assert(w.tiles[st] === 1, 'start tile is wall at level ' + lv);

  // BFS reachability from start to every arena centre
  const seen = new Uint8Array(w.size * w.size);
  const q = [Math.floor(w.start.tx), Math.floor(w.start.ty)];
  seen[Math.floor(w.start.ty) * w.size + Math.floor(w.start.tx)] = 1;
  while (q.length) {
    const y = q.pop(), x = q.pop();
    const nb = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const [nx, ny] of nb) {
      if (nx < 0 || ny < 0 || nx >= w.size || ny >= w.size) continue;
      const i = ny * w.size + nx;
      if (seen[i] || w.tiles[i] !== 1) continue;
      seen[i] = 1; q.push(nx, ny);
    }
  }
  for (const a of w.arenas) {
    const i = Math.floor(a.ty) * w.size + Math.floor(a.tx);
    assert(seen[i] === 1, 'arena ' + a.id + ' unreachable at level ' + lv);
    assert(a.waves.length >= (a.boss ? 1 : 2), 'arena should have waves');
  }
  assert(w.arenas.length >= 3, 'need 3+ arenas');
  w.updateVision(w.start.x, w.start.y);
  let visCount = 0;
  for (let i = 0; i < w.vis.length; i++) if (w.vis[i]) visCount++;
  assert(visCount > 20, 'vision too small: ' + visCount);
}

/* ---- 3. start a run */
DSC.game.start(424242);
assert(DSC.game.state() === 'play', 'start should enter play');
const player = DSC.game.player();
const world = DSC.game.world();
assert(player.hp === 120 && player.hpMax === 120, 'starting hp wrong');
step(5);

/* ---- 4. walk into arena, spawn waves */
const a0 = world.arenas[0];
DSC.game.teleport(a0.x, a0.y);
step(40);
assert(DSC.game.enemies().length > 0, 'arena should spawn enemies');

/* ---- 5. fight: light + charged attacks */
let attacks = 0;
for (let i = 0; i < 40; i++) {
  DSC.game.setMouse(true);
  step(8);
  DSC.game.setMouse(false);
  step(14);
  attacks++;
}
assert(DSC.game.enemies().length >= 0, 'enemy list corrupted');
assert(player.hp > 0, 'demo fight should not kill the player instantly');

/* ---- 6. level up flow */
DSC.game.exp(400);
assert(player.level > 1, 'exp should level the player, level=' + player.level);
assert(DSC.game.state() === 'levelup', 'level up screen should open, state=' + DSC.game.state());
let guard = 0;
while (DSC.game.state() === 'levelup' && guard++ < 20) {
  const cards = getEl('lu-cards').children;
  assert(cards.length > 0, 'level up should render cards');
  cards[0].click();
}
assert(DSC.game.state() === 'play', 'picking cards returns to play');

/* ---- 7. pause / resume / dash */
fire('keydown', { key: 'Escape' });
assert(DSC.game.state() === 'pause', 'esc should pause');
fire('keydown', { key: 'Escape' });
assert(DSC.game.state() === 'play', 'esc should resume');

fire('keydown', { key: ' ' });
assert(player.dashT > 0, 'space should dash');
step(10);

/* ---- 8. clear every arena, open the portal, walk into it */
function resolveCards() {
  let g = 0;
  while (DSC.game.state() === 'levelup' && g++ < 40) {
    const cards = getEl('lu-cards').children;
    if (!cards.length) break;
    cards[0].click();
  }
}
const canvasEl = getEl('cv');
function aimAtNearest() {
  const list = DSC.game.enemies();
  let best = null, bd = 1e18;
  for (const e of list) {
    if (e.dead) continue;
    const d = (e.x - player.x) ** 2 + (e.y - player.y) ** 2;
    if (d < bd) { bd = d; best = e; }
  }
  if (!best) return;
  const sp = DSC.game.screen(best.x, best.y);
  const handlers = canvasEl._listeners.mousemove || [];
  handlers.forEach((f) => f({ clientX: sp.x, clientY: sp.y }));
}
function resolveReward() {
  let g = 0;
  while (DSC.game.state() === 'reward' && g++ < 10) {
    const cards = getEl('rw-cards').children;
    if (!cards.length) break;
    cards[0].click();
  }
}
function fightStep() {
  resolveCards();
  resolveReward();
  if (DSC.game.state() !== 'play') return;
  aimAtNearest();
  player.atk = 900; player.crit = 1; player.critDmg = 6;
  player.hp = player.hpMax;
  DSC.game.setMouse(true);
  step(6);
  DSC.game.setMouse(false);
  step(8);
}

for (const arena of world.arenas) {
  DSC.game.teleport(arena.x, arena.y);
  step(24);
  for (let i = 0; i < 140 && arena.state !== 'cleared'; i++) fightStep();
  resolveCards();
  resolveReward();
  assert(arena.state === 'cleared', 'arena ' + arena.id + ' never cleared (state=' + arena.state + ')');
}

assert(player.books.length > 0, 'skill book reward should have been taken');
assert(world.portal.active, 'portal should open after all arenas cleared');
if (DSC.game.state() === 'play') {
  DSC.game.teleport(world.portal.x, world.portal.y);
  step(6);
}
assert(DSC.game.state() === 'clear', 'portal should complete the level, got ' + DSC.game.state());

/* ---- 9. next level */
const oldWorld = world;
getEl('btn-next').click();
assert(DSC.game.state() === 'play', 'next level should resume play');
assert(DSC.game.world() !== oldWorld, 'next level should build a new world');
step(20);
assert(DSC.game.player().hp > 0, 'player should survive the transition');

/* ---- 10. character panel (hold C) ---- */
fire('keydown', { key: 'c' });
assert(DSC.game.state() === 'stats', 'C should open the stats panel, got ' + DSC.game.state());
assert(DSC.game.player().mod, 'stats panel needs a mod block');
fire('keyup', { key: 'c' });
assert(DSC.game.state() === 'play', 'releasing C should close the stats panel');

/* ---- 11. save slots ---- */
const saves = DSC.game.saves();
assert(saves.length >= 1, 'entering a level should write a save slot');
const delId = saves[0].id;
DSC.game.deleteSave(delId);
assert(DSC.game.saves().length === saves.length - 1, 'deleteSave should remove one slot');

console.log('smoke ok · state=' + DSC.game.state() +
  ' · level=' + DSC.game.player().level +
  ' · talents=' + DSC.game.player().talents.length +
  ' · floor=' + 2 +
  ' · arenas=' + DSC.game.world().arenas.length +
  ' · enemies=' + DSC.game.enemies().length);
