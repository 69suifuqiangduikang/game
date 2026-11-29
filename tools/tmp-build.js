(async () => {
  const D = DSC, G = D.game, d = G.debug, out = {};
  d.start('mage', 9070); d.tick(20);
  G.run.talentPoints = 5;
  D.UI.showBuild('play');
  const nodes = Array.from(document.querySelectorAll('#bd-tree .tnode'));
  out.nodes = nodes.length;
  const node = nodes.find(n => !n.classList.contains('locked'));
  out.pick = node ? node.textContent.slice(0, 30) : null;
  const before = { tp: G.run.talentPoints, spent: D.totalSpent(G.run, 'mage') };
  if (node) node.click();
  out.after = { tp: G.run.talentPoints, spent: D.totalSpent(G.run, 'mage') };
  out.before = before;
  out.toast = (document.getElementById('toast')||{}).textContent;
  return out;
})()
