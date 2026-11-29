(async () => {
  const D = DSC, G = D.game, d = G.debug, out = { bad: [], nodes: [] };
  for (const cls of ['warrior','ranger','mage']) {
    d.start(cls, 9007); d.tick(10);
    G.run.talentPoints = 40;
    const tree = D.TALENT_TREE[cls];
    const bads = [];
    tree.branches.forEach(b => b.nodes.forEach(n => {
      const err = D.spendTP(G.run, n);
      if (err) bads.push(n.id + ':' + err);
      else out.nodes.push(cls + ':' + n.id);
    }));
    out.bad.push({ cls, bads });
  }
  return out;
})()
