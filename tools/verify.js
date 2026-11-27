/* Real-browser acceptance suite for the new architecture.
   usage: node tools/verify.js [--png] */
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const url = require('url').pathToFileURL(path.join(ROOT, 'index.html')).href;
const exprPath = path.join(os.tmpdir(), 'dsc-verify-' + Date.now() + '.js');
const png = process.argv.includes('--png') ? path.join(ROOT, 'previews', 'verify.png') : '';

const scenario = String.raw`
(async () => {
  const D = DSC, G = DSC.game, d = G.debug;
  const R = {};
  const click = (sel) => { const el = document.querySelector(sel); if (el) el.click(); return !!el; };
  function handle() {
    const st = G.state;
    if (st === 'levelup') { d.tick(46); click('#lu-cards .talent-card'); d.tick(2); return true; }
    if (st === 'loot') { click('#loot-cards > *'); d.tick(2); return true; }
    return false;
  }
  function runStage(max) {
    for (let i = 0; i < (max || 600); i++) {
      if (G.state === 'play') { d.killAll(); d.tick(25); }
      else if (!handle()) return G.state;
    }
    return G.state;
  }
  function untilState(want, max) {
    for (let i = 0; i < (max || 500); i++) {
      if (Array.isArray(want) ? want.indexOf(G.state) >= 0 : G.state === want) return G.state;
      if (!handle()) d.tick(10);
    }
    return G.state;
  }

  /* T0 real UI: title -> select -> play */
  try { localStorage.clear(); } catch (e) {}
  DSC.UI.show('title');
  document.getElementById('btn-start').click();
  const selShown = !document.getElementById('scr-select').classList.contains('hidden');
  document.querySelector('.class-card[data-class="mage"]').click(); d.tick(6);
  R.t0 = { selShown, state: G.state, cls: G.run.cls };

  /* T1 boot */
  try { localStorage.clear(); } catch (e) {}
  d.start('warrior', 20261126); d.tick(40);
  R.t1 = { state: G.state, atk: Math.round(G.stats().atk), unlocked: Object.keys(G.run.unlocked).length, stages: D.stagesInLayer(1) };

  /* T2 stage -> loot -> map */
  runStage(); d.tick(6);
  const st = G.run.layerData.stages[G.run.stage] || {};
  R.t2 = { state: G.state, stage: G.run.stage, doors: (st.doors || []).map(x => x.type) };

  /* T3 shop */
  let shopDoor = -1;
  (R.t2.doors || []).forEach((t, i) => { if (t === 'shop') shopDoor = i; });
  if (shopDoor < 0) { R.t3 = { skipped: 1 }; }
  else {
    G.run.gold = 500; d.door(shopDoor); d.tick(3);
    const itemCount = G.shop.items.length;
    const before = G.run.gold;
    const btn = document.querySelector('#shop-items .shop-card:not(.disabled)');
    if (btn) btn.click();
    R.t3 = { state: G.state, itemCount, bought: G.run.gold < before, equipped: G.run.equipment.filter(Boolean).length };
    if (G.state === 'shop') { G.leaveShop(); d.tick(4); }
  }

  /* T3b gear stats + unique flags */
  const r2 = D.newRun('warrior', 33);
  r2.equipment = ['w_sword3', 'w_armor3', 'w_amulet1', 'r_boot1', 'r_armor3', 'm_gem'];
  D.recalc(r2);
  const st2 = r2.stats;
  G.player.buffs = [];
  const oldRun = G.run; G.run = r2; G.player.hpMax = st2.hpMax; G.player.hp = st2.hpMax;
  const mob = G.spawnMonster('slime', false);
  G.hitEnemy(mob, 1e9);
  const stealth = G.player.stealthT || 0;
  const burnMob = G.spawnMonster('slime', false);
  G.status(burnMob, 'burn', 3, 20);
  G.run = oldRun;
  R.t3b = { atk: Math.round(st2.atk), def: Math.round(st2.def), hp: st2.hpMax, rr: st2.resRegenPct || 0, flags: Object.keys(r2.flags), stealth };

  /* T4 skills */
  G.run.skillPoints = 1; G.run.gold = 1200;
  DSC.UI.showSkills('map');
  const u0 = Object.keys(G.run.unlocked).length;
  const lockedBtn = document.querySelector('#sk-list .skill-row.locked .mini-btn');
  if (lockedBtn) lockedBtn.click();
  const u1 = Object.keys(G.run.unlocked).length;
  const upBtn = document.querySelector('#sk-list .skill-row.on .mini-btn.gold');
  const g0 = G.run.gold;
  if (upBtn) upBtn.click();
  R.t4 = { opened: !document.getElementById('scr-skills').classList.contains('hidden'), unlockedDelta: u1 - u0, upSpent: g0 - G.run.gold };
  DSC.UI.show('map'); d.tick(2);

  /* T5 affixes */
  const seen = {}; let shieldOk = false, splitOk = false;
  for (let i = 0; i < 160 && Object.keys(seen).length < 6; i++) {
    const e = G.spawnMonster('slime', true);
    (e.affix || []).forEach(a => seen[a] = 1);
    if (e.affix.indexOf('shield') >= 0 && !shieldOk) { const s0 = e.shield; G.hitEnemy(e, 10); shieldOk = (e.shield === s0 - 10 && e.hp === e.max); }
    if (e.affix.indexOf('split') >= 0 && !splitOk) { const n = G.enemies.length; G.hitEnemy(e, e.hp * 9); splitOk = (G.enemies.length === n + 2); }
  }
  R.t5 = { kinds: Object.keys(seen).sort(), shieldOk, splitOk };

  /* T6 boss phase + death */
  d.jump(3, D.stagesInLayer(3) - 1); d.tick(20);
  const boss0 = G.boss ? { name: G.boss.name, hp: Math.round(G.boss.max), phase: G.boss.phase } : null;
  if (G.boss) { G.boss.hp = G.boss.max * 0.5; d.tick(2); }
  const phase2 = G.boss ? G.boss.phase : 0;
  let mv = { bullets: 0, rain: 0, collapsed: false, hit: 0 };
  if (G.boss) {
    const s0 = G.shots.length;
    d.bossMove('bullet'); mv.bullets = G.shots.length - s0;
    d.bossMove('rain'); mv.rain = G.strikes.length;
    const r0 = G.room.arena.r; d.bossMove('collapse'); mv.collapsed = G.room.arena.r < r0;
    const p = G.player; p.hp = 1e9; p.hpMax = 1e9; p.invuln = 0; p.dashT = 0;
    const h0 = p.hp; d.shotAt(50); d.tick(24); mv.hit = Math.round(h0 - p.hp);
  }
  if (G.boss) { G.hitEnemy(G.boss, G.boss.max * 2); d.tick(60); untilState(['loot', 'map', 'play', 'levelup'], 160); }
  R.t6 = { boss: boss0, phase2, after: G.state };
  R.t6b = mv;

  /* T7 final boss + clear */
  d.jump(7, D.stagesInLayer(7) - 1); d.tick(20);
  const finalBoss = G.boss ? Math.round(G.boss.max) : 0;
  if (G.boss) G.hitEnemy(G.boss, G.boss.max * 2);
  untilState('clear', 400);
  R.t7 = { finalBoss, state: G.state, meta: D.loadMeta() };

  /* T9 potions + events */
  d.start('warrior', 4242); d.tick(20);
  G.run.potions = { p_hp: 1, p_shield: 1, p_power: 1 }; d.tick(3);
  G.player.hp = 100;
  document.querySelector('#potion-bar .potion[data-p="p_hp"]').click();
  const healed = Math.round(G.player.hp);
  document.querySelector('#potion-bar .potion[data-p="p_shield"]').click();
  const shield = Math.round(G.player.shield);
  const atk0 = G.stats().atk;
  document.querySelector('#potion-bar .potion[data-p="p_power"]').click();
  const atk1 = G.stats().atk;
  R.t9 = { healed, shield, atkUp: atk1 > atk0 };

  const ev = D.newRun('warrior', 77); ev.gold = 900; ev.hp = 400;
  ev.equipment[0] = D.itemsOf('warrior').filter(x => x.slot === 'weapon' && x.tier === 1)[0].id;
  const g9 = ev.gold; D.applyEvent(ev, 'gamble'); const gamble = ev.gold !== g9;
  const w0 = ev.equipment[0]; D.applyEvent(ev, 'smith_upgrade'); const smith = ev.equipment[0] !== w0;
  R.t9.gamble = gamble; R.t9.smith = smith;

  /* T8 save */
  try { localStorage.clear(); } catch (e) {}
  d.start('ranger', 99); d.tick(20); d.jump(2, 1); d.tick(10);
  G.run.gold = 321; D.saveRun(G.run);
  const saves = D.listSaves();
  R.t8 = { saved: saves.length > 0, gold: saves[0] ? saves[0].data.gold : 0 };
  /* T10 melee actually reaches the player + HUD/panel wiring */
  d.start('warrior', 31); d.tick(30); d.jump(1, 1); d.tick(20);
  G.enemies.length = 0;
  const pp = G.player; pp.hp = pp.hpMax;
  const mob10 = G.spawnMonster('slime', false);
  mob10.x = pp.x + 40; mob10.y = pp.y; mob10.windup = 0;
  const hp0 = pp.hp; d.tick(180);
  const meleeDmg = Math.round(hp0 - pp.hp);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k' }));
  const kState = G.state, kShown = !document.querySelector('#scr-skills').classList.contains('hidden');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  const afterEscState = G.state;
  G.run.skillPoints = 2; DSC.UI.show('play'); d.tick(2);
  const badge = document.getElementById('pt-badge');
  const badgeShown = !badge.classList.contains('hidden');
  badge.click();
  const badgeOpened = G.state === 'pause' && !document.querySelector('#scr-skills').classList.contains('hidden');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  G.player.res = G.run.stats.resMax; d.tick(2);
  const resText = (document.getElementById('rage-num') || {}).textContent || '';
  const resLabel = (document.getElementById('rage-lab') || {}).textContent || '';
  const rageW = parseFloat((document.getElementById('rage-fill') || {}).style ? document.getElementById('rage-fill').style.width : '') || 0;
  const rageReady = document.getElementById('rage').classList.contains('ready');
  R.t10 = { meleeDmg, kState, kShown, afterEscState, badgeShown, badgeOpened, resText, resLabel, rageW, rageReady };


  /* T11 评审修复回归 */
  d.start('warrior', 777); d.tick(40); d.jump(1, 1); d.tick(120);
  const e0 = G.enemies.filter(x => !x.dead)[0];
  let nanOk = null;
  if (e0) { e0.hp = e0.max; G.hitEnemy(e0, NaN, {}); nanOk = isFinite(e0.hp) && e0.hp === e0.max; }

  G.run.talents['w_knock'] = 2; D.recalc(G.run);
  const knockFlag = G.run.flags.knock, knockType = typeof G.run.flags.knock;
  let kxOk = false;
  if (e0) { e0.kx = 0; G.knock(e0, 90 * (1 + knockFlag), 0); kxOk = isFinite(e0.kx); }

  G.run.talents['w_guard'] = 1; G.run.books.push({ id: 'b_thorn', lvl: 2 }); D.recalc(G.run);
  const thorns = G.stats().thorns;
  let thornsDmg = 0;
  if (e0) { e0.hp = e0.max; const before = e0.hp; G.damagePlayer(100, e0); thornsDmg = before - e0.hp; }

  const rm = D.newRun('mage', 8); rm.talents['m_pen'] = 2; D.recalc(rm);
  const spellPen = rm.stats.spellPen;

  const rb = D.newRun('warrior', 10);
  rb.books = [{ id: 'b_thick', lvl: 4 }, { id: 'b_regen', lvl: 1 }, { id: 'b_guard', lvl: 1 }, { id: 'b_rage', lvl: 1 }, { id: 'b_thorn', lvl: 1 }];
  const need = D.takeBook(rb, 'b_steel');
  const keptLv4 = rb.books.filter(b => b.id === 'b_thick' && b.lvl === 4).length === 1;
  D.takeBook(rb, 'b_steel', 0);
  const replaced = rb.books[0].id === 'b_steel' && keptLv4 === false ? true : (rb.books.filter(b => b.id === 'b_steel').length === 1);

  /* 起手：绿史莱姆 0.8s 才造成伤害 */
  d.start('warrior', 778); d.tick(30); d.jump(1, 1); d.tick(60);
  G.enemies.forEach(x => { x.dead = true; }); G.enemies = []; G.curWave = null; G.waveQueue = [];
  G.player.hp = G.player.hpMax = 5000;
  const sl = G.spawnMonster('slime', false);
  sl.x = G.player.x + 46; sl.y = G.player.y; sl.cd = 0; sl.hp = sl.max = 2000;
  const hpA = G.player.hp; d.tick(30); const hpB = G.player.hp;   // 0.5s
  d.tick(30); const hpC = G.player.hp;                             // 1.0s
  const slimeNoEarly = hpB === hpA, slimeHit = hpC < hpA;
  const sk = G.spawnMonster('skeleton', false);
  const skWindup1 = sk.windupDur;
  d.jump(6, 1); d.tick(20);
  const sk6 = G.spawnMonster('skeleton', false);
  const skWindup6 = sk6.windupDur;

  /* 黄史莱姆：死后 1.5s 引信，敌我通吃 */
  d.start('warrior', 779); d.tick(30); d.jump(1, 1); d.tick(60);
  G.enemies.forEach(x => { x.dead = true; }); G.enemies = []; G.curWave = null; G.waveQueue = [];
  const yl = G.spawnMonster('slime2', false);
  yl.x = G.player.x + 120; yl.y = G.player.y; yl.hp = 1;
  const buddy = G.spawnMonster('slime', false);
  buddy.x = yl.x + 20; buddy.y = yl.y; buddy.hp = buddy.max = 3000;
  G.hitEnemy(yl, 999, {});
  const bombAfterKill = G.bombs.length;
  for (let i = 0; i < 8 && G.state !== 'play'; i++) handle();
  d.tick(60); const bombT1 = G.bombs.length;           // 1.0s
  const buddyHp = buddy.hp;
  d.tick(45); const bombT2 = G.bombs.length;           // 1.75s
  const buddyHp2 = buddy.hp;
  R.t11 = { nanOk, knockFlag, knockType, kxOk, thorns, thornsDmg, spellPen, need: !!(need && need.needReplace), keptLv4,
            replaced, slimeNoEarly, slimeHit, skWindup1, skWindup6, bombAfterKill, bombT1, bombT2,
            bombFriendly: buddyHp2 < buddyHp };

  /* T12 死 flag 可观测效果 */
  d.start('warrior', 780); d.tick(40); d.jump(1, 1); d.tick(40);
  G.enemies.forEach(x => { x.dead = true; }); G.enemies = []; G.curWave = null; G.waveQueue = [];
  G.player.hp = G.player.hpMax = 9000;
  const FL = ['execbonus','executioner','fullhp','giant','far','frostamp','overload','twist','killstack','burnspread','trapmaster','fury'];
  function clearFlags() { FL.forEach(k => { G.run.flags[k] = 0; }); }
  function dummy(x, y) {
    const e = G.spawnMonster('slime', false);
    e.x = x; e.y = y; e.hp = e.max = 4000; e.shield = 0; e.affix = []; e.invuln = 0; e.dead = false;
    return e;
  }
  function raw(e, dmg, opts, frac) { e.hp = e.max * (frac == null ? 1 : frac); e.invuln = 0; e.shield = 0; const b = e.hp; G.hitEnemy(e, dmg, opts || { basic: true }); return b - e.hp; }
  clearFlags(); const eA = dummy(G.player.x + 60, G.player.y);
  G.run.flags.execbonus = 0.3; eA.hp = eA.max * 0.2; eA.hp = eA.max * 0.2; const dExec = raw(eA, 100, { basic: true }, 0.2);
  clearFlags(); const eFull = dummy(G.player.x + 60, G.player.y); G.run.flags.fullhp = 0.2; const dFull = raw(eFull, 100);
  clearFlags(); const eBig = dummy(G.player.x + 60, G.player.y); eBig.elite = true; G.run.flags.giant = 0.35; const dGiant = raw(eBig, 100); eBig.elite = false;
  clearFlags(); const eFar = dummy(G.player.x + 420, G.player.y); G.run.flags.far = 0.5; const dFar = raw(eFar, 100);
  clearFlags(); const eSl = dummy(G.player.x + 60, G.player.y); eSl.slowT = 2; G.run.flags.frostamp = 0.2; const dFrost = raw(eSl, 100);
  clearFlags(); const eTw = dummy(G.player.x + 60, G.player.y); G.run.flags.twist = 0.3; eTw.slowT = 0; G.hitEnemy(eTw, 10, { skill: true }); const twistOk = eTw.slowT > 0;
  clearFlags(); G.run.flags.killstack = 0.04; const eKs = dummy(G.player.x + 60, G.player.y); eKs.hp = 1; G.hitEnemy(eKs, 999, { basic: true }); const stackN = G.player.stacks;
  clearFlags(); G.run.flags.burnspread = 160; const eBurn = dummy(G.player.x + 60, G.player.y);
  const eNear = dummy(G.player.x + 100, G.player.y); eBurn.burnT = 2; eBurn.burnDps = 30; eBurn.hp = 1; G.hitEnemy(eBurn, 999, { basic: true }); const spreadOk = eNear.burnT > 0;
  clearFlags(); G.player.res = 22; const castNo = D.canCast(G, 'w_whirl'); G.run.flags.overload = 0.4; const castYes = D.canCast(G, 'w_whirl'); G.run.flags.overload = 0;
  const rf = D.newRun('warrior', 781); rf.books = [{ id: 'b_fury', lvl: 1 }]; D.recalc(rf);
  const furySpd = rf.stats.atkSpdPct, furyTaken = rf.stats.dmgTakenPct;
  R.t12 = { dExec: Math.round(dExec), dFull: Math.round(dFull), dGiant: Math.round(dGiant), dFar: Math.round(dFar), dFrost: Math.round(dFrost),
            twistOk: twistOk, stackN: stackN, spreadOk: spreadOk, castNo: castNo, castYes: castYes, furySpd: furySpd, furyTaken: furyTaken };

  /* T13 输入：按住蓄力、松手出招；判定区；反向闪避 */
  d.start('ranger', 790); d.tick(20); d.jump(1, 1); d.tick(30);
  G.enemies.forEach(x => { x.dead = true; }); G.enemies = []; G.curWave = null; G.waveQueue = [];
  const t13cv = D.canvas;
  G.mouse.down = false;
  t13cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 700, clientY: 300, bubbles: true }));
  d.tick(40);
  const t13heldShots = G.shots.length, t13heldCharge = +G.player.charge.toFixed(2);
  window.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }));
  const t13relShots = G.shots.length;
  const t13shotDmg = t13relShots ? G.shots[G.shots.length - 1].dmg : 0;
  const t13heavyOk = t13relShots > 0 && t13shotDmg > G.stats().atk * 1.5;

  d.start('warrior', 791); d.tick(20); d.jump(1, 1); d.tick(30);
  G.enemies.forEach(x => { x.dead = true; }); G.enemies = []; G.curWave = null; G.waveQueue = [];
  G.player.hp = G.player.hpMax = 1000;
  const t13slime = G.spawnMonster('slime', false);
  t13slime.x = G.player.x + 52; t13slime.y = G.player.y; t13slime.cd = 0; t13slime.spd = 0;
  const t13hp0 = G.player.hp;
  d.tick(60);
  const t13missOk = G.player.hp === t13hp0;
  const t13slime2 = G.spawnMonster('slime', false);
  t13slime2.x = G.player.x + 36; t13slime2.y = G.player.y; t13slime2.cd = 0; t13slime2.spd = 0;
  const t13hp1 = G.player.hp;
  d.tick(60);
  const t13hitOk = G.player.hp < t13hp1;

  const t13skB = G.spawnMonster('skeleton', false);
  t13skB.x = G.player.x + 60; t13skB.y = G.player.y; t13skB.spd = 0; t13skB.cd = 0;
  t13skB.windup = 0.55; t13skB.lockAim = 0;
  const t13hp2 = G.player.hp;
  d.tick(12);
  const t13backMiss = G.player.hp === t13hp2;
  const t13skF = G.spawnMonster('skeleton', false);
  t13skF.x = G.player.x + 60; t13skF.y = G.player.y; t13skF.spd = 0; t13skF.cd = 0;
  t13skF.windup = 0.55; t13skF.lockAim = Math.PI;
  const t13hp3 = G.player.hp;
  d.tick(12);
  const t13frontHit = G.player.hp < t13hp3;

  G.keys.d = true; G.keys.w = false; G.player.dashCd = 0; G.tryDash();
  const t13dashDir = G.player.dashDir; G.keys.d = false;
  const t13dashSame = Math.abs(Math.atan2(Math.sin(t13dashDir - 0), Math.cos(t13dashDir - 0))) < 0.06;

  R.t13 = { heldShots: t13heldShots, heldCharge: t13heldCharge, relShots: t13relShots, shotDmg: Math.round(t13shotDmg), heavyOk: t13heavyOk,
            missOk: t13missOk, hitOk: t13hitOk, backMiss: t13backMiss, frontHit: t13frontHit, dashSame: t13dashSame };

  /* T14 Boss 血条位置 / 黄史莱姆投弹 / 战士范围 / 回春 */
  d.start('warrior', 793); d.tick(20); d.jump(3, D.stagesInLayer(3) - 1); d.tick(20);
  for (let i = 0; i < 24 && !G.boss; i++) { d.killAll(); d.tick(40); }
  d.tick(6);
  const bbEl = document.querySelector('#boss-bar');
  const bbRc = bbEl.getBoundingClientRect();
  const t14boss = { alive: !!G.boss, shown: !bbEl.classList.contains('hidden'), w: Math.round(bbRc.width), iw: innerWidth,
                    gapBottom: Math.round(innerHeight - bbRc.bottom) };

  d.start('warrior', 794); d.tick(20); d.jump(1, 1); d.tick(30);
  G.enemies.forEach(x => { x.dead = true; }); G.enemies = []; G.curWave = null; G.waveQueue = [];
  const t14bm = G.spawnMonster('slime2', false);
  t14bm.x = G.player.x + 300; t14bm.y = G.player.y; t14bm.cd = 0; t14bm.spd = 0;
  const t14nb = G.bombs.length;
  d.tick(12);
  const t14bomby = G.bombs.length > t14nb;

  const t14range = { basic: D.CLASSES.warrior.basicRange, whirl: D.SKILL_MAP.w_whirl.radius, regen: D.BOOK_MAP.b_regen.v[3] };
  R.t14 = { boss: t14boss, bomby: t14bomby, range: t14range };

  /* T15 全场可走 / 炸弹上限 */
  d.start('warrior', 901); d.tick(30);
  G.player.hp = G.player.hpMax = 9999;
  const ar0 = G.room.arena.r, ax0 = G.room.arena.x, ay0 = G.room.arena.y;
  G.keys.d = true; d.tick(210); G.keys.d = false; d.tick(2);
  const outD = Math.hypot(G.player.x - ax0, G.player.y - ay0);
  const walkOut = outD > ar0 + 20;
  const inRoom = !G.worldBlocked(G.player.x, G.player.y);
  G.enemies.forEach(x => { x.dead = true; }); G.enemies = []; G.curWave = null; G.waveQueue = [];
  for (let i = 0; i < 10; i++) {
    const bm = G.spawnMonster('slime2', false);
    bm.x = G.player.x + (i - 5) * 30; bm.y = G.player.y - 120; bm.cd = 0; bm.hp = bm.max = 900;
  }
  d.tick(120);
  const bombN = G.bombs.length;
  R.t15 = { walkOut, outD: Math.round(outD), arenaR: ar0, inRoom, bombN };

  /* T16 瞄准跟随鼠标（含相机夹取） */
  d.start('warrior', 902); d.tick(30);
  G.player.x = G.room.w * 48 - 130; G.player.y = G.room.arena.y; d.tick(3);
  G.setMouse(D.W / 2, D.H / 2); d.tick(3);
  const vw = D.W / G.zoom, vh = D.H / G.zoom, rw = G.room.w * 48, rh = G.room.h * 48;
  const ccx = vw >= rw ? rw / 2 : Math.min(Math.max(G.player.x, vw / 2), rw - vw / 2);
  const ccy = vh >= rh ? rh / 2 : Math.min(Math.max(G.player.y, vh / 2), rh - vh / 2);
  const expA = Math.atan2(ccy - G.player.y, ccx - G.player.x);
  const dA = Math.abs(Math.atan2(Math.sin(G.player.aim - expA), Math.cos(G.player.aim - expA)));
  const edgeAimOk = dA < 0.03;

  G.player.x = G.room.arena.x; G.player.y = G.room.arena.y; d.tick(3);
  G.setMouse(D.W * 0.8, D.H / 2); d.tick(3);
  const rightAimOk = Math.abs(G.player.aim) < 0.12;
  R.t16 = { edgeAimOk, dA: +dA.toFixed(4), rightAimOk, aim: +G.player.aim.toFixed(3) };

  /* T17 三选一混合 + 出场动画锁 */
  d.start('warrior', 903); d.tick(20);
  G.run.talents['w_heavy'] = 1;
  const p1 = G.rollTalents();
  const grown1 = p1.filter(t => (G.run.talents[t.id] || 0) > 0).length;

  d.start('warrior', 904); d.tick(20);
  const p2 = G.rollTalents();
  const grown2 = p2.filter(t => (G.run.talents[t.id] || 0) > 0).length;

  d.start('warrior', 905); d.tick(20);
  G.gainExp(G.run.expNeed + 1);
  const luState = G.state;
  const lockId = (G.levelChoices[0] || {}).id;
  const beforeLv = G.run.talents[lockId] || 0;
  G.takeTalent(lockId);
  const lockedOk = (G.run.talents[lockId] || 0) === beforeLv;
  d.tick(48);
  G.takeTalent(lockId);
  const unlockedOk = (G.run.talents[lockId] || 0) === beforeLv + 1;
  R.t17 = { n1: p1.length, grown1, n2: p2.length, grown2, luState, lockedOk, unlockedOk };

  /* T18 动画结束后用真实点击选天赋（回归：升级页 update 不走，游戏时钟不前进） */
  d.start('warrior', 906); d.tick(20);
  G.gainExp(G.run.expNeed + 1);
  await new Promise(function (r) { setTimeout(r, 820); });
  const cardEl = document.querySelector('#lu-cards .talent-card');
  if (cardEl) cardEl.click();
  await new Promise(function (r) { setTimeout(r, 40); });
  R.t18 = { afterClick: G.state, clicked: !!cardEl };


  /* T19 技能书生效：物理吸血（普攻）+ 饮血之弓普攻吸血 + 战意沸腾叠层 */
  d.start('warrior', 1201); d.tick(200);
  let p19 = d.player(); p19.hp = 300; p19.invuln = 999;
  let e19 = d.enemies().find(e => !e.dead);
  const swing19 = () => {
    e19.hp = e19.max = 9000; e19.shield = 0; e19.affix = []; e19.x = p19.x + 46; e19.y = p19.y;
    G.enemies = [e19];
    p19.atkT = 0; p19.atkCd = 0; p19.charging = false; p19.charge = 0;
    const h0 = p19.hp;
    G.setMouse(900, 360); G.setMouseDown(true); G.setMouseDown(false);
    d.tick(45);
    return +(p19.hp - h0).toFixed(2);
  };
  G.run.books = []; D.recalc(G.run);
  const leechNone = swing19();
  G.run.books = [{ id: 'b_leech', lvl: 1 }]; D.recalc(G.run); p19.hp = 300;
  const leechWith = swing19();

  d.start('ranger', 1202); d.tick(200);
  p19 = d.player(); e19 = d.enemies().find(e => !e.dead);
  G.run.equipment = ['r_bow4']; D.recalc(G.run);
  p19.hp = 200;
  const bowGain = (function () {
    e19.hp = e19.max = 9000; e19.shield = 0; e19.affix = []; e19.x = p19.x + 70; e19.y = p19.y;
    G.enemies = [e19]; p19.invuln = 999; p19.atkT = 0; p19.atkCd = 0;
    G.setMouse(900, 360); d.tick(2);
    e19.x = p19.x + Math.cos(p19.aim) * 70; e19.y = p19.y + Math.sin(p19.aim) * 70;
    const h0 = p19.hp;
    G.setMouseDown(true); G.setMouseDown(false); d.tick(70);
    return +(p19.hp - h0).toFixed(2);
  })();

  d.start('warrior', 1203); d.tick(200);
  p19 = d.player(); p19.invuln = 999; e19 = d.enemies().find(e => !e.dead);
  G.run.books = [{ id: 'b_boil', lvl: 1 }]; D.recalc(G.run);
  const boilSwing = (stacks) => {
    p19.stacks = stacks; p19.stackT = 8;
    e19.hp = e19.max = 9000; e19.shield = 0; e19.affix = [];
    G.run.stats.crit = 0;
    const before = e19.hp;
    const bd = G.basicDamage(e19, 1);
    G.hitEnemy(e19, bd.dmg, { basic: true, crit: false });
    return +(before - e19.hp).toFixed(1);
  };
  G.run.stats.crit = 0;
  const boil0 = boilSwing(0), boil5 = boilSwing(5);
  R.t19 = { leechNone: leechNone, leechWith: leechWith, bowGain: bowGain, boil0: boil0, boil5: boil5 };

  /* T20 猎手印记：被标记目标受到伤害 +25% */
  d.start('ranger', 1301); d.tick(200);
  const p20 = d.player(); p20.invuln = 999;
  const e20 = d.enemies().find(e => !e.dead);
  e20.shield = 0; e20.affix = []; e20.max = e20.hp = 9000; e20.x = p20.x + 40; e20.y = p20.y;
  G.enemies = [e20];
  const hit20 = () => { e20.hp = 9000; const h = e20.hp; G.hitEnemy(e20, 100, { basic: true }); return +(h - e20.hp).toFixed(1); };
  const markNone = hit20();
  G.status(e20, 'mark', 8, 0.25);
  const markOn = hit20();
  R.t20 = { none: markNone, marked: markOn };

  /* T22 图鉴：暂停页入口、10 张卡、图标已绘制、可返回 */
  d.start('warrior', 1401); d.tick(30);
  G.state = 'pause'; DSC.UI.show('pause');
  click('#btn-pause-bestiary');
  await new Promise(r => setTimeout(r, 260));
  const bstEl = document.querySelector('#scr-bestiary');
  const bstCards = document.querySelectorAll('#bst-grid .bst-card');
  const bstArt = bstCards[0] ? bstCards[0].querySelector('canvas') : null;
  let bstPainted = false;
  try {
    const gb = bstArt.getContext('2d');
    const px = gb.getImageData(0, 0, bstArt.width, bstArt.height).data;
    for (let i = 3; i < px.length; i += 4) { if (px[i] > 0) { bstPainted = true; break; } }
  } catch (e) {}
  const bstName = bstCards[0] ? bstCards[0].querySelector('.bst-name b').textContent : '';
  const bstShown = !bstEl.classList.contains('hidden');
  click('#btn-bestiary-back');
  const bstBack = !document.querySelector('#scr-pause').classList.contains('hidden');
  R.t22 = { shown: bstShown, cards: bstCards.length, painted: bstPainted, name: bstName, back: bstBack };

  /* T23 箭雨以准心为中心 + 多重射击书的减伤 */
  d.start('ranger', 1501); d.tick(90);
  const p23 = d.player();
  G.run.unlocked['r_rain'] = true; G.run.skillLv['r_rain'] = 1; G.run.loadout.q = 'r_rain'; DSC.recalc(G.run);
  p23.res = 100;
  const e23 = G.enemies.filter(x => !x.dead).slice(0, 3);
  e23.forEach((e, i) => { e.x = p23.x + 70 + (i - 1) * 10; e.y = p23.y + (i - 1) * 10; e.spd = 0; e.cd = 99; e.hp = e.max; });
  const e23b = G.spawnMonster('slime', false);
  e23b.x = p23.x - 120; e23b.y = p23.y + 30; e23b.spd = 0; e23b.cd = 99; e23b.hp = e23b.max;
  d.tick(2);
  const t23x = p23.x + 70, t23y = p23.y;
  G.setMouse((t23x - G.cam.x) * G.zoom + innerWidth / 2, (t23y - G.cam.y) * G.zoom + innerHeight / 2);
  d.tick(2);
  G.castSlot('q');
  const rain23 = G.effects.filter(f => f.type === 'rain')[0];
  d.tick(75);
  const t23hitA = +(e23.reduce((a, e) => a + (e.max - e.hp), 0)).toFixed(1);
  const t23hitB = +(e23b.max - e23b.hp).toFixed(1);

  G.run.books = []; DSC.recalc(G.run); G.run.stats.crit = 0;
  G.player.atkCd = 0; G.player.atkT = 0; G.shots = [];
  G.basicAttack();
  const t23oneShots = G.shots.length, t23oneDmg = G.shots[0] ? G.shots[0].dmg : 0;
  G.run.books = [{ id: 'b_multi', lvl: 1 }]; DSC.recalc(G.run); G.run.stats.crit = 0;
  G.player.atkCd = 0; G.player.atkT = 0; G.shots = [];
  G.basicAttack();
  const t23multiShots = G.shots.length, t23multiDmg = G.shots[0] ? G.shots[0].dmg : 0;
  R.t23 = {
    rainDx: rain23 ? Math.round(rain23.x - p23.x) : null, rainR: rain23 ? rain23.r : 0,
    hitA: t23hitA, hitB: t23hitB,
    oneShots: t23oneShots, multiShots: t23multiShots,
    oneDmg: Math.round(t23oneDmg), multiDmg: Math.round(t23multiDmg)
  };

  /* T24 万箭齐发：同样以准心为中心 */
  d.start('ranger', 1502); d.tick(90);
  const p24 = d.player();
  G.run.unlocked['r_volley'] = true; G.run.skillLv['r_volley'] = 1; G.run.loadout.r = 'r_volley';
  DSC.recalc(G.run); p24.res = 100; G.run.stage = 0;
  d.tick(2);
  const t24x = p24.x - 120, t24y = p24.y + 10;
  G.setMouse((t24x - G.cam.x) * G.zoom + innerWidth / 2, (t24y - G.cam.y) * G.zoom + innerHeight / 2);
  d.tick(2);
  G.castSlot('r');
  const rain24 = G.effects.filter(f => f.type === 'rain')[0];
  d.tick(30);
  const falls24 = G.effects.filter(f => f.type === 'fall').length;
  R.t24 = { dx: rain24 ? Math.round(rain24.x - p24.x) : null, r: rain24 ? rain24.r : 0, falls: falls24 };
  /* T25 连爆：按次计数 5/3/1，爆炸 20/30/40%；法师重击怒气 +3 */
  d.start('ranger', 1503); d.tick(90);
  const p25 = d.player();
  G.curWave = null; G.waveQueue = [];
  G.run.talents.r_poison = 1; DSC.recalc(G.run); G.run.stats.crit = 0; p25.aim = 0;
  const marks25 = [];
  for (let i = 0; i < 5; i++) {
    G.shots = []; p25.atkCd = 0; p25.atkT = 0; p25.charge = 0;
    G.basicAttack();
    marks25.push(!!(G.shots[0] && G.shots[0].miniBlast));
  }
  const e25 = G.spawnMonster('slime', false);
  e25.x = p25.x + 120; e25.y = p25.y; e25.def = 0; e25.hp = 900; e25.max = 900; e25.shield = 0; e25.spd = 0;
  G.miniBlast(p25.x + 120, p25.y, 40, null);
  const s25a = 900 - e25.hp;
  G.run.talents.r_poison = 3; DSC.recalc(G.run); G.run.stats.crit = 0; e25.hp = 900;
  G.miniBlast(p25.x + 120, p25.y, 40, null);
  const s25b = 900 - e25.hp;
  d.start('mage', 1504); d.tick(90);
  const p25m = d.player();
  G.curWave = null; G.waveQueue = []; G.run.stats.crit = 0;
  const m25 = G.enemies.filter(x => !x.dead)[0];
  m25.x = p25m.x + 200; m25.y = p25m.y; m25.def = 0; m25.hp = 9000; m25.max = 9000; m25.spd = 0; m25.cd = 99;
  G.enemies = [m25];
  p25m.aim = 0; p25m.res = 0; p25m.atkCd = 0; p25m.atkT = 0; p25m.charge = 1.35;
  G.mouseWorld = { x: p25m.x + 200, y: p25m.y };
  const m25hp = m25.hp;
  G.basicAttack(); d.tick(40);
  R.t25 = { marks: marks25, s1: s25a, s3: s25b, mageDmg: Math.round(m25hp - m25.hp), mageRes: G.player.res };
  return R;
})()
`;
fs.writeFileSync(exprPath, scenario);

const r = spawnSync(process.execPath, [path.join(__dirname, 'cdp.js'), url, '1500', png || '', exprPath], { encoding: 'utf8', timeout: 240000 });
let report;
try { report = JSON.parse(r.stdout); } catch (e) { console.log(r.stdout, r.stderr); process.exit(2); }
if (report.error) { console.error('verify: page threw', report.error); process.exit(2); }
if (report.result && report.result.error) { console.error('verify: scenario threw', report.result.error); process.exit(2); }
if ((report.errors || []).length) { console.error('verify: console errors', report.errors); process.exit(2); }

const R = report.result;
const checks = [];
const ck = (name, ok, detail) => checks.push({ name, ok: !!ok, detail });
const bookAudit = require('./audit-books').audit();
ck('T21 技能书接线审计（属性/词条都有消费点）', bookAudit.ok && bookAudit.checked === 30, bookAudit.issues);
ck('T22 暂停页可打开图鉴（10 种、图标已绘制、可返回）', R.t22 && R.t22.shown && R.t22.cards === 10 && R.t22.painted && R.t22.back, R.t22);
ck('T23 箭雨落在准心处，范围外敌人不吃伤害', R.t23 && R.t23.rainDx === 70 && R.t23.rainR === 120 && R.t23.hitA > 0 && R.t23.hitB === 0, R.t23);
ck('T23 多重射击书 +1 箭且单发降 25%', R.t23 && R.t23.multiShots === R.t23.oneShots + 1 && R.t23.multiDmg <= R.t23.oneDmg * 0.78 && R.t23.multiDmg >= R.t23.oneDmg * 0.72, R.t23);
ck('T24 万箭齐发落在准心处（半径 170）', R.t24 && R.t24.dx === -120 && R.t24.r === 170 && R.t24.falls > 0, R.t24);
ck('T25 连爆按次计数（第 5 次才炸）', R.t25 && R.t25.marks.join() === 'false,false,false,false,true', R.t25);
ck('T25 连爆爆炸 = 该箭 20%/40%', R.t25 && Math.abs(R.t25.s1 - 8) < 0.6 && Math.abs(R.t25.s3 - 16) < 0.6, R.t25);
ck('T25 法师重击怒气 +3 且伤害生效', R.t25 && R.t25.mageRes === 3 && R.t25.mageDmg > 0, R.t25);
ck('T0 标题→选职业→开局', R.t0 && R.t0.selShown && R.t0.state === 'play' && R.t0.cls === 'mage', R.t0);
ck('T1 开局：战士 30 攻、3 技能', R.t1 && R.t1.state === 'play' && R.t1.atk === 30 && R.t1.unlocked === 3, R.t1);
ck('T1 第 1 层 5 关', R.t1 && R.t1.stages === 5, R.t1 && R.t1.stages);
ck('T2 清关后进入地图', R.t2 && R.t2.state === 'map' && R.t2.doors.length > 0, R.t2);
ck('T3 商店：扣钱并装备', !R.t3 || R.t3.skipped || (R.t3.bought && R.t3.equipped > 0), R.t3);
ck('T3b 装备属性生效（攻 120 / 防 48 / 血 950）', R.t3b && R.t3b.atk >= 120 && R.t3b.def >= 48 && R.t3b.hp >= 950, R.t3b);
ck('T3b 装备唯一效果登记', R.t3b && ['lowhp20', 'block50', 'reflect10'].every(f => R.t3b.flags.indexOf(f) >= 0), R.t3b && R.t3b.flags);
ck('T3b 影舞者击杀隐身', R.t3b && R.t3b.stealth > 0, R.t3b && R.t3b.stealth);
ck('T4 技能面板打开', R.t4 && R.t4.opened, R.t4);
ck('T4 激活消耗 1 点', R.t4 && R.t4.unlockedDelta === 1, R.t4);
ck('T4 升级消耗金币', R.t4 && R.t4.upSpent > 0, R.t4);
ck('T5 六种词缀都会出现', R.t5 && R.t5.kinds.length === 6, R.t5 && R.t5.kinds);
ck('T5 护盾吸收', R.t5 && R.t5.shieldOk, R.t5);
ck('T5 死亡分裂 +2', R.t5 && R.t5.splitOk, R.t5);
ck('T6 Boss 生成', R.t6 && R.t6.boss && R.t6.boss.hp > 1000, R.t6 && R.t6.boss);
ck('T6 Boss 进入二阶段', R.t6 && R.t6.phase2 >= 2, R.t6 && R.t6.phase2);
ck('T6 Boss 死亡后流程继续', R.t6 && R.t6.after !== 'dead', R.t6 && R.t6.after);
ck('T6b 弹幕 16 发', R.t6b && R.t6b.bullets >= 16, R.t6b);
ck('T6b 箭雨 5 次落点', R.t6b && R.t6b.rain === 5, R.t6b);
ck('T6b 塌方缩小场地', R.t6b && R.t6b.collapsed, R.t6b);
ck('T6b 敌方弹丸命中玩家', R.t6b && R.t6b.hit > 0, R.t6b);
ck('T7 最终 Boss 血量 >2 万', R.t7 && R.t7.finalBoss > 20000, R.t7 && R.t7.finalBoss);
ck('T7 击杀后进入结算', R.t7 && R.t7.state === 'clear', R.t7 && R.t7.state);
ck('T7 meta 记录通关', R.t7 && R.t7.meta && R.t7.meta.clears >= 1 && R.t7.meta.bestLevel === 7, R.t7 && R.t7.meta);
ck('T9 回血药 35%', R.t9 && Math.abs(R.t9.healed - (100 + 650 * 0.35)) < 2, R.t9);
ck('T9 护盾 25%', R.t9 && Math.abs(R.t9.shield - 650 * 0.25) < 2, R.t9);
ck('T9 力量药剂 +15% 攻击', R.t9 && R.t9.atkUp, R.t9);
ck('T9 事件：赌徒 / 铁匠生效', R.t9 && R.t9.gamble && R.t9.smith, R.t9);
ck('T10 近战怪物能打到玩家（修 separation/reach）', R.t10 && R.t10.meleeDmg > 5, R.t10 && R.t10.meleeDmg);
ck('T10 K 在战斗中打开技能面板并暂停', R.t10 && R.t10.kState === 'pause' && R.t10.kShown && R.t10.afterEscState === 'play', R.t10);
ck('T10 技能点徽章可见且能打开面板', R.t10 && R.t10.badgeShown && R.t10.badgeOpened, R.t10);
ck('T10 HUD 左下显示怒气条（名称 + 当前/上限 + 进度）', R.t10 && /\d+ \/ \d+/.test(R.t10.resText) && R.t10.resLabel.length > 0 && R.t10.rageW > 0, R.t10);
ck('T10 大招冷却结束后怒气满会点亮', R.t10 && R.t10.rageReady === true, R.t10);
ck('T11 NaN 伤害不会让怪永久不死', R.t11 && R.t11.nanOk, R.t11);
ck('T11 flags 为数值且击退有效', R.t11 && R.t11.knockType === 'number' && R.t11.knockFlag > 0.3 && R.t11.kxOk, R.t11);
ck('T11 荆棘反伤真的生效', R.t11 && R.t11.thorns > 0 && R.t11.thornsDmg > 0, R.t11);
ck('T11 法师穿透进入 stats', R.t11 && R.t11.spellPen > 0, R.t11 && R.t11.spellPen);
ck('T11 满书要求替换而非静默覆盖', R.t11 && R.t11.need && R.t11.keptLv4, R.t11);
ck('T11 指定槽位替换成功', R.t11 && R.t11.replaced, R.t11);
ck('T11 绿史莱姆 0.5s 内不造成伤害、1s 内命中', R.t11 && R.t11.slimeNoEarly && R.t11.slimeHit, R.t11);
ck('T11 骷髅起手 0.6s、后期更快', R.t11 && R.t11.skWindup1 === 0.6 && R.t11.skWindup6 < 0.6, R.t11);
ck('T11 黄史莱姆死后留 1.5s 引信并波及队友', R.t11 && R.t11.bombAfterKill === 1 && R.t11.bombT1 === 1 && R.t11.bombT2 === 0 && R.t11.bombFriendly, R.t11);
ck('T12 处刑对残血增伤', R.t12 && R.t12.dExec >= 125, R.t12 && R.t12.dExec);
ck('T12 猎手对满血增伤', R.t12 && R.t12.dFull >= 115, R.t12 && R.t12.dFull);
ck('T12 巨人杀手对精英增伤', R.t12 && R.t12.dGiant >= 130, R.t12 && R.t12.dGiant);
ck('T12 追踪对远处增伤', R.t12 && R.t12.dFar >= 140, R.t12 && R.t12.dFar);
ck('T12 冰霜之心对减速增伤', R.t12 && R.t12.dFrost >= 115, R.t12 && R.t12.dFrost);
ck('T12 时间扭曲命中减速', R.t12 && R.t12.twistOk, R.t12 && R.t12.twistOk);
ck('T12 战意击杀叠层', R.t12 && R.t12.stackN === 1, R.t12 && R.t12.stackN);
ck('T12 灼烧扩散波及邻近', R.t12 && R.t12.spreadOk, R.t12 && R.t12.spreadOk);
ck('T12 奥术过载抬高消耗', R.t12 && R.t12.castNo && !R.t12.castYes, R.t12);
ck('T12 狂战之血攻速与受伤', R.t12 && R.t12.furySpd >= 0.10 && R.t12.furyTaken >= 0.05, R.t12);
ck('T13 射手按住蓄力不连发', R.t13 && R.t13.heldShots === 0 && R.t13.heldCharge > 0.4, R.t13);
ck('T13 松手才出箭且蓄力为重击', R.t13 && R.t13.relShots === 1 && R.t13.heavyOk, R.t13);
ck('T13 史莱姆圈外落空、圈内命中', R.t13 && R.t13.missOk && R.t13.hitOk, R.t13);
ck('T13 骷髅背后落空、正面命中', R.t13 && R.t13.backMiss && R.t13.frontHit, R.t13);
ck('T13 空格沿移动方向闪避', R.t13 && R.t13.dashSame, R.t13);
ck('T14 Boss 血条在屏幕下方且占 2/3 宽', R.t14 && R.t14.boss.shown && R.t14.boss.alive && Math.abs(R.t14.boss.w - R.t14.boss.iw * 2 / 3) < R.t14.boss.iw * 0.06 && R.t14.boss.gapBottom < 160, R.t14 && R.t14.boss);
ck('T14 黄史莱姆会投掷大范围炸弹', R.t14 && R.t14.bomby, R.t14 && R.t14.bomby);
ck('T14 战士普攻与旋风范围已收窄', R.t14 && R.t14.range.basic <= 80 && R.t14.range.whirl <= 110, R.t14 && R.t14.range);
ck('T14 回春回复量至少砍到三分之一', R.t14 && R.t14.range.regen <= 0.005, R.t14 && R.t14.range.regen);
ck('T15 玩家可以走出竞技场圆、且不出场景', R.t15 && R.t15.walkOut && R.t15.inRoom, R.t15);
ck('T15 炸弹数量有上限', R.t15 && R.t15.bombN <= 6, R.t15 && R.t15.bombN);
ck('T16 贴墙时准星仍与画面一致', R.t16 && R.t16.edgeAimOk, R.t16);
ck('T16 鼠标在右侧时朝右攻击', R.t16 && R.t16.rightAimOk, R.t16);
ck('T17 有旧天赋时 1~2 张旧 + 其余新', R.t17 && R.t17.n1 === 3 && R.t17.grown1 >= 1 && R.t17.grown1 <= 2, R.t17);
ck('T17 全新角色三张都是新天赋', R.t17 && R.t17.n2 === 3 && R.t17.grown2 === 0, R.t17);
ck('T17 升级页 0.7s 内不能点选', R.t17 && R.t17.lockedOk && R.t17.unlockedOk, R.t17);
ck('T18 动画结束后点击天赋能正常选中', R.t18 && R.t18.clicked && R.t18.afterClick === 'play', R.t18);
ck('T20 标记目标受到伤害 +25%', R.t20 && R.t20.marked >= R.t20.none * 1.2, R.t20);
ck('T19 物理吸血书让普攻回血', R.t19 && R.t19.leechWith > 0 && R.t19.leechWith > R.t19.leechNone, R.t19);
ck('T19 饮血之弓普攻吸血生效', R.t19 && R.t19.bowGain > 0, R.t19);
ck('T19 战意沸腾 5 层增伤', R.t19 && R.t19.boil5 > R.t19.boil0 * 1.08, R.t19);
ck('T8 存档写入', R.t8 && R.t8.saved && R.t8.gold === 321, R.t8);

let fail = 0;
checks.forEach((c) => { if (!c.ok) fail++; console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : '  ' + JSON.stringify(c.detail))); });
console.log(fail === 0 ? 'verify ok · ' + checks.length + ' checks' : 'verify FAILED · ' + fail + '/' + checks.length);
process.exit(fail === 0 ? 0 : 1);
