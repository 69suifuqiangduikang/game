/* data.js — 全部静态数据表（职业/技能/天赋/技能书/装备/怪物/Boss/事件）
   纯数据，不含逻辑；特殊机制用 flag 标记，由 game.js 解释。 */
(function () {
  var D = (window.DSC = window.DSC || {});

  /* ---------------- 职业 ---------------- */
  D.CLASSES = {
    warrior: {
      key: 'warrior', name: '战士', role: '近战 · 重甲',
      desc: '短扇形近战，护盾与斩杀。用怒气换爆发。',
      hp: 650, atk: 30, ap: 0, def: 8, spd: 205, crit: 0.05, critDmg: 1.5,
      coef: 1.0, res: '怒气', resMax: 100, resRegen: 3, resPerHit: 8,
      basic: 'arc', basicRange: 76, basicArc: 104, basicCd: 0.45
    },
    ranger: {
      key: 'ranger', name: '射手', role: '远程 · 单发',
      desc: '直线弹丸，装备收益最高。被近身就很脆。',
      hp: 520, atk: 28, ap: 0, def: 5, spd: 220, crit: 0.12, critDmg: 1.5,
      coef: 1.35, res: '专注', resMax: 100, resRegen: 4, resPerHit: 10,
      basic: 'shot', basicRange: 455, basicArc: 0, basicCd: 0.42
    },
    mage: {
      key: 'mage', name: '法师', role: '远程 · 法术',
      desc: '法弹偏弱，靠 Q/E/R 与法强装备爆发。',
      hp: 460, atk: 22, ap: 26, def: 4, spd: 160, crit: 0.05, critDmg: 1.5,
      coef: 1.0, res: '法力', resMax: 120, resRegen: 6, resPerHit: 5,
      basic: 'bolt', basicRange: 330, basicArc: 0, basicCd: 0.55
    }
  };

  /* ---------------- 技能 ----------------
     type: nova / arc / dash / buff / shield / dot / shot / trap / chain /
           meteor / beam / zone / summon / blink / stance / execute / ult
     power = Lv1 倍率；每级 +15%。*/
  function S(o) { o.lv = 1; return o; }

  D.SKILLS = [
    /* ===== 战士 · 小技能 ===== */
    S({ id: 'w_whirl', cls: 'warrior', slot: 'small', name: '旋风斩', cost: 20, cd: 8, type: 'nova', power: 1.0, radius: 104, knock: 110, desc: '对周围敌人造成 110% 伤害并击退。' }),
    S({ id: 'w_bash', cls: 'warrior', slot: 'small', name: '盾击', cost: 15, cd: 7, type: 'arc', power: 0.9, range: 120, arc: 90, stun: 0.7, desc: '前方 90° 造成 90% 伤害，眩晕 0.7s。' }),
    S({ id: 'w_charge', cls: 'warrior', slot: 'small', name: '冲锋', cost: 15, cd: 9, type: 'dash', power: 1.0, dist: 280, knock: 200, dr: 0.3, desc: '冲向 280px，撞击造成 100% 伤害，冲锋中减伤 30%。' }),
    S({ id: 'w_warcry', cls: 'warrior', slot: 'small', name: '战吼', cost: 25, cd: 14, type: 'buff', dur: 6, buff: { atkPct: 0.20, basicSplash: 0.30 }, desc: '6s 内攻击 +20%，普攻附带 30% 范围伤害。' }),
    S({ id: 'w_break', cls: 'warrior', slot: 'small', name: '破甲斩', cost: 18, cd: 8, type: 'arc', power: 1.6, range: 105, arc: 90, debuff: { defPct: -0.40, dur: 5 }, desc: '160% 伤害，目标防御 −40%，持续 5s。' }),
    S({ id: 'w_quake', cls: 'warrior', slot: 'small', name: '裂地', cost: 25, cd: 11, type: 'nova', power: 1.3, radius: 180, slow: 0.5, slowDur: 3, desc: '180px 范围 130% 伤害，减速 50%，3s。' }),
    S({ id: 'w_bloodrage', cls: 'warrior', slot: 'small', name: '血怒', cost: 0, hpCost: 0.08, cd: 10, type: 'buff', dur: 5, buff: { dmgPct: 0.30, lifesteal: 0.10 }, desc: '消耗 8% 当前生命，5s 内伤害 +30%、吸血 10%。' }),
    S({ id: 'w_ironwall', cls: 'warrior', slot: 'small', name: '铁壁', cost: 20, cd: 16, type: 'shield', shield: 0.25, dur: 5, desc: '获得 25% 最大生命的护盾，持续 5s。' }),
    S({ id: 'w_axe', cls: 'warrior', slot: 'small', name: '投掷战斧', cost: 12, cd: 6, type: 'shot', power: 1.2, count: 1, speed: 520, range: 320, bleed: 0.2, bleedDur: 3, desc: '320px 直线 120% 伤害，流血 3s（每秒 20%）。' }),
    S({ id: 'w_gust', cls: 'warrior', slot: 'small', name: '疾风步', cost: 10, cd: 10, type: 'buff', dur: 3, buff: { spdPct: 0.40, nextHit: 0.60 }, desc: '3s 移速 +40%，下次普攻 +60%。' }),
    S({ id: 'w_execute', cls: 'warrior', slot: 'small', name: '处决', cost: 25, cd: 12, type: 'arc', power: 1.2, powerLow: 2.5, lowPct: 0.35, range: 110, arc: 90, desc: '对 <35% 生命敌人 250%，否则 120%。' }),
    S({ id: 'w_riposte', cls: 'warrior', slot: 'small', name: '反击姿态', cost: 15, cd: 12, type: 'stance', dur: 2.5, counter: 1.5, desc: '2.5s 内格挡下一次攻击，并反击 150%。' }),

    /* ===== 战士 · 大招 ===== */
    S({ id: 'w_storm', cls: 'warrior', slot: 'ult', name: '剑刃风暴', vis: 'blades', cost: 100, cd: 45, type: 'zone', self: true, dur: 3, tick: 0.5, power: 1.6, radius: 160, spdPct: -0.30, desc: '3s 内每 0.5s 对 160px 造成 160% 伤害，移速 −30%。' }),
    S({ id: 'w_avatar', cls: 'warrior', slot: 'ult', name: '天神下凡', cost: 100, cd: 60, type: 'buff', dur: 8, buff: { dmgPct: 0.40, defPct: 0.30, slowImmune: 1 }, desc: '8s 内伤害 +40%、防御 +30%，免疫减速。' }),
    S({ id: 'w_laststand', cls: 'warrior', slot: 'ult', name: '背水一战', cost: 100, cd: 75, type: 'buff', dur: 5, buff: { undying: 1, atkSpdPct: 0.80 }, healEnd: 0.25, desc: '5s 内不会死亡，攻速 +80%；结束后回复 25% 生命。' }),
    S({ id: 'w_soulcut', cls: 'warrior', slot: 'ult', name: '斩魂', cost: 100, cd: 50, type: 'arc', power: 7.5, range: 130, arc: 70, executePct: 0.20, bossCap: 0.15, desc: '单目标 750%；目标 <20% 生命直接斩杀（Boss 上限 15%）。' }),

    /* ===== 射手 · 小技能 ===== */
    S({ id: 'r_triple', cls: 'ranger', slot: 'small', name: '三连射', cost: 15, cd: 6, type: 'shot', power: 1.5, count: 3, spread: 12, speed: 900, range: 455, desc: '射出 3 支箭，每支 150% 伤害。' }),
    S({ id: 'r_pierce', cls: 'ranger', slot: 'small', name: '穿透箭', cost: 18, cd: 7, type: 'shot', power: 2.7, count: 1, speed: 1100, range: 400, pierce: 99, desc: '直线 400px，穿透所有敌人，270%。' }),
    S({ id: 'r_trap', cls: 'ranger', slot: 'small', name: '束缚陷阱', cost: 20, cd: 12, type: 'trap', power: 1.9, radius: 70, root: 1.5, dur: 6, desc: '放置 6s 陷阱，触发定身 1.5s 并造成 190%。' }),
    S({ id: 'r_backjump', cls: 'ranger', slot: 'small', name: '后跃射击', cost: 12, cd: 8, type: 'dash', back: true, dist: 200, shot: { power: 1.7, count: 2 }, desc: '向后跃 200px，射出 2 支箭各 170%。' }),
    S({ id: 'r_poison', cls: 'ranger', slot: 'small', name: '毒箭', cost: 14, cd: 6, type: 'shot', power: 1.7, count: 1, speed: 900, range: 430, poison: 0.45, poisonDur: 4, desc: '170% 伤害，中毒 4s（每秒 45%）。' }),
    S({ id: 'r_rain', cls: 'ranger', slot: 'small', name: '箭雨', cost: 25, cd: 14, type: 'rain', atCursor: true, dur: 2, tick: 0.33, count: 4, power: 1.15, radius: 120, delay: 0.34, range: 430, desc: '在准心处降下 2s 箭雨：每 0.33s 落下 4 支箭，每支 115%。' }),
    S({ id: 'r_hawk', cls: 'ranger', slot: 'small', name: '鹰眼', cost: 20, cd: 15, type: 'buff', dur: 6, buff: { critAdd: 0.25, critDmgAdd: 0.20 }, desc: '6s 内暴击 +25%、爆伤 +20%。' }),
    S({ id: 'r_blast', cls: 'ranger', slot: 'small', name: '爆裂箭', cost: 22, cd: 10, type: 'shot', power: 2.8, count: 1, speed: 950, range: 420, explode: { radius: 100, power: 1.5 }, desc: '280% 伤害，100px 范围爆炸 150%。' }),
    S({ id: 'r_mark', cls: 'ranger', slot: 'small', name: '标记', cost: 15, cd: 10, type: 'mark', dur: 8, amp: 0.25, desc: '目标受到伤害 +25%，持续 8s。' }),
    S({ id: 'r_sprint', cls: 'ranger', slot: 'small', name: '疾跑', cost: 10, cd: 10, type: 'buff', dur: 3, buff: { spdPct: 0.45, nextHit: 0.50 }, desc: '3s 移速 +45%，下次射击伤害 +50%。' }),
    S({ id: 'r_spread', cls: 'ranger', slot: 'small', name: '散射', cost: 18, cd: 9, type: 'shot', power: 1.15, count: 5, spread: 60, speed: 820, range: 330, desc: '前方 60° 射出 5 支箭，每支 115%。' }),
    S({ id: 'r_shadow', cls: 'ranger', slot: 'small', name: '影袭箭', cost: 20, cd: 12, type: 'blink', dist: 180, shot: { power: 3.4 }, desc: '瞬移 180px 并射出 1 支 340% 的箭。' }),

    /* ===== 射手 · 大招 ===== */
    S({ id: 'r_volley', cls: 'ranger', slot: 'ult', name: '万箭齐发', cost: 100, cd: 55, type: 'rain', atCursor: true, dur: 4, tick: 0.2, count: 3, power: 1.15, radius: 170, range: 560, delay: 0.22, desc: '在准心处降下 4s 箭雨：每 0.2s 落下 3 支箭，每支 115%。' }),
    S({ id: 'r_snipe', cls: 'ranger', slot: 'ult', name: '致命狙击', cost: 100, cd: 45, type: 'shot', power: 17.0, count: 1, speed: 1500, range: 900, pierce: 99, charge: 1, executePct: 0.15, desc: '蓄力 1s，射出 1700% 穿透箭；目标 <15% 生命时斩杀。' }),
    S({ id: 'r_clone', cls: 'ranger', slot: 'ult', name: '影分身', cost: 100, cd: 60, type: 'summon', kind: 'clone', count: 1, dur: 6, shot: { power: 1.4, rate: 0.5 }, desc: '召唤分身 6s，每秒射 2 支 140% 的箭。' }),
    S({ id: 'r_hunt', cls: 'ranger', slot: 'ult', name: '猎杀时刻', cost: 100, cd: 70, type: 'buff', dur: 8, buff: { dmgPct: 0.50, spdPct: 0.25, atkSpdPct: 0.20 }, desc: '8s 内伤害 +50%、移速 +25%、攻速 +20%。' }),

    /* ===== 法师 · 小技能 ===== */
    S({ id: 'm_fireball', cls: 'mage', slot: 'small', name: '火球', cost: 30, cd: 6, type: 'channel', channel: 1.5, power: 3.0, radius: 105, burn: 0.25, burnDur: 3, desc: '原地吟唱 1.5s，在准心炸开 105px 火焰：300% 法强伤害，灼烧 3s（每秒 25%）。' }),
    S({ id: 'm_ice', cls: 'mage', slot: 'small', name: '冰锥', cost: 22, cd: 5, type: 'icefall', power: 0.38, spikes: 5, radius: 120, spikeR: 44, slow: 0.45, slowDur: 3, desc: '在准心落下 5 根冰锥，每根 38% 法强伤害并减速 45%（3s）。' }),
    S({ id: 'm_blink', cls: 'mage', slot: 'small', name: '闪现', cost: 20, cd: 9, type: 'blink', dist: 240, invuln: 0.5, desc: '瞬移 240px，0.5s 无敌。' }),
    S({ id: 'm_missiles', cls: 'mage', slot: 'small', name: '奥术飞弹', cost: 18, cd: 6, type: 'shot', power: 0.55, count: 3, homing: true, speed: 520, range: 380, desc: '3 发追踪弹，每发 55%。' }),
    S({ id: 'm_chain', cls: 'mage', slot: 'small', name: '闪电链', cost: 30, cd: 9, type: 'chain', power: 1.0, count: 3, radius: 180, desc: '弹射 3 个目标，每个 100%。' }),
    S({ id: 'm_frostnova', cls: 'mage', slot: 'small', name: '冰霜新星', cost: 35, cd: 14, type: 'nova', power: 0.9, radius: 180, freeze: 1, desc: '180px 范围 90% 伤害，冻结 1s。' }),
    S({ id: 'm_shield', cls: 'mage', slot: 'small', name: '法力护盾', cost: 25, cd: 15, type: 'shield', shield: 0.20, dur: 6, desc: '获得 20% 最大生命的护盾，6s。' }),
    S({ id: 'm_burn', cls: 'mage', slot: 'small', name: '燃烧', cost: 30, cd: 10, type: 'dot', power: 0.35, dur: 6, radius: 110, desc: '目标灼烧 6s，每秒 35%。' }),
    S({ id: 'm_rift', cls: 'mage', slot: 'small', name: '虚空裂隙', cost: 40, cd: 16, type: 'zone', dur: 2, tick: 0.4, power: 0.24, radius: 110, pull: 220, desc: '220px 区域牵引 2s，共造成 120% 伤害。' }),
    S({ id: 'm_surge', cls: 'mage', slot: 'small', name: '法力涌流', cost: 0, cd: 18, type: 'buff', dur: 6, buff: { apPct: 0.35 }, drain: 5, desc: '6s 内法强 +35%，每秒消耗 5 法力。' }),
    S({ id: 'm_meteor', cls: 'mage', slot: 'small', name: '陨石', cost: 45, cd: 15, type: 'meteor', delay: 1, radius: 120, power: 3.0, desc: '1s 后落下，120px 范围 300% 伤害。' }),
    S({ id: 'm_image', cls: 'mage', slot: 'small', name: '镜像', cost: 30, cd: 20, type: 'summon', kind: 'decoy', count: 1, dur: 5, desc: '分身 5s，吸引敌人仇恨。' }),

    /* ===== 法师 · 大招 ===== */
    S({ id: 'm_blizzard', cls: 'mage', slot: 'ult', name: '暴风雪', cost: 120, cd: 60, type: 'zone', dur: 5, tick: 1, power: 1.0, radius: 200, slow: 0.4, desc: '5s 内 200px 区域每秒 100%，减速 40%。' }),
    S({ id: 'm_ray', cls: 'mage', slot: 'ult', name: '湮灭射线', cost: 120, cd: 55, type: 'beam', dur: 3, dps: 1.9, length: 500, desc: '3s 直线 500px，每秒 190%。' }),
    S({ id: 'm_stop', cls: 'mage', slot: 'ult', name: '时间停止', cost: 120, cd: 90, type: 'stop', dur: 3, bossDur: 1.5, desc: '冻结全场 3s（Boss 1.5s）。' }),
    S({ id: 'm_resonance', cls: 'mage', slot: 'ult', name: '元素共鸣', cost: 120, cd: 75, type: 'buff', dur: 8, buff: { skillDmgPct: 0.60, cdrPct: 0.30 }, desc: '8s 内技能伤害 +60%、冷却 −30%。' })
  ];

  /* ---------------- 天赋（12 × 3 职业，各 3 级） ---------------- */
  function T(cls, id, name, desc, v, stats, flag, max) {
    return { id: id, cls: cls, name: name, desc: desc, v: v, max: max || 3, stats: stats || null, flag: flag || null };
  }
  D.TALENTS = [
    /* 战士 */
    T('warrior', 'w_whirl3', '旋风', '每第 3 次普攻附带 40/60/80% 的 88px 范围伤害', [0.4, 0.6, 0.8], null, 'every3splash'),
    T('warrior', 'w_lowhp', '血怒', '生命 <40% 时伤害 +15/25/35%', [0.15, 0.25, 0.35], null, 'lowhp'),
    T('warrior', 'w_heavy', '重击', '普攻加成 +10/15/20%（只作用于普攻）', [0.10, 0.15, 0.20], { basicBonus: [0.10, 0.15, 0.20] }),
    T('warrior', 'w_pen', '破甲', '普攻无视 15/25/35% 防御', [0.15, 0.25, 0.35], { basicPen: [0.15, 0.25, 0.35] }),
    T('warrior', 'w_knock', '击退', '重击可击退小怪；2 级普攻 50% 概率击退，3 级 100%（大怪免疫）', [1, 2, 3], null, 'knock'),
    T('warrior', 'w_iron', '铁骨', '防御 +15/25/35%', [0.15, 0.25, 0.35], { defPct: [0.15, 0.25, 0.35] }),
    T('warrior', 'w_stack', '战意', '击杀叠 1 层攻速 +3/4/5%，最多 10 层，持续 8s', [0.03, 0.04, 0.05], null, 'killstack'),
    T('warrior', 'w_leech', '嗜血', '击杀回复 1/2/3% 最大生命', [0.01, 0.02, 0.03], null, 'killheal'),
    T('warrior', 'w_spd', '疾行', '移速 +6/10/14%', [0.06, 0.10, 0.14], { spdPct: [0.06, 0.10, 0.14] }),
    T('warrior', 'w_crit', '暴怒', '暴击 +5/8/12%', [0.05, 0.08, 0.12], { critAdd: [0.05, 0.08, 0.12] }),
    T('warrior', 'w_exec', '处刑', '对生命 <30% 的敌人伤害 +15/25/35%', [0.15, 0.25, 0.35], null, 'execbonus'),
    T('warrior', 'w_guard', '坚壁', '受到伤害 −5/8/12%', [0.05, 0.08, 0.12], { dmgTakenPct: [-0.05, -0.08, -0.12] }),

    /* 射手 */
    T('ranger', 'r_multi', '多重箭', '普攻有 20/30/40% 概率射 2 箭', [0.2, 0.3, 0.4], null, 'multishot'),
    T('ranger', 'r_pierce', '穿透', '普攻穿透 1/2/3 个敌人', [1, 2, 3], null, 'basicpierce'),
    T('ranger', 'r_precise', '精准', '暴击 +5/8/12%', [0.05, 0.08, 0.12], { critAdd: [0.05, 0.08, 0.12] }),
    T('ranger', 'r_hunter', '猎手', '对满血敌人伤害 +20/30/40%', [0.2, 0.3, 0.4], null, 'fullhp'),
    T('ranger', 'r_agi', '敏捷', '移速 +6/10/14%，攻速 +4/6/8%', [0.06, 0.10, 0.14], { spdPct: [0.06, 0.10, 0.14], atkSpdPct: [0.04, 0.06, 0.08] }),
    T('ranger', 'r_poison', '连爆', '每第 5/3/1 次普攻，那一箭额外引发小范围爆炸（爆炸 = 该箭伤害的 20/30/40%，可暴击）', [5, 3, 1], { miniblastDmg: [0.2, 0.3, 0.4] }, 'miniblast'),
    T('ranger', 'r_eye', '鹰眼', '射程 +10/15/20%', [0.10, 0.15, 0.20], { rangePct: [0.10, 0.15, 0.20] }),
    T('ranger', 'r_dodge', '轻步', '闪避 +5/8/12%', [0.05, 0.08, 0.12], { dodge: [0.05, 0.08, 0.12] }),
    T('ranger', 'r_chain', '连射', '每第 4 次普攻额外射 1 箭，60/80/100%', [0.6, 0.8, 1.0], null, 'every4shot'),
    T('ranger', 'r_weak', '弱点', '爆伤 +20/30/40%', [0.20, 0.30, 0.40], { critDmgAdd: [0.20, 0.30, 0.40] }),
    T('ranger', 'r_gold', '拾荒', '金币 +15/25/35%', [0.15, 0.25, 0.35], { goldPct: [0.15, 0.25, 0.35] }),
    T('ranger', 'r_survive', '生存', '生命 +8/12/16%', [0.08, 0.12, 0.16], { hpPct: [0.08, 0.12, 0.16] }),

    /* 法师 */
    T('mage', 'm_chargeSpd', '疾咏', '重击蓄力时移速衰减 50/40/30/20%（基础 60%）', [0.5, 0.4, 0.3, 0.2], { chargeSpdPct: [0.5, 0.4, 0.3, 0.2] }, null, 4),
    T('mage', 'm_arcane', '奥术精通', '法强 +10/18/25%', [0.10, 0.18, 0.25], { apPct: [0.10, 0.18, 0.25] }),
    T('mage', 'm_burnhit', '灼烧', '普攻附烧 3s，每秒 12/18/25%', [0.12, 0.18, 0.25], null, 'basicburn'),
    T('mage', 'm_cold', '冰冷', '普攻减速 15/25/35%，持续 2s', [0.15, 0.25, 0.35], null, 'basicslow'),
    T('mage', 'm_mana', '法力泉', '每秒回蓝 +2/4/6', [2, 4, 6], { resRegenAdd: [2, 4, 6] }),
    T('mage', 'm_curse', '咒术', '技能冷却 −6/10/14%', [0.06, 0.10, 0.14], { cdrPct: [0.06, 0.10, 0.14] }),
    T('mage', 'm_elem', '元素亲和', '技能伤害 +8/12/16%', [0.08, 0.12, 0.16], { skillDmgPct: [0.08, 0.12, 0.16] }),
    T('mage', 'm_ward', '护体', '受到伤害 −5/8/12%', [0.05, 0.08, 0.12], { dmgTakenPct: [-0.05, -0.08, -0.12] }),
    T('mage', 'm_fast', '快速施法', '攻速 +8/12/16%', [0.08, 0.12, 0.16], { atkSpdPct: [0.08, 0.12, 0.16] }),
    T('mage', 'm_crit', '暴击施法', '暴击 +5/8/12%', [0.05, 0.08, 0.12], { critAdd: [0.05, 0.08, 0.12] }),
    T('mage', 'm_pen', '穿透', '技能无视 10/18/25% 防御', [0.10, 0.18, 0.25], { spellPen: [0.10, 0.18, 0.25] }),
    T('mage', 'm_exp', '灵光', '经验 +8/14/20%', [0.08, 0.14, 0.20], { expPct: [0.08, 0.14, 0.20] }),
    T('mage', 'm_shield', '秘法盾', '每 25/20/15s 获得 8/12/16% 最大生命的护盾', [8, 12, 16], null, 'autoshield')
  ];

  /* ---------------- 技能书（每职业 10 本 × 4 级） ---------------- */
  function B(cls, id, name, desc, v, stats, flag) {
    return { id: id, cls: cls, name: name, desc: desc, v: v, max: 4, stats: stats || null, flag: flag || null };
  }
  D.BOOKS = [
    /* 战士 */
    B('warrior', 'b_def', '防御术', '免伤 5/8/15/20%', [0.05, 0.08, 0.15, 0.20], { dmgTakenPct: [-0.05, -0.08, -0.15, -0.20] }),
    B('warrior', 'b_leech', '物理吸血', '普攻与技能吸血 5/8/12/17%', [0.05, 0.08, 0.12, 0.17], { lifesteal: [0.05, 0.08, 0.12, 0.17] }),
    B('warrior', 'b_thorn', '荆棘术', '反伤 12/18/25/35%', [0.12, 0.18, 0.25, 0.35], { thorns: [0.12, 0.18, 0.25, 0.35] }),
    B('warrior', 'b_fury', '狂战之血', '攻速 +10/15/22/30%，受到伤害 +5%', [0.10, 0.15, 0.22, 0.30], { atkSpdPct: [0.10, 0.15, 0.22, 0.30] }, 'fury'),
    B('warrior', 'b_desperate', '破釜沉舟', '生命 <30% 时伤害 +30/45/60/80%', [0.30, 0.45, 0.60, 0.80], null, 'desperate'),
    B('warrior', 'b_shieldwall', '盾墙', '每 12/10/8/6s 格挡一次 40% 伤害', [12, 10, 8, 6], null, 'shieldwall'),
    B('warrior', 'b_boil', '战意沸腾', '击杀叠 1 层 +3% 伤害，最多 5/8/12/15 层', [5, 8, 12, 15], null, 'boil'),
    B('warrior', 'b_giant', '巨人杀手', '对精英与 Boss 伤害 +12/18/26/35%', [0.12, 0.18, 0.26, 0.35], null, 'giant'),
    B('warrior', 'b_exec', '处决者', '对 <25% 生命敌人伤害 +25/40/55/75%', [0.25, 0.40, 0.55, 0.75], null, 'executioner'),
    B('warrior', 'b_regen', '回春', '每秒回复 0.2/0.3/0.4/0.5% 最大生命', [0.002, 0.003, 0.004, 0.005], { regenPct: [0.002, 0.003, 0.004, 0.005] }),

    /* 射手 */
    B('ranger', 'b_arrow', '箭矢精通', '普攻加成 +8/14/22/30%', [0.08, 0.14, 0.22, 0.30], { basicBonus: [0.08, 0.14, 0.22, 0.30] }),
    B('ranger', 'b_trap', '陷阱大师', '陷阱伤害与范围 +30/50/80/120%', [0.30, 0.50, 0.80, 1.20], null, 'trapmaster'),
    B('ranger', 'b_multi', '多重射击', '每次普攻额外 1 箭，单发 −25/20/15/10%', [0.25, 0.20, 0.15, 0.10], null, 'multishotbook'),
    B('ranger', 'b_weak', '弱点洞察', '暴击 +6/10/15/22%', [0.06, 0.10, 0.15, 0.22], { critAdd: [0.06, 0.10, 0.15, 0.22] }),
    B('ranger', 'b_mark', '猎人印记', '被标记目标死亡时爆炸 80/120/170/240%', [0.80, 1.20, 1.70, 2.40], null, 'markboom'),
    B('ranger', 'b_wind', '疾风', '移速 +10/16/24/34%，攻速 +5/8/12/18%', [0.10, 0.16, 0.24, 0.34], { spdPct: [0.10, 0.16, 0.24, 0.34], atkSpdPct: [0.05, 0.08, 0.12, 0.18] }),
    B('ranger', 'b_ammo', '弹药节约', '技能冷却 −8/14/20/28%', [0.08, 0.14, 0.20, 0.28], { cdrPct: [0.08, 0.14, 0.20, 0.28] }),
    B('ranger', 'b_head', '爆头', '爆伤 +25/40/60/85%', [0.25, 0.40, 0.60, 0.85], { critDmgAdd: [0.25, 0.40, 0.60, 0.85] }),
    B('ranger', 'b_instinct', '生存本能', '闪避 +5/8/12/18%', [0.05, 0.08, 0.12, 0.18], { dodge: [0.05, 0.08, 0.12, 0.18] }),
    B('ranger', 'b_track', '追踪', '对 250px 外敌人伤害 +15/25/35/50%', [0.15, 0.25, 0.35, 0.50], null, 'far'),

    /* 法师 */
    B('mage', 'b_spellvamp', '法术吸血', '技能吸血 5/8/12/17%', [0.05, 0.08, 0.12, 0.17], { spellLifesteal: [0.05, 0.08, 0.12, 0.17] }),
    B('mage', 'b_burst', '元素爆发', '技能伤害 +10/16/24/34%', [0.10, 0.16, 0.24, 0.34], { skillDmgPct: [0.10, 0.16, 0.24, 0.34] }),
    B('mage', 'b_cdr', '冷却缩减', '技能冷却 −8/13/19/26%', [0.08, 0.13, 0.19, 0.26], { cdrPct: [0.08, 0.13, 0.19, 0.26] }),
    B('mage', 'b_mana', '法力上限', '法力上限 +20/35/55/80%', [0.20, 0.35, 0.55, 0.80], { resPct: [0.20, 0.35, 0.55, 0.80] }),
    B('mage', 'b_spread', '灼烧扩散', '灼烧目标死亡后蔓延 120/160/220/300px', [120, 160, 220, 300], null, 'burnspread'),
    B('mage', 'b_frost', '冰霜之心', '减速目标受到伤害 +10/15/20/28%', [0.10, 0.15, 0.20, 0.28], null, 'frostamp'),
    B('mage', 'b_echo', '咒术回响', '技能有 8/12/17/24% 概率二次施放（50% 效果）', [0.08, 0.12, 0.17, 0.24], null, 'echo'),
    B('mage', 'b_overload', '奥术过载', '伤害 +15/22/30/40%，耗蓝 +20%', [0.15, 0.22, 0.30, 0.40], null, 'overload'),
    B('mage', 'b_shieldup', '护盾强化', '护盾效果 +25/40/60/85%', [0.25, 0.40, 0.60, 0.85], { shieldPct: [0.25, 0.40, 0.60, 0.85] }),
    B('mage', 'b_twist', '时间扭曲', '技能命中减速 15/22/30/40%，持续 1.5s', [0.15, 0.22, 0.30, 0.40], null, 'twist')
  ];

  /* ---------------- 装备（6 槽：weapon/armor/helm/boots/trinket×2） ---------------- */
  function I(o) { o.max = 1; return o; }
  D.ITEMS = [
    /* 战士 */
    I({ id: 'w_sword1', cls: 'warrior', name: '铁剑', slot: 'weapon', tier: 1, price: 60, stats: { atk: 10, basicBonus: 0.04 } }),
    I({ id: 'w_sword2', cls: 'warrior', name: '巨剑', slot: 'weapon', tier: 2, price: 260, stats: { atk: 35, basicBonus: 0.08 }, req: ['w_sword1'] }),
    I({ id: 'w_sword3', cls: 'warrior', name: '破军', slot: 'weapon', tier: 3, price: 900, stats: { atk: 90, basicBonus: 0.12 }, req: ['w_sword2'], flag: 'lowhp20' }),
    I({ id: 'w_belt1', cls: 'warrior', name: '力量腰带', slot: 'trinket', tier: 1, price: 80, stats: { hp: 150 } }),
    I({ id: 'w_armor1', cls: 'warrior', name: '锁子甲', slot: 'armor', tier: 1, price: 90, stats: { def: 8 } }),
    I({ id: 'w_armor2', cls: 'warrior', name: '板甲', slot: 'armor', tier: 2, price: 240, stats: { def: 18, hp: 120 }, req: ['w_armor1'] }),
    I({ id: 'w_armor3', cls: 'warrior', name: '龙鳞甲', slot: 'armor', tier: 3, price: 680, stats: { def: 40, hp: 300 }, req: ['w_armor2'], flag: 'reflect10' }),
    I({ id: 'w_boot1', cls: 'warrior', name: '战靴', slot: 'boots', tier: 1, price: 70, stats: { spdPct: 0.08 } }),
    I({ id: 'w_boot2', cls: 'warrior', name: '疾风靴', slot: 'boots', tier: 2, price: 260, stats: { spdPct: 0.15 }, req: ['w_boot1'], flag: 'dashcd' }),
    I({ id: 'w_amulet1', cls: 'warrior', name: '护心镜', slot: 'trinket', tier: 2, price: 220, stats: {}, req: ['w_armor1'], flag: 'block50' }),
    I({ id: 'w_heart1', cls: 'warrior', name: '泰坦之心', slot: 'trinket', tier: 3, price: 800, stats: { hp: 600 }, req: ['w_armor2', 'w_belt1'], flag: 'regen1' }),
    I({ id: 'w_rageheart', cls: 'warrior', name: '血魔之怒', slot: 'trinket', tier: 3, price: 720, stats: { hp: 400, atk: 45 }, req: ['w_sword2', 'w_belt1'], flag: 'lowshield' }),

    /* 射手 */
    I({ id: 'r_bow1', cls: 'ranger', name: '短弓', slot: 'weapon', tier: 1, price: 60, stats: { atk: 8, atkSpdPct: 0.05, basicBonus: 0.06 } }),
    I({ id: 'r_bow2', cls: 'ranger', name: '长弓', slot: 'weapon', tier: 2, price: 250, stats: { atk: 28, rangePct: 0.10, basicBonus: 0.10 }, req: ['r_bow1'] }),
    I({ id: 'r_bow3', cls: 'ranger', name: '风行者', slot: 'weapon', tier: 3, price: 760, stats: { atk: 50, atkSpdPct: 0.20, basicBonus: 0.16 }, req: ['r_bow2', 'r_boot1'], flag: 'double25' }),
    I({ id: 'r_bow4', cls: 'ranger', name: '饮血之弓', slot: 'weapon', tier: 3, price: 780, stats: { atk: 55, basicBonus: 0.12, basicLifesteal: 0.09 }, req: ['r_bow2', 'r_amulet2'] }),
    I({ id: 'r_armor1', cls: 'ranger', name: '皮甲', slot: 'armor', tier: 1, price: 70, stats: { hp: 100 } }),
    I({ id: 'r_armor2', cls: 'ranger', name: '游侠外套', slot: 'armor', tier: 2, price: 240, stats: { hp: 180, spdPct: 0.08 }, req: ['r_armor1'] }),
    I({ id: 'r_armor3', cls: 'ranger', name: '影舞者', slot: 'armor', tier: 3, price: 720, stats: { dodge: 0.15, spdPct: 0.15 }, req: ['r_armor2'], flag: 'stealthkill' }),
    I({ id: 'r_boot1', cls: 'ranger', name: '羽靴', slot: 'boots', tier: 1, price: 80, stats: { spdPct: 0.06 } }),
    I({ id: 'r_boot2', cls: 'ranger', name: '疾风靴', slot: 'boots', tier: 2, price: 240, stats: { spdPct: 0.12 }, req: ['r_boot1'] }),
    I({ id: 'r_amulet2', cls: 'ranger', name: '猎手护符', slot: 'trinket', tier: 2, price: 260, stats: { critAdd: 0.08 } }),
    I({ id: 'r_amulet3', cls: 'ranger', name: '鹰眼吊坠', slot: 'trinket', tier: 3, price: 700, stats: { critAdd: 0.15, critDmgAdd: 0.25 }, req: ['r_amulet2'] }),
    I({ id: 'r_vial', cls: 'ranger', name: '剧毒瓶', slot: 'trinket', tier: 2, price: 300, stats: {}, flag: 'poisonhit' }),
    I({ id: 'r_quiver', cls: 'ranger', name: '穿甲箭袋', slot: 'trinket', tier: 3, price: 650, stats: { basicPen: 0.20 }, req: ['r_vial'], flag: 'pierce1' }),

    /* 法师 */
    I({ id: 'm_staff1', cls: 'mage', name: '木杖', slot: 'weapon', tier: 1, price: 60, stats: { ap: 10 } }),
    I({ id: 'm_staff2', cls: 'mage', name: '水晶杖', slot: 'weapon', tier: 2, price: 250, stats: { ap: 30, skillDmgPct: 0.08 }, req: ['m_staff1'] }),
    I({ id: 'm_staff3', cls: 'mage', name: '大法师之杖', slot: 'weapon', tier: 3, price: 800, stats: { ap: 65 }, req: ['m_staff2'], flag: 'freecast15' }),
    I({ id: 'm_robe1', cls: 'mage', name: '法袍', slot: 'armor', tier: 1, price: 70, stats: { hp: 80, ap: 5 } }),
    I({ id: 'm_robe2', cls: 'mage', name: '秘法长袍', slot: 'armor', tier: 2, price: 240, stats: { hp: 150, ap: 15 }, req: ['m_robe1'] }),
    I({ id: 'm_robe3', cls: 'mage', name: '星界法袍', slot: 'armor', tier: 3, price: 740, stats: { hp: 250, ap: 30 }, req: ['m_robe2'], flag: 'manashield' }),
    I({ id: 'm_hat1', cls: 'mage', name: '法师帽', slot: 'helm', tier: 1, price: 70, stats: { resMax: 20 } }),
    I({ id: 'm_hat2', cls: 'mage', name: '智慧之冠', slot: 'helm', tier: 2, price: 250, stats: { resMax: 40, cdrPct: 0.08 }, req: ['m_hat1'] }),
    I({ id: 'm_gem', cls: 'mage', name: '蓝宝石', slot: 'trinket', tier: 2, price: 260, stats: { resRegenPct: 0.50 } }),
    I({ id: 'm_heart', cls: 'mage', name: '奥术之心', slot: 'trinket', tier: 3, price: 780, stats: { apPct: 0.20, critAdd: 0.10 }, req: ['m_hat2'] }),
    I({ id: 'm_tome', cls: 'mage', name: '燃烧法典', slot: 'trinket', tier: 3, price: 700, stats: {}, req: ['m_gem'], flag: 'burndmg50' }),
    I({ id: 'm_orb', cls: 'mage', name: '冰霜宝珠', slot: 'trinket', tier: 2, price: 280, stats: {}, flag: 'slow50' })
  ];

  D.SLOTS = ['weapon', 'armor', 'helm', 'boots', 'trinket', 'trinket'];
  D.SLOT_NAME = { weapon: '武器', armor: '护甲', helm: '头盔', boots: '靴子', trinket: '饰品' };

  D.POTIONS = [
    { id: 'p_hp', name: '回血药', price: 40, desc: '回复 35% 最大生命', flag: 'hp' },
    { id: 'p_mana', name: '法力药', price: 35, desc: '回复 40% 资源', flag: 'mana' },
    { id: 'p_shield', name: '护盾卷轴', price: 80, desc: '获得 25% 最大生命护盾，8s', flag: 'shield' },
    { id: 'p_power', name: '力量药剂', price: 60, desc: '本关内攻击 +15%', flag: 'power' },
    { id: 'p_book', name: '技能书机会', price: 350, desc: '触发一次技能书选择', flag: 'book' }
  ];

  /* ---------------- 精英词缀 ---------------- */
  D.AFFIXES = [
    { id: 'rage', name: '狂暴', color: '#ff7a5c', desc: '攻击 +35%' },
    { id: 'shield', name: '护盾', color: '#7fd0ff', desc: '额外 25% 生命的护盾' },
    { id: 'split', name: '分裂', color: '#c58bff', desc: '死亡时分裂成两只小怪' },
    { id: 'leech', name: '吸取', color: '#7ce0a0', desc: '造成伤害时回复 30%' },
    { id: 'thorn', name: '荆棘', color: '#f0c060', desc: '反弹 20% 近战伤害' },
    { id: 'frost', name: '霜寒', color: '#9fd6ff', desc: '命中使玩家减速 30%' }
  ];
  D.AFFIX_MAP = {}; D.AFFIXES.forEach(function (a) { D.AFFIX_MAP[a.id] = a; });

  /* ---------------- 怪物 ---------------- */
  /* hp/atk/def 为基准倍率，速度 px/s */
  D.MONSTERS = [
    { id: 'slime', name: '绿史莱姆', hp: 1.0, atk: 1.0, def: 1.0, spd: 60, r: 14, kind: 'melee', windup: 0.8, cd: 1.6, color: '#4f9e5c',
      tag: '近战 · 蓄力', desc: '坑道里最常见的软体生物。贴近后蓄力 0.8s 才扑咬，蓄力时脚下会亮起红圈——走出圈外就能让它扑空。' },
    { id: 'slime2', name: '黄史莱姆', hp: 0.8, atk: 0.8, def: 0.8, spd: 88, r: 13, kind: 'bomber', windup: 0.5, boom: 74, color: '#d8a93b',
      tag: '远程 · 炸弹', desc: '不会咬人，但会隔着距离往你脚下抛炸弹（1.25s 引信）。死亡后原地留下 1.5s 引信，爆炸不分敌我——别在怪堆里杀它。' },
    { id: 'skeleton', name: '骷髅战士', hp: 1.3, atk: 1.2, def: 1.0, spd: 84, r: 13, kind: 'melee', windup: 0.6, cd: 1.5, color: '#cfc8b6',
      tag: '近战 · 扇形', desc: '起手 0.6s 后正面扇形劈砍，起手瞬间会锁定朝向。层数越深抬手越快，绕到背后就能躲开。' },
    { id: 'archer', name: '骷髅弓手', hp: 0.9, atk: 1.1, def: 0.8, spd: 70, r: 12, kind: 'ranged', windup: 0.9, cd: 2.0, range: 320, color: '#c8bfa6',
      tag: '远程 · 直线', desc: '始终保持距离拉弓，箭矢直线飞行、可以走位躲开。被近身时非常脆弱，优先冲脸。' },
    { id: 'bat', name: '蝙蝠', hp: 0.6, atk: 0.7, def: 0.5, spd: 130, r: 10, kind: 'erratic', windup: 0.35, cd: 1.1, color: '#7a5c86',
      tag: '突进 · 飘忽', desc: '速度极快、轨迹飘忽，血量很低。容易越过前排贴脸，用范围技能一次清掉。' },
    { id: 'gargoyle', name: '石像鬼', hp: 2.2, atk: 1.3, def: 2.0, spd: 45, r: 17, kind: 'tank', windup: 0.8, cd: 1.8, frontDR: 0.5, color: '#6d7480',
      tag: '重甲 · 正面减伤', desc: '石壳让它正面减伤 50%，硬得离谱。绕到侧后方再打，或者用控制技能定住。' },
    { id: 'corpse', name: '腐尸', hp: 1.1, atk: 1.0, def: 0.9, spd: 55, r: 14, kind: 'melee', windup: 0.7, cd: 1.7, deathGas: 1, color: '#6f8a5e',
      tag: '近战 · 毒气', desc: '移动缓慢，但死亡时会在原地释放毒气，站在里面会持续掉血。杀完记得挪步。' },
    { id: 'warlock', name: '邪术师', hp: 0.9, atk: 1.0, def: 0.7, spd: 60, r: 13, kind: 'support', windup: 0.6, cd: 6, color: '#8a5a9c',
      tag: '辅助 · 护盾', desc: '不近战，会远远给同伴套护盾、拖延你的清场速度。留到最后会很难受，优先点掉。' },
    { id: 'shield', name: '盾卫', hp: 1.6, atk: 1.1, def: 1.4, spd: 50, r: 15, kind: 'tank', windup: 0.75, cd: 1.9, frontBlock: 0.7, color: '#8a7a55',
      tag: '重甲 · 正面格挡', desc: '正面格挡 70% 伤害，正面硬刚几乎打不动。用控制、绕后，或者干脆先清别的。' },
    { id: 'burster', name: '自爆虫', hp: 0.5, atk: 1.5, def: 0.5, spd: 150, r: 11, kind: 'burster', windup: 0.4, boom: 70, color: '#c25b3a',
      tag: '自爆 · 高速', desc: '高速冲脸，靠近后引爆自己，死亡也会炸。远程点掉，别让它贴到身上。' }
  ];

  /* ---------------- Boss 原型 ---------------- */
  D.BOSSES = [
    { id: 'fallen', name: '堕甲者', hpMul: 12, atkMul: 1.6, defAdd: 12,
      phases: [
        { at: 1.0, moves: ['slam'] },
        { at: 0.6, moves: ['slam', 'charge'] },
        { at: 0.3, moves: ['slam', 'charge', 'summon'] }
      ] },
    { id: 'bonelord', name: '白骨领主', hpMul: 12, atkMul: 1.6, defAdd: 12,
      phases: [
        { at: 1.0, moves: ['bonefan'] },
        { at: 0.6, moves: ['bonefan', 'summon'] },
        { at: 0.3, moves: ['bonefan', 'summon', 'rain'] }
      ] },
    { id: 'abyss', name: '深渊法师', hpMul: 12, atkMul: 1.6, defAdd: 12,
      phases: [
        { at: 1.0, moves: ['homing'] },
        { at: 0.6, moves: ['homing', 'blink'] },
        { at: 0.3, moves: ['homing', 'blink', 'bullet'] }
      ] },
    { id: 'colossus', name: '巨像', hpMul: 12, atkMul: 1.6, defAdd: 12,
      phases: [
        { at: 1.0, moves: ['quake'] },
        { at: 0.6, moves: ['quake', 'laser'] },
        { at: 0.3, moves: ['quake', 'laser', 'collapse'] }
      ] }
  ];

  /* ---------------- 事件 ---------------- */
  D.EVENTS = [
    { id: 'blood', name: '血祭祭坛', desc: '石台上刻着交换的条款。献祭生命，换取力量。',
      options: [
        { label: '献祭 30% 最大生命', effect: 'blood_altar', cost: 'hp30' },
        { label: '离开', effect: 'leave' }
      ] },
    { id: 'gambler', name: '赌徒', desc: '戴兜帽的人摇着骰子：「押 200，试试运气。」',
      options: [
        { label: '押 200 金', effect: 'gamble', cost: 'gold200' },
        { label: '离开', effect: 'leave' }
      ] },
    { id: 'smith', name: '铁匠', desc: '炉火正旺。他可以升级装备，也可以把装备熔成战技。',
      options: [
        { label: '花 250 金升级装备', effect: 'smith_upgrade', cost: 'gold250' },
        { label: '熔掉一件装备换 1 技能点', effect: 'smith_melt' },
        { label: '离开', effect: 'leave' }
      ] },
    { id: 'spring', name: '泉水', desc: '泉水泛着微光。喝下去会改变身体。',
      options: [
        { label: '回复 50% 生命', effect: 'spring_heal' },
        { label: '最大生命 +8%，移速 −10%', effect: 'spring_power' },
        { label: '离开', effect: 'leave' }
      ] },
    { id: 'chest', name: '诅咒宝箱', desc: '箱盖上缠着锁链，锁链在滴血。',
      options: [
        { label: '打开：300 金 + 技能书，但 −18% 生命且下关敌人 +15%', effect: 'cursed_chest' },
        { label: '离开', effect: 'leave' }
      ] },
    { id: 'arena', name: '训练场', desc: '空荡的训练场，木桩上钉着一张契约。',
      options: [
        { label: '重置天赋', effect: 'reset_talents' },
        { label: '获得 1 技能点，最大生命 −12%', effect: 'train_cost' },
        { label: '离开', effect: 'leave' }
      ] }
  ];

  /* ---------------- 索引 ---------------- */
  D.SKILL_MAP = {}; D.SKILLS.forEach(function (s) { D.SKILL_MAP[s.id] = s; });
  D.TALENT_MAP = {}; D.TALENTS.forEach(function (t) { D.TALENT_MAP[t.id] = t; });
  D.BOOK_MAP = {}; D.BOOKS.forEach(function (b) { D.BOOK_MAP[b.id] = b; });
  D.ITEM_MAP = {}; D.ITEMS.forEach(function (i) { D.ITEM_MAP[i.id] = i; });
  D.SKILL_SCALE = 1.85;   /* 技能相对普攻的全局倍率，调技能手感改这里 */
  D.MON_MAP = {}; D.MONSTERS.forEach(function (m) { D.MON_MAP[m.id] = m; });
  D.EVENT_MAP = {}; D.EVENTS.forEach(function (e) { D.EVENT_MAP[e.id] = e; });

  D.skillsOf = function (cls, slot) {
    return D.SKILLS.filter(function (s) { return s.cls === cls && (!slot || s.slot === slot); });
  };
  D.talentsOf = function (cls) {
    return D.TALENTS.filter(function (t) { return t.cls === cls; });
  };
  D.booksOf = function (cls) {
    return D.BOOKS.filter(function (b) { return b.cls === cls; });
  };
  D.itemsOf = function (cls) {
    return D.ITEMS.filter(function (i) { return i.cls === cls; });
  };
})();
