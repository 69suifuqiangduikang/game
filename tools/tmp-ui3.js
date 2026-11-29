(async () => {
  const D = DSC, G = D.game, d = G.debug, out = {};
  d.start('mage', 9005); d.tick(30);
  G.run.skillPoints = 10; G.run.gold = 5000;
  D.unlockSkill(G.run, 'm_missiles'); D.UI.showSkills('play');
  const rows = Array.from(document.querySelectorAll('#sk-list .sk-item'));
  const row = rows.find(r => r.textContent.indexOf('奥术飞弹') >= 0);
  row.click(); await new Promise(r => setTimeout(r, 50));
  const btns = Array.from(document.querySelectorAll('#sk-detail button'));
  out.buttons = btns.map(b => b.textContent + (b.disabled ? '(禁用)' : ''));
  const upBtn = btns.find(b => b.textContent.indexOf('升级') >= 0);
  const lv0 = G.run.skillLv.m_missiles, g0 = G.run.gold;
  if (upBtn) upBtn.click();
  out.lv = lv0 + '->' + G.run.skillLv.m_missiles;
  out.gold = g0 + '->' + G.run.gold;
  out.toast = (document.getElementById('toast') || {}).textContent;
  return out;
})()
