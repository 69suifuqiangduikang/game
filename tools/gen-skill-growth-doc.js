/* gen-skill-growth-doc.js — 由 src/data.js 生成 docs/skill-growth-design.md
   用法：node tools/gen-skill-growth-doc.js
   规则必须与 src/skills.js 的 D.castSkill 保持一致：
     伤害 ×(1+0.15g) / 半径 ×(1+0.06g) / 持续 ×(1+0.05g) / 数量 +floor(g/2) / 控制时长 ×(1+0.05g)，g = lv-1 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const sandbox = { window: {}, Math: Math, Object: Object };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'src/data.js'), 'utf8'), sandbox);
const D = sandbox.window.DSC;

const P = v => (Math.round(v * 1000) / 10) + '%';
const N = (v, d) => { const x = +(+v).toFixed(d == null ? 2 : d); return String(x); };
const growOf = sk => (typeof sk.grow === 'number' ? sk.grow : 0.15);
const M = g => ({ dmg: 1 + 0.15 * g, rad: 1 + 0.06 * g, dur: 1 + 0.05 * g, add: Math.floor(g / 2) });
const MS = (g, sk) => Object.assign(M(g), { dmg: 1 + growOf(sk) * g });

const BUFF_LABEL = {
  atkPct: '攻击', dmgPct: '伤害', spdPct: '移速', atkSpdPct: '攻速', apPct: '法强',
  critAdd: '暴击', critDmgAdd: '爆伤', skillDmgPct: '技能伤害', cdrPct: '冷却缩减',
  lifesteal: '吸血', basicSplash: '溅射', nextHit: '下一击', defPct: '防御'
};

function dmgToken(sk, m, g) {
  switch (sk.type) {
    case 'nova': case 'arc': case 'trap': case 'meteor':
      return '伤害 ' + P(sk.power * m.dmg);
    case 'dash': return sk.power ? '伤害 ' + P(sk.power * m.dmg) : (sk.shot ? '每箭 ' + P(sk.shot.power * m.dmg) : '');
    case 'shot': return (sk.count > 1 ? '每支 ' : '') + '伤害 ' + P(sk.power * m.dmg);
    case 'chain': return '首跳 ' + P(sk.power * m.dmg);
    case 'icefall': return '每根 ' + P(sk.power * m.dmg);
    case 'zone': return '每跳 ' + P(sk.power * m.dmg);
    case 'rain': return '每支 ' + P(sk.power * m.dmg);
    case 'dot': return '灼烧总量 ' + P(sk.power * m.dmg);
    case 'beam': return P(sk.dps * m.dmg) + '/s';
    case 'shield': return '护盾 ' + P(sk.shield * m.dmg);
    case 'mark': return '增伤 ' + P(sk.amp * (1 + 0.10 * g));
    case 'stop': return '结束伤害 ' + P(sk.power * m.dmg);
    case 'stance': return '反击 ' + P(sk.counter * m.dmg);
    case 'summon': return sk.shot ? '分身每发 ' + P(sk.shot.power * m.dmg) : '分身';
    case 'channel': return '爆炸 ' + P(sk.power * m.dmg);
    case 'blink': {
      const t = [];
      if (sk.landPower) t.push('落地 ' + P(sk.landPower * m.dmg));
      if (sk.shot) t.push('射击 ' + P(sk.shot.power * m.dmg));
      return t.join(' · ');
    }
    case 'buff': {
      const t = [];
      Object.keys(sk.buff || {}).forEach(k => {
        const v = sk.buff[k];
        if (k === 'undying') t.push('免死');
        else if (k === 'slowImmune') t.push('免疫减速');
        else t.push((BUFF_LABEL[k] || k) + ' +' + P(v * m.dmg));
      });
      return t.join(' · ');
    }
    default: return '';
  }
}

function cell(sk, lv) {
  const g = lv - 1, m = MS(g, sk);
  const t = [];
  const d = dmgToken(sk, m, g);
  if (d) t.push(d);
  if (sk.radius) t.push('r' + Math.round(sk.radius * m.rad));
  if (sk.dist) t.push('位移 ' + Math.round(sk.dist * m.dur));
  if (sk.length) t.push('长 ' + sk.length);
  if (sk.type === 'shot' || sk.type === 'arc') { if (sk.range && !sk.trap) t.push('射程 ' + sk.range); }
  if (sk.dur) t.push('持续 ' + N(sk.dur * m.dur, 1) + 's');
  if (sk.count && sk.count > 1) t.push('×' + (sk.count + m.add));
  if (sk.spikes) t.push('冰刺 ' + sk.spikes);
  if (sk.stun) t.push('眩晕 ' + N(sk.stun * m.dur, 2) + 's');
  if (sk.freeze) t.push('冻结 ' + N(sk.freeze * m.dur, 2) + 's');
  if (sk.root) t.push('定身 ' + N(sk.root * m.dur, 2) + 's');
  if (sk.slow && sk.slowDur) t.push('减速 ' + P(sk.slow) + '/' + N(sk.slowDur * m.dur, 2) + 's');
  if (sk.bossDur) t.push('Boss ' + N(sk.bossDur * m.dur, 1) + 's');
  if (sk.invuln) t.push('无敌 ' + N(sk.invuln * m.dur, 2) + 's');
  if (sk.tick) t.push('每 ' + sk.tick + 's');
  if (sk.windup) t.push('立正 ' + sk.windup + 's');
  if (sk.castSlow) t.push('吟唱移速 −' + Math.round(sk.castSlow * 100) + '%');
  if (sk.selfJump) t.push('无目标反噬 ' + Math.round(sk.selfJump * 100) + '%');
  // 条件护盾：盾击按当前生命、冰霜新星按法强，各自有独立成长
  if (sk.shieldIfCur) t.push('护盾 ' + Math.round((sk.shieldIfCur + 0.025 * g) * 100) + '%当前生命（≥' + sk.shieldIf + ' 目标）');
  if (sk.shieldAp) t.push('护盾 ' + P(sk.shieldAp + 0.25 * g) + '法强（≥' + sk.shieldIf + ' 目标）');
  return t.join(' · ');
}

function growthAxes(sk) {
  const ax = [];
  const hasDmg = ['nova', 'arc', 'dash', 'shot', 'chain', 'trap', 'meteor', 'icefall', 'zone', 'rain', 'dot', 'beam', 'mark', 'stop', 'stance', 'summon', 'channel', 'blink'].indexOf(sk.type) >= 0;
  const hasVal = ['buff', 'shield'].indexOf(sk.type) >= 0;
  if (hasVal) ax.push('数值');
  else if (hasDmg) ax.push('伤害');
  if (sk.radius) ax.push('半径');
  if (sk.dur) ax.push('持续');
  if (sk.count && sk.count > 1) ax.push('数量');
  if (sk.stun || sk.freeze || sk.root || sk.slowDur || sk.bossDur || sk.invuln || sk.dist) ax.push('时长/位移');
  if (sk.shieldIfCur || sk.shieldAp) ax.push('护盾');
  return ax.join(' · ');
}

function table(cls) {
  const rows = D.SKILLS.filter(s => s.cls === cls)
    .sort((a, b) => (a.slot === b.slot ? 0 : (a.slot === 'ult' ? 1 : -1)));
  const out = [];
  out.push('| 技能 | 类型 | Lv1 | Lv3 | Lv5 | 伤害成长 | 成长维度 |');
  out.push('| --- | --- | --- | --- | --- | --- | --- |');
  rows.forEach(sk => {
    const slot = sk.slot === 'ult' ? '（大招）' : '';
    const rate = '+' + Math.round(growOf(sk) * 100) + '%/级' + (sk.grow ? ' **（自定义）**' : '');
    out.push('| **' + sk.name + '**' + slot + ' | ' + sk.type + ' | ' + cell(sk, 1) + ' | ' + cell(sk, 3) + ' | ' + cell(sk, 5) + ' | ' + rate + ' | ' + growthAxes(sk) + ' |');
  });
  return out.join('\n');
}

const CLASSES = [
  { key: 'warrior', name: '战士' },
  { key: 'ranger', name: '射手' },
  { key: 'mage', name: '法师' }
];

const lines = [];
const L = s => lines.push(s);

L('# 技能成长方案（v1）');
L('');
L('> 本文是《下潜 DESCENT》技能升级系统的设计说明与全量数值对照表。');
L('> 生成器：`node tools/gen-skill-growth-doc.js`（表格由 `src/data.js` 自动计算，避免手抄错）');
L('> 对应实现：`src/skills.js` 的 `D.castSkill`（第 79 行起）、`src/ui.js` 的 `skillGrowth()`、`src/game.js:175` 的 `G.skillDamage`');
L('');
L('---');
L('');
L('## 0. 一页速览');
L('');
L('| 玩家能感觉到什么 | 对应改动 | 数值（Lv1 → Lv5） |');
L('| --- | --- | --- |');
L('| 技能越升越疼 | 伤害 / 护盾 / 增益数值 ×1.6 | 箭雨每支 100% → 160%；铁壁护盾 30% → 48% |');
L('| 技能越升越大 | 半径 ×1.24 | 旋风斩 r120 → r149；陨石 r140 → r174 |');
L('| 技能越升越久 | 持续 / 控制 / 位移 ×1.2 | 时停 6s → 7.2s；冰锥减速 3s → 3.6s |');
L('| 技能越升越多 | 数量 Lv3 +1、Lv5 +2 | 箭雨 3 → 5 个落点；三连射 3 → 5 箭 |');
L('| 三个"升级无效"的技能被修好 | dot / mark / stop 三个分支补上等级乘区 | 燃烧总量 480% → 768%；标记增伤 30% → 42% |');
L('| "伤害提高"对技能也生效 | `G.skillDamage` 补 `(1 + dmgPct)` | 猎杀时刻：技能伤害 28 → 42（×1.5） |');
L('');
L('> 伤害成长默认 **+15%/级**；闪电链 **+19%/级**、奥术飞弹 **+25%/级**、陨石 **+12%/级** 是写在数据表里的自定义值（见 2.x「技能可以自定义成长率」与 5.6）。');
L('');
L('## 1. 这一版解决什么问题');
L('');
L('旧版本里技能升级只有一个乘区：');
L('');
L('```js');
L('var lv = G.run.skillLv[id] || 1;');
L('var mult = 1 + 0.15 * (lv - 1);   // 只有它');
L('var scale = (echoScale || 1) * mult;');
L('```');
L('');
L('带来三个后果：');
L('');
L('1. **三个技能完全不吃等级**：燃烧（dot）、标记（mark）、时间停止（stop）在自己的分支里根本没乘 `scale`，Lv1 与 Lv5 数值一模一样。');
L('2. **机制参数不成长**：半径、落点数、持续时间、控制时长、位移距离全是常量。箭雨从 Lv1 到 Lv5 还是 120px、3 个落点。');
L('3. **性价比极低**：Lv1→Lv5 花费 2050 金（150+300+600+1000），只换到 +60% 伤害乘区，玩家很难感觉到"升级了"。');
L('');
L('这一版把升级拆成**四条同时成长的轨道**，并修掉三个漏网技能。');
L('');
L('## 2. 成长规则');
L('');
L('设 `lv` 为技能等级（1–5），`g = lv - 1`：');
L('');
L('| 轨道 | 公式 | Lv1 | Lv2 | Lv3 | Lv4 | Lv5 | 取整 |');
L('| --- | --- | --- | --- | --- | --- | --- | --- |');
L('| 伤害 / 护盾 / 增益数值 | ×(1 + 0.15g) | 1.00 | 1.15 | 1.30 | 1.45 | **1.60** | 显示时四舍五入到 0.1% |');
L('| 半径 | ×(1 + 0.06g) | 1.00 | 1.06 | 1.12 | 1.18 | **1.24** | `Math.round` 到整数 px |');
L('| 持续 / 控制时长 / 位移 | ×(1 + 0.05g) | 1.00 | 1.05 | 1.10 | 1.15 | **1.20** | `toFixed(2)` 秒 |');
L('| 数量（箭矢/落点/弹跳） | +floor(g / 2) | +0 | +0 | **+1** | +1 | **+2** | 只在原始数量 > 1 时生效 |');
L('');
L('实现方式（`src/skills.js:79`）：在 `castSkill` 里对技能定义做一次**浅拷贝**再改副本，绝不污染 `D.SKILL_MAP`：');
L('');
L('```js');
L('var g = lv - 1;');
L('if (g > 0) {');
L('  s = Object.assign({}, s);');
L('  if (s.radius) s.radius = Math.round(s.radius * (1 + 0.06 * g));');
L('  if (s.dur)    s.dur    = +(s.dur * (1 + 0.05 * g)).toFixed(2);');
L('  if (s.count && s.count > 1) s.count = s.count + Math.floor(g / 2);');
L("  ['stun','freeze','root','slowDur','bossDur','invuln','dist'].forEach(function (k) {");
L('    if (s[k]) s[k] = +(s[k] * (1 + 0.05 * g)).toFixed(2);');
L('  });');
L('}');
L('```');
L('');
L('这样做的关键好处：**所有分支不用改**。二十多个 `case` 本来就读 `s.radius` / `s.dur` / `s.count` / `s.stun`，改副本等于一次性覆盖全部技能。');
L('');
L('### 为什么是这四条轨道');
L('');
L('这四条分别解决四种不同的"长大感"，缺一条都会让升级变成纯数值：');
L('');
L('- **伤害**：最基础的感知，但不改变玩法，只能让数字变大；');
L('- **半径**：直接改手感。120px 与 149px 的差别是"贴脸才中"和"大概方向就行"，这条最能被玩家立刻感知；');
L('- **持续**：改的是**战术窗口**。时停从 6s 到 7.2s，意味着多打一轮；护盾多 1.2s 意味着多扛一次前摇；');
L('- **数量**：改的是**技能身份**。3 落点变 5 落点，从"点杀"变成"清场"，这是唯一能让一个技能"换一种用法"的轨道，所以成长最陡（Lv5 才 +2）。');
L('');
L('刻意**没有**做的三条：');
L('');
L('1. **不放 CD 成长**：CD 是技能节奏的锚点，升满后 CD 缩短会打乱"资源—输出"的循环，也容易让技能面板显示失真。若确实想要手感成长，建议单独做成"每级 −4%"并在面板单列（见第 9 节第 4 条）。');
L('2. **不放大击退力度**：击退是位置控制，放大会把怪物推出玩家射程，属于负收益成长。');
L('3. **不放大穿透数/斩杀阈值**：这两项会改变技能的"解题方式"（穿透箭能穿几个、处决在多少血以下必杀），应该由天赋或技能书给，而不是升级白送。');
L('');
L('### 技能可以自定义成长率');
L('');
L('默认伤害成长是 `+15%/级`，但数据表里给单个技能写 `grow` 就能覆盖：');
L('');
L('```js');
L("grow: 0.19   // 闪电链：每级 +19%，Lv5 = 334% × 1.76 = 588%");
L("grow: 0.25   // 奥术飞弹：每级 +25%，Lv5 = 160% × 2.0 = 320%/发");
L("grow: 0.12   // 陨石：只给 +12%，Lv5 = 360% × 1.48 = 533%");
L('```');
L('');
L('这条规则让"伤害成长快"变成一种**技能特性**：闪电链与奥术飞弹靠成长曲线后期发力，陨石靠单发高基础但不怎么吃等级——正好对应它们不同的定位（连锁清场 vs 定点爆发）。');
L('');
L('高成长技能一览：');
L('');
L('| 技能 | 基础（Lv1） | 成长 | Lv5 | Lv1→Lv5 总增幅 |');
L('| --- | --- | --- | --- | --- |');
L('| 闪电链（首跳） | 334% | **+19%/级** | 588% | ×1.76 |');
L('| 奥术飞弹（每发） | 160% | **+25%/级** | 320% | ×2.00 |');
L('| 陨石 | 360% | +12%/级 | 533% | ×1.48 |');
L('| 其余技能 | — | +15%/级 | — | ×1.60 |');
L('');
L('## 3. 全技能成长表');
L('');
L('表里只列 Lv1 / Lv3 / Lv5 三档：Lv2、Lv4 在两者之间线性插值（数量除外，只在 Lv3、Lv5 跳变）。');
L('');
CLASSES.forEach(c => {
  L('### 3.' + (CLASSES.indexOf(c) + 1) + ' ' + c.name);
  L('');
  L(table(c.key));
  L('');
});
L('> 说明：「成长维度」列里出现哪些词，就代表这个技能升级时哪些参数真的会变。没出现的维度就是刻意不成长的（见第 5 节）。');
L('');
L('## 4. 分类型说明');
L('');
L('| 类型 | 代表技能 | 升级时变什么 | 刻意不变 |');
L('| --- | --- | --- | --- |');
L('| `nova` 自身范围 | 旋风斩、裂地、冰霜新星 | 伤害、半径、减速/冻结时长 | 击退力度 |');
L('| `arc` 扇形 | 盾击、破甲斩、处决、斩魂 | 伤害、眩晕时长 | 角度、射程、斩杀阈值 |');
L('| `shot` 弹道 | 三连射、穿透箭、散射、爆裂箭 | 伤害、箭数（Lv3/Lv5） | 弹速、穿透数、爆炸半径 |');
L('| `dash` 位移 | 冲锋、后跃射击 | 伤害、位移距离、无敌时长 | 落点范围 |');
L('| `blink` 瞬移 | 闪现、影袭箭 | 瞬移距离、落地伤害、无敌时长 | 落点击退 |');
L('| `buff` 增益 | 战吼、血怒、天神下凡、猎杀时刻 | **增益数值 ×1.6**、持续时间 | 击杀延长上限 |');
L('| `shield` 护盾 | 铁壁、法力护盾 | 护盾量 ×1.6、持续时间 | 破裂无敌 |');
L('| `zone` 区域 | 剑刃风暴、虚空裂隙、暴风雪 | 每跳伤害、半径、持续时间 | tick 间隔、牵引力度 |');
L('| `rain` 落雨 | 箭雨、万箭齐发 | 每支伤害、半径、持续时间、落点数 | 落点散布 |');
L('| `icefall` 冰锥 | 冰锥 | 每根伤害、覆盖半径、减速时长 | 冰刺数量、叠中衰减 |');
L('| `channel` 吟唱 | 火球 | 爆炸伤害、半径 | 吟唱时长、吟唱减速幅度 |');
L('| `chain` 弹射 | 闪电链 | 首跳伤害、弹跳数（Lv3 +1 / Lv5 +2） | 衰减率、无目标反噬比例 |');
L('| `dot` 持续伤害 | 燃烧 | 总伤害 ×1.6、持续时间 | 扩散半径 |');
L('| `mark` 标记 | 标记 | 增伤幅度（每级 +10% 相对值）、持续时间 | 转移比例 |');
L('| `stop` 时间停止 | 时间停止 | 冻结时长、Boss 冻结时长、结束伤害 | 期间攻速加成 |');
L('| `summon` 召唤 | 影分身、镜像 | 分身伤害、存在时间 | 攻击频率 |');
L('| `stance` 反击 | 反击姿态 | 反击伤害、持续 | 触发返还 |');
L('| `beam` 射线 | 湮灭射线 | 每秒伤害、持续时间 | 射程、宽度 |');
L('| `meteor` 陨石 | 陨石 | 伤害、半径 | 立正时长、落点延迟 |');
L('| `trap` 陷阱 | 束缚陷阱 | 伤害、半径、定身时长、存在时间 | 最大网住数 |');
L('');
L('## 5. 特殊处理的几个技能');
L('');
L('### 5.1 燃烧（`m_burn`）');
L('');
L('旧代码：`G.status(t, "burn", s.dur, base * s.power * ... )` —— 没乘 `scale`，升级完全无效。');
L('');
L('新代码乘上 `scale`，并且 `s.dur` 走持续成长：Lv1 480% 总量 / 6s，Lv5 **768% 总量 / 7.2s**（实测 dps 67.2 → 107.5）。');
L('');
L('### 5.2 标记（`r_mark`）');
L('');
L('增伤幅度单独成长：`s.amp × (1 + 0.10g)`，Lv1 30% → Lv5 **42%**；持续时间 8s → 9.6s。');
L('之所以不用 +15%/级，是因为标记是全队增伤乘区，叠起来比技能伤害更危险，所以每级只给 +10% 相对值。');
L('');
L('### 5.3 时间停止（`m_stop`）');
L('');
L('冻结时长 6s → **7.2s**，对 Boss 4s → **4.8s**，结束伤害 300% → 480%。这是全游戏最强的控制，因此它只吃"持续"这一条轨道，不吃数量。');
L('对 Boss 的冻结直接写 `e.frozenT = e.boss ? bossDur : dur`（不经过 `G.status` 的"Boss 控制减半"），所以 Boss 实际冻结 4s → 4.8s，比小怪短，但仍然够长。期间玩家获得的攻速 +20% 是固定值，不随等级成长（见第 9 节第 3 条）。');
L('');
L('### 5.4 增益类大招（猎杀时刻 / 天神下凡 / 元素共鸣 / 背水一战）');
L('');
L('`addBuff` 会把 buff 里的每个数值乘 `scale`（`src/game.js:428`，`slowImmune` / `undying` 除外），所以：');
L('');
L('- 猎杀时刻 伤害 +50% → **+80%**（Lv5），持续 8s → 9.6s；');
L('- 天神下凡 伤害 +45% → +72%，防御 +35% → +56%；');
L('- 元素共鸣 技能伤害 +60% → +96%，冷却 −30% → −48%。');
L('');
L('**同时修复了一个相关 bug**：`G.skillDamage` 原本只乘 `(1 + skillDmgPct)`，不含 `dmgPct`，所以"伤害 +50%"这类 buff 对技能零效果。现在公式是：');
L('');
L('```js');
L("dmg = atk * power * (1 + skillDmgPct) * (1 + dmgPct) * 80 / (80 + def * (1 - spellPen));");
L('```');
L('');
L('### 5.5 冰锥（`m_ice`）');
L('');
L('冰刺数量固定 5 根（`spikes` 不在成长列表里），成长的是每根伤害 ×1.6、覆盖半径 120→149、减速时长 3s→3.6s。');
L('这样保持"同目标每多中 1 根 −15%"的叠中规则不变，避免升级后变成纯数值墙。');
L('');

L('### 5.6 法师倍率重做（本轮）');
L('');
L('法师原本的问题不是"整体太强/太弱"，而是**单发技能的性价比差得太离谱**：陨石 700% 且零前摇、可边走边放；闪电链首跳只有 180%，没目标还直接断。结果所有法师玩家都只会做一件事——边走边丢陨石。');
L('');
L('这次按"风险 × 前摇 × 覆盖率"重排：');
L('');
L('| 技能 | 旧 | 新 | 为什么这么改 |');
L('| --- | --- | --- | --- |');
L('| 火球 | 450%，吟唱 1.5s **完全定身** | 450%，吟唱 1.5s **移速 −65%**（可缓慢走位） | 大额点伤值得付前摇，但不该把玩家钉死 1.5s；减速保留"站桩惩罚"，又留下微调空间 |');
L('| 陨石 | **700%**，无前摇，0.9s 后落地 | **360%**，**立正 0.7s**（不能移动、不能普攻）+ 0.5s 落地 | 700% 是全场最高单发且无代价，等于抹掉其他技能；现在必须提前判断落点，"站定读条"成为它的门槛 |');
L('| 闪电链 | 180% 首跳，+15%/级，**没目标就断** | **334%** 首跳，**+19%/级**，后续跳最近的敌人，**没有就反噬自己**（只受该跳 10%） | 让"链"真正连锁；反噬保证它不会变成免费清场技，同时避免"弹到一半凭空消失"的空洞感 |');
L('| 奥术飞弹 | 140%/发，+15%/级 | **160%/发**，**+25%/级** | 单体持续输出要随等级明显变强，否则玩家没有理由把金币投在它身上 |');
L('');
L('关键约束：**满级闪电链首跳必须高于满级陨石**。');
L('');
L('| 对比 | Lv1 | Lv3 | Lv5 |');
L('| --- | --- | --- | --- |');
L('| 闪电链首跳（334%，+19%/级） | 334% | 461% | **588%** |');
L('| 陨石（360%，+12%/级） | 360% | 446% | 533% |');
L('');
L('Lv1 陨石单发仍然更高（360% > 334%），这是应该的——陨石要立正、有落地延迟、打固定点；但到了 Lv5，闪电链首跳 588% 反超，让"投资闪电链"成为一个成立的选择。');
L('');
L('闪电链的跳选规则（实现见 `src/skills.js` 的 `case \'chain\'`）：');
L('');
L('1. 首跳打主目标（锁定或最近敌人）；');
L('2. 第 2/3/4…跳在 `radius`（默认 200px）内选**离上一个目标最近的、没被电过的**敌人；');
L('3. 找不到就**跳回玩家自己**，只受该跳 10% 的伤害（`selfJump: 0.10`）后终止；');
L('4. 每跳仍按 `decay: 0.10` 递减，对减速/冻结目标 +25%。');
L('');
L('实测（headless Chrome）：3 只怪依次受到 54.6 / 49.1 / 44.2；只剩 1 只怪时玩家受 4.91 点反噬且提示"闪电反噬"。');
L('');
L('陨石的"立正"实现：`castSkill` 给玩家挂 `p.castRootT = 0.7`，移动逻辑在 `p.castRootT > 0` 时把输入清零，普攻入口也一并拦掉；落地位置在吟唱开始那一刻锁定，之后准心不再跟手。');
L('');
L('火球的"大幅减速"实现：`castSlow: 0.65` 存进技能数据，吟唱期间移动速度乘 `(1 − 0.65)`；注意这个乘区必须作用在**速度**上而不是输入向量上，否则会被移动逻辑的归一化抵消（实测过：对输入乘 0.35 位移依旧是满速 80px）。');
L('');
L('## 6. 成本与收益');
L('');
L('| 等级 | 升级花费 | 累计 | 伤害 | 半径 | 持续 | 数量 |');
L('| --- | --- | --- | --- | --- | --- | --- |');
const cost = [0, 150, 300, 600, 1000];
let acc = 0;
for (let lv = 1; lv <= 5; lv++) {
  if (lv > 1) acc += cost[lv - 1];
  const g = lv - 1, m = M(g);
  L('| Lv' + lv + ' | ' + (lv === 1 ? '—' : cost[lv - 1]) + ' | ' + acc + ' | ×' + N(m.dmg, 2) + ' | ×' + N(m.rad, 2) + ' | ×' + N(m.dur, 2) + ' | +' + m.add + ' |');
}
L('');
L('> 上表是**默认曲线**（`grow` 未写的技能）；闪电链 / 奥术飞弹 / 陨石按各自 `grow` 计算：闪电链 Lv5 ×2.80、奥术飞弹 ×2.00、陨石 ×1.48。');
L('');
L('结论：2050 金买到的是「伤害 +60% + 半径 +24% + 持续 +20% + 数量 +2」，比旧版的纯 +60% 明显更划算。');
L('但 2050 金 ≈ 一层半的商店预算（单层 1300–1700 金），而一局要养 3 个技能，仍然偏紧。**建议把总价压到 1620（120/240/480/780）**，或让 Boss 后商店打折。');
L('');
L('## 7. 代码落点');
L('');
L('| 位置 | 作用 |');
L('| --- | --- |');
L('| `src/skills.js:79` | 四条成长轨道的唯一实现点 |');
L('| `src/skills.js` `dot` 分支 | 燃烧 dps 乘 `scale` |');
L('| `src/skills.js` `mark` 分支 | 标记增伤按 `1 + 0.10g` 成长 |');
L('| `src/game.js:175` | 技能伤害补上 `(1 + dmgPct)` |');
L('| `src/data.js` `skillAt() / skillMult()` | 成长规则唯一入口：运行期施放、面板数值、下一级预告都从这里取 |');
L('| `src/ui.js` `skStats() / skillTipHtml()` | 技能行显示当前等级倍率/半径/持续/数量；升级按钮悬停显示「Lv.N → Lv.N+1」逐项对比 |');
L('| `src/style.css` `.sk-grow` | 上面那行小字的样式 |');
L('| `tools/verify.js` T41 | 三条回归断言：机制成长、燃烧成长、伤害加成作用于技能 |');
L('| `detailed design.md` 5.1 | 设计文档同步 |');
L('');
L('**回归现状**：`node tools/verify.js` → `verify ok · 125 checks`（2026-11-27 实跑）；T41（机制成长 / 燃烧成长 / 伤害加成作用于技能）与 T45（48 个技能逐条成长 + 时停/分身倍率 + 升级按钮悬停预告）专门守护本文的规则。');
L('');
L('## 8. 下一步：把成长表变成数据');
L('');
L('现在是全局常量，好处是零成本落地，坏处是**个别技能想特调就得改代码**。建议改成"默认值 + 覆盖"：');
L('');
L('```js');
L("S({ id: 'r_rain', ..., up: { count: [3, 3, 4, 4, 5], radius: [120, 127, 134, 142, 149] } });");
L('```');
L('');
L('规则：');
L('');
L('1. 技能定义了 `up.<字段>` 就按数组取 `up.<字段>[lv-1]`，覆盖默认公式；');
L('2. 没定义就走本文第 2 节的默认公式；');
L('3. `up` 里允许出现 `cd`、`tick`、`range` 这类现在完全不动的手感参数（例如"处决"升级缩 CD，"箭雨"升级加密落点）。');
L('');
L('## 9. 待确认');
L('');
L('1. **数量成长是否过强**：箭雨 3→5 落点、三连射 3→5 箭、散射 5→7 箭。数量是乘法收益，可能比 +60% 伤害更猛。若手感太爆，可把数量成长只留给大招。');
L('2. **近战半径成长**：旋风斩 120→149px 会让"贴脸打不到"的抱怨变少，但也削弱了走位风险，建议实测后再定 6%/级 是否偏高。');
L('3. **时停从 6s 变 7.2s** 会拉长 Boss 战的"无交互时间"，考虑 Lv5 只给到 7s 或改成缩短 CD。');
L('4. **CD 是否参与成长**：目前完全不缩 CD。若希望升级有"手感"而不只是"数值"，建议改为 CD −4%/级（Lv5 −16%）。');
L('5. **大招没有次数上限**：`G.ultUsed` 只在 `enterStage` 复位，全仓无读取点，实测清 CD 后可以连放两次、buff 会叠加两层。文档原定的"每场 1 次（Boss 2 次）"没有实现。要不要补，取决于你希望大招是"一次抉择"还是"长 CD 的常规技能"——这会直接影响大招升级的收益感。');
L('');

fs.writeFileSync(path.join(root, 'docs/skill-growth-design.md'), lines.join('\n'), 'utf8');
console.log('wrote docs/skill-growth-design.md (' + lines.length + ' lines)');
