/* 审计脚本：技能 / 天赋 / 技能书 / 装备 与代码、文档的一致性 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');

function readSrc() {
  const map = {};
  for (const f of fs.readdirSync(SRC)) {
    if (f.endsWith('.js')) map[f] = fs.readFileSync(path.join(SRC, f), 'utf8');
  }
  return map;
}

const CODE = readSrc();

/* ---------- 1. 载入数据（data.js + tree.js） ---------- */
const sandbox = { window: {}, document: { addEventListener() {} }, localStorage: { getItem() { return null; }, setItem() {} }, console };
sandbox.window.DSC = {};
vm.createContext(sandbox);
for (const f of ['util.js', 'data.js', 'tree.js']) {
  vm.runInContext(CODE[f], sandbox, { filename: f });
}
const D = sandbox.window.DSC;

/* ---------- 2. 从 run.js 解析可被 recalc 消费的属性白名单 ---------- */
function parseKeys(src, startRe) {
  const i = src.search(startRe);
  if (i < 0) return null;
  const j = src.indexOf('};', i);
  const block = src.slice(i, j);
  const keys = new Set();
  for (const m of block.matchAll(/([A-Za-z_$][\w$]*)\s*:/g)) keys.add(m[1]);
  return keys;
}
const ALLOW = new Set();
for (const k of parseKeys(CODE['run.js'], /var m = \{/) || []) ALLOW.add(k);
for (const k of parseKeys(CODE['run.js'], /var flat = \{/) || []) ALLOW.add(k);
ALLOW.add('staminaMax');

/* ---------- 3. 消费者扫描：flag / 属性在非定义文件里是否被读取 ---------- */
const CONSUMER_FILES = ['game.js', 'skills.js', 'ui.js', 'monsters.js', 'run.js', 'render.js', 'world.js'];
function flagConsumed(flag) {
  if (!flag) return null;
  const hits = [];
  for (const f of CONSUMER_FILES) {
    const re = new RegExp('flags\\.' + flag + '\\b', 'g');
    const n = (CODE[f].match(re) || []).length;
    if (n) hits.push(f + '×' + n);
  }
  return hits;
}
function statKeyConsumed(k) {
  // recalc 之外是否还有直接读取（例如 run.stats.xxx 用于机制）
  return ALLOW.has(k);
}

/* ---------- 4. 技能成长 ---------- */
function totalMult(s, lv) {
  const g = D.skillAt(s, lv);
  const mult = D.skillMult(s, lv);
  let base = 0;
  const ticks = g.dur && g.tick ? Math.round(g.dur / g.tick) : 0;
  switch (g.type) {
    case 'nova': base = g.power * (g.field ? 1 + g.field * (g.fieldDur || 1) : 1); break;
    case 'arc': base = g.power; break;
    case 'dash': base = (g.power || 0) + (g.shot ? g.shot.power : 0); break;
    case 'shot': base = (g.power || 0) * (g.count || 1); break;
    case 'rain': base = g.power * (g.count || 1) * (ticks || 1); break;
    case 'zone': base = g.power * (ticks || 1); break;
    case 'beam': base = g.dps * (g.dur || 1); break;
    case 'chain': base = g.power * (g.count || 1); break;
    case 'icefall': base = g.power * (g.spikes || 1); break;
    case 'meteor': base = g.power; break;
    case 'trap': base = g.power; break;
    case 'channel': base = g.power; break;
    case 'dot': base = g.power * (g.dur || 1); break;
    case 'summon': base = (g.shot ? g.shot.power * (g.dur / g.shot.rate) : 0) + (g.burst || 0); break;
    case 'buff': base = 0; break;
    case 'shield': base = 0; break;
    case 'mark': base = 0; break;
    case 'stop': base = g.power || 0; break;
    case 'stance': base = g.counter || 0; break;
    case 'blink': base = 0; break;
    default: base = g.power || 0;
  }
  return { total: +(base * mult).toFixed(2), lv1: +(base).toFixed(2), mult: +mult.toFixed(3) };
}

const SKILL_TYPES_HANDLED = new Set([...CODE['skills.js'].matchAll(/case '([a-z]+)':/g)].map(m => m[1]));

const skills = Object.values(D.SKILL_MAP);
const books = Object.values(D.BOOK_MAP);
const items = D.ITEMS;

const report = { skills: [], books: [], tree: [], items: [], allow: [...ALLOW].sort() };

for (const s of skills) {
  const lv1 = totalMult(s, 1), lv3 = totalMult(s, 3), lv5 = totalMult(s, 5);
  const handled = SKILL_TYPES_HANDLED.has(s.type);
  report.skills.push({
    id: s.id, cls: s.cls, slot: s.slot, type: s.type, cost: s.cost, cd: s.cd,
    grow: s.grow == null ? 0.15 : s.grow,
    typeHandled: handled,
    lv1Total: lv1.total, lv3Total: lv3.total, lv5Total: lv5.total,
    growth: lv1.total ? +(lv5.total / lv1.total).toFixed(2) : null,
    dpsIndex: s.cd ? +(lv1.total / s.cd).toFixed(3) : null,
    hasScaleMech: false,
  });
}

for (const b of books) {
  const bad = [];
  if (b.stats) for (const k of Object.keys(b.stats)) if (!ALLOW.has(k)) bad.push(k);
  report.books.push({ id: b.id, cls: b.cls, name: b.name, flag: b.flag || null, flagHits: flagConsumed(b.flag), badStats: bad, v: b.v });
}

const treeNodes = [];
for (const cls of Object.keys(D.TALENT_TREE)) {
  const t = D.TALENT_TREE[cls];
  for (const br of t.branches) {
    for (const n of br.nodes.concat([br.big])) treeNodes.push({ cls, branch: br.id, ...n });
  }
  for (const n of t.cross) treeNodes.push({ cls, branch: 'cross', ...n });
}
for (const n of treeNodes) {
  const bad = [];
  if (n.stats) for (const k of Object.keys(n.stats)) if (!ALLOW.has(k)) bad.push(k);
  report.tree.push({ id: n.id, cls: n.cls, branch: n.branch, name: n.name, max: n.max, flag: n.flag || null, flagHits: flagConsumed(n.flag), badStats: bad, stats: n.stats });
}

const idCount = {};
for (const it of items) idCount[it.id] = (idCount[it.id] || 0) + 1;
for (const it of items) {
  const bad = [];
  if (it.stats) for (const k of Object.keys(it.stats)) if (!ALLOW.has(k)) bad.push(k);
  report.items.push({
    id: it.id, cls: it.cls, name: it.name, slot: it.slot, tier: it.tier, price: it.price,
    stats: it.stats, flag: it.flag || null, flagHits: flagConsumed(it.flag), badStats: bad, dup: idCount[it.id] > 1,
  });
}

fs.writeFileSync(path.join(ROOT, '.tmp-audit.json'), JSON.stringify(report, null, 1));
console.log('skills', report.skills.length, 'books', report.books.length, 'tree', report.tree.length, 'items', report.items.length);
console.log('allow', report.allow.join(','));
