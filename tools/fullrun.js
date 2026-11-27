/* Full 7-layer / 50-stage attempt in a real browser (god mode).
   usage: node tools/fullrun.js */
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const url = require('url').pathToFileURL(path.join(ROOT, 'index.html')).href;
const exprPath = path.join(os.tmpdir(), 'dsc-fullrun-' + Date.now() + '.js');

const scenario = String.raw`
(async () => {
  const D = DSC, G = DSC.game, d = G.debug, out = { layers: [], errors: [] };
  const click = (sel) => { const el = document.querySelector(sel); if (el) { el.click(); return true; } return false; };
  const handle = () => {
    for (let n = 0; n < 60; n++) {
      if (G.state === 'levelup') { d.tick(46); if (!click('#lu-cards .talent-card')) break; d.tick(3); continue; }
      if (G.state === 'loot') { if (!click('#loot-cards > *')) break; d.tick(3); continue; }
      break;
    }
  };
  try { localStorage.clear(); } catch (e) {}
  d.start('warrior', 7); d.tick(30); handle();
  G.damagePlayer = function () {};          // god mode: this run only tests routing
  for (let layer = 1; layer <= 7; layer++) {
    const total = D.stagesInLayer(layer), rec = { layer, total, cleared: 0 };
    for (let st = 0; st < total; st++) {
      d.jump(layer, st); d.tick(30);
      for (let k = 0; k < 8 && G.state === 'play'; k++) { d.killAll(); d.tick(200); handle(); }
      for (let n = 0; n < 40 && (G.state === 'levelup' || G.state === 'loot'); n++) { handle(); d.tick(3); }
      rec.cleared++;
      if (G.state === 'dead') { rec.deadAt = st; break; }
      if (G.state === 'clear') break;
    }
    rec.after = G.state;
    out.layers.push(rec);
    if (G.state === 'clear' || G.state === 'dead') break;
  }
  for (let n = 0; n < 400 && G.state !== 'clear' && G.state !== 'dead'; n++) {
    if (G.state === 'levelup' || G.state === 'loot') { handle(); d.tick(5); }
    else d.tick(20);
  }
  out.final = { state: G.state, lv: G.run.level, gold: G.run.gold, stage: G.run.stage };
  out.meta = D.loadMeta();
  return out;
})()
`;

fs.writeFileSync(exprPath, scenario);
const r = spawnSync(process.execPath, [path.join(__dirname, 'cdp.js'), url, '1500', '', exprPath], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
fs.unlinkSync(exprPath);
let rep;
try { rep = JSON.parse(r.stdout); } catch (e) { console.error('bad cdp output:', r.stdout.slice(0, 400), r.stderr.slice(0, 400)); process.exit(1); }
if (rep.result && rep.result.error) { console.error('page error:', rep.result.error); process.exit(1); }
const R = rep.result || {};
const fails = [];
out: {
  if (rep.errors && rep.errors.length) { fails.push('console errors: ' + rep.errors.length); break out; }
  const L = R.layers || [];
  if (L.length !== 7) { fails.push('layers ' + L.length + '/7'); break out; }
  L.forEach(x => { if (x.cleared !== x.total) fails.push('layer ' + x.layer + ' ' + x.cleared + '/' + x.total); });
  if (!R.final || R.final.state !== 'clear') fails.push('final state ' + (R.final && R.final.state));
  if (!R.meta || !(R.meta.clears >= 1)) fails.push('meta.clears ' + (R.meta && R.meta.clears));
}
if (fails.length) { console.error('FULLRUN FAILED:', fails.join(' · ')); process.exit(1); }
console.log('fullrun ok · 7 layers / 50 stages · clear · lv ' + R.final.lv + ' · gold ' + R.final.gold + ' · meta.clears ' + R.meta.clears);
