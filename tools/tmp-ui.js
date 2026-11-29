(async () => {
  const D = DSC, G = D.game, d = G.debug, out = {};
  d.start('mage', 9003); d.tick(30);
  G.run.skillPoints = 10;
  D.UI.showSkills('play');
  // 找到第一个 locked 的小技能行，点它的「激活」按钮
  const rows = Array.from(document.querySelectorAll('#sk-list .sk-item.locked'));
  out.lockedRows = rows.length;
  const row = rows[0];
  out.rowText = row ? row.textContent.slice(0, 120) : null;
  const btn = row ? row.querySelector('button') : null;
  out.btnText = btn ? btn.textContent : null;
  const sp0 = G.run.skillPoints;
  if (btn) btn.click();
  out.sp0 = sp0; out.sp1 = G.run.skillPoints;
  out.toast = (document.getElementById('toast') || {}).textContent || '';
  out.rowAfter = Array.from(document.querySelectorAll('#sk-list .sk-item')).map(r => r.className).slice(0,3);
  return out;
})()
