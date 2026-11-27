(async () => {
  const D = window.DSC, G = D.game, d = G.debug;
  const out = {};

  /* ---------- 1. 火球：吟唱期移速 ×0.35 ---------- */
  d.start('mage', 102); d.tick(3);
  G.run.unlocked['m_fireball'] = true; G.run.skillLv['m_fireball'] = 1;
  G.run.loadout.q = 'm_fireball'; D.recalc(G.run);
  G.player.res = 500;
  const f0 = { x: G.player.x, y: G.player.y };
  D.castSkill(G, 'm_fireball', null, { x: f0.x + 100, y: f0.y });
  out.fireballChannel = !!G.player.channel;
  G.keys.d = true;
  d.tick(30);
  out.fireballMoved = +Math.hypot(G.player.x - f0.x, G.player.y - f0.y).toFixed(1);
  out.fireballExpect = +(G.stats().spd * 0.5 * 0.35).toFixed(1);
  G.keys.d = false;

  /* ---------- 2. 陨石：立正 + 落地伤害 ---------- */
  d.start('mage', 101); d.tick(3);
  G.run.unlocked['m_meteor'] = true; G.run.skillLv['m_meteor'] = 1;
  G.run.loadout.q = 'm_meteor'; D.recalc(G.run);
  G.player.res = 500;
  const p = G.player;
  const mob = G.spawnMonster('slime', false);
  mob.x = p.x + 150; mob.y = p.y;
  const mx0 = { x: p.x, y: p.y }, ehp = mob.hp;
  D.castSkill(G, 'm_meteor', null, { x: mob.x, y: mob.y });
  out.meteorRootT = p.castRootT;
  G.keys.d = true; d.tick(18);
  out.meteorMovedInRoot = +Math.hypot(p.x - mx0.x, p.y - mx0.y).toFixed(1);
  d.tick(90); G.keys.d = false;
  out.meteorMovedAfter = +Math.hypot(p.x - mx0.x, p.y - mx0.y).toFixed(1);
  out.meteorDmg = +(ehp - mob.hp).toFixed(1);
  out.meteorExpect = +(D.game.skillBase() * 3.6 - mob.def).toFixed(1);

  /* ---------- 3. 闪电链：3 怪逐个跳最近 ---------- */
  d.start('mage', 103); d.tick(3);
  G.run.unlocked['m_chain'] = true; G.run.skillLv['m_chain'] = 1;
  G.run.loadout.q = 'm_chain'; D.recalc(G.run);
  G.player.res = 500;
  const p3 = G.player;
  const A = G.spawnMonster('slime', false); A.x = p3.x + 120; A.y = p3.y;
  const B = G.spawnMonster('slime', false); B.x = A.x + 150; B.y = p3.y + 30;
  const C = G.spawnMonster('slime', false); C.x = B.x + 150; C.y = p3.y - 30;
  const hps = [A.hp, B.hp, C.hp];
  D.castSkill(G, 'm_chain', null, { target: A });
  d.tick(2);
  out.chainDmg = [A, B, C].map((e, i) => +(hps[i] - e.hp).toFixed(1));

  /* ---------- 4. 闪电链：只剩 1 个目标 → 反噬自己 ---------- */
  d.start('mage', 104); d.tick(3);
  G.run.unlocked['m_chain'] = true; G.run.skillLv['m_chain'] = 1;
  G.run.loadout.q = 'm_chain'; D.recalc(G.run);
  G.player.res = 500;
  const p4 = G.player;
  const solo = G.spawnMonster('slime', false); solo.x = p4.x + 100; solo.y = p4.y;
  const hp4 = p4.hp;
  D.castSkill(G, 'm_chain', null, { target: solo });
  d.tick(2);
  out.selfDmg = +(hp4 - p4.hp).toFixed(2);
  out.selfLog = G.lastHit && G.lastHit.label;

  /* ---------- 5. 倍率 ---------- */
  const ch = D.SKILL_MAP.m_chain, me = D.SKILL_MAP.m_meteor, ms = D.SKILL_MAP.m_missiles;
  out.chainLv5 = +(ch.power * (1 + ch.grow * 4)).toFixed(2);
  out.meteorLv5 = +(me.power * (1 + me.grow * 4)).toFixed(2);
  out.chainGtMeteor = out.chainLv5 > out.meteorLv5;
  out.missileLv1 = ms.power; out.missileLv5 = +(ms.power * (1 + ms.grow * 4)).toFixed(2);
  return out;
})();
