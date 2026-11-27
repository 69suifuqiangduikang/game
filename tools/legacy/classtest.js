/* Class behaviour harness: every class, every talent, real update loop. */
'use strict';
const { DSC, step, getEl } = require('./boot');

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg);
}

const canvasEl = getEl('cv');

function aimAtNearest() {
  const p = DSC.game.player();
  let best = null, bd = 1e18;
  for (const e of DSC.game.enemies()) {
    if (e.dead) continue;
    const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d < bd) { bd = d; best = e; }
  }
  if (!best) return false;
  const sp = DSC.game.screen(best.x, best.y);
  (canvasEl._listeners.mousemove || []).forEach((f) => f({ clientX: sp.x, clientY: sp.y }));
  return true;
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

function volley(frames) {
  DSC.game.setMouse(true);
  step(frames || 5);
  DSC.game.setMouse(false);
  step(8);
}

const TALENTS = {
  warrior: ['w1', 'w2', 'w3', 's1', 's2', 's3', 'f1', 'f2', 'f3'],
  ranger: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9'],
  mage: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9']
};

for (const cls of ['warrior', 'ranger', 'mage']) {
  DSC.game.start(900100 + cls.length, cls);
  const p = DSC.game.player();
  const w = DSC.game.world();
  assert(p.cls === cls, cls + ': player class mismatch');
  p.hp = p.hpMax = 5000; // survive the whole test

  for (const id of TALENTS[cls]) DSC.game.giveTalent(id);
  assert(p.talents.length === 9, cls + ': talents not applied');

  const arena = w.arenas[0];
  DSC.game.teleport(arena.x, arena.y);
  step(30);
  assert(DSC.game.enemies().length > 0, cls + ': no enemies spawned');

  const shotsBefore = DSC.game.stats().shotsFired;
  let hits = 0;
  for (let i = 0; i < 90; i++) {
    clearOverlays();
    if (DSC.game.state() !== 'play') break;
    aimAtNearest();
    if (i % 4 === 0) p.hp = p.hpMax;
    volley(5);
    if (DSC.game.enemies().some((e) => e.dead || e.hp < e.max)) hits++;
  }
  assert(DSC.game.stats().shotsFired > shotsBefore || cls === 'warrior',
    cls + ': never fired a projectile');
  assert(hits > 0, cls + ': never damaged anything');

  if (cls === 'ranger' || cls === 'mage') {
    // idle: auto talents (arrow rain / meteor) must fire without input
    const autoBefore = DSC.game.stats().rains + DSC.game.stats().meteors;
    step(420); // ~7s
    clearOverlays();
    const autoAfter = DSC.game.stats().rains + DSC.game.stats().meteors;
    assert(autoAfter > autoBefore, cls + ': auto talent never fired (' + autoBefore + '→' + autoAfter + ')');
  }

  if (cls === 'mage') {
    assert(p.mod.burn === true, 'mage: burn talent flag missing');
    p.blockCd = 0;
    const hp0 = p.hp;
    DSC.game.hurt(40);
    assert(DSC.game.stats().blocks > 0, 'mage: block talent never triggered');
    assert(p.hp === hp0, 'mage: blocked hit still dealt damage');
    DSC.game.hurt(40);
    assert(p.hp < hp0, 'mage: unblocked hit should hurt');
  }

  if (cls === 'warrior') {
    assert(p.mod.autoWhirl === true && p.mod.killHeal > 0, 'warrior: talent mods missing');
  }

  const s = DSC.game.stats();
  console.log(cls + ' ok · lvl=' + p.level + ' · talents=' + p.talents.length +
    ' · shots=' + s.shotsFired + ' · rains=' + s.rains + ' · meteors=' + s.meteors +
    ' · blocks=' + s.blocks + ' · state=' + DSC.game.state());
}

console.log('classtest ok');
