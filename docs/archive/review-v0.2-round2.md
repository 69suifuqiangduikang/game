# 《下潜 DESCENT》第二轮评审（v0.2 实现版）

- 评审对象：`E:\dsh-dev\game`（2026-11-26 19:49 快照，`src/game.js` 1436 行、`src/ui.js` 755、`index.html` 303）
- 对照基准：`design.txt`、`detailed design.md`（v0.2）、`docs/review-v0.2.md`（第一轮）
- 验证方式：`node tools/verify.js`（33 项）、`node tools/fullrun.js`（7 层 50 关）、无头 Chrome 定向探针（`tools/cdp.js`）、公式复算脚本
- 结论：**第一轮的 S0 里修掉了装备数值与技能点出口两条主干；但 `flags` 类型错误、数值曲线、防御双算三处没动，且带出了一个更隐蔽的新问题——NaN 伤害会让怪物永久不死。**

## 记分卡

| 类别 | 数量 | 一句话 |
|---|---|---|
| 已修复 | 6 | 装备属性、技能面板、角色面板、Boss 招式、精英词缀、近战命中 |
| 仍存在 | 12 | flags 数组化、曲线、防御双算、空壳 flag、Boss 奖励、天赋随机、技能点总量、技能/弹道公式、吞书、精进、商店吞件、Boss 血条 |
| 本轮新发现 | 9 | NaN 不死怪、满书吞书、反伤死代码、法术穿透丢失、非确定性 RNG、精进不可选、敌人激光按玩家攻击算、买装备静默吞件、石像鬼/盾卫"绕后"机制缺失 |
| 测试覆盖 | 33/33 PASS | 全是"存在性/流程"断言，恰好漏掉上面全部 9 条新问题 |

---

## 一、已修复（逐项验证）

| # | 第一轮问题 | 现状 | 证据 |
|---|---|---|---|
| 1 | 装备属性完全不生效（`stats[k][tier-1]` 取到 undefined） | **修好** | `src/run.js:193` `var raw = stats[k], v = Array.isArray(raw) ? raw[tier-1] : raw;`；探针 `w_sword3+w_armor3+w_amulet1+r_boot1+r_armor3+m_gem` → 攻 120 / 防 48 / 血 950（verify T3b 断言） |
| 2 | 技能点没有任何消费入口，全流程只有 3 个技能 | **修好** | `src/run.js:351 unlockSkill`、`src/ui.js:297-380` 技能面板；`K` 键打开并暂停（verify T10） |
| 3 | 无角色面板，"白板可算"无从核对 | **修好** | `C` 键 → `src/ui.js:184-230`，`statRows()` 输出 12 行属性 |
| 4 | Boss 招式表里 blink/bullet/rain/collapse 等无效条目 | **修好** | `src/game.js:997 updateBoss` 已实现全部 11 种，`G.debug.bossMove` 可逐个触发（verify T6b：弹幕 16 发、箭雨 5 落点、塌方缩场） |
| 5 | 精英词缀只随机 1 条且无消费逻辑 | **修好** | `pickAffix()` 返回数组（5 层起 40% 两条），shield 25% 护盾、split 死亡分裂 +2、rage 攻击 ×1.35（verify T5） |
| 6 | 近战怪打不到玩家（separation/reach 错误） | **修好** | verify T10 `meleeDmg > 5` |

另外两项附带改善：`resRegenPct` 已进 `m` 表（`src/run.js:184`）；存档已包含 `unlocked/loadout/skillLv/skillPoints`（`src/run.js:391` 存、`:435` 读），技能进度不会丢。

> 测试基建也补上了：`tools/verify.js` 33 项 + `tools/fullrun.js` 全流程跑通（`7 layers / 50 stages · clear · lv 20 · gold 9164`）。这比第一轮"所有 tools 都 exit 1"是质变。

---

## 二、仍存在（按严重度）

### S0-1　`flags` 仍然是数字，7 处消费按数组取值 → NaN / 静默失效

`src/run.js:203` 依旧写 `flags[t.flag] = tier`（数字），而消费端没改：

| 位置 | 表达式 | 实际后果 |
|---|---|---|
| `src/game.js:634` | `G.knock(e, 90 * (1 + 0.3 * G.run.flags.knock[0]), p.aim)` | `force = NaN` → `e.kx = NaN` |
| `src/game.js:640` | `G.hitEnemy(e, st.atk * G.run.flags.every3splash[0], {})` | 第 3 下普攻=NaN 伤害 |
| `src/game.js:649` | `Math.random() < G.run.flags.multishot[0]` | 永不触发 |
| `src/game.js:656` | `Math.min(G.run.flags.boil[0], …)` | `boilStacks = NaN` |
| `src/game.js:673` | `G.run.flags.basicpierce[0]` | 穿透 undefined |
| `src/skills.js:184` | `(G.run.flags.echo[0] ? G.run.flags.echo : 0.1)` | 永远 10%，等级无效 |
| `src/game.js:249` | `G.run.flags.thorns` | 见 S0-3（这个根本不是 flag） |

实测（无头 Chrome，本轮亲自跑）：

```js
G.run.talents['w_knock'] = 1; D.recalc(G.run);
G.run.flags.knock          // → 1        typeof → "number"
G.knock(e, 90*(1+0.3*G.run.flags.knock[0]), 0);
e.kx                       // → NaN
```

修法（推荐一次改干净）：**统一成数字**，删掉所有 `[0]`，消费端写 `(G.run.flags.knock || 0)`。
不要改成数组——数组只为了让 7 处旧代码不报错，代价是每个 flag 都要记"这是数组"。

### S0-2　数值曲线仍在 L4 崩塌（第一轮第 4 条，未动）

`src/game.js:426-428` 与 `src/run.js:221-224` 一行没改：

```js
baseHP  = 300 * Math.pow(1.6, L-1) * (1 + 0.05*s)
baseAtk =  26 * Math.pow(1.5, L-1) * (1 + 0.03*s)
hpMax   = (C.hp + flat.hp) * (1 + m.hpPct) * (1 + 0.05*(lv-1))
atk     = (C.atk + flat.atk) * (1 + m.atkPct) * (1 + 0.04*(lv-1))
```

复算表（`.tmp-r2-sim.js`，未计装备）：

| 层-关 | 等级 | 玩家攻 | 怪血 | 怪攻 | 文档防 | 实际防 | 文档普攻次数 | **实际普攻次数** | 玩家挨几下 |
|---|---|---|---|---|---|---|---|---|---|
| 1-2 | 5 | 35 | 315 | 27 | 1 | 2 | 9.3 | 9.6 | 56 |
| 1-5 | 5 | 35 | 360 | 29 | 4 | 8 | 11.7 | 13.4 | 48 |
| 2-2 | 8 | 38 | 504 | 40 | 9 | 18 | 17.1 | 24.7 | 37 |
| 3-2 | 11 | 42 | 806 | 60 | 17 | 34 | 32.3 | 100.8 | 25 |
| 4-2 | 14 | 46 | 1290 | 90 | 25 | 50 | 62.6 | **1290.2** | 17 |
| 5-2 | 17 | 49 | 2064 | 136 | 33 | 66 | 127.4 | **2064.4** | 11 |
| 6-2 | 18 | 50 | 3303 | 203 | 41 | 82 | 351.4 | 3303.0 | 7 |
| 7-2 | 20 | 53 | 5285 | 305 | 49 | 98 | 1390.7 | 5284.8 | 5 |

L4 起普攻被压到 `max(1, …) = 1`。`tools/fullrun.js` 能跑通，是因为它用 `d.killAll()`（god mode），只验路由、不验战斗——这条测试掩盖了整整一条曲线。

修法（三选一，必须选一个并回写 detailed design.md）：
1. 怪物血量 `1.6 → 1.30~1.35`，攻击 `1.5 → 1.25`，把差异交给装备与技能；
2. 保持 1.6，但玩家攻击改指数：`atk * 1.12^(lv-1)` 且装备提供乘区；
3. 分层脚本：L1-L3 用 1.6，L4 起改 `1.35`，L7 后固定 +15%/层。

任何方案都要先修 S0-3，否则算出来的数字仍然偏。

### S0-3　怪物防御双算（`src/game.js:430`）

```js
var def = baseDef * mon.def * (elite ? 1.5 : 1) + baseDef;   // ← 多加了整份 baseDef
```

L1 第 2 关 slime 实测 `def = 2`（文档 1），L7 是 98（文档 49）。与 S0-2 叠加后 L4 伤害恒为 1。
修法：`var def = baseDef * (mon.def || 1) * (elite ? 1.5 : 1);`

### S0-4　天赋/技能书里 14 个 flag 仍然没有任何消费者

脚本审计（`data.js` + 全 `src/` grep）：43 个 flag 中下列 14 个零引用——

```
killstack  execbonus  fullhp   basicburn  basicslow  fury
giant      executioner trapmaster far       burnspread frostamp
overload   twist
```

其中三个是"看起来写了但永远不生效"的重灾区，本轮已逐个验证：

| flag | 天赋/装备 | 实测 | 影响 |
|---|---|---|---|
| `thorns` | 荆棘（`b_thorn` stats.thorns=0.12） | `flags.thorns` 为 undefined，`stats.thorns` 有值 0.12 | **反伤完全无效**（`src/game.js:249` 读错字段） |
| `basicburn` | 法师"灼烧"（普攻附烧） | `flags.basicburn = 3`，全仓无读取 | 天赋是空壳 |
| `basicslow` | 法师"冰冷" | 同上 | 天赋是空壳 |
| `spellPen` | 法师"穿透" `m_pen` | `run.stats.spellPen` **undefined**（`src/run.js:182-188` 的 `m` 表没有这个键，`eat()` 落进 `else if (m[k] !== undefined)` 后被丢弃） | 天赋是空壳，而 `src/game.js:124` 明明在用它 |

`spellPen` 这条尤其值得注意：**它不是没写消费端，而是数据在汇总阶段被静默吃掉**。同类风险还有 `resPerHit`（CLASSES 里定义、从未使用）、`markAmp`（set 但从未读）。

修法：`recalc` 的 `m` 表补齐 `spellPen`；`test`/运行时加一条"talent flag 必须被读取"的断言（见第六节）。

### S1-1　Boss 仍然不掉装备

`src/game.js:1184 G.stageCleared`：Boss 只给 `skillPoints + 1`、220 金、回 30% 血。文档写的是"技能点 + **1 件装备** + 回 30%"。加一句 `D.equip(run, D.ITEM_MAP[rollBossItem(run)])` 即可，这也是为什么 L4 之后玩家装备永远跟不上曲线。

### S1-2　天赋仍是"随机三选一"，且不服从种子

`src/game.js:1296`：

```js
var picks = [];
var copy = pool.slice();
for (var i = 0; i < 3 && copy.length; i++) picks.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
```

实测同一局连点两次 `G.rollTalents()` 得到 `w_spd,w_heavy,w_exec` 与 `w_leech,w_stack,w_lowhp` —— 用的是 `Math.random` 不是 `run.rng`。这有两个后果：
1. 文档"每级 +1 天赋点**自选**"没落地（现在是三选一随机，玩家没法规划 12×3 的天赋树）；
2. 种子失效：事件也是 `Math.random`（`src/game.js:1240`），存档续玩与"同种子复现"都不可信。

建议：天赋改**自选网格**（12 个天赋 × 3 层，点数不足时灰显），把 `rollTalents` 删掉；随机性全部走 `run.rng`。这是第一轮就点过的"决策密度"问题，现在代码已经具备条件（角色面板已有天赋列表渲染）。

### S1-3　技能点总量不足以体验技能系统

来源只有：Boss +1（每层 1 次，7 层 7 点）、熔装备 +1（`run.js:312`）、训练场 +1（`run.js:334`）。
解锁成本：小技能 1 点、大招 2 点；每职业 12 小 + 4 大 = **20 点**。一局满打满算 8~10 点 → 只能开 8 个左右，`Q/E/R` 的"多技能择二"玩法基本摸不到。
修法：按文档补"每 2 级 +1 技能点"（`src/game.js:1273 gainExp` 里 `if (run.level % 2 === 0) run.skillPoints++`），或把小技能成本降到 0（激活免费、只花金币升级）。

### S1-4　技能/弹道公式仍是一套路径，与文档两套公式不符

- 弹道统一结算：`src/game.js:722` `var dmg = Math.max(1, s.dmg - e.def * (1 - (G.stats().basicPen || 0)));`——**技能弹也吃普攻穿透**，不吃 `spellPen`，也不乘 `(1 + skillDmgPct)`。生成端 `src/game.js:673` 明明已经给了技能单独的 `pierce`，结算端没用上。
- `src/game.js:106` `var pen = Math.min(0.9, (st.basicPen || 0) + (G.run.flags.basicPen ? 0 : 0));`——`? 0 : 0` 说明这里原本要读 flag 却没接上（`basicPen` 查无此 flag），是个语义空洞。
- `src/game.js:791`（见新发现 N-7）beam 对敌伤害乘了 `st.atk * 0.2`。
- `src/skills.js:99` `G.status(t,'burn',dur, s.power*scale)` → `m_burn` 的"每秒 35%"实际是 **0.35/秒**，应为 `atk × 0.35`。
- 时间停止：`src/game.js:946` `if (!e.boss) e.stun = …`，`bossDur: 1.5` 从未使用 → **大招对 Boss 完全无效**，而技能描述写着"Boss 1.5s"。
- `src/game.js:941` `e.windup = Math.max(0, e.windup - dt * 0.0)` 恒等（`* 0.0`），前摇离开范围不衰减；`src/skills.js:88` 还留着 `G.shield(p.hp * 0 + …)` 的残句。

### S1-5　满 5 本技能书时静默吞书（数据丢失，本轮实测）

`src/run.js:268`：

```js
if (run.books.length < 5) run.books.push({ id: id, lvl: 1 });
else { run.books[0] = { id: id, lvl: 1 }; }
```

实测（无头 Chrome）：

```
before: b_thick:4, b_regen:1, b_guard:1, b_rage:1, b_thorn:1
takeBook('b_steel') →
after : b_steel:1,  b_regen:1, b_guard:1, b_rage:1, b_thorn:1
```

**一本 Lv4 的"厚皮"被一本 Lv1 新书直接顶掉，没有任何提示，也没有返还。** 而且战利品卡片此时仍然可选（UI 只显示"技能书已占 5 / 5"），玩家是在不知情的情况下销毁自己的 build。

修法：满槽时把新书卡替换成"替换哪一本？"的五选一，或直接不给新书卡、只保留"精进/盘缠"。

### S1-6　"精进"永远只能升同一本

`src/run.js:250 D.rollLoot` 返回 `upgradeable`（所有 lvl<4 的书），但 `src/ui.js:460` 只用 `loot.upgradeable[0]`：

```js
var id2 = loot.upgradeable[0];
```

5 本书时"精进"永远是第一本没满级的书，玩家无法选。修法：把 `upgradeable` 全部渲染成卡片（或一个下拉），让玩家点哪本升哪本。

### S1-7　商店经济：买新装备静默吞旧装备，且无出售入口

`src/run.js:148-166 D.equip`：同槽已满时替换"最便宜"的已有件；`D.buyItem`（`src/run.js:139`）直接扣钱调用它。**没有提示、没有 40% 返还**，而 `D.sellItem`（`src/run.js:168`）在全仓**零调用**——文档的"卖出返 40%"完全没接到 UI 上。

后果：L1 买第一把武器时很爽；L2 换第二把时，第一把凭空消失。玩家会理解为"装备被吃了"。

修法：商店卡片上显示"将从 X 替换"，购买弹一次确认；技能面板或商店加"出售"（用现成的 `sellItem`）。

### S1-8　Boss 血条仍然单条

`src/ui.js:600`：

```js
$('boss-fill').style.width = Math.max(0, G.boss.hp / G.boss.max) * 100 + '%';
```

文档要求三段（P1 100-60 / P2 60-30 / P3 30-0）。现在阶段切换只有台词和 1s 无敌，玩家看不出"打到第几阶段"。这个信息在一局 80 分钟的游戏里是节奏锚点，值得做。

---

## 三、本轮新发现

### N-1（最严重）`hitEnemy` 不做数值防御 → NaN 伤害让怪物永久不死

`src/game.js:133`：

```js
G.hitEnemy = function (e, dmg, opts) {
  opts = opts || {};
  if (!e || e.dead) return;
  if (e.invuln > 0) return;
  ...
  e.hp -= dmg;
  ...
  if (e.hp <= 0) G.killEnemy(e);
};
```

实测：

```js
G.hitEnemy(e, NaN, {});
e.hp        // → NaN   （JSON 序列化成 null）
e.dead      // → false
NaN <= 0    // → false  ⇒ 永远不死
```

这不是理论问题：S0-1 的 `flags.every3splash` 第 3 下普攻、`flags.knock` 的击退、`boil` 的层数都会产 NaN；一旦玩家点了"旋风/击退/战意"这类天赋，怪就可能变成血条空、打不死的幽灵，清关直接卡死。

修法（两处，缺一不可）：

```js
// 1) 入口防御
G.hitEnemy = function (e, dmg, opts) {
  if (!isFinite(dmg) || dmg <= 0) return;      // ← 加这一行
  ...
```

```js
// 2) 根因：把 flags 的 [0] 全删掉（S0-1）
```

再加一条回归断言：任何 `hitEnemy` 之后 `isFinite(e.hp)` 必须为真。

### N-2　反伤（thorns）是死代码

`src/game.js:249` 读 `G.run.flags.thorns`，但 `thorns` 是 `stats` 字段：

```
run.stats.thorns = 0.12
run.flags.thorns = undefined   ← 所以 if(...) 永不进入
```

也就是说战士的"血荆棘"书 + 荆棘装备**从来没生效过一次**。修法：`n * (G.run.stats.thorns || 0)`。

### N-3　法师"穿透"天赋被 `recalc` 静默丢弃

见 S0-4 表格。`data.js:142` 定义了 `stats: { spellPen: [0.10, 0.18, 0.25] }`，但 `src/run.js:182-188` 的 `m` 表没有 `spellPen`，`eat()` 既不加 `flat` 也不加 `m` → 直接消失。实测 `run.stats.spellPen === undefined`。

这类"数据写了、汇总丢了"的坑比"忘了写消费端"更难发现，建议 `recalc` 加一个开发期断言：`data.js` 里出现过的每个统计键，必须能在 `flat` 或 `m` 里命中，否则 `console.warn`。

### N-4　天赋随机不受种子控制（复现性破坏）

见 S1-2。`G.rollTalents`、`G.event` 选事件都用 `Math.random`。存档续玩本身没问题（`unlocked/loadout` 都存了），但"同一个种子出同一局"的承诺已经名存实亡。

### N-5　买装备静默吞件 / 出售入口缺失

见 S1-7。这条单列的原因是：它是**玩家可感知的经济损失**，而不是隐藏数值 bug。

### N-6　满书吞书（数据丢失）

见 S1-5。这是目前唯一能"不可逆地毁掉玩家 build"的操作，优先级建议排在 S1 第一。

### N-7　敌人激光的伤害按"玩家攻击"计算

`src/game.js:1138` 生成敌人激光时 `dps: e.atk * 1.8`（正确，基于敌人攻击），但结算在 `src/game.js:785-793` 的**通用 beam 分支**里：

```js
var st = G.stats();                     // ← 玩家属性
G.hitEnemy(e, f.dps * dt * st.atk * 0.2, {});
```

同一行同时服务玩家光束和敌人光束（`enemyBeam: true` 只在 `render.js:65` 用来加粗）。结果：
- 玩家"湮灭射线"（150%/s）实际只有 `0.2 × atk` = **30%/s**，低 5 倍；
- 深渊法师激光伤害 = `1.8 × 敌攻 × 0.2 × 玩家攻击`，**越到后期玩家攻击越高，激光越疼**，且单位量纲完全错误。

修法：拆成两个分支——

```js
var dmgPerSec = f.enemyBeam ? f.dps : f.dps * st.atk;
G.hitEnemy(e, dmgPerSec * dt, {...});
```

### N-8　帮助面板没写 `K`（技能面板）

`index.html:264-277` 的操作说明列了 `C`，没列 `K`；而 `K` 是打开技能面板/暂停的唯一入口（HUD 上有徽章提示，但新玩家不会知道）。另外帮助里没有"天赋 / 技能书 / 装备"三条轨道的说明，而这是本作最核心的系统。

修法：帮助页加 `K`、加三行"你的三种成长"。

### N-9　石像鬼/盾卫的"绕后"机制完全没实现

`src/data.js:266` `frontDR: 0.5`（石像鬼正面减伤 50%）、`src/data.js:269` `frontBlock: 0.7`（盾卫正面格挡 70%）——两个字段全仓**零引用**（grep 只有 data.js 定义行）。

结果：文档里"需要绕后/侧身输出"的两种坦克怪，实际只是血更厚、防御更高的木桩，站位没有任何意义。而"走位"是本作 Boss 战的核心卖点（文档要求 1 个走位机制），小怪层却是纯数值堆。

修法很便宜：在 `hitEnemy` 里用玩家→怪的方位角判断正面，乘以 `(1 - frontDR)`；或先只给石像鬼做（正面 50% 减伤 + 背面 20% 增伤），配合受击文字提示"格挡"，玩家立刻能感知。

---

## 四、与 detailed design.md 的实现偏差（文档需回写）

| 文档条款 | 实现 | 建议 |
|---|---|---|
| 每级 +1 天赋点，**自选** | 每级随机三选一 | 二选一：改文档为"随机三选一"，或实现自选网格 |
| 每 2 级 +1 技能点 | 无（只有 Boss/熔装备/训练场） | 补上，否则技能系统点不满 |
| Boss 掉 1 件装备 | 只给技能点+金币+回血 | 补上，直接缓解曲线 |
| 卖装备返 40% | `sellItem` 有函数无入口 | 接 UI |
| Boss 血条三段 | 单条 | 补阶段刻度 |
| 时停对 Boss 1.5s | 对 Boss 完全无效 | 用 `bossDur` |
| 骷髅前摇 0.75s | `data.js:263` `windup: 0.75` ✅ 已符合 | — |
| 怪物防御 `8×(L-1)+1×(关-1)` | 实际 ×2 | 修 S0-3 |
| 天赋/技能书"质变"（如防御术 5/8/15/20% 免伤） | 多数是数值线性，未见质变 | 设计层待讨论 |

另：`detailed design.md` 仍停在 579 行 / 27KB，本轮实现（技能面板、角色面板、精英词缀、Boss 招式表）完全没有同步进去。下一轮改数值前，建议先把文档改到与代码同频，否则"以文档为准"这件事会继续失效。

---

## 五、测试与工程

### 33 项全过，为什么上面 8 条一条都没抓到？

因为断言全是"存在性/流程型"：

- `T5 六种词缀都会出现` → 只验 `kinds.length === 6`，不验 rage 是否真的 +35% 攻击；
- `T6 Boss 进入二阶段` → 只验 `phase2 >= 2`，不验阶段伤害；
- `T4 激活消耗 1 点` → 只验点数变化，不验技能是否真的能打出伤害；
- 没有任何一项断言"天赋 flag 生效"或"伤害 == 公式值"。

建议补 5 条（都能在现有 `verify.js` 框架里加）：

```js
// 1) 任何伤害后 HP 必须有限
ck('伤害永不产生 NaN', () => { G.hitEnemy(e, NaN, {}); return isFinite(e.hp); });
// 2) 天赋 flag 必须有效果：w_knock 触发后 e.kx 有限
// 3) thorns：玩家受击后 src.hp 必须下降
// 4) 公式：L1 战士普攻 slime 一次伤害 === max(1, atk - def)
// 5) 满书时 takeBook 不允许静默覆盖 lv4
```

### 其他工程项

- **仍然没有 git**（`fatal: not a git repository`）。现在代码量到 1436+755+649 行，一次误改就可能回到第一轮状态。`git init && git add -A && git commit -m "v0.2 verified"` 是五分钟的成本。
- 根目录仍有大量 `.chrome-*`、`.tmp-*`、`previews/`（本轮我自己也放了 `.tmp-r2-*.js`，已说明可删）。
- 存档 `SCHEMA` 仍为 2、无迁移；改 schema 时旧档会静默消失。
- 死亡/通关结算仍只有 4 项（层关/等级/击杀/用时），没有 build 摘要与死因——对 roguelite 的"下一局想试什么"是缺失的关键反馈。

---

## 六、下一步只做这 5 件事（按顺序）

1. **`flags` 去数组化 + `hitEnemy` 加 `isFinite` 守卫**（S0-1、N-1）。半天。
   这两条合起来才能让"怪打不死"和"数值悬空"同时消失。
2. **修防御双算（S0-3）+ 重定曲线（S0-2）并回写文档**。一天。
   先修双算再算表，否则新表也算错。
3. **接通 4 个死 flag：thorns / spellPen / basicburn / basicslow（S0-4、N-2、N-3）**。半天。
   这 4 个是"文案承诺但玩家永远看不到"的典型，修完能立刻感受到 build 差异。
4. **满书吞书 + 精进不可选 + 买装备吞件**（S1-5/6/7）。一天。
   这三条都是"玩家会骂娘"的不可逆操作。
5. **天赋改自选 + 每 2 级给技能点**（S1-2、S1-3）。一天。
   这是把"数值可调"变成"build 可玩"的一步，也是 80 分钟单局里最需要的决策密度。

做完这 5 件，再谈 Boss 三段血条、结算页、元进度解锁。

---

## 附录：复现命令

```bash
cd /e/dsh-dev/game
node tools/verify.js        # 33 项
node tools/fullrun.js       # 7 层 50 关
node .tmp-r2-sim.js         # 曲线复算表（本轮生成，可删）
node tools/cdp.js "file:///E:/dsh-dev/game/index.html" 1500 "" .tmp-r2-scn.js   # NaN / 吞书探针
```
