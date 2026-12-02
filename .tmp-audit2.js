const fs = require('fs');
const R = JSON.parse(fs.readFileSync(__dirname + '/.tmp-audit.json', 'utf8'));

function pct(x) { return x == null ? '-' : Math.round(x * 100) + '%'; }

console.log('== 1. 技能：类型未实现 ==');
R.skills.filter(s => !s.typeHandled).forEach(s => console.log(' ', s.id, s.type));

console.log('\n== 2. 技能成长（Lv5/Lv1）异常 ==');
const gs = R.skills.filter(s => s.growth != null).sort((a, b) => a.growth - b.growth);
for (const s of gs) {
  if (s.growth < 1.5 || s.growth > 2.0) console.log(' ', s.id.padEnd(12), s.type.padEnd(8), 'Lv1', s.lv1Total, '→ Lv5', s.lv5Total, '×' + s.growth, ' cd', s.cd);
}
console.log('  (共', gs.length, '个有伤害倍率的技能，成长区间', gs[0].growth, '~', gs[gs.length - 1].growth, ')');

console.log('\n== 3. 技能 DPS 指数（Lv1 总倍率 / CD）outliers ==');
const ds = R.skills.filter(s => s.dpsIndex).sort((a, b) => b.dpsIndex - a.dpsIndex);
for (const s of ds.slice(0, 6)) console.log('  高', s.id.padEnd(12), s.slot.padEnd(5), 'index', s.dpsIndex, 'total', s.lv1Total, 'cd', s.cd);
for (const s of ds.slice(-6)) console.log('  低', s.id.padEnd(12), s.slot.padEnd(5), 'index', s.dpsIndex, 'total', s.lv1Total, 'cd', s.cd);

console.log('\n== 4. 技能书：flag 无消费者 / 属性被丢弃 ==');
R.books.forEach(b => {
  if (b.flag && b.flagHits.length === 0) console.log('  FLAG空', b.cls, b.id, b.name, '→', b.flag);
  if (b.badStats.length) console.log('  STAT丢', b.cls, b.id, b.name, '→', b.badStats.join(','));
});

console.log('\n== 5. 天赋：flag 无消费者 / 属性被丢弃 ==');
R.tree.forEach(n => {
  if (n.flag && n.flagHits.length === 0) console.log('  FLAG空', n.cls, n.branch, n.id, n.name, '→', n.flag);
  if (n.badStats.length) console.log('  STAT丢', n.cls, n.branch, n.id, n.name, '→', n.badStats.join(','));
});

console.log('\n== 6. 装备：flag 无消费者 / 属性被丢弃 / 重复 id ==');
R.items.forEach(it => {
  if (it.flag && it.flagHits.length === 0) console.log('  FLAG空', it.cls, it.id, it.name, '→', it.flag);
  if (it.badStats.length) console.log('  STAT丢', it.cls, it.id, it.name, '→', it.badStats.join(','));
  if (it.dup) console.log('  重复ID', it.cls, it.id, it.name);
});

console.log('\n== 7. 无 stats 的装备 ==');
R.items.filter(i => !i.stats || !Object.keys(i.stats).length).forEach(i => console.log(' ', i.cls, i.id, i.name, 'flag=' + i.flag));

console.log('\n== 8. 各职业技能数量 ==');
const byCls = {};
R.skills.forEach(s => { byCls[s.cls] = byCls[s.cls] || { small: 0, ult: 0 }; byCls[s.cls][s.slot]++; });
console.log(byCls);
