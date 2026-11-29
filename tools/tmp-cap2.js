(async () => {
  const D = DSC, G = D.game, d = G.debug, out = {};
  for (const cls of ['warrior','ranger','mage']) {
    d.start(cls, 9201); d.tick(10);
    G.run.talentPoints = 20;
    const br = D.TALENT_TREE[cls].branches;
    let node = null;
    br.forEach(b => b.nodes.forEach(n => { if (n.id === (cls === 'mage' ? 'm_c3' : cls === 'ranger' ? 'r_a3' : 'w_a3')) node = n; }));
    while (!D.spendTP(G.run, node)) {}
    D.recalc(G.run); d.tick(2);
    out[cls] = { stMax: G.player.stMax, staminaMax: G.run.stats.staminaMax, lv: G.run.tree[node.id] };
  }
  return out;
})()
