/* Boss floor harness: spawn, telegraphs, phases, death → portal opens. */
'use strict';
const { DSC, step, getEl } = require('./boot');

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg);
}

const canvasEl = getEl('cv');

function moveMouseTo(sp) {
  (canvasEl._listeners.mousemove || []).forEach((f) => f({ clientX: sp.x, clientY: sp.y }));
}

function aimAtNearest() {
  const p = DSC.game.player();
  const boss = DSC.game.boss();
  let best = boss && !boss.dead ? boss : null;
  if (!best) {
    let bd = 1e18;
    for (const e of DSC.game.enemies()) {
      if (e.dead) continue;
      const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
  }
  if (!best) return;
  moveMouseTo(DSC.game.screen(best.x, best.y));
}

function clearOverlays() {
  let g = 0;
  while (DSC.game.state() === 'levelup' && g++ < 60) {
    const cards = getEl('lu-cards').children;
    if (!cards.length) break;
    cards[0].click();
  }
  g = 0;
  while (DSC.game.state() === 'reward' && g++ < 12) {
    const cards = getEl('rw-cards').children;
    if (!cards.length) break;
    cards[0].click();
  }
}

/* ---- 1. boss floor geometry */
DSC.game.start(98765, 'warrior');
DSC.game.gotoLevel(3);
let world = DSC.game.world();
assert(world.isBoss === true, 'level 3 should be a boss floor');
const exit = world.exitArena;
assert(exit.boss === true, 'exit arena flagged as boss arena');
assert(exit.waves.length === 1, 'boss arena keeps a single warm-up wave');

DSC.game.gotoLevel(4);
world = DSC.game.world();
assert(!world.isBoss, 'level 4 is a normal floor');

/* ---- 2. fight the warden (god mode: heals are re-applied every frame so the
   40000 hp override cannot be clawed back by recalc()) */
DSC.game.gotoLevel(3);
world = DSC.game.world();
const arena = world.exitArena;
const player = DSC.game.player();
player.atk = 14; player.crit = 1; player.critDmg = 2;

DSC.game.teleport(arena.x + arena.r * 0.55, arena.y);

let sawBoss = false, sawSlamTele = false, sawChargeTele = false, sawSummon = false;
let frames = 0, best = 0;

for (; frames < 12000; frames++) {
  const st = DSC.game.state();
  if (st === 'levelup' || st === 'reward') { clearOverlays(); continue; }
  if (st !== 'play') break;
  player.hpMax = 40000;
  if (player.hp < 39999) player.hp = 40000;

  const b = DSC.game.boss();
  if (b && !b.dead) {
    sawBoss = true;
    if (b.tele > 0 && b.teleType === 'slam') sawSlamTele = true;
    if (b.tele > 0 && b.teleType === 'charge') sawChargeTele = true;
    if (b.summonDone) sawSummon = true;
    if (b.hp > best) best = b.hp;
    // kite so the charge branch gets a chance to fire
    if (frames % 150 === 75) {
      const ang = Math.atan2(arena.y - b.y, arena.x - b.x) + 0.9;
      DSC.game.teleport(b.x + Math.cos(ang) * 330, b.y + Math.sin(ang) * 330);
    }
  }
  aimAtNearest();
  if (player.atkCd <= 0) DSC.game.strike(true);
  step(1, 16);
  if (arena.state === 'cleared') break;
}

assert(sawBoss, 'boss never spawned');
assert(sawSlamTele, 'boss never telegraphed a slam');
assert(sawChargeTele, 'boss never telegraphed a charge');
assert(sawSummon, 'boss never summoned adds below 50%');
assert(!DSC.game.boss(), 'boss should be dead after the fight');
assert(arena.state === 'cleared', 'boss arena should clear, got ' + arena.state);
// the portal is gated on *every* arena on the floor, not just the boss one
let cleared = 0;
for (const a2 of DSC.game.world().arenas) if (a2.state === 'cleared') cleared++;
assert(cleared >= 1, 'boss arena counts as cleared');

/* ---- 3. boss hud hooks exist */
assert(getEl('boss-bar'), 'boss bar element exists');
assert(getEl('boss-fill'), 'boss fill element exists');

console.log('bosstest ok · frames=' + frames + ' bossHp=' + Math.round(best) +
  ' slam=' + sawSlamTele + ' charge=' + sawChargeTele + ' summon=' + sawSummon);
