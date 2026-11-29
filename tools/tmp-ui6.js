(async () => {
  const D = DSC, G = D.game, d = G.debug, out = {};
  d.start('mage', 9009); d.tick(30);
  G.run.skillPoints = 3; G.run.gold = 1000;
  D.UI.showSkills('play');
  const rows = () => Array.from(document.querySelectorAll('#sk-list .sk-item'));
  const locked = rows().filter(r => r.classList.contains('locked'));
  out.before = { locked: locked.length, sel: (document.querySelector('#sk-list .sk-item.on')||{}).textContent };
  locked[0].click(); await new Promise(r => setTimeout(r, 40));
  const name = locked[0].textContent.slice(0, 20);
  document.getElementById('sk-act-unlock').click();
  await new Promise(r => setTimeout(r, 60));
  out.after = {
    sp: G.run.skillPoints,
    locked: rows().filter(r => r.classList.contains('locked')).length,
    detail: (document.getElementById('sk-detail')||{}).textContent.slice(0, 80),
    hasUnlockBtn: !!document.getElementById('sk-act-unlock'),
    rowName: name
  };
  return out;
})()
