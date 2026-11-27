/* Slime behaviour: green windup attack, yellow death explosion, scaling sanity. */
'use strict';
const { DSC } = require('./boot');

function assert(c, m) { if (!c) { console.error('FAIL: ' + m); process.exit(1); } }

DSC.game.start(4242, 'warrior');
const p = DSC.game.player();
const w = DSC.game.world();
DSC.game.teleport(w.start.x, w.start.y);

// green slime: 0.6s windup, no instant damage
const green = DSC.game.spawn('slime', p.x + 40, p.y);
green.hp = green.max = 500;
p.invuln = 0;
const hp0 = p.hp;
DSC.game.tick(6);
const hp1 = p.hp;
DSC.game.tick(90);
const hp2 = p.hp;
assert(hp1 === hp0, 'green slime hit before windup (' + hp0 + ' -> ' + hp1 + ')');
assert(hp2 < hp0, 'green slime never hit after 1.6s');
console.log('green ok · hp ' + hp0 + ' -> ' + hp1 + ' -> ' + Math.round(hp2));

// yellow slime: explodes on death, hurting the player even if not in melee
p.hp = p.hpMax; p.invuln = 0;
const y = DSC.game.spawn('slime2', p.x + 34, p.y);
y.hp = y.max = 1;
const before = p.hp;
DSC.game.setAimAt(y.x, y.y);
DSC.game.strike(true);
DSC.game.tick(40);
assert(y.dead, 'yellow slime should be dead');
assert(p.hp < before, 'explosion did not hurt player (' + before + ' -> ' + p.hp + ')');
console.log('yellow ok · explosion ' + Math.round(before - p.hp) + ' dmg');

// scaling: deeper floors spawn tougher slimes
function firstSlimeHp(level) {
  DSC.game.gotoLevel(level);
  const w2 = DSC.game.world(), a2 = w2.arenas[0];
  DSC.game.teleport(a2.x, a2.y);
  DSC.game.enemies().forEach((e) => { e.dead = true; });
  DSC.game.tick(200);
  const live = DSC.game.enemies().filter((e) => !e.dead);
  const sl = live.filter((e) => e.kind === 'slime' || e.kind === 'slime2');
  return (sl[0] || live[0] || { max: 0 }).max;
}
DSC.game.start(99, 'warrior');
const lowFloorHp = firstSlimeHp(1);
const deepFloorHp = firstSlimeHp(12);
assert(deepFloorHp > lowFloorHp, 'enemy hp does not scale with depth (' + lowFloorHp + ' vs ' + deepFloorHp + ')');
console.log('scale ok · enemy hp floor1=' + lowFloorHp.toFixed(1) + ' floor12=' + deepFloorHp.toFixed(1));
console.log('slimetest ok');
