(async () => {
  const D = DSC, G = D.game, d = G.debug, out = {};
  function fresh(seed) {
    d.start('ranger', seed); d.tick(60);
    G.run.tree = { r_big_b: 3 }; D.recalc(G.run);
  }
  fresh(77);
  const st = G.stats();
  out.stats = { focusCap: st.focusCap, focusDmg: st.focusDmg };
  let e = d.enemies()[0];
  out.enemies = d.enemies().length;
  if (e) {
    const p = d.player();
    for (let i = 0; i < 5; i++) G.hitEnemy(e, 5, { basic: true });
    out.focus = p.focus;
  }
  fresh(78);
  e = d.enemies()[0];
  if (e) {
    const hp0 = e.hp;
    G.hitEnemy(e, 100, { basic: true });
    const one = hp0 - e.hp;
    for (let i = 0; i < 4; i++) G.hitEnemy(e, 0.0001, { basic: true });
    const hp1 = e.hp;
    G.hitEnemy(e, 100, { basic: true });
    const stacked = hp1 - e.hp;
    out.dmg = { first: Math.round(one), stacked: Math.round(stacked), ratio: +(stacked / one).toFixed(3), focus: d.player().focus };
  }
  return out;
})()
