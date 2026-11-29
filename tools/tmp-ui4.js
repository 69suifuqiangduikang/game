(async () => {
  const D = DSC, G = D.game, d = G.debug, out = { bad: [] };
  d.start('mage', 9006); d.tick(30);
  G.run.skillPoints = 60; G.run.gold = 99999;
  D.UI.showSkills('play');
  const list = D.skillsOf('mage', 'small').concat(D.skillsOf('mage', 'ult'));
  for (const sk of list) {
    const rows = Array.from(document.querySelectorAll('#sk-list .sk-item'));
    const row = rows.find(r => r.textContent.indexOf(sk.name) >= 0);
    if (!row) { out.bad.push(sk.id + ':no-row'); continue; }
    row.click();
    await new Promise(r => setTimeout(r, 25));
    const btns = Array.from(document.querySelectorAll('#sk-detail button')).map(b => b.textContent);
    const ok = btns.some(t => /激活|升级/.test(t));
    if (!ok) out.bad.push(sk.id + ':' + btns.join('|'));
  }
  out.checked = list.length;
  return out;
})()
