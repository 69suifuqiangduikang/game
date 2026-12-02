const fs = require('fs'), vm = require('vm'), path = require('path');
const sandbox = { window: {}, console };
sandbox.window.DSC = {};
vm.createContext(sandbox);
for (const f of ['src/util.js', 'src/data.js', 'src/tree.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), sandbox, { filename: f });
const D = sandbox.window.DSC;

function total(s, lv) {
  const g = D.skillAt(s, lv), mult = D.skillMult(s, lv);
  const ticks = g.dur && g.tick ? Math.round(g.dur / g.tick) : 0;
  let base = 0;
  switch (g.type) {
    case 'nova': base = g.power * (g.field ? 1 + g.field * (g.fieldDur || 1) : 1); break;
    case 'arc': case 'meteor': case 'trap': case 'channel': base = g.power || 0; break;
    case 'dash': base = (g.power || 0) + (g.shot ? g.shot.power : 0); break;
    case 'shot': base = (g.power || 0) * (g.count || 1); break;
    case 'rain': case 'zone': base = g.power * (g.count || 1) * (ticks || 1); break;
    case 'beam': base = g.dps * (g.dur || 1); break;
    case 'chain': base = g.power * (g.count || 1); break;
    case 'icefall': base = g.power * (g.spikes || 1); break;
    case 'dot': base = g.power * (g.dur || 1); break;
    default: base = g.power || 0;
  }
  return +(base * mult).toFixed(1);
}

const COSTS = [0, 150, 300, 600, 1000];
const ids = ['w_bash', 'w_execute', 'r_pierce', 'r_triple', 'm_fireball', 'm_missiles', 'm_chain', 'm_meteor', 'r_rain', 'r_volley'];
console.log('id'.padEnd(11), 'type'.padEnd(8), ['Lv1', 'Lv2', 'Lv3', 'Lv4', 'Lv5'].map(s => s.padStart(6)).join(''), '  各级增量(金/倍率)');
for (const id of ids) {
  const s = D.SKILL_MAP[id];
  const v = [1, 2, 3, 4, 5].map(lv => total(s, lv));
  const inc = [];
  for (let i = 1; i < 5; i++) inc.push('+' + Math.round((v[i] / v[i - 1] - 1) * 100) + '%/' + COSTS[i]);
  console.log(id.padEnd(11), s.type.padEnd(8), v.map(x => String(x).padStart(6)).join(''), '  ', inc.join(' '));
}

console.log('\n== 成长倍率总览（Lv5/Lv1） ==');
const rows = Object.values(D.SKILL_MAP).map(s => {
  const a = total(s, 1), b = total(s, 5);
  return { id: s.id, type: s.type, g: s.grow == null ? 0.15 : s.grow, ratio: a ? b / a : 1 };
}).filter(r => r.ratio > 1.001).sort((x, y) => y.ratio - x.ratio);
rows.forEach(r => console.log(' ', r.id.padEnd(11), r.type.padEnd(8), 'grow', r.g, '→ ×' + r.ratio.toFixed(2)));
