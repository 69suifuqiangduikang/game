(async () => {
  const D = DSC, G = D.game, d = G.debug, out = {};
  d.start('warrior', 9100); d.tick(20);
  G.run.talentPoints = 10;
  const node = D.TALENT_TREE.warrior.branches[0].nodes[2];
  out.node = node.id + '/' + node.max;
  out.errs = [];
  for (let i = 0; i < 4; i++) out.errs.push(D.spendTP(G.run, node));
  out.tree = G.run.tree; out.tp = G.run.talentPoints;
  D.recalc(G.run);
  out.statMax = G.run.stats.staminaMax;
  d.tick(2);
  out.stMax = G.player.stMax;
  return out;
})()
