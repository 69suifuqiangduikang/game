(async () => {
  const D = DSC, G = D.game, d = G.debug, out = {};
  for (const cls of ['warrior','ranger','mage']) {
    d.start(cls, 9200); d.tick(10);
    G.run.talentPoints = 20;
    const node = D.TALENT_TREE[cls].branches[0].nodes[2];
    while (!D.spendTP(G.run, node)) {}
    D.recalc(G.run); d.tick(2);
    out[cls] = { stMax: G.player.stMax, staminaMax: G.run.stats.staminaMax, lv: G.run.tree[node.id] };
  }
  return out;
})()
