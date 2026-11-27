/* audit-books.js — 静态接线审计：每本技能书的每个属性键 / flag 都必须在玩法代码里有消费点。
   纯 Node，不依赖浏览器；被 tools/verify.js 调用，也可单独运行：node tools/audit-books.js */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

function loadData() {
  const ctx = { window: {}, console, Math, Date, JSON, Object, Array, String, Number, isFinite, parseInt, parseFloat, RegExp };
  vm.createContext(ctx);
  ctx.DSC = ctx.window.DSC = {};
  ['util.js', 'data.js', 'run.js'].forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'), ctx, { filename: f });
  });
  return ctx.window.DSC;
}

/* 少数 flag 由专门逻辑消费，不走 flags.<name> 命名；在此登记并校验其锚点仍然存在 */
const SPECIAL_FLAGS = {
  fury: { anchor: "b_fury", note: 'run.js 里按书 id 折算 dmgTakenPct' }
};

function audit() {
  const D = loadData();
  const gameplay = ['game.js', 'skills.js', 'ui.js']
    .map((f) => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'))
    .join('\n')
    // hitEnemy 里用 var fl0 = G.run.flags 做别名，统一还原，避免漏判
    .replace(/\bfl0\./g, 'flags.')
    .replace(/\bfl\./g, 'flags.');
  const runSrc = fs.readFileSync(path.join(ROOT, 'src', 'run.js'), 'utf8');

  const issues = [];
  const seen = new Set();

  D.BOOKS.forEach((b) => {
    seen.add(b.id);
    const base = D.newRun(b.cls, 12345);
    const before = JSON.stringify(base.stats);
    const flagsBefore = JSON.stringify(base.flags);

    base.books = [{ id: b.id, lvl: 1 }];
    D.recalc(base);

    const changedStats = Object.keys(base.stats).filter((k) => {
      return JSON.stringify(base.stats[k]) !== JSON.stringify(JSON.parse(before)[k]);
    });
    const flagOn = Object.keys(base.flags).filter((k) => {
      return base.flags[k] && !JSON.parse(flagsBefore)[k];
    });

    Object.keys(b.stats || {}).forEach((k) => {
      if (!new RegExp("\\b" + k + "\\b").test(runSrc)) {
        issues.push({ id: b.id, name: b.name, why: "属性键 " + k + " 未在 run.js 登记，会被静默丢弃" });
      }
    });

    if (!changedStats.length && !flagOn.length) {
      issues.push({ id: b.id, name: b.name, why: '加书后属性与 flag 都没变化' });
      return;
    }

    changedStats.forEach((k) => {
      if (!new RegExp('\\b' + k + '\\b').test(gameplay)) {
        issues.push({ id: b.id, name: b.name, why: '属性 ' + k + ' 在 game/skills/ui 中没有读取点' });
      }
    });

    flagOn.forEach((f) => {
      const special = SPECIAL_FLAGS[f];
      if (special) {
        if (runSrc.indexOf(special.anchor) < 0) {
          issues.push({ id: b.id, name: b.name, why: '特殊 flag ' + f + ' 的锚点 ' + special.anchor + ' 已不存在' });
        }
        return;
      }
      if (!new RegExp('flags\\.' + f + '\\b').test(gameplay)) {
        issues.push({ id: b.id, name: b.name, why: 'flag ' + f + ' 没有被读取' });
      }
    });
  });

  return { ok: issues.length === 0, checked: seen.size, issues };
}

module.exports = { audit };

if (require.main === module) {
  const r = audit();
  if (r.ok) console.log('audit-books ok · ' + r.checked + ' books');
  else {
    r.issues.forEach((i) => console.log('  · ' + i.id + ' ' + i.name + ' — ' + i.why));
    console.log('audit-books FAILED · ' + r.issues.length + ' issues');
    process.exit(1);
  }
}
