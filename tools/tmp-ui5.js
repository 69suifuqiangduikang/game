(async () => {
  const D = DSC, G = D.game, d = G.debug, out = {};
  d.start('mage', 9008); d.tick(40);
  G.run.skillPoints = 12; G.run.gold = 3000;
  // 走真实 K 键
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k' }));
  await new Promise(r => setTimeout(r, 80));
  out.screen = (document.querySelector('.screen:not(.hidden)') || {}).id;
  out.state = G.state;
  const rows = Array.from(document.querySelectorAll('#sk-list .sk-item.locked'));
  out.locked = rows.length;
  if (rows.length) {
    rows[0].click();
    await new Promise(r => setTimeout(r, 50));
    const det = document.getElementById('sk-detail');
    out.det = det ? det.textContent.match(/激活 · (\d+) 技能点/) : null;
    const ub = document.getElementById('sk-act-unlock');
    out.has = !!ub; out.disabled = ub ? ub.disabled : null;
    const sp = G.run.skillPoints;
    if (ub) ub.click();
    out.sp = sp + '->' + G.run.skillPoints;
    out.nUnlocked = Object.keys(G.run.unlocked).filter(k => G.run.unlocked[k]).length;
  }
  return out;
})()
