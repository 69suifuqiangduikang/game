# 架构与模块

> 说明代码如何组织、数据如何流动、每个文件负责什么，以及要加内容时该改哪里。
> 项目刻意保持「零构建、零依赖、经典脚本」：没有打包器、没有 npm 依赖、没有 ES module。

---

## 1. 运行形态

| 项 | 做法 |
| --- | --- |
| 入口 | `index.html`（双击可玩） |
| 脚本 | 11 个普通 `<script src>`，按固定顺序加载，全部挂在全局 `DSC` 命名空间 |
| 样式 | `src/style.css`（单文件，含 HUD 与所有界面） |
| 渲染 | Canvas 2D 绘制战场，DOM 负责 HUD / 面板 / 菜单 |
| 状态 | 全局对象 `DSC.game`（简称 `G`）+ 本局数据 `G.run` |
| 存档 | `localStorage`：`descent.saves.v2`、`descent.meta.v1` |
| 构建 | 无。改完文件刷新页面即生效 |

### 加载顺序

```html
src/util.js      → 工具函数、随机数、通用数学
src/art.js       → 程序化美术（角色、怪物、场景笔触）
src/portrait.js  → 立绘（assets/portraits/*.webp，缺失回退）
src/data.js      → 全部静态数据（职业/技能/技能书/装备/怪物/Boss/事件）
src/tree.js      → 天赋树数据与规则
src/run.js       → 一局的数据模型：生成、商店、结算、存读档
src/skills.js    → 技能施放：校验、消耗、按 type 结算
src/game.js      → 主循环、状态机、战斗、关卡流程、输入桥
src/monsters.js  → 怪物行为、精英动作、死亡触发
src/render.js    → 战场绘制与所有特效绘制
src/ui.js        → DOM 界面、HUD、面板、键鼠绑定
```

> `src/world.js` 仍留在仓库里，但**没有被 `index.html` 引用**，属于早期地图生成器的遗留文件；当前房间由 `game.js` 的 `makeRoom()` 生成、由 `render.js` 绘制。

---

## 2. 文件职责

| 文件 | 行数级别 | 职责 | 对外暴露 |
| --- | --- | --- | --- |
| `util.js` | ~56 | `clamp/lerp/ease/dist/angDiff/mulberry32/hash2/fmt` | `DSC.*` |
| `art.js` | ~1500 | 角色与怪物的程序化绘制、场景纹理、眼睛发光等 | `DSC.art` |
| `portrait.js` | ~150 | 三职业立绘加载与降级 | `DSC.PORTRAITS` |
| `data.js` | ~443 | 唯一静态数据源：`CLASSES/SKILLS/BOOKS/ITEMS/POTIONS/MONSTERS/BOSSES/EVENTS/AFFIXES/ELITE_ACTS/WAVE_THEMES` | `DSC.*` + 派生索引 |
| `tree.js` | ~200 | 三职业天赋树、花费与前置校验 | `DSC.TREES`、`branchSpent/nodeCost/spendError/respecTP` |
| `run.js` | ~542 | 一局数据模型与所有经济/成长计算 | `newRun/genLayer/rollShop/recalc/saveRun/...` |
| `skills.js` | ~460 | 技能施放管线：`canCast → cost → castSkill` 按 `type` 结算 | `DSC.canCast/castSkill/skillAt/skillMult` |
| `game.js` | ~2507 | 主循环、实体更新、伤害结算、关卡流程、输入、调试接口 | `DSC.game`（`G`） |
| `monsters.js` | ~328 | 怪物 AI 扩展、精英专属动作、死亡触发、进化招式 | `DSC.monDeath/eliteAct` |
| `render.js` | ~2220 | 相机、房间、实体、弹道、特效、文字、光照的绘制 | `DSC.Render/D.drawMonsterIcon` |
| `ui.js` | ~1497 | 20 个 DOM 界面、HUD 刷新、面板、键鼠事件 | `DSC.UI` |

### 依赖方向

```
util ← art ← portrait
  ↑
data ← tree ← run ← skills ← game ← monsters
                              ↑
                           render ← ui
```

- **单向**：底层不反向引用上层；`game.js` 不知道 `ui.js` 的内部实现，只通过 `D.UI.show/renderHud/toast` 调用。
- `data.js` 不引用任何运行时状态，纯数据 + 少量派生查询（`MON_MAP`、`SKILL_MAP`、`itemsOf(cls)`）。
- `run.js` 是「一局的真相」：所有属性最终都由 `recalc(run)` 汇总，`game.js` 只读取。

---

## 3. 核心对象

### 3.1 `G`（`DSC.game`）

```js
G = {
  state,          // 'title' | 'select' | 'play' | 'map' | 'shop' | 'event'
                  // | 'loot' | 'interlude' | 'pause' | 'dead' | 'clear' ...
  run, player, room,
  enemies, shots, effects, traps, summons,
  texts, rings, zones,
  cds: {},        // 技能冷却，按技能 id
  boss, bossFight,
  time, dt, cam, zoom,
  mouse, mouseWorld, keys,
  shakeT, shakeA, hitStopT, flashT,
  dmgLog, lastHit, deathInfo,
  aiming, chargeShot, stance
}
```

### 3.2 `G.run`（一局存档的完整状态）

| 字段 | 含义 |
| --- | --- |
| `layer` / `stage` | 当前层（1–7）与层内关（0 起） |
| `cls` | `warrior` / `ranger` / `mage` |
| `level` / `exp` / `expNeed` | 等级与经验 |
| `hp` / `gold` | 当前生命、金币 |
| `talentPoints` / `skillPoints` | 未花费的 TP / SP |
| `tree` | 天赋树投入：`{ nodeId: level }` |
| `talents` | 旧版扁平天赋（仅兼容旧存档） |
| `unlocked` / `skillLv` / `loadout` | 技能解锁、等级、Q/E/F/R 装配 |
| `books` | 已持有技能书 `{ id: level }` |
| `equipment` | 6 槽装备 |
| `curses` | 事件造成的永久修正（`hpPct/spdPct/enemyBuff`） |
| `flags` | 技能书/天赋写入的运行时布尔与数值开关 |
| `stats` | `recalc()` 的产物：最终属性与乘区表 |
| `stages` | 本层已生成的门与类型 |
| `kills` / `elapsed` | 统计 |
| `rng` | 种子随机流（可复现） |

### 3.3 房间与实体

- 房间：26×18 格（Boss 32×22），格 48 px；`arena` 为圆形战斗区（半径 290 / 380，Boss 塌陷可缩到 200）。
- 玩家：圆形碰撞体 `r=16`，包含 `hp/hpMax/res/resMax/st/stMax/atkCd/charge/shield/buffs/dashT/invuln` 等。
- 敌人：`{ kind, mon, x, y, r, hp, max, atk, def, spd, elite, boss, affix[], mv[], windup, cd }`。
- 弹道：`{ x, y, vx, vy, dmg 或 sp, pierce, life, enemy, homing, kind }`；技能弹道用 `sp`（倍率）在命中时结算，普攻用 `dmg`。
- 地面效果：`{ type, x, y, r, dur, t, power/dps, ... }`，由 `render.js` 按 `type` 绘制。

---

## 4. 一帧的生命周期

```
requestAnimationFrame
  └─ G.update(dt)
       ├─ 冷却/增益/体力/资源回复
       ├─ 玩家移动、蓄力、普攻、施法、闪避
       ├─ 敌人 AI（含 monsters.js 的扩展钩子）
       ├─ 弹道、炸弹、地面效果、伤害结算
       ├─ 波次生成 / 清场检测
       └─ 相机跟随
  └─ D.Render(G)        // 战场
  └─ D.UI.renderHud()   // 仅在需要时刷新 DOM
```

关键点：

- 逻辑与渲染分离：`G.update` 不碰 DOM；`ui.js` 只读 `G`。
- 时间以 `dt` 推进，`G.time` 单调递增；暂停时 `G.state !== 'play'`，`update` 不推进战斗。
- 所有持续性效果都存在 `G.effects` 数组里，用 `t/dur` 自增，过期的在 update 末尾统一清理。

---

## 5. 数据流：从静态表到最终伤害

```
data.js 的技能表
   │  取 Lv
   ▼
skills.js  D.skillAt(s, lv)      → 按等级生成副本（半径/持续/数量/控制）
   │  × skillMult(lv)            → 数值成长
   ▼
game.js  G.skillDamage(e, power) → ×(1+技能增伤) ×(1+伤害加成) × defMul
   │  hitEnemy(...)              → 条件增伤 / 护盾 / 打断 / 资源回复
   ▼
killEnemy / damagePlayer        → 奖励、死亡触发、日志
```

属性侧：

```
职业基础 + 装备 flat
   × 天赋/技能书/装备的乘区
   × 等级成长
   → run.stats（recalc 的唯一产物）
   → G.stats() 再叠加临时 buff
```

---

## 6. 存档

| 键 | 内容 |
| --- | --- |
| `descent.saves.v2` | 数组，最多 8 条局内存档，SCHEMA=3 |
| `descent.meta.v1` | 局外统计：runs、totalKills、bestLevel、bestKills、bestByClass、clears、deathBy |

- 写入时机：进入新关、通关结算、商店离开、事件结束、升级、暂停退出。
- 旧档兼容：SCHEMA<3 时把旧版 `talents` 的点数折算成 TP。
- 换机器/换 origin 不会迁移存档；存档不在仓库文件里。

---

## 7. 工具链

| 工具 | 用途 |
| --- | --- |
| `tools/cdp.js` | 启动本机 Chrome、连接 DevTools、执行表达式并截图 |
| `tools/verify.js` | 147 项自检：数据完整性、公式、界面、流程；`--png` 输出截图 |
| `tools/fullrun.js` | 模拟完整一局（自动选门/战斗），验证不会卡死 |
| `tools/audit-books.js` | 校验 30 本技能书的等级数组与效果字段 |
| `tools/boot.js` | 无头启动并等待游戏初始化 |
| `tools/genportrait.js` / `cutout.js` | 生成立绘资源 |
| `tools/legacy/` | 旧版持久化与 UI 测试脚本，路径写死，已过时 |

调试接口（控制台）：

```js
DSC.game.debug.start('mage')        // 开一局
DSC.game.debug.jump(6, 2)           // 跳到第 7 层第 3 关
DSC.game.debug.killAll()            // 清场
DSC.game.debug.tick(600)            // 推进 10 秒逻辑（不依赖 rAF）
DSC.game.debug.give(9999)           // 加金币
DSC.game.debug.skill('m_ray')       // 解锁并升满
DSC.game.debug.bossMove('laser')    // 强制 Boss 出招
```

> 无头 Chrome 会把 `requestAnimationFrame` 节流到约 1 fps，自动化测试必须用 `tick()` 推进，不能等真实时间。

真浏览器脚本示例（路径按本机调整）：

```bash
node tools/cdp.js "file:///E:/dsh-dev/game/index.html" 1500 previews/shot.png /tmp/expr.js
```

`expr.js` 里写要在页面中执行的表达式，例如上面那串 `DSC.game.debug` 调用。

`verify.js` 的 147 项覆盖：标题→选职业→开局的真实点击链路、开局属性与技能、清关进入间隙界面、间隙「角色强化 ↔ 返回」往返、商店购买与装备、战术手册 +1 SP、技能激活与升级、天赋树加点（前置门、大天赋首级 2 点、交叉需两叉、洗点）、蓄力重击 ≥1.8×、6 种精英词缀、Boss 二阶段与招式（弹幕 / 箭雨 / 塌方 / 敌方弹丸命中 / 读条打断）、最终 Boss 与通关 meta、药水与事件、6 槽装备与唯一词条、存档写入。

---

## 8. 扩展指南

| 想加什么 | 改哪里 |
| --- | --- |
| 新技能 | `data.js` 的 `SKILLS` 加条目（`type` 决定结算分支）；如需新表现，在 `render.js` 加 effect 的 `type` 绘制；`ui.js` 的 `SK_ICON` 加字形；`skills.js` 的 `TYPE_SFX` 配音效 |
| 新技能书 | `data.js` 的 `BOOKS` 加 `v:[1级..4级]`；在 `run.js` 的 `recalc/takeBook` 里把效果写进 `flags` 或乘区 |
| 新装备 | `data.js` 的 `ITEMS` 加条目（含 `req` 前置、`tier`、`slot`）；属性会自动进 `recalc` |
| 新怪物 | `data.js` 的 `MONSTERS` 加基础表与 `tiers`；行为钩子在 `monsters.js`（`kind` 或 `mv` 分支） |
| 新 Boss | `data.js` 的 `BOSSES` 加原型与三阶段 `moves`；招式实现在 `game.js` 的 `bossXxx()` 并在 `updateBoss` 里派发 |
| 新事件 | `data.js` 的 `EVENTS` 加选项与 `effect`；结算逻辑在 `run.js` 的 `applyEvent` |
| 新界面 | `index.html` 加 `.screen`，`ui.js` 的 `show()` 注册 id 与刷新函数 |

改完建议跑：

```bash
node tools/verify.js
node tools/audit-books.js
node tools/fullrun.js
```
