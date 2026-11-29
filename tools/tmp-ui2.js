(async () => {
  const D = DSC, G = D.game, d = G.debug, out = {};
  d.start('mage', 9004); d.tick(30);
  G.run.skillPoints = 10;
  D.UI.showSkills('play');
  const rows = Array.from(document.querySelectorAll('#sk-list .sk-item.locked'));
  out.locked = rows.length;
  rows[0].click();
  await new Promise(r => setTimeout(r, 60));
  const det = document.getElementById('sk-detail');
  out.detailText = det ? det.textContent.slice(0, 160) : null;
  const ub = document.getElementById('sk-act-unlock');
  out.hasUnlockBtn = !!ub; out.btnText = ub ? ub.textContent : null;
  const sp0 = G.run.skillPoints;
  if (ub) ub.click();
  out.sp = sp0 + '->' + G.run.skillPoints;
  out.unlocked = Object.keys(G.run.unlocked).filter(k => G.run.unlocked[k]).length;
  out.lv = G.run.skillLv;
  return out;
})()
