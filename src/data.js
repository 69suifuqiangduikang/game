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
      coef: 1.0, res: '怒气', resMax: 150, resRegen: 5, resPerHit: 8,
      basic: 'arc', basicRange: 88, basicArc: 104, basicCd: 0.9,
      stamina: 100, heavyCost: 35, dashCost: 10,
      chargeMax: 0.55, chargeSlow: 0.50, recovery: 0.15, heavyRange: 106, heavyArc: 120, heavyKnock: 120
    },
    ranger: {
      key: 'ranger', name: '射手', role: '远程 · 单发',
      desc: '直线弹丸，装备收益最高。被近身就很脆。',
      hp: 520, atk: 28, ap: 0, def: 5, spd: 220, crit: 0.12, critDmg: 1.5,
      coef: 1.35, res: '专注', resMax: 100, resRegen: 5, resPerHit: 10,
      basic: 'shot', basicRange: 455, basicArc: 0, basicCd: 0.7,
      stamina: 100, heavyCost: 30, dashCost: 15,
      chargeMax: 0.45, chargeSlow: 0.35, recovery: 0.10
    },
    mage: {
      key: 'mage', name: '法师', role: '远程 · 法术',
      desc: '法弹偏弱，靠 Q/E/R 与法强装备爆发。',
      hp: 460, atk: 22, ap: 26, def: 4, spd: 160, crit: 0.05, critDmg: 1.5,
      coef: 1.0, res: '法力', resMax: 120, resRegen: 6, resPerHit: 5,
      basic: 'bolt', basicRange: 330, basicArc: 0, basicCd: 1.0,
      stamina: 100, heavyCost: 15, dashCost: 25,
      chargeMax: 0.75, chargeSlow: 0.60, recovery: 0.10
    }
  };

  /* ---------------- 技能 ----------------
     type: nova / arc / dash / buff / shield / dot / shot / trap / chain /
           meteor / beam / zone / summon / blink / stance / execute / ult
     power = Lv1 倍率；每级 +15%。*/
  function S(o) { o.lv = 1; return o; }

  /* ---------------- 技能等级成长 ----------------
     规则见 docs/skill-growth-design.md：伤害/数值 ×(1+grow·g)（grow 默认 0.15），
     半径 ×(1+0.06g)，持续/控制/位移 ×(1+0.05g)，数量 +floor(g/2)（仅 count>1）。
     运行期（skills.js）与面板（ui.js）都从这里取，避免两套公式漂移。 */
  D.skillMult = function (sk, lv) {
    var grow = (sk && typeof sk.grow === 'number') ? sk.grow : 0.15;
    return 1 + grow * ((lv || 1) - 1);
  };
  D.skillAt = function (sk, lv) {
    lv = lv || 1;
    var g = lv - 1;
    if (!sk || g <= 0) return sk;
    var s = Object.assign({}, sk);
    if (s.radius) s.radius = Math.round(s.radius * (1 + 0.06 * g));
    if (s.dur) s.dur = +(s.dur * (1 + 0.05 * g)).toFixed(2);
    if (s.count && s.count > 1) s.count = s.count + Math.floor(g / 2);
    if (s.spikes) s.spikes = s.spikes + g; // 冰锥：每级 +1 根，抵消范围变大带来的密度下降
    ['stun', 'freeze', 'root', 'slowDur', 'bossDur', 'invuln', 'dist'].forEach(function (k) {
      if (s[k]) s[k] = +(s[k] * (1 + 0.05 * g)).toFixed(2);
    });
    // 条件护盾走独立成长：盾击 +2.5% 当前生命/级，冰霜新星 +25% 法强/级
    if (s.shieldIfCur) s.shieldIfCur = +(s.shieldIfCur + 0.025 * g).toFixed(3);
    if (s.shieldAp) s.shieldAp = +(s.shieldAp + 0.25 * g).toFixed(2);
    return s;
  };

  D.SKILLS = [
    /* ===== 战士 · 小技能 ===== */
    S({ id: 'w_whirl', cls: 'warrior', slot: 'small', mode: 'self', name: '旋风斩', cost: 0, gainRes: 5, cd: 8, type: 'nova', power: 2.8, radius: 120, knock: 90, desc: '以自身为圆心 120px 全向 280% 伤害并击退；每命中 1 个敌人回 8 怒气。' }),
    S({ id: 'w_bash', cls: 'warrior', slot: 'small', mode: 'cone', name: '盾击', cost: 0, gainRes: 5, cd: 7, type: 'arc', power: 3.2, range: 130, arc: 100, stun: 0.6, shieldIf: 1, shieldIfCur: 0.20, desc: '前方 100°/130px 320% 伤害，眩晕 0.6s；命中时获得 20% 当前生命的护盾（每级 +2.5%）。' }),
    S({ id: 'w_charge', cls: 'warrior', slot: 'small', mode: 'dir', name: '冲锋', cost: 0, gainRes: 5, cd: 9, type: 'dash', power: 3.0, dist: 280, knock: 200, dr: 0.3, endR: 70, desc: '朝准心冲锋 280px，沿途 300% 伤害并击退；冲锋中减伤 30%。' }),
    S({ id: 'w_warcry', instant: true, cls: 'warrior', slot: 'small', mode: 'self', name: '战吼', cost: 0, gainRes: 5, cd: 14, type: 'buff', dur: 6, buff: { atkPct: 0.25, basicSplash: 0.40 }, killExtend: 0.5, killExtendMax: 2, vis: { aura: '#ff9a3c', eyes: '#ffc36a' }, desc: '6s 内攻击 +25%，普攻附带 40% 溅射；击杀延长 0.5s（最多 +2s）。' }),
    S({ id: 'w_break', cls: 'warrior', slot: 'small', mode: 'cone', name: '破甲斩', cost: 0, gainRes: 5, cd: 8, type: 'arc', power: 3.8, range: 105, arc: 90, debuff: { defPct: -0.35, dur: 5 }, vsCut: 0.20, desc: '前方 90°/105px 380% 伤害，目标防御 −35% 持续 5s；对已破甲目标再 +20%。' }),
    S({ id: 'w_quake', cls: 'warrior', slot: 'small', mode: 'self', name: '裂地', cost: 0, gainRes: 5, cd: 11, type: 'nova', power: 2.8, radius: 190, slow: 0.5, slowDur: 3, field: 0.6, fieldDur: 2, desc: '190px 范围 280% 伤害并减速 50%；地面裂缝 2s，每秒再造成 60%。' }),
    S({ id: 'w_bloodrage', instant: true, cls: 'warrior', slot: 'small', mode: 'self', name: '血怒', cost: 0, gainRes: 5, hpCost: 0.08, cd: 10, type: 'buff', dur: 6, buff: { dmgPct: 0.35, lifesteal: 0.12 }, vis: { aura: '#e5452f', eyes: '#ff5a3c', trail: '#ff6a4d' }, desc: '消耗 8% 当前生命，6s 内伤害 +35%、吸血 12%（低血时翻倍）。' }),
    S({ id: 'w_ironwall', instant: true, cls: 'warrior', slot: 'small', mode: 'self', name: '铁壁', cost: 0, gainRes: 5, cd: 16, type: 'shield', shield: 0.30, dur: 5, dr: 0.10, breakInvuln: 0.5, desc: '获得 30% 最大生命的护盾 5s，期间受伤 −10%；破碎时 0.5s 无敌。' }),
    S({ id: 'w_axe', cls: 'warrior', slot: 'small', mode: 'dir', name: '投掷战斧', cost: 0, gainRes: 5, cd: 6, type: 'shot', power: 3.0, count: 1, speed: 520, range: 320, pierce: 1, bleed: 0.75, bleedDur: 3, vis: 'axe', desc: '320px 直线 300% 伤害，流血 75%/s ×3s，可穿透 1 个敌人。' }),
    S({ id: 'w_gust', instant: true, cls: 'warrior', slot: 'small', mode: 'self', name: '疾风步', cost: 0, gainRes: 5, cd: 10, type: 'buff', dur: 3, buff: { spdPct: 0.45, nextHit: 0.80 }, vis: { aura: '#bfe6ff', trail: '#cfe9ff' }, desc: '3s 移速 +45%，下一次普攻 +80%。' }),
    S({ id: 'w_execute', cls: 'warrior', slot: 'small', mode: 'cone', name: '处决', cost: 0, gainRes: 5, cd: 12, type: 'arc', power: 3.5, powerLow: 9.0, lowPct: 0.35, range: 110, arc: 90, desc: '前方 90°/110px：目标 <35% 生命时 900%，否则 350%。' }),
    S({ id: 'w_riposte', instant: true, cls: 'warrior', slot: 'small', mode: 'self', name: '反击姿态', cost: 0, gainRes: 5, cd: 12, type: 'stance', dur: 2.5, counter: 6.0, desc: '2.5s 内格挡下一次攻击并反击 600%；未触发返还 30% 冷却。' }),

    /* ===== 战士 · 大招 ===== */
    S({ id: 'w_storm', instant: true, cls: 'warrior', slot: 'ult', mode: 'self', name: '剑刃风暴', vis: 'blades', cost: 100, cd: 45, type: 'zone', self: true, dur: 3, tick: 0.5, power: 5.5, radius: 170, spdPct: -0.25, desc: '3s 内每 0.5s 对 170px 造成 550% 伤害，移速 −25%。' }),
    S({ id: 'w_avatar', instant: true, cls: 'warrior', slot: 'ult', mode: 'self', name: '天神下凡', cost: 100, cd: 60, type: 'buff', dur: 8, buff: { dmgPct: 0.90, defPct: 0.70, slowImmune: 1, dr: 0.5 }, vis: { aura: '#ffd166', eyes: '#ffe6a3', trail: '#ffd166', big: 'avatar' }, desc: '8s 内伤害 +90%、防御 +70%、受到伤害 −50%，免疫减速。' }),
    S({ id: 'w_laststand', instant: true, cls: 'warrior', slot: 'ult', mode: 'self', name: '背水一战', cost: 100, cd: 75, type: 'buff', dur: 5, buff: { undying: 1, atkSpdPct: 1.0, dmgPct: 1.0 }, healEnd: 0.25, vis: { aura: '#ff7a2f', eyes: '#ff2d2d', big: 'laststand' }, desc: '5s 内不会死亡，攻速 +100%、伤害 +100%；结束后回复 25% 生命。' }),
    S({ id: 'w_soulcut', cls: 'warrior', slot: 'ult', mode: 'dir', name: '斩魂', cost: 100, cd: 50, type: 'arc', power: 24, range: 130, arc: 70, executePct: 0.20, bossCap: 0.15, charge: 0.4, desc: '蓄力 0.4s，70°/130px 单目标 2400%；目标 <20% 生命直接斩杀（Boss 上限 15%）。' }),

    /* ===== 射手 · 小技能 ===== */
    S({ id: 'r_triple', cls: 'ranger', slot: 'small', mode: 'dir', name: '三连射', cost: 8, cd: 6, type: 'shot', power: 4.0, count: 3, spread: 8, stagger: 0.06, speed: 900, range: 455, pierceChance: 0.4, vis: 'triple', desc: '0.06s 依次射出 3 支箭，每支 400%；每支 40% 概率穿透 1 个敌人。' }),
    S({ id: 'r_pierce', cls: 'ranger', slot: 'small', mode: 'dir', name: '穿透箭', cost: 9, cd: 7, type: 'shot', power: 7.15, count: 1, speed: 1100, range: 400, pierce: 99, falloff: 0.1, desc: '400px 直线穿透全部敌人 715%；每多穿 1 个 −10%（最低 70%）。' }),
    S({ id: 'r_trap', cls: 'ranger', slot: 'small', mode: 'ground', name: '束缚陷阱', cost: 10, cd: 12, type: 'trap', power: 4.0, radius: 80, castRange: 300, root: 1.5, dur: 6, maxTargets: 3, desc: '在准心布置 6s 陷阱：触发定身 1.5s 并造成 400%，最多网住 3 个。' }),
    S({ id: 'r_backjump', cls: 'ranger', slot: 'small', mode: 'dir', name: '后跃射击', cost: 6, cd: 8, type: 'dash', back: true, dist: 220, invuln: 0.2, shot: { power: 2.6, count: 2 }, desc: '向后跃 220px（0.2s 无敌）并射出 2 支箭，各 260%。' }),
    S({ id: 'r_poison', cls: 'ranger', slot: 'small', mode: 'dir', name: '毒箭', cost: 7, cd: 6, type: 'shot', power: 3.0, count: 1, speed: 900, range: 430, poison: 1.2, poisonDur: 4, poisonStacks: 2, desc: '300% 伤害 + 中毒 120%/s ×4s（可叠 2 层），目标死亡时向 80px 扩散。' }),
    S({ id: 'r_rain', cls: 'ranger', slot: 'small', mode: 'ground', name: '箭雨', cost: 13, cd: 14, type: 'rain', atCursor: true, dur: 2, tick: 0.4, count: 3, power: 1.0, radius: 120, castRange: 430, delay: 0.30, slow: 0.2, desc: '准心 120px 落下 2s 箭雨：每 0.4s 3 支，每支 100%；圈内敌人减速 20%。' }),
    S({ id: 'r_hawk', instant: true, cls: 'ranger', slot: 'small', mode: 'self', name: '鹰眼', cost: 10, cd: 15, type: 'buff', dur: 6, buff: { critAdd: 0.25, critDmgAdd: 0.30 }, vis: { aura: '#9be36b', eyes: '#b6f07d' }, desc: '6s 内暴击 +25%、爆伤 +30%；暴击刷新持续时间。' }),
    S({ id: 'r_blast', cls: 'ranger', slot: 'small', mode: 'dir', name: '爆裂箭', cost: 11, cd: 10, type: 'shot', power: 4.2, count: 1, speed: 950, range: 420, explode: { radius: 110, power: 3.0, noPlayer: true }, desc: '420% 直伤，命中后 110px 爆炸 300%（不伤玩家，可暴击）。' }),
    S({ id: 'r_mark', cls: 'ranger', slot: 'small', mode: 'lock', name: '标记', cost: 8, cd: 10, type: 'mark', dur: 8, amp: 0.30, transfer: 0.5, desc: '8s 内目标受伤 +30%；目标死亡时转移给最近敌人（剩余时间 50%）。' }),
    S({ id: 'r_sprint', instant: true, cls: 'ranger', slot: 'small', mode: 'self', name: '疾跑', cost: 5, cd: 10, type: 'buff', dur: 3, buff: { spdPct: 0.45, nextHit: 0.60 }, vis: { aura: '#7be0c0', trail: '#8ff0d0' }, desc: '3s 移速 +45%，下一次射击 +60%。' }),
    S({ id: 'r_spread', cls: 'ranger', slot: 'small', mode: 'cone', name: '散射', cost: 9, cd: 9, type: 'shot', power: 1.6, count: 5, spread: 70, speed: 820, range: 380, nearBonus: 0.20, desc: '前方 70° 射出 5 支箭，每支 160%；目标 <150px 时每箭 +20%。' }),
    S({ id: 'r_shadow', cls: 'ranger', slot: 'small', mode: 'dir', name: '影袭箭', cost: 10, cd: 12, type: 'blink', dist: 200, invuln: 0.15, shot: { power: 4.0 }, desc: '瞬移 200px 并射出 1 支 400% 的箭；落点附近必定暴击。' }),

    /* ===== 射手 · 大招 ===== */
    S({ id: 'r_volley', cls: 'ranger', slot: 'ult', mode: 'ground', name: '万箭齐发', cost: 65, cd: 55, type: 'rain', atCursor: true, dur: 3, tick: 0.25, count: 3, power: 1.65, radius: 170, castRange: 560, delay: 0.20, desc: '准心 170px 落下 3s 箭雨：每 0.25s 3 支，每支 165%。' }),
    S({ id: 'r_snipe', cls: 'ranger', slot: 'ult', mode: 'dir', name: '致命狙击', cost: 65, cd: 45, type: 'shot', power: 32, count: 1, speed: 1500, range: 900, pierce: 99, charge: 1, executePct: 0.15, desc: '按住蓄力 1s，射出 3200% 贯穿箭；目标 <15% 生命时斩杀。' }),
    S({ id: 'r_clone', instant: true, cls: 'ranger', slot: 'ult', mode: 'self', name: '影分身', cost: 65, cd: 60, type: 'summon', kind: 'clone', count: 1, dur: 6, shot: { power: 3.0, rate: 0.5 }, burst: 2.0, desc: '召唤分身 6s，每秒自动射 2 支 300% 的箭；消失时 100px 爆炸。' }),
    S({ id: 'r_hunt', instant: true, cls: 'ranger', slot: 'ult', mode: 'self', name: '猎杀时刻', cost: 65, cd: 70, type: 'buff', dur: 8, buff: { dmgPct: 1.0, spdPct: 0.25, atkSpdPct: 0.20 }, killExtend: 1, killExtendMax: 4, vis: { aura: '#ff3b30', eyes: '#ff2d2d', trail: '#ff5a3c' }, desc: '8s 内伤害 +100%、移速 +25%、攻速 +20%；击杀延长 1s（最多 +4s）。' }),

    /* ===== 法师 · 小技能 ===== */
    S({ id: 'm_fireball', cls: 'mage', slot: 'small', mode: 'channel', name: '火球', cost: 30, cd: 6, type: 'channel', channel: 1.5, power: 4.5, radius: 105, castRange: 560, burn: 0.25, burnDur: 3, castSlow: 0.65, desc: '吟唱 1.5s（期间移速 −65%），在准心炸开 105px 火焰：450% 法强 + 灼烧 3s（每秒 25%）。' }),
    S({ id: 'm_ice', cls: 'mage', slot: 'small', mode: 'ground', name: '冰锥', cost: 22, cd: 5, type: 'icefall', power: 0.9, spikes: 5, radius: 120, castRange: 520, spikeR: 44, slow: 0.45, slowDur: 3, repeatDecay: 0.15, desc: '准心落下 5 根冰锥（每级 +1，Lv5 共 9 根），每根 90% 法强并减速 45%；同目标每多中 1 根 −15%。' }),
    S({ id: 'm_blink', cls: 'mage', slot: 'small', mode: 'dir', name: '闪现', cost: 20, cd: 9, type: 'blink', dist: 240, invuln: 0.5, landPower: 1.5, landR: 60, desc: '瞬移 240px 并 0.5s 无敌；落地对 60px 内 150% 法强并击退。' }),
    S({ id: 'm_missiles', cls: 'mage', slot: 'small', mode: 'lock', name: '奥术飞弹', cost: 18, cd: 6, type: 'shot', power: 1.6, count: 3, homing: true, speed: 520, range: 380, sameTarget: 0.10, grow: 0.25, vis: 'arcane', desc: '3 发追踪弹，每发 160% 法强（每级 +25%）；同一目标第 2/3 发 +10%。' }),
    S({ id: 'm_chain', cls: 'mage', slot: 'small', mode: 'lock', name: '闪电链', cost: 30, cd: 9, type: 'chain', power: 3.34, count: 3, radius: 200, decay: 0.10, vsSlow: 0.25, grow: 0.19, selfJump: 0.10, desc: '弹射 3 个目标：首跳 334% 法强（每级 +19%），每跳 −10%；没有后续目标时跳向自己，只受该跳 10% 的伤害；对减速/冻结目标 +25%。' }),
    S({ id: 'm_frostnova', instant: true, cls: 'mage', slot: 'small', mode: 'self', name: '冰霜新星', cost: 35, cd: 14, type: 'nova', power: 2.8, radius: 190, freeze: 1.2, shieldIf: 1, shieldAp: 1.5, desc: '190px 范围 280% 法强并冻结 1.2s（元素凝固每级延长 50/80/120/170%）；命中时获得 150% 法强的护盾（每级 +25%，最高 250%）。' }),
    S({ id: 'm_shield', instant: true, cls: 'mage', slot: 'small', mode: 'self', name: '法力护盾', cost: 25, cd: 15, type: 'shield', shield: 0.25, dur: 6, breakInvuln: 0.5, resOnHit: 3, desc: '获得 25% 最大生命的护盾 6s；破碎时 0.5s 无敌，期间受击回 3 蓝。' }),
    S({ id: 'm_burn', cls: 'mage', slot: 'small', mode: 'lock', name: '燃烧', cost: 30, cd: 10, type: 'dot', power: 4.8, dur: 6, spread: 90, spreadTime: 0.5, desc: '6s 内灼烧合计 480% 法强；目标死亡时向 90px 内扩散（剩余 50%）。' }),
    S({ id: 'm_rift', cls: 'mage', slot: 'small', mode: 'ground', name: '虚空裂隙', cost: 40, cd: 16, type: 'zone', atCursor: true, dur: 2, tick: 0.4, power: 1.2, radius: 110, castRange: 520, pull: 120, burst: 2.0, desc: '2s 内每 0.4s 120% 并牵引；结束时内爆 200%。' }),
    S({ id: 'm_surge', instant: true, cls: 'mage', slot: 'small', mode: 'self', name: '法力涌流', cost: 0, cd: 18, type: 'buff', dur: 6, buff: { apPct: 0.35 }, drain: 5, vis: { aura: '#a06bff', eyes: '#c9a6ff' }, desc: '6s 内法强 +35%，每秒消耗 5 法力；蓝为 0 提前结束。' }),
    S({ id: 'm_meteor', cls: 'mage', slot: 'small', mode: 'ground', name: '陨石', cost: 45, cd: 15, type: 'meteor', windup: 0.7, delay: 0.5, radius: 140, power: 3.6, grow: 0.12, castRange: 560, desc: '立正吟唱 0.7s（期间无法移动、无法普攻），0.5s 后砸落：140px 范围 360% 法强（不伤玩家）。' }),
    S({ id: 'm_image', instant: true, cls: 'mage', slot: 'small', mode: 'self', name: '镜像', cost: 30, cd: 20, type: 'summon', kind: 'decoy', count: 1, dur: 5, burst: 2.0, desc: '召唤镜像 5s，吸引敌人仇恨；消失时 100px 爆炸 200%。' }),

    /* ===== 法师 · 大招 ===== */
    S({ id: 'm_blizzard', cls: 'mage', slot: 'ult', mode: 'ground', name: '暴风雪', cost: 80, cd: 60, type: 'zone', atCursor: true, dur: 5, tick: 1, power: 3.0, radius: 200, castRange: 560, slow: 0.45, frostStack: 0.05, desc: '5s 内 200px 区域每秒 300% 法强并减速 45%；每秒叠冰霜（每层 +5% 受伤），离场保留 6–10s 后每秒散 2 层。' }),
    S({ id: 'm_ray', cls: 'mage', slot: 'ult', mode: 'dir', name: '湮灭射线', cost: 80, cd: 55, type: 'beam', dur: 3, dps: 6.75, length: 500, width: 46, windup: 0.4, desc: '3s 直线 500px 持续照射，每秒 675% 法强（每 0.25s 结算）。' }),
    S({ id: 'm_stop', instant: true, cls: 'mage', slot: 'ult', mode: 'self', name: '时间停止', cost: 80, cd: 90, type: 'stop', dur: 6, bossDur: 4, power: 3.0, desc: '冻结全场 6s（Boss 4s），结束时对全场造成 300% 法强伤害；期间玩家攻速 +20%。' }),
    S({ id: 'm_resonance', instant: true, cls: 'mage', slot: 'ult', mode: 'self', name: '元素共鸣', cost: 80, cd: 75, type: 'buff', dur: 8, buff: { skillDmgPct: 1.0, cdrPct: 0.5, costMul: 0.5 }, vis: { aura: '#8f7bff', eyes: '#bfa8ff', trail: '#a894ff', big: 'resonance' }, desc: '8s 内技能伤害 +100%，冷却与法力消耗全部减半。' })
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
    T('warrior', 'w_rage', '战意汲取', '普攻回复怒气 +25%/60%/100%（1 → 1.25/1.6/2 点）', [1.25, 1.6, 2.0], null, 'basicRes'),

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
    B('warrior', 'b_fury', '狂战之血', '攻速 +10/15/22/30%，受到伤害 +5%', [0.10, 0.15, 0.22, 0.30], { atkSpdPct: [0.10, 0.15, 0.22, 0.30] }, 'fury'),
    B('warrior', 'b_undying', '不屈战魂', '每关一次：生命归零时 2s 无敌并回复 25/30/35/40% 生命', [0.25, 0.30, 0.35, 0.40], null, 'undying'),
    B('warrior', 'b_rage', '怒气之源', '怒气上限 +12.5/25/37.5/50%', [0.125, 0.25, 0.375, 0.50], { resPct: [0.125, 0.25, 0.375, 0.50] }),
    B('warrior', 'b_shieldwall', '盾墙', '每 12/10/8/6s 格挡一次 40% 伤害', [12, 10, 8, 6], null, 'shieldwall'),
    B('warrior', 'b_boil', '战意沸腾', '击杀叠 1 层 +3% 伤害，最多 5/8/12/15 层', [5, 8, 12, 15], null, 'boil'),
    B('warrior', 'b_giant', '巨人杀手', '对精英与 Boss 伤害 +12/18/26/35%', [0.12, 0.18, 0.26, 0.35], null, 'giant'),
    B('warrior', 'b_exec', '处决者', '对 <25% 生命敌人伤害 +25/40/55/75%', [0.25, 0.40, 0.55, 0.75], null, 'executioner'),
    B('warrior', 'b_regen', '回春', '每秒回复 0.2/0.3/0.4/0.5% 最大生命', [0.002, 0.003, 0.004, 0.005], { regenPct: [0.002, 0.003, 0.004, 0.005] }),

    /* 射手 */
    B('ranger', 'b_arrow', '箭矢精通', '普攻加成 +8/14/22/30%', [0.08, 0.14, 0.22, 0.30], { basicBonus: [0.08, 0.14, 0.22, 0.30] }),
    B('ranger', 'b_multi', '多重射击', '30/40/50/60% 概率额外射 1 箭（该箭 −20% 伤害）', [0.30, 0.40, 0.50, 0.60], null, 'multishotbook'),
    B('ranger', 'b_weak', '弱点洞察', '暴击 +6/10/15/22%', [0.06, 0.10, 0.15, 0.22], { critAdd: [0.06, 0.10, 0.15, 0.22] }),
    B('ranger', 'b_mark', '猎人印记', '被标记目标死亡时爆炸 80/120/170/240%', [0.80, 1.20, 1.70, 2.40], null, 'markboom'),
    B('ranger', 'b_pierce3', '穿甲箭', '普攻穿透 1/2/3/4 个敌人', [1, 2, 3, 4], null, 'piercebook'),
    B('ranger', 'b_sniper', '狙击手', '蓄满的重击额外 +25/40/60/85% 并穿透 2 个', [0.25, 0.40, 0.60, 0.85], null, 'sniperbook'),
    B('ranger', 'b_head', '爆头', '爆伤 +25/40/60/85%', [0.25, 0.40, 0.60, 0.85], { critDmgAdd: [0.25, 0.40, 0.60, 0.85] }),
    B('ranger', 'b_instinct', '生存本能', '闪避 +5/8/12/18%', [0.05, 0.08, 0.12, 0.18], { dodge: [0.05, 0.08, 0.12, 0.18] }),
    B('ranger', 'b_track', '追踪', '对 250px 外敌人伤害 +15/25/35/50%', [0.15, 0.25, 0.35, 0.50], null, 'far'),
    B('ranger', 'b_focus', '专注之源', '专注上限 +10/20/30/40%', [0.10, 0.20, 0.30, 0.40], { resPct: [0.10, 0.20, 0.30, 0.40] }),

    /* 法师 */
    B('mage', 'b_spellvamp', '法术吸血', '技能吸血 5/8/12/17%', [0.05, 0.08, 0.12, 0.17], { spellLifesteal: [0.05, 0.08, 0.12, 0.17] }),
    B('mage', 'b_cdr', '冷却缩减', '技能冷却 −8/13/19/26%', [0.08, 0.13, 0.19, 0.26], { cdrPct: [0.08, 0.13, 0.19, 0.26] }),
    B('mage', 'b_mana', '法力上限', '法力上限 +20/35/55/80%', [0.20, 0.35, 0.55, 0.80], { resPct: [0.20, 0.35, 0.55, 0.80] }),
    B('mage', 'b_freezeamp', '元素凝固', '冻结时长 +50/80/120/170%，解冻时受 100%+法强爆发', [0.50, 0.80, 1.20, 1.70], null, 'freezeamp'),
    B('mage', 'b_overflow', '法力溢出', '法力满时技能伤害 +10/15/20/28%；每次溢出获得法强 60% 护盾（5s，可叠加独立计时）', [0.10, 0.15, 0.20, 0.28], null, 'overflow'),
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
    I({ id: 'w_sword1', cls: 'warrior', name: '铁剑', slot: 'weapon', tier: 1, price: 80, stats: { atk: 14, basicBonus: 0.06 } }),
    I({ id: 'w_sword2', cls: 'warrior', name: '巨剑', slot: 'weapon', tier: 2, price: 360, stats: { atk: 50, basicBonus: 0.12 }, req: ['w_sword1'] }),
    I({ id: 'w_sword3', cls: 'warrior', name: '破军', slot: 'weapon', tier: 3, price: 1260, stats: { atk: 130, basicBonus: 0.17 }, req: ['w_sword2'], flag: 'lowhp20' }),
    I({ id: 'w_sword4', cls: 'warrior', name: '赤霄', slot: 'weapon', tier: 4, price: 1680, stats: { atk: 185, hp: 1250 }, req: ['w_sword3'], flag: 'executioner' }),
    I({ id: 'w_belt1', cls: 'warrior', name: '力量腰带', slot: 'trinket', tier: 1, price: 110, stats: { hp: 200 } }),
    I({ id: 'w_armor1', cls: 'warrior', name: '锁子甲', slot: 'armor', tier: 1, price: 130, stats: { def: 12 } }),
    I({ id: 'w_armor2', cls: 'warrior', name: '板甲', slot: 'armor', tier: 2, price: 340, stats: { def: 25, hp: 170 }, req: ['w_armor1'] }),
    I({ id: 'w_armor3', cls: 'warrior', name: '龙鳞甲', slot: 'armor', tier: 3, price: 950, stats: { def: 60, hp: 440 }, req: ['w_armor2'], flag: 'reflect10' }),
    I({ id: 'w_armor4', cls: 'warrior', name: '镇岳铠', slot: 'armor', tier: 4, price: 1680, stats: { def: 100, hp: 1250, atk: 70 }, req: ['w_armor3'], flag: 'block50' }),
    I({ id: 'w_boot1', cls: 'warrior', name: '战靴', slot: 'boots', tier: 1, price: 100, stats: { spdPct: 0.10 } }),
    I({ id: 'w_boot2', cls: 'warrior', name: '疾风靴', slot: 'boots', tier: 2, price: 360, stats: { spdPct: 0.16 }, req: ['w_boot1'], flag: 'dashcd' }),
    I({ id: 'w_amulet1', cls: 'warrior', name: '护心镜', slot: 'trinket', tier: 2, price: 310, stats: { hp: 200, def: 12 }, req: ['w_armor1'], flag: 'block50' }),
    I({ id: 'w_heart1', cls: 'warrior', name: '泰坦之心', slot: 'trinket', tier: 3, price: 1120, stats: { hp: 870 }, req: ['w_armor2', 'w_belt1'], flag: 'regen1' }),
    I({ id: 'w_rageheart', cls: 'warrior', name: '血魔之怒', slot: 'trinket', tier: 3, price: 1010, stats: { hp: 580, atk: 70 }, req: ['w_sword2', 'w_belt1'], flag: 'lowshield' }),

    /* 射手 */
    I({ id: 'r_bow1', cls: 'ranger', name: '短弓', slot: 'weapon', tier: 1, price: 80, stats: { atk: 15, atkSpdPct: 0.07, basicBonus: 0.08 } }),
    I({ id: 'r_bow2', cls: 'ranger', name: '长弓', slot: 'weapon', tier: 2, price: 350, stats: { atk: 40, rangePct: 0.15, basicBonus: 0.14 }, req: ['r_bow1'] }),
    I({ id: 'r_bow3', cls: 'ranger', name: '风行者', slot: 'weapon', tier: 3, price: 1060, stats: { atk: 75, atkSpdPct: 0.30, basicBonus: 0.23 }, req: ['r_bow2', 'r_boot1'], flag: 'double25' }),
    I({ id: 'r_bow4', cls: 'ranger', name: '追星', slot: 'weapon', tier: 4, price: 1680, stats: { atk: 200, hp: 1250, critAdd: 0.15 }, req: ['r_bow3'], flag: 'stealthkill' }),
    I({ id: 'r_bow_blood', cls: 'ranger', name: '饮血之弓', slot: 'weapon', tier: 3, price: 1090, stats: { atk: 80, basicBonus: 0.17, basicLifesteal: 0.13 }, req: ['r_bow2', 'r_amulet2'] }),
    I({ id: 'r_armor1', cls: 'ranger', name: '皮甲', slot: 'armor', tier: 1, price: 100, stats: { hp: 135 } }),
    I({ id: 'r_armor2', cls: 'ranger', name: '游侠外套', slot: 'armor', tier: 2, price: 340, stats: { hp: 250, spdPct: 0.12 }, req: ['r_armor1'] }),
    I({ id: 'r_armor3', cls: 'ranger', name: '影舞者', slot: 'armor', tier: 3, price: 1010, stats: { dodge: 0.22, spdPct: 0.22 }, req: ['r_armor2'], flag: 'stealthkill' }),
    I({ id: 'r_boot1', cls: 'ranger', name: '羽靴', slot: 'boots', tier: 1, price: 110, stats: { spdPct: 0.08 } }),
    I({ id: 'r_boot2', cls: 'ranger', name: '疾风靴', slot: 'boots', tier: 2, price: 340, stats: { spdPct: 0.15 }, req: ['r_boot1'] }),
    I({ id: 'r_amulet2', cls: 'ranger', name: '猎手护符', slot: 'trinket', tier: 2, price: 360, stats: { critAdd: 0.10 } }),
    I({ id: 'r_amulet3', cls: 'ranger', name: '鹰眼吊坠', slot: 'trinket', tier: 3, price: 980, stats: { critAdd: 0.20, critDmgAdd: 0.36 }, req: ['r_amulet2'] }),
    I({ id: 'r_vial', cls: 'ranger', name: '剧毒瓶', slot: 'trinket', tier: 2, price: 420, stats: { atk: 22, critAdd: 0.06 }, flag: 'poisonhit' }),
    I({ id: 'r_quiver', cls: 'ranger', name: '穿甲箭袋', slot: 'trinket', tier: 3, price: 910, stats: { basicPen: 0.30 }, req: ['r_vial'], flag: 'pierce1' }),

    /* 法师 */
    I({ id: 'm_staff1', cls: 'mage', name: '木杖', slot: 'weapon', tier: 1, price: 80, stats: { ap: 15 } }),
    I({ id: 'm_staff2', cls: 'mage', name: '水晶杖', slot: 'weapon', tier: 2, price: 350, stats: { ap: 45, skillDmgPct: 0.12 }, req: ['m_staff1'] }),
    I({ id: 'm_staff3', cls: 'mage', name: '大法师之杖', slot: 'weapon', tier: 3, price: 1120, stats: { ap: 120 }, req: ['m_staff2'], flag: 'freecast15' }),
    I({ id: 'm_staff4', cls: 'mage', name: '星陨', slot: 'weapon', tier: 4, price: 1680, stats: { ap: 200, hp: 1250 }, req: ['m_staff3'], flag: 'burndmg50' }),
    I({ id: 'm_robe1', cls: 'mage', name: '法袍', slot: 'armor', tier: 1, price: 100, stats: { hp: 108, ap: 15 } }),
    I({ id: 'm_robe2', cls: 'mage', name: '秘法长袍', slot: 'armor', tier: 2, price: 340, stats: { hp: 210, ap: 35 }, req: ['m_robe1'] }),
    I({ id: 'm_robe3', cls: 'mage', name: '星界法袍', slot: 'armor', tier: 3, price: 1040, stats: { hp: 360, ap: 80 }, req: ['m_robe2'], flag: 'manashield' }),
    I({ id: 'm_hat1', cls: 'mage', name: '法师帽', slot: 'helm', tier: 1, price: 100, stats: { ap: 10, skillDmgPct: 0.05 } }),
    I({ id: 'm_hat2', cls: 'mage', name: '智慧之冠', slot: 'helm', tier: 2, price: 350, stats: { ap: 30, cdrPct: 0.10, skillDmgPct: 0.08 }, req: ['m_hat1'] }),
    I({ id: 'm_gem', cls: 'mage', name: '蓝宝石', slot: 'trinket', tier: 2, price: 360, stats: { apPct: 0.08, skillDmgPct: 0.06 } }),
    I({ id: 'm_heart', cls: 'mage', name: '奥术之心', slot: 'trinket', tier: 3, price: 1090, stats: { apPct: 0.25, critAdd: 0.15 }, req: ['m_hat2'] }),
    I({ id: 'm_tome', cls: 'mage', name: '燃烧法典', slot: 'trinket', tier: 3, price: 980, stats: { ap: 50, dotDmgPct: 0.25 }, req: ['m_gem'], flag: 'burndmg50' }),
    I({ id: 'm_orb', cls: 'mage', name: '冰霜宝珠', slot: 'trinket', tier: 2, price: 390, stats: { ap: 30, ccDurPct: 0.15 }, flag: 'slow50' })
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

  /* 精英专属动作（每只精英随机 1 个） */
  D.ELITE_ACTS = [
    { id: 'reinforce', name: '呼唤援军', desc: '血量低于 50% 时召来 2 只同层杂兵' },
    { id: 'shieldcast', name: '护盾读条', desc: '血量低于 72% 时读条 3s，获得 20% 最大生命护盾；打掉 10% 最大生命可打断并硬直 2s' },
    { id: 'charge', name: '狂暴冲锋', desc: '距离 160–480 时蓄力 0.6s，随后 760 速冲锋；撞墙自晕 1.2s' }
  ];
  D.ELITE_ACT_MAP = {}; D.ELITE_ACTS.forEach(function (a) { D.ELITE_ACT_MAP[a.id] = a; });

  /* ---------------- 怪物 ---------------- */
  /* hp/atk/def 为基准倍率，速度 px/s */
  D.MONSTERS = [
    { id: 'slime', name: '绿史莱姆', hp: 1.0, atk: 1.0, def: 1.0, spd: 60, r: 14, kind: 'melee', windup: 0.8, cd: 1.6, color: '#4f9e5c',
      tiers: [{ at: 3, moves: ['splitling'] }, { at: 5, moves: ['splitling', 'goo'] }],
      tag: '近战 · 蓄力', desc: '坑道里最常见的软体生物。贴近后蓄力 0.8s 才扑咬，蓄力时脚下会亮起红圈——走出圈外就能让它扑空。' },
    { id: 'slime2', name: '黄史莱姆', hp: 0.8, atk: 0.8, def: 0.8, spd: 88, r: 13, kind: 'bomber', windup: 0.5, boom: 74, color: '#d8a93b',
      tiers: [{ at: 3, moves: ['triplebomb'] }, { at: 5, moves: ['triplebomb', 'firebomb'] }],
      tag: '远程 · 炸弹', desc: '不会咬人，但会隔着距离往你脚下抛炸弹（1.25s 引信）。死亡后原地留下 1.5s 引信，爆炸不分敌我——别在怪堆里杀它。' },
    { id: 'skeleton', name: '骷髅战士', hp: 1.3, atk: 1.2, def: 1.0, spd: 84, r: 13, kind: 'melee', windup: 0.6, cd: 1.5, color: '#cfc8b6',
      tiers: [{ at: 3, moves: ['combo'] }, { at: 5, moves: ['combo', 'guard'] }],
      tag: '近战 · 扇形', desc: '起手 0.6s 后正面扇形劈砍，起手瞬间会锁定朝向。层数越深抬手越快，绕到背后就能躲开。' },
    { id: 'archer', name: '骷髅弓手', hp: 0.9, atk: 1.1, def: 0.8, spd: 70, r: 12, kind: 'ranged', windup: 0.9, cd: 2.0, range: 320, color: '#c8bfa6',
      tiers: [{ at: 3, moves: ['aimline'] }, { at: 5, moves: ['aimline', 'kite'] }],
      tag: '远程 · 直线', desc: '始终保持距离拉弓，箭矢直线飞行、可以走位躲开。被近身时非常脆弱，优先冲脸。' },
    { id: 'bat', name: '蝙蝠', hp: 0.6, atk: 0.7, def: 0.5, spd: 130, r: 10, kind: 'erratic', windup: 0.35, cd: 1.1, color: '#7a5c86',
      tiers: [{ at: 3, moves: ['dive'] }, { at: 5, moves: ['dive', 'orbit'] }],
      tag: '突进 · 飘忽', desc: '速度极快、轨迹飘忽，血量很低。容易越过前排贴脸，用范围技能一次清掉。' },
    { id: 'gargoyle', name: '石像鬼', hp: 2.2, atk: 1.3, def: 2.0, spd: 45, r: 17, kind: 'tank', windup: 0.8, cd: 1.8, frontDR: 0.5, color: '#6d7480',
      tiers: [{ at: 3, moves: ['slam'] }, { at: 5, moves: ['slam', 'berserk'] }],
      tag: '重甲 · 正面减伤', desc: '石壳让它正面减伤 50%，硬得离谱。绕到侧后方再打，或者用控制技能定住。' },
    { id: 'corpse', name: '腐尸', hp: 1.1, atk: 1.0, def: 0.9, spd: 55, r: 14, kind: 'melee', windup: 0.7, cd: 1.7, deathGas: 1, color: '#6f8a5e',
      tiers: [{ at: 3, moves: ['gasheal'] }, { at: 5, moves: ['gasheal', 'revive'] }],
      tag: '近战 · 毒气', desc: '移动缓慢，但死亡时会在原地释放毒气，站在里面会持续掉血。杀完记得挪步。' },
    { id: 'warlock', name: '邪术师', hp: 0.9, atk: 1.0, def: 0.7, spd: 60, r: 13, kind: 'support', windup: 0.6, cd: 6, color: '#8a5a9c',
      tiers: [{ at: 3, moves: ['shieldally'] }, { at: 5, moves: ['shieldally', 'reanimate'] }],
      tag: '辅助 · 护盾', desc: '不近战，会远远给同伴套护盾、拖延你的清场速度。留到最后会很难受，优先点掉。' },
    { id: 'shield', name: '盾卫', hp: 1.6, atk: 1.1, def: 1.4, spd: 50, r: 15, kind: 'tank', windup: 0.75, cd: 1.9, frontBlock: 0.7, color: '#8a7a55',
      tiers: [{ at: 3, moves: ['bash'] }, { at: 5, moves: ['bash', 'ragebreak'] }],
      tag: '重甲 · 正面格挡', desc: '正面格挡 70% 伤害，正面硬刚几乎打不动。用控制、绕后，或者干脆先清别的。' },
    { id: 'burster', name: '自爆虫', hp: 0.5, atk: 1.5, def: 0.5, spd: 150, r: 11, kind: 'burster', windup: 0.4, boom: 78, color: '#c25b3a',
      tiers: [{ at: 3, moves: ['chain'] }, { at: 5, moves: ['chain', 'split'] }],
      tag: '自爆 · 高速', desc: '高速冲脸，贴近后蓄 0.6s 自爆，伤害很高；被打死也会在 1.2s 后炸。远程点掉，别让它贴到身上。' }
  ];

  /* ---------------- Boss 原型 ---------------- */
  /* 波次主题：同一波只出主题内的怪，用来制造可读的组合压力 */
  D.WAVE_THEMES = [
    { id: 'siege', name: '远程压制', min: 2, kinds: ['archer', 'skeleton'] },
    { id: 'rush', name: '冲锋阵', min: 3, kinds: ['bat', 'gargoyle'] },
    { id: 'wall', name: '盾阵', min: 3, kinds: ['shield', 'archer'] },
    { id: 'split', name: '分裂潮', min: 3, kinds: ['slime', 'burster'] },
    { id: 'toxic', name: '毒雾阵地', min: 5, kinds: ['corpse', 'warlock'] },
    { id: 'bomb', name: '自爆陷阱', min: 4, kinds: ['burster', 'slime2'] }
  ];

  D.BOSSES = [
    { id: 'fallen', name: '堕甲者', hpMul: 12, atkMul: 1.6, defAdd: 12,
      phaseNames: ['守层者', '裂地', '狂怒'], field: { name: '熔岩地脉', color: '#ff7a3c' },
      phases: [
        { at: 1.0, moves: ['slam'] },
        { at: 0.6, moves: ['slam', 'charge'] },
        { at: 0.3, moves: ['slam', 'charge', 'summon'] }
      ] },
    { id: 'bonelord', name: '白骨领主', hpMul: 12, atkMul: 1.6, defAdd: 12,
      phaseNames: ['白骨领主', '骨雨', '终局'], field: { name: '尸骨地脉', color: '#c8b6ff' },
      phases: [
        { at: 1.0, moves: ['bonefan'] },
        { at: 0.6, moves: ['bonefan', 'summon'] },
        { at: 0.3, moves: ['bonefan', 'summon', 'rain'] }
      ] },
    { id: 'abyss', name: '深渊法师', hpMul: 12, atkMul: 1.6, defAdd: 12,
      phaseNames: ['深渊法师', '虚空侵蚀', '终局'], field: { name: '虚空地脉', color: '#8a6bff' },
      phases: [
        { at: 1.0, moves: ['homing'] },
        { at: 0.6, moves: ['homing', 'blink'] },
        { at: 0.3, moves: ['homing', 'blink', 'bullet'] }
      ] },
    { id: 'abyss_lord', name: '深渊之主', hpMul: 14, atkMul: 1.75, defAdd: 14, final: true,
      phaseNames: ['深渊之主', '深渊回响', '终焉'], field: { name: '深渊地脉', color: '#ff5c8a' },
      phases: [
        { at: 1.0, moves: ['homing', 'bonefan'] },
        { at: 0.6, moves: ['homing', 'bonefan', 'blink', 'bullet'] },
        { at: 0.3, moves: ['homing', 'bonefan', 'blink', 'bullet', 'rain', 'laser'] }
      ] },
    { id: 'colossus', name: '巨像', hpMul: 12, atkMul: 1.6, defAdd: 12,
      phaseNames: ['巨像', '震地', '终局'], field: { name: '震地地脉', color: '#ffb45c' },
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
  D.SKILL_SCALE = 1;   /* 技能相对普攻的全局倍率，调技能手感改这里 */
  D.ENEMY_ATK_MUL = 2;   // 怪物攻击整体倍率（配合玩家防御减伤）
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
