(async () => {
  const D = DSC, G = D.game, d = G.debug;
  d.start('warrior', 4242); d.tick(60);
  G.player.st = 38; G.player.res = 64;
  d.tick(2);
  // 拉近镜头看 HUD 左下
  return { st: G.player.st, stMax: G.player.stMax };
})()
