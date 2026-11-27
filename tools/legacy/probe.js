const { DSC, step } = require('./boot');
step(2);
DSC.game.start(20261126);
const a = DSC.game.world().arenas[0];
DSC.game.teleport(a.x, a.y);
console.log('arena', a.id, 'r', a.r.toFixed(0), 'waves', a.waves.map(w => w.count + '/' + w.mix).join(' '));
for (let i = 0; i < 14; i++) {
  step(30);
  const en = DSC.game.enemies();
  console.log(i, a.state, a.phase, 'wave', a.waveIndex, 'left', a.spawnLeft, 'timer', a.spawnTimer.toFixed(2),
    'spawned', a.spawned, 'alive', en.length, en.slice(0, 2).map(e => e.kind + '@' + Math.round(e.x) + ',' + Math.round(e.y)).join(' '));
}
