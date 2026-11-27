(() => {
  const G = DSC.game, D = DSC, d = G.debug;
  const out = {};
  const rnd = Math.random;
  Math.random = () => 0.999; // 禁暴击 / 稳定判定
  try {
    d.start('ranger', 2024);
    d.tick(30);
    const p = d.player();
    G.run.stats.crit = 0;

    /* ---- 1. 猎杀时刻 buff 是否生效 ---- */
    G.run.unlocked['r_hunt'] = true;
    G.run.skillLv['r_hunt'] = 1;
    G.run.loadout.r = 'r_hunt';
    D.recalc(G.run);
    G.cds = {};
    p.res = 200;
    const before = G.stats();
    G.castSlot('r');
    d.tick(1);
    const after = G.stats();
    out.hunt = {
      buffs: p.buffs.map(b => ({ name: b.name, scale: b.scale, stats: b.stats, t: +b.t.toFixed(2) })),
      buffCount: p.buffs.length,
      dmgPct: [before.dmgPct || 0, after.dmgPct || 0],
      spdPct: [before.spdPct || 0, after.spdPct || 0],
      atkSpdPct: [before.atkSpdPct || 0, after.atkSpdPct || 0],
      spd: [+before.spd.toFixed(1), +after.spd.toFixed(1)]
    };

    /* ---- 2. buff 对普攻 / 技能伤害的实际影响 ---- */
    const mk = () => { const e = G.spawnMonster('slime', false); e.x = p.x + 80; e.y = p.y; e.spd = 0; e.hp = e.max = 1e7; e.def = 0; e.cd = 99; return e; };
    const e1 = mk();
    const bdWith = G.basicDamage(e1).dmg;
    p.buffs = [];
    const bdNo = G.basicDamage(e1).dmg;
    out.basic = { withHunt: +bdWith.toFixed(1), without: +bdNo.toFixed(1), ratio: +(bdWith / bdNo).toFixed(3) };

    const chk = (label, fn) => { const e = mk(); p.buffs = []; const a = fn(e); p.buffs = []; const b = fn(e); return [a, b]; };
    // 重新上 buff，测技能伤害
    G.cds = {}; p.res = 200; d.tick(1);
    G.run.unlocked['r_triple'] = true; G.run.skillLv['r_triple'] = 1; G.run.loadout.q = 'r_triple';
    p.buffs = [];
    const e2 = mk();
    const skNo = G.skillDamage(e2, 1.0);
    G.addBuff({ dmgPct: 0.5 }, 8, 1, { name: 'test' });
    const e3 = mk();
    const skWith = G.skillDamage(e3, 1.0);
    out.skillVsDmgPct = { withoutBuff: +skNo.toFixed(1), withDmgPct50: +skWith.toFixed(1), ratio: +(skWith / skNo).toFixed(3) };
    p.buffs = [];

    /* ---- 3. 技能等级：伤害类 vs 机制类 ---- */
    const lvDamage = (id, lv) => {
      G.cds = {}; p.res = 500; G.run.unlocked[id] = true; G.run.skillLv[id] = lv;
      G.run.loadout.q = id;
      const enemy = mk(); enemy.x = p.x + 100; enemy.y = p.y; enemy.hp = enemy.max = 1e7;
      enemy.slowT = 0; enemy.burnT = 0; enemy.marked = false;
      G.run.stats.spellPen = 0; if (G.run.stats.resMax) p.res = G.run.stats.resMax;
      p.aim = 0; G.mouseWorld = { x: p.x + 200, y: p.y };
      G.enemies = [enemy];
      const hp0 = enemy.hp;
      D.castSkill(G, id, 0, { x: enemy.x, y: enemy.y, aim: 0, target: enemy });
      return enemy.hp === hp0 ? { dmg: 0, extra: 'no-direct-hit' } : { dmg: +(hp0 - enemy.hp).toFixed(1) };
    };
    // 直接伤害类：三连射
    const tri1 = lvDamage('r_triple', 1);
    const tri5 = lvDamage('r_triple', 5);
    out.skillScale = { r_triple_lv1: tri1, r_triple_lv5: tri5 };

    // dot 类：燃烧（无 scale）
    const burnAt = (lv) => {
      G.cds = {}; p.res = 500; G.run.unlocked['m_burn'] = true; G.run.skillLv['m_burn'] = lv;
      const e = mk(); e.burnT = 0; e.burnDps = 0; e.x = p.x + 60;
      G.enemies = [e];
      D.castSkill(G, 'm_burn', 0, { target: e });
      return { burnDps: +(e.burnDps || 0).toFixed(1), burnT: e.burnT };
    };
    out.dotNoScale = { lv1: burnAt(1), lv5: burnAt(5) };

    // mark 类：标记（amp 不随等级）
    const markAt = (lv) => {
      G.cds = {}; p.res = 500; G.run.unlocked['r_mark'] = true; G.run.skillLv['r_mark'] = lv;
      const e = mk(); e.marked = false;
      G.enemies = [e];
      D.castSkill(G, 'r_mark', 0, { target: e });
      return { markAmp: e.markAmp, marked: !!e.marked };
    };
    out.markNoScale = { lv1: markAt(1), lv5: markAt(5) };

    // 时停：持续时间不随等级
    const stopAt = (lv) => {
      G.cds = {}; p.res = 500; G.run.unlocked['m_stop'] = true; G.run.skillLv['m_stop'] = lv;
      const e = mk();
      G.enemies = [e]; G.effects = [];
      D.castSkill(G, 'm_stop', 0, {});
      const f = G.effects.filter(x => x.type === 'stop')[0];
      return { dur: f && f.dur, bossDur: f && f.bossDur, frozenT: e.frozenT };
    };
    out.stopNoScale = { lv1: stopAt(1), lv5: stopAt(5) };

    /* ---- 4. 大招是否真的"每场 1 次" ---- */
    G.run.unlocked['r_hunt'] = true; G.run.skillLv['r_hunt'] = 1; G.run.loadout.r = 'r_hunt';
    G.cds = {}; G.ultUsed = 0; p.buffs = []; p.res = 300;
    G.castSlot('r'); d.tick(1);
    G.cds = {}; p.res = 300;
    G.castSlot('r'); d.tick(1);
    out.ultLimit = { ultUsed: G.ultUsed, buffStacks: p.buffs.length, res: p.res };
    Math.random = rnd;
  } catch (err) {
    Math.random = rnd;
    out.error = String(err && err.stack || err);
  }
  return out;
})()
