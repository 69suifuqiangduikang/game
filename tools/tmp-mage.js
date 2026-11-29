(async () => {
  const D = DSC, G = D.game, d = G.debug, out = { unlock: {}, charge: {} };
  // 1) 加点测试：三职业各给 10 SP，解锁列表里第一个未解锁技能
  for (const cls of ['warrior','ranger','mage']) {
    d.start(cls, 9001); d.tick(10);
    const run = G.run; run.skillPoints = 10;
    const locked = D.skillsOf(cls, 'small').filter(s => !run.unlocked[s.id]);
    const r = { lockedCount: locked.length, sp0: run.skillPoints };
    if (locked.length) {
      const id = locked[0].id;
      r.id = id; r.slot = D.SKILL_MAP[id].slot; r.cost = D.SKILL_COST[D.SKILL_MAP[id].slot];
      const err = D.unlockSkill(run, id);
      r.err = err; r.sp1 = run.skillPoints; r.level = D.levelOf(run, id);
      // 升级
      const g0 = run.gold; run.gold = 9999;
      const uerr = D.upgradeSkill(run, id);
      r.upErr = uerr; r.lv2 = D.levelOf(run, id);
      r.goldSpent = 9999 - run.gold;
    }
    out.unlock[cls] = r;
  }
  // 2) 蓄力：按住鼠标，测到达 heavy 阈值与满蓄的时间
  for (const cls of ['warrior','ranger','mage']) {
    d.start(cls, 9002); d.tick(30);
    G.enemies = [];
    const p = G.player;
    const cfg = G.chargeCfg();
    G.setMouseDown(true);
    let tHeavy = null, tFull = null;
    for (let i = 0; i < 200; i++) {
      d.tick(1);
      if (tHeavy === null && p.charge >= cfg.max * 0.5) tHeavy = +((i + 1) / 60).toFixed(2);
      if (tFull === null && p.charge >= cfg.max - 1e-6) { tFull = +((i + 1) / 60).toFixed(2); break; }
    }
    G.setMouseDown(false);
    out.charge[cls] = { max: cfg.max, tHeavy, tFull, slow: cfg.slow, recovery: cfg.recovery };
  }
  return out;
})()
