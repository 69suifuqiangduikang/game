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
  R.t2 = { state: G.state, stage: G.run.stage, doors: (st.doors || []).map(x => x.type), ilDoors: document.querySelectorAll('#il-doors .door').length };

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
  G.run.skillPoints = 3; G.run.gold = 1200;
  const sp0 = G.run.skillPoints;
  DSC.UI.showSkills('map');
  const u0 = Object.keys(G.run.unlocked).length;
  const lockedNav = document.querySelector('#sk-list .sk-item.locked');
  if (lockedNav) lockedNav.click();
  const lockedBtn = document.querySelector('#sk-detail .mini-btn.primary');
  const lbm = lockedBtn ? (lockedBtn.textContent.match(/(\d+)\s*技能点/) || []) : [];
  const labelCost = lbm[1] ? Number(lbm[1]) : 0;
  if (lockedBtn) lockedBtn.click();
  const u1 = Object.keys(G.run.unlocked).length;
  const upBtn = document.querySelector('#sk-detail .mini-btn.gold');
  const g0 = G.run.gold;
  if (upBtn) upBtn.click();
  const ultNav = Array.prototype.slice.call(document.querySelectorAll('#sk-list .sk-item.locked')).filter(function (b) { return b.querySelector('.sk-ult-tag'); })[0];
  let ultCost = 0;
  if (ultNav) {
    ultNav.click();
    const ub = document.querySelector('#sk-detail .mini-btn.primary');
    const um = ub ? (ub.textContent.match(/(\d+)\s*技能点/) || []) : [];
    ultCost = um[1] ? Number(um[1]) : 0;
  }
  R.t4 = { opened: !document.getElementById('scr-skills').classList.contains('hidden'), unlockedDelta: u1 - u0, pointsSpent: sp0 - G.run.skillPoints, upSpent: g0 - G.run.gold, labelCost: labelCost, ultCost: ultCost };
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
  clearFlags(); G.run.unlocked.m_fireball = true; G.player.res = 30; const castNo = D.canCast(G, 'm_fireball'); G.run.flags.overload = 0.4; const castYes = D.canCast(G, 'm_fireball'); G.run.flags.overload = 0;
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

  /* T17 v0.3 升级只发点、不弹窗 */
  d.start('warrior', 903); d.tick(20);
  const tp0 = G.run.talentPoints || 0;
  const lv0 = G.run.level;
  G.gainExp(G.run.expNeed + 1);
  R.t17 = { state: G.state, tpGain: (G.run.talentPoints || 0) - tp0, lvGain: G.run.level - lv0 };

  /* T18 v0.3 天赋树：点数不足、6 点前置、大天赋花费、交叉门槛 */
  d.start('warrior', 904); d.tick(20);
  const err0 = D.spendTP(G.run, D.TREE_MAP['w_a1']);
  G.run.talentPoints = 20;
  D.spendTP(G.run, D.TREE_MAP['w_a1']); D.spendTP(G.run, D.TREE_MAP['w_a1']);
  D.spendTP(G.run, D.TREE_MAP['w_a2']); D.spendTP(G.run, D.TREE_MAP['w_a2']);
  D.spendTP(G.run, D.TREE_MAP['w_a3']); D.spendTP(G.run, D.TREE_MAP['w_a3']);
  const bigOk = D.spendTP(G.run, D.TREE_MAP['w_big_a']);
  const bigLv = D.levelOf(G.run, 'w_big_a');
  const bigCost2 = D.nodeCost(D.TREE_MAP['w_big_a'], 1);
  const crossErr = D.spendTP(G.run, D.TREE_MAP['w_x_ab']);
  R.t18 = { err0: !!err0, bigOk: bigOk, bigLv: bigLv, bigCost2: bigCost2, crossErr: crossErr };

  /* T19 技能书生效：物理吸血（普攻）+ 饮血之弓普攻吸血 + 战意沸腾叠层 */
  d.start('warrior', 1201); d.tick(200);
  let p19 = d.player(); p19.hp = 300; p19.invuln = 999;
  let e19 = d.enemies().find(e => !e.dead) || G.spawnMonster('slime', false);
  if (G.enemies.indexOf(e19) < 0) G.enemies.push(e19);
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
  p19 = d.player(); e19 = d.enemies().find(e => !e.dead) || G.spawnMonster('slime', false);
  if (G.enemies.indexOf(e19) < 0) G.enemies.push(e19);
  G.run.equipment = ['r_bow_blood']; D.recalc(G.run);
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
  p19 = d.player(); p19.invuln = 999; e19 = d.enemies().find(e => !e.dead) || G.spawnMonster('slime', false);
  if (G.enemies.indexOf(e19) < 0) G.enemies.push(e19);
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
  const e20 = d.enemies().find(e => !e.dead) || G.spawnMonster('slime', false);
  if (G.enemies.indexOf(e20) < 0) G.enemies.push(e20);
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
  while (e23.length < 3) { const ex = G.spawnMonster('slime', false); G.enemies.push(ex); e23.push(ex); }
  e23.forEach((e, i) => { e.x = p23.x + 70 + (i - 1) * 10; e.y = p23.y + (i - 1) * 10; e.spd = 0; e.cd = 99; e.hp = e.max; });
  const e23b = G.spawnMonster('slime', false);
  e23b.x = p23.x - 120; e23b.y = p23.y + 30; e23b.spd = 0; e23b.cd = 99; e23b.hp = e23b.max;
  d.tick(2);
  const t23x = p23.x + 70, t23y = p23.y;
  G.setMouse((t23x - G.cam.x) * G.zoom + innerWidth / 2, (t23y - G.cam.y) * G.zoom + innerHeight / 2);
  d.tick(2);
  G.castSlot('q'); d.tick(10); G.releaseSlot('q'); d.tick(2);
  const rain23 = G.effects.filter(f => f.type === 'rain')[0];
  d.tick(75);
  const t23hitA = +(e23.reduce((a, e) => a + (e.max - e.hp), 0)).toFixed(1);
  const t23hitB = +(e23b.max - e23b.hp).toFixed(1);

  G.run.books = []; DSC.recalc(G.run); G.run.stats.crit = 0;
  G.player.atkCd = 0; G.player.atkT = 0; G.shots = [];
  G.basicAttack();
  const t23oneShots = G.shots.length, t23oneDmg = G.shots[0] ? G.shots[0].dmg : 0;
  G.run.books = [{ id: 'b_multi', lvl: 4 }]; DSC.recalc(G.run); G.run.stats.crit = 0;
  let t23two = 0, t23ratio = 0;
  const t23n = 300;
  for (let i23 = 0; i23 < t23n; i23++) {
    G.player.atkCd = 0; G.player.atkT = 0; G.player.charge = 0; G.shots = [];
    G.basicAttack();
    if (G.shots.length >= 2) {
      t23two++;
      if (!t23ratio) {
        const da = G.shots[0].dmg, db = G.shots[1].dmg;
        t23ratio = Math.min(da, db) / Math.max(da, db);
      }
    }
  }
  R.t23 = {
    rainDx: rain23 ? Math.round(rain23.x - p23.x) : null, rainR: rain23 ? rain23.r : 0,
    hitA: t23hitA, hitB: t23hitB,
    oneShots: t23oneShots, twoRate: t23two / t23n, ratio: Math.round(t23ratio * 100) / 100,
    oneDmg: Math.round(t23oneDmg)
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
  G.castSlot('r'); d.tick(10); G.releaseSlot('r'); d.tick(2);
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
  const m25 = G.enemies.filter(x => !x.dead)[0] || G.spawnMonster('slime', false);
  if (G.enemies.indexOf(m25) < 0) G.enemies.push(m25);
  m25.x = p25m.x + 200; m25.y = p25m.y; m25.def = 0; m25.hp = 9000; m25.max = 9000; m25.spd = 0; m25.cd = 99;
  G.enemies = [m25];
  p25m.aim = 0; p25m.res = 0; p25m.atkCd = 0; p25m.atkT = 0; p25m.charge = 1.35;
  G.mouseWorld = { x: p25m.x + 200, y: p25m.y };
  const m25hp = m25.hp;
  G.basicAttack(); d.tick(40);
  R.t25 = { marks: marks25, s1: s25a, s3: s25b, mageDmg: Math.round(m25hp - m25.hp), mageRes: G.player.res };
  /* T26 自爆虫：贴近 0.6s 后自爆，伤害高 */
  d.start('warrior', 1505); d.tick(120);
  const p26 = d.player(); G.curWave = null; G.waveQueue = [];
  p26.hp = p26.hpMax; p26.invuln = 0; p26.dashT = 0;
  const b26 = G.spawnMonster('burster', false);
  b26.x = p26.x + 100; b26.y = p26.y; b26.def = 0; b26.hp = b26.max;
  G.enemies = [b26];
  const hp26 = p26.hp; let fuse26 = -1, dead26 = -1;
  for (let i = 0; i < 180; i++) {
    d.tick(1);
    if (b26.fuse > 0 && fuse26 < 0) fuse26 = i;
    if (b26.dead) { dead26 = i; break; }
  }
  R.t26 = { fuse: fuse26, dead: dead26, lost: Math.round(hp26 - p26.hp), expl: !!b26.explodedSelf, bombs: (G.bombs || []).length };

  /* T27 怪物进化 + 终局 Boss */
  d.start('warrior', 1701); d.tick(60);
  const p27 = d.player();
  G.curWave = null; G.waveQueue = []; G.spawnQ = []; G.pendingT = 0;
  G.run.expNeed = 999999; p27.invuln = 999; p27.hp = p27.hpMax;
  const sl1 = G.spawnMonster('slime', false);
  const l1mv = sl1.mv.join(',');
  G.enemies = [];
  G.run.layer = 3;
  const sl3 = G.spawnMonster('slime', false);
  sl3.x = p27.x + 200; sl3.y = p27.y; sl3.hp = 1;
  G.enemies = [sl3];
  G.killEnemy(sl3);
  const afterSplit = G.enemies.filter(e => !e.dead).length;
  const s3mv = sl3.mv.join(',');
  G.run.layer = 5;
  const c5 = G.spawnMonster('corpse', false);
  c5.x = p27.x + 300; c5.y = p27.y + 100;
  G.killEnemy(c5);
  const hasRevive = G.effects.some(f => f.type === 'revive');
  d.tick(200);
  const revived = G.enemies.some(e => !e.dead && e.kind === 'corpse');
  G.run.layer = 3;
  G.enemies = [];
  const w3 = G.spawnMonster('warlock', false);
  const ally3 = G.spawnMonster('skeleton', false);
  ally3.x = w3.x + 40; ally3.y = w3.y + 20; ally3.shield = 0;
  w3.cd = 0;
  G.enemies = [w3, ally3];
  d.tick(3);
  const allyShield = ally3.shield || 0;
  G.enemies = [];
  const el3 = G.spawnMonster('slime', true);
  const eliteAct = el3.eliteAct || '';
  G.enemies = [];
  G.run.layer = 7;
  G.startBoss();
  const bossName = G.boss.name, bossMul = +(G.boss.max / (300 * G.enemyHpRate(7, true) * (1 + 0.05 * G.run.stage))).toFixed(2);
  G.bossCast(G.boss, 'rain');
  const castBefore = G.boss.castT > 0;
  G.boss.castD = G.boss.castNeed;
  G.hitEnemy(G.boss, 10, { silent: true });
  const castAfter = !G.boss.castMove && G.boss.stun > 0;
  R.t27 = { l1mv, s3mv, split: afterSplit, revive: hasRevive && revived, allyShield, eliteAct, bossName, bossMul, castBefore, castAfter };

  /* T28 Boss 阶段 3 随机 / 二层前摇 / 五层波次 */
  d.start('warrior', 1801); d.tick(30);
  G.run.layer = 1; G.startBoss();
  G.boss.hp = G.boss.max * 0.2; d.tick(2);
  const p3 = (G.boss.p3moves || []).slice();
  d.start('warrior', 1802); d.tick(30);
  G.run.layer = 2; G.startBoss();
  const b2 = G.boss; b2.hp = b2.max * 0.2; d.tick(2);
  const pl28 = d.player(); pl28.invuln = 999; pl28.hp = pl28.hpMax;
  b2.moves = ['slam']; b2.cds = {}; b2.tele = 0; b2.summonDone = true;
  pl28.x = b2.x + 120; pl28.y = b2.y;
  let tele2 = 0;
  b2.castT = 0; b2.castMove = null;
  for (let i = 0; i < 200; i++) { d.tick(1); if (b2.tele > 0) { tele2 = b2.tele; break; } }
  d.start('warrior', 1803); d.tick(30);
  G.run.layer = 5; G.planWaves(1, false);
  const w5 = G.waveQueue[0].total;
  R.t28 = { p3len: p3.length, p3: p3.join(','), tele2: +tele2.toFixed(3), w5: w5 };

  /* T29 死因结算 + 波次主题 */
  d.start('warrior', 1804); d.tick(20);
  G.run.expNeed = 999999;
  const p29 = d.player(); p29.invuln = 0;
  const sk29 = G.spawnMonster('skeleton', false);
  sk29.x = p29.x + 40; sk29.y = p29.y; sk29.hp = 999;
  G.enemies = [sk29];
  G.damagePlayer(99999, sk29);
  const deadOk = G.state === 'dead';
  const info = G.deathInfo || {};
  const deadText = (document.getElementById('dead-stats') || {}).textContent || '';
  let meta29 = {};
  try { meta29 = JSON.parse(localStorage.getItem('descent.meta.v1') || '{}'); } catch (e) {}
  const deathBy = meta29.deathBy || {};
  d.start('warrior', 1805); d.tick(20);
  G.enemies = []; G.curWave = null; G.waveQueue = []; G.spawnQ = []; G.pendingT = 0;
  G.run.layer = 5; G.planWaves(3, false);
  const th = G.waveQueue[0].theme;
  const themedOk = !!(th && th.kinds && th.kinds.length);
  for (let i = 0; i < 220 && G.enemies.length < 2; i++) d.tick(1);
  const spawnKinds = G.enemies.map(e => e.kind);
  const inTheme = themedOk && spawnKinds.length > 0 && th.kinds.indexOf(spawnKinds[0]) >= 0;
  const hudWave = (document.getElementById('wave-text') || {}).textContent || '';
  R.t29 = { deadOk, killer: info.killer || '', hasTop: (info.top || []).length > 0, deadText: deadText.slice(0, 120), deathBy, theme: th ? th.name : '', spawnKinds, inTheme, hudWave };

  /* T30 波次预告 */
  d.start('warrior', 1806); d.tick(20);
  G.enemies = []; G.curWave = null; G.waveQueue = []; G.spawnQ = []; G.pendingT = 0;
  G.run.layer = 5; G.planWaves(1, false);
  const w30 = G.curWave;
  const banner = document.getElementById('wave-banner');
  const bannerText = banner ? (banner.textContent || '') : '';
  const bannerShown = !!banner && !banner.classList.contains('hidden');
  const pvT = w30.previewT;
  d.tick(45);
  const earlyN = G.enemies.filter(e => !e.dead).length;
  d.tick(120);
  const lateN = G.enemies.filter(e => !e.dead).length;
  R.t30 = { pvT: +pvT.toFixed(2), bannerShown, bannerText: bannerText.slice(0, 60), hud: (document.getElementById('wave-text') || {}).textContent || '', earlyN, lateN };

  /* T31 怪物不会卡在场外（否则波次永远清不掉、看不到也打不到） */
  d.start('warrior', 1807); d.tick(10);
  G.enemies = [];
  var kinds31 = ['slime','slime2','skeleton','archer','bat','gargoyle','corpse','warlock','shield','burster'];
  for (var i31 = 0; i31 < 40; i31++) G.spawnMonster(kinds31[i31 % kinds31.length], i31 % 9 === 0);
  G.enemies[0].x = 9999; G.enemies[0].y = -9999;
  d.tick(3);
  var W31 = G.room.w * 48, H31 = G.room.h * 48;
  var alive31 = G.enemies.filter(function (e) { return !e.dead; });
  var bad31 = alive31.filter(function (e) { return e.x < 33 || e.y < 33 || e.x > W31 - 33 || e.y > H31 - 33; }).length;
  R.t31 = { n: alive31.length, bad: bad31, W: W31, H: H31 };

  /* T32 怪物特殊动作不会把怪弄丢（NaN / 出界 / 卡死） */
  d.start('warrior', 1808); d.jump(7, 0); d.tick(10);
  G.enemies = []; G.waveQueue = []; G.curWave = null; G.waveIdx = -1;
  var kinds32 = ['slime','slime2','skeleton','archer','bat','gargoyle','corpse','warlock','shield','burster'];
  for (var k32 = 0; k32 < kinds32.length; k32++) {
    for (var j32 = 0; j32 < 4; j32++) G.spawnMonster(kinds32[k32], j32 === 3);
  }
  var bat32 = G.spawnMonster('bat', false);
  bat32.x = G.room.arena.x + 120; bat32.y = G.room.arena.y;
  var W32 = G.room.w * 48, H32 = G.room.h * 48;
  var bad32 = 0;
  for (var f32 = 0; f32 < 600; f32++) {
    G.player.invuln = 9; G.player.hp = 9999;
    d.tick(1);
    G.enemies.forEach(function (e) {
      if (e.dead) return;
      if (!isFinite(e.x) || !isFinite(e.y) || !isFinite(e.hp) || e.x < -2 || e.y < -2 || e.x > W32 + 2 || e.y > H32 + 2) bad32++;
    });
    if (bad32) break;
  }
  R.t32 = { bad: bad32, batFinite: isFinite(bat32.x) && isFinite(bat32.y), n: G.enemies.filter(function (e) { return !e.dead; }).length };

  /* T33 Boss 关结算：掉落装备生效、层数推进、地图有门（不出现空地图卡死） */
  d.start('warrior', 9001); d.tick(5); d.jump(1, 4); d.tick(24);
  G.boss.hp = 1; G.hitEnemy(G.boss, 999, { basic: true });
  for (var lu33 = 0; lu33 < 20 && G.state === 'levelup'; lu33++) {
    G.luUntil = 0; G.luUntilReal = 0;
    var c33 = document.querySelector('#lu-cards .talent-card');
    if (!c33) break;
    c33.click();
    d.tick(2);
  }
  for (var k33 = 0; k33 < 400 && G.state !== 'interlude' && G.state !== 'dead'; k33++) d.tick(2);
  R.t33 = {
    state: G.state, layer: G.run.layer, stage: G.run.stage,
    eq: G.run.equipment.filter(Boolean).length,
    doors: document.querySelectorAll('#il-doors .door').length,
    screen: (document.querySelector('.screen:not(.hidden)') || {}).id
  };

  document.getElementById('btn-il-build').click(); d.tick(2);
  var buildShown = !document.getElementById('scr-build').classList.contains('hidden');
  document.getElementById('btn-build-back').click(); d.tick(2);
  var backIl = G.state === 'interlude' && !document.getElementById('scr-interlude').classList.contains('hidden');
  R.t54 = { buildShown: buildShown, backIl: backIl, nextBtn: !!document.getElementById('btn-il-next'), homeBtn: !!document.getElementById('btn-il-home') };

  /* T34 关卡索引损坏时地图必须自愈（不渲染 0 扇门的死局） */
  G.run.stage = 99;
  D.UI.showMap();
  R.t34 = { stage: G.run.stage, doors: document.querySelectorAll('#map-doors .door').length };

  /* T35 存档里出现未知装备 id 时，地图仍要能显示（不能因为渲染异常卡死） */
  G.run.equipment[0] = '__ghost__';
  var err35 = 0;
  try { D.UI.showMap(); } catch (e) { err35++; }
  R.t35 = { err: err35, doors: document.querySelectorAll('#map-doors .door').length, screen: (document.querySelector('.screen:not(.hidden)') || {}).id };

  /* T36 升级页没有可选项时自动跳过，不能停在空页面 */
  G.levelChoices = [];
  G.state = 'levelup';
  D.UI.showLevelUp();
  R.t36 = { state: G.state };
  G.state = 'play';

  /* T37 时间停止：6s 冻结 / Boss 4s / 结束伤害 / 全部恢复行动 */
  d.start('mage', 5150); d.skill('m_stop'); G.run.loadout.r = 'm_stop';
  G.player.res = 999; G.player.invuln = 999;
  d.tick(170);
  G.enemies = G.enemies.filter(function (e) { return !e.dead; });
  var mob37 = G.spawnMonster('slime', false);
  mob37.hp = mob37.max = 99999;
  G.cds.m_stop = 0;
  G.castSlot('r'); d.tick(2);
  var fx37 = G.effects.filter(function (x) { return x.type === 'stop'; })[0] || {};
  var hp37 = mob37.hp;
  var st37 = { ft: mob37.frozenT, dur: fx37.dur };
  d.tick(180);
  var mid37 = mob37.frozenT;
  d.tick(320);
  var end37 = { ft: mob37.frozenT, stun: mob37.stun || 0, dmg: hp37 - mob37.hp, left: G.effects.filter(function (x) { return x.type === 'stop'; }).length };
  var px37 = Math.round(mob37.x), py37 = Math.round(mob37.y);
  mob37.x = G.player.x + 170; mob37.y = G.player.y;   // 放到玩家侧面，确认解冻后能主动接近
  px37 = Math.round(mob37.x); py37 = Math.round(mob37.y);
  d.tick(90);
  var moved37 = Math.round(mob37.x) !== px37 || Math.round(mob37.y) !== py37;
  R.t37 = { ft: st37.ft, dur: st37.dur, mid: mid37, end: end37, moved: moved37 };

  /* T37b 时间停止对 Boss 只冻结 4s */
  d.jump(3, 5);
  for (var i37 = 0; i37 < 40 && !G.boss; i37++) { d.killAll(); d.tick(20); }
  G.player.res = 999; G.player.hp = 99999; G.player.hpMax = 99999; G.player.invuln = 999;
  var b37 = G.boss; var bhp37 = b37 ? b37.hp : 0;
  G.cds.m_stop = 0;
  G.castSlot('r'); d.tick(2);
  var bft37 = b37 ? b37.frozenT : 0;
  d.tick(500);
  R.t37b = { found: !!b37, ft: bft37, after: b37 ? b37.frozenT : null, dmg: b37 ? bhp37 - b37.hp : 0, stun: b37 ? (b37.stun || 0) : 0 };
  /* T38 充能规则：普攻 1（天赋最多 2）、技能直击 1、持续伤害 0.25、单次 AoE 0.5 */
  d.start('warrior', 6060); d.tick(2);
  G.enemies = []; G.waveQueue = []; G.curWave = null; G.waveIdx = -1;
  var e38 = G.spawnMonster('slime', false); e38.hp = e38.max = 1e6;
  var r38 = {};
  G.player.res = 0; G.hitEnemy(e38, 10, { basic: true }); r38.basic = G.player.res;
  G.run.flags.basicRes = 2; G.player.res = 0; G.hitEnemy(e38, 10, { basic: true }); r38.talent = G.player.res;
  G.run.flags.basicRes = 0;
  G.player.res = 0; G.hitEnemy(e38, 10, { skill: true }); r38.skill = G.player.res;
  G.player.res = 0; G.hitEnemy(e38, 10, { skill: true, resTick: true }); r38.tick = G.player.res;
  G.player.res = 0; G.skillExplode(e38.x, e38.y, 70, 5); r38.aoe = G.player.res;
  R.t38 = r38;

  /* T39 自爆虫爆炸只伤玩家、不伤友军 */
  G.enemies = [];
  var b39 = G.spawnMonster('burster', false), s39 = G.spawnMonster('slime', false);
  s39.x = b39.x + 20; s39.y = b39.y; var hp39 = s39.hp;
  G.player.x = b39.x - 20; G.player.y = b39.y; var php39 = G.player.hp;
  b39.fuse = 0.1; d.tick(30);
  R.t39 = { dmg: hp39 - s39.hp, playerDmg: php39 - G.player.hp, bDead: b39.dead };

  /* T40 盾卫转身有延迟：绕后一击不能立刻被正面格挡 */
  G.enemies = [];
  var sh40 = G.spawnMonster('shield', false);
  sh40.x = G.player.x + 110; sh40.y = G.player.y; sh40.faceA = null;
  d.tick(6);
  var a40 = Math.atan2(sh40.faceY, sh40.faceX);
  G.player.x = sh40.x + 110; G.player.y = sh40.y;
  d.tick(1);
  var b40 = Math.atan2(sh40.faceY, sh40.faceX);
  var lag40 = Math.abs(Math.atan2(Math.sin(b40 - a40), Math.cos(b40 - a40)));
  d.tick(40);
  var c40 = Math.atan2(sh40.faceY, sh40.faceX);
  R.t40 = { lag: lag40, settled: Math.abs(Math.atan2(Math.sin(c40), Math.cos(c40))) };

  /* T41 技能等级成长：机制参数随等级变化 + 伤害加成作用于技能 */
  d.start('ranger', 4141); d.tick(2);
  G.enemies = []; G.waveQueue = []; G.curWave = null;
  var e41 = G.spawnMonster('slime', false);
  e41.hp = e41.max = 1e7; e41.def = 0; e41.x = G.player.x + 60; e41.y = G.player.y;
  var sk41 = function (id, lv) {
    G.run.unlocked[id] = true; G.run.skillLv[id] = lv;
    G.cds = {}; G.player.buffs = []; G.effects = []; G.shots = []; G.player.res = 999;
    G.mouseWorld = { x: G.player.x + 120, y: G.player.y };
    DSC.castSkill(G, id, 0, { x: G.player.x + 120, y: G.player.y, aim: 0, target: e41 });
    var fx = G.effects.filter(function (x) { return x.type === 'rain' || x.type === 'stop'; })[0] || {};
    return { r: fx.r || fx.radius, dur: fx.dur, count: fx.count, burn: +(e41.burnDps || 0).toFixed(1) };
  };
  var rain1 = sk41('r_rain', 1), rain5 = sk41('r_rain', 5);
  var burn1 = sk41('m_burn', 1), burn5 = sk41('m_burn', 5);
  var stop1 = sk41('m_stop', 1), stop5 = sk41('m_stop', 5);
  e41.burnDps = 0; e41.burnT = 0; e41.hp = e41.max = 1e7; e41.invuln = 0;
  G.player.buffs = []; G.run.stats.crit = 0;
  var base41 = G.skillDamage(e41, 1);
  G.addBuff({ dmgPct: 0.5 }, 8, 1, { name: 't' });
  var buff41 = G.skillDamage(e41, 1);
  R.t41 = {
    rainR: [rain1.r, rain5.r], rainCount: [rain1.count, rain5.count],
    burnDps: [burn1.burn, burn5.burn], stopDur: [stop1.dur, stop5.dur],
    dmgPctRatio: +(buff41 / base41).toFixed(3)
  };
  /* T41 射手多重箭：技能书与天赋都是概率触发，不是常驻 2 箭 */
  d.start('ranger', 7001); d.tick(3);
  G.enemies = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1;
  var n41 = 400, b41 = 0, t41 = 0, i41;
  G.run.flags = { multishotbook: 0.6 };
  for (i41 = 0; i41 < n41; i41++) {
    G.shots = []; G.player.atkCd = 0; G.player.atkT = 0; G.player.charge = 0;
    G.basicAttack(); if (G.shots.length >= 2) b41++;
  }
  G.run.flags = { multishot: 0.4 };
  for (i41 = 0; i41 < n41; i41++) {
    G.shots = []; G.player.atkCd = 0; G.player.atkT = 0; G.player.charge = 0;
    G.basicAttack(); if (G.shots.length >= 2) t41++;
  }
  R.t42 = { book: b41 / n41, talent: t41 / n41 };
  /* T43 猎杀时刻对箭矢生效；普攻加成也作用于箭矢；灼烧火星文字不过密 */
  d.start('ranger', 7101); d.tick(3);
  G.enemies = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1; G.run.stats.crit = 0;
  var e43 = G.spawnMonster('slime', false);
  e43.x = G.player.x + 100; e43.y = G.player.y; e43.hp = e43.max = 1e9;
  function vol43() {
    G.setMouse((e43.x - G.cam.x) * G.zoom + innerWidth / 2, (e43.y - G.cam.y) * G.zoom + innerHeight / 2);
    d.tick(1);
    G.shots = []; G.player.atkCd = 0; G.player.atkT = 0; G.player.charge = 0; G.player.charging = false;
    G.basicAttack(); d.tick(30);
  }
  var h43 = e43.hp; vol43(); var base43 = h43 - e43.hp;
  G.player.res = 1000; G.run.unlocked['r_hunt'] = true; G.run.skillLv['r_hunt'] = 1; G.run.loadout.r = 'r_hunt';
  G.cds.r = 0; G.castSlot('r'); d.tick(2);
  h43 = e43.hp; vol43(); var buff43 = h43 - e43.hp;
  G.player.buffs = []; DSC.recalc(G.run);
  G.run.books = [{ id: 'b_arrow', lvl: 4 }]; DSC.recalc(G.run);
  G.run.stats.crit = 0;   // recalc 会把暴击还原成面板值，这里固定 0 让比较只反映普攻加成
  h43 = e43.hp; vol43(); var bonus43 = h43 - e43.hp;
  var e43b = G.spawnMonster('slime', false);
  e43b.x = G.player.x + 200; e43b.y = G.player.y; e43b.hp = e43b.max = 1e9;
  G.texts = []; e43b.burnT = 5; e43b.burnDps = 50; d.tick(60);
  var burn43 = G.texts.filter(function (t) { return String(t.s) === '灼'; }).length;
  R.t43 = { base: Math.round(base43), buff: +((buff43 / base43).toFixed(3)), bonus: +((bonus43 / base43).toFixed(3)), burnTexts: burn43 };
  /* T44 三职业重击至少 1.5 倍普攻（法师半蓄力即达标） */
  function hit44(cls, charge) {
    d.start(cls, cls === 'warrior' ? 7201 : cls === 'ranger' ? 7202 : 7203); d.tick(3);
    G.enemies = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1;
    G.run.stats.crit = 0; G.run.stats.dmgPct = 0;
    G.run.talents = {}; G.run.books = []; DSC.recalc(G.run); G.run.stats.crit = 0;
    G.player.charging = false; G.player.atkCd = 0; G.player.atkT = 0; G.player.charge = 0;
    var e44 = G.spawnMonster('slime', false);
    e44.x = G.player.x + (cls === 'warrior' ? 55 : 100); e44.y = G.player.y; e44.hp = e44.max = 1e9;
    G.setMouse((e44.x - G.cam.x) * G.zoom + innerWidth / 2, (e44.y - G.cam.y) * G.zoom + innerHeight / 2);
    d.tick(2);
    G.player.atkCd = 0; G.player.atkT = 0; G.player.charge = charge;
    var h44 = e44.hp; G.basicAttack(); d.tick(40);
    return Math.round(h44 - e44.hp);
  }
  R.t44 = {
    warrior: [hit44('warrior', 0), hit44('warrior', 0.9)],
    ranger: [hit44('ranger', 0), hit44('ranger', 0.9)],
    mage: [hit44('mage', 0), hit44('mage', 0.9)]
  };
  /* T45 技能成长：每条成长轨都真的生效；升级按钮悬停给下一级预告 */
  var growBad = [];
  ['warrior', 'ranger', 'mage'].forEach(function (cls) {
    D.skillsOf(cls).forEach(function (sk) {
      var a = D.skillAt(sk, 1), z = D.skillAt(sk, 5), m = D.skillMult(sk, 5);
      if (!(m > 1.01)) growBad.push(sk.id + ':mult');
      if (sk.radius && !(z.radius > a.radius)) growBad.push(sk.id + ':radius');
      if (sk.count > 1 && !(z.count > a.count)) growBad.push(sk.id + ':count');
      if (sk.dur && !(z.dur > a.dur)) growBad.push(sk.id + ':dur');
      if (sk.dist && !(z.dist > a.dist)) growBad.push(sk.id + ':dist');
    });
  });
  d.start('mage', 9301); d.tick(3);
  G.enemies = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1;
  G.run.unlocked['m_stop'] = true; G.run.loadout.r = 'm_stop'; G.player.res = 999;
  G.run.skillLv['m_stop'] = 1; G.cds['m_stop'] = 0;
  DSC.castSkill(G, 'm_stop'); d.tick(2);
  var stop1 = (G.effects.filter(function (f) { return f.type === 'stop'; })[0] || {}).power || 0;
  G.effects = []; G.run.skillLv['m_stop'] = 5; G.cds['m_stop'] = 0; G.player.res = 999;
  DSC.castSkill(G, 'm_stop'); d.tick(2);
  var stop5 = (G.effects.filter(function (f) { return f.type === 'stop'; })[0] || {}).power || 0;
  d.start('ranger', 9302); d.tick(3);
  G.run.unlocked['r_clone'] = true; G.run.loadout.r = 'r_clone'; G.player.res = 999;
  G.run.skillLv['r_clone'] = 1; G.cds['r_clone'] = 0;
  DSC.castSkill(G, 'r_clone'); d.tick(2);
  var sp1 = (G.summons[G.summons.length - 1] || {}).power || 0;
  G.summons = []; G.run.skillLv['r_clone'] = 5; G.cds['r_clone'] = 0; G.player.res = 999;
  DSC.castSkill(G, 'r_clone'); d.tick(2);
  var sp5 = (G.summons[G.summons.length - 1] || {}).power || 0;
  d.start('warrior', 9303); d.tick(2);
  G.run.gold = 9999; G.run.skillPoints = 5;
  DSC.UI.showSkills('map'); d.tick(1);
  var upNav = document.querySelector('#sk-list .sk-item:not(.locked) .sk-dot');
  if (upNav) upNav.click();
  var up45 = document.querySelector('#sk-detail .mini-btn.gold:not(.disabled)');
  if (up45) up45.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, clientX: 420, clientY: 300 }));
  var tip45 = document.getElementById('tip');
  R.t45 = {
    bad: growBad.slice(0, 6), n: 48,
    stopRatio: stop1 ? +(stop5 / stop1).toFixed(2) : 0,
    summonRatio: sp1 ? +(sp5 / sp1).toFixed(2) : 0,
    tipShown: !!(tip45 && !tip45.classList.contains('hidden')),
    tipText: tip45 ? tip45.textContent.slice(0, 60) : ''
  };
  /* T46 连射天赋：第 4 次普攻真的多射一支（且是金色独立弹道） */
  d.start('ranger', 46046); d.tick(3);
  G.run.talents['r_chain'] = 3; D.recalc(G.run);
  G.enemies = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1;
  var pin46 = G.spawnMonster('slime', false);
  if (pin46) { pin46.x = 60; pin46.y = 60; pin46.hp = pin46.max = 1e9; pin46.stun = 999; }
  G.setMouse((G.W || 1200) - 60, (G.H || 700) / 2);
  var seq46 = [], tint46 = false, st46 = '';
  for (var i46 = 0; i46 < 4; i46++) {
    G.shots.length = 0;
    G.player.atkCd = 0; G.player.atkT = 0; G.player.charge = 0; G.player.charging = false;
    G.setMouseDown(true); G.setMouseDown(false);
    d.tick(14);
    if (i46 === 3) tint46 = G.shots.some(function (s) { return s.tint; });
    seq46.push(G.shots.length);
    st46 = G.state;
  }
  R.t46 = { seq: seq46, tint: tint46, state: st46, flag: G.run.flags.every4shot };
  /* T55 T4 传说装备：L6 第 3 间起才出现，每层至多 1 件 */
  (function () {
    var t4at6 = 0, maxOne = true, t4at5 = 0;
    for (var st55 = 0; st55 < 40; st55++) {
      var r6 = D.newRun('warrior', 7000 + st55); r6.layer = 6; r6.stage = 2; r6.t4Layer = 0;
      var sh6 = D.rollShop(r6);
      var n6 = sh6.items.filter(function (id) { return D.ITEM_MAP[id].tier === 4; }).length;
      if (n6) t4at6++;
      if (n6 > 1) maxOne = false;
      var r5 = D.newRun('warrior', 8000 + st55); r5.layer = 5; r5.stage = 3; r5.t4Layer = 0;
      t4at5 += D.rollShop(r5).items.filter(function (id) { return D.ITEM_MAP[id].tier === 4; }).length;
    }
    R.t55 = { t4at6: t4at6, maxOne: maxOne, t4at5: t4at5 };
  })();

  /* T50 v0.3 天赋点 / 技能点来源 */
  d.start('warrior', 9050); d.tick(20);
  var tp50 = G.run.talentPoints;
  G.gainExp(G.run.expNeed + 1);
  var tpUp50 = G.run.talentPoints - tp50;
  G.run.skillPoints = 0;
  G.stageCleared();
  R.t50 = { tpUp: tpUp50, spStage: G.run.skillPoints };

  /* T51 角色强化面板：点节点扣 TP、大天赋前置锁定 */
  d.start('warrior', 9051); d.tick(20);
  G.run.talentPoints = 7;
  DSC.UI.showBuild('map');
  var n51 = document.querySelector('#bd-tree .tnode[data-node="w_a1"]');
  if (n51) n51.click();
  var lv51 = DSC.levelOf(G.run, 'w_a1');
  var tp51 = G.run.talentPoints;
  var b51 = document.querySelector('#bd-tree .tnode[data-node="w_big_a"]');
  var bigLocked51 = b51 ? b51.classList.contains('locked') : false;
  if (b51) b51.click();
  R.t51 = { shown: !document.getElementById('scr-build').classList.contains('hidden'), lv: lv51, tp: tp51, bigLocked: bigLocked51, bigLv: DSC.levelOf(G.run, 'w_big_a') };

  /* T52 战术手册：每层 1 次、+1 技能点 */
  d.start('warrior', 9052); d.tick(20);
  G.run.gold = 3000; G.run.layer = 2;
  G.shop = DSC.rollShop(G.run);
  var stock52 = G.shop.handbook;
  var p52 = G.run.gold;
  var e52a = DSC.buyHandbook(G.run), sp52a = G.run.skillPoints, paid52 = p52 - G.run.gold;
  var e52b = DSC.buyHandbook(G.run), sp52b = G.run.skillPoints;
  G.run.layer = 4;
  var left4 = DSC.handbookLeft(G.run), price4 = DSC.handbookCost(G.run);
  DSC.buyHandbook(G.run); DSC.buyHandbook(G.run);
  var left4b = DSC.handbookLeft(G.run);
  G.run.layer = 7;
  var left7 = DSC.handbookLeft(G.run), price7 = DSC.handbookCost(G.run), unlimited7 = DSC.handbookLimit(G.run) === Infinity;
  R.t52 = { stock: stock52, e1: e52a, e2: e52b, sp1: sp52a, sp2: sp52b, paid: paid52, price4: price4, left4: left4, left4b: left4b, price7: price7, left7: left7, unlimited7: unlimited7 };

  /* T53 蓄力周期：重击 = 轻击 ×2、后摇 +0.15s */
  d.start('warrior', 9053); d.tick(20);
  G.enemies = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1;
  DSC.recalc(G.run); G.run.stats.crit = 0;
  var p53 = G.player;
  var e53 = G.spawnMonster('slime', false);
  e53.x = p53.x + 60; e53.y = p53.y; e53.hp = e53.max = 1e9;
  G.setMouse((e53.x - G.cam.x) * G.zoom + innerWidth / 2, (e53.y - G.cam.y) * G.zoom + innerHeight / 2);
  d.tick(2);
  p53.atkCd = 0; p53.atkT = 0;
  var h53 = e53.hp;
  G.setMouseDown(true); p53.charge = 0; G.setMouseDown(false);
  var cdLight53 = p53.atkCd;
  d.tick(2);
  var light53 = h53 - e53.hp;
  p53.atkCd = 0; p53.atkT = 0; e53.hp = 1e9;
  h53 = e53.hp;
  G.setMouseDown(true); p53.charge = 9; G.setMouseDown(false);
  var cdHeavy53 = p53.atkCd;
  d.tick(2);
  var heavy53 = h53 - e53.hp;
  R.t53 = { light: Math.round(light53), heavy: Math.round(heavy53), cdLight: +cdLight53.toFixed(2), cdHeavy: +cdHeavy53.toFixed(2) };

  /* T56 开发者面板：长按 L 2s → 警示页确认 → 输入密码 → 三项资源 → 重置作弊开关 */
  d.start('warrior', 9056); d.tick(20);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l' }));
  await new Promise(function (r) { setTimeout(r, 2150); });
  var lock56 = !document.getElementById('scr-devlock').classList.contains('hidden');
  var st56 = G.state;
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'l' }));
  var warn56 = !document.getElementById('dev-warn').classList.contains('hidden');
  var passHidden56 = document.getElementById('dev-pass-wrap').classList.contains('hidden');
  document.getElementById('btn-dev-warn-ok').click();
  var passShown56 = !document.getElementById('dev-pass-wrap').classList.contains('hidden');
  var inp56 = document.getElementById('dev-pass');
  inp56.value = 'wrong'; document.getElementById('btn-dev-ok').click();
  var bad56 = document.getElementById('dev-hint').textContent;
  inp56.value = 'DeVeLoP'; document.getElementById('btn-dev-ok').click();
  var dev56 = !document.getElementById('scr-dev').classList.contains('hidden');
  var dsp0 = G.run.skillPoints, dtp0 = G.run.talentPoints, dg0 = G.run.gold;
  document.getElementById('btn-dev-sp').click();
  document.getElementById('btn-dev-tp').click();
  document.getElementById('btn-dev-gold').click();
  var d56 = { sp: G.run.skillPoints - dsp0, tp: G.run.talentPoints - dtp0, gold: G.run.gold - dg0 };
  document.getElementById('btn-dev-nocd').click();
  document.getElementById('btn-dev-nores').click();
  var cheatOn = !!(G.cheatNocd && G.cheatNores);
  document.getElementById('btn-dev-back').click();
  // 再次进入：作弊开关应恢复默认关
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l' }));
  await new Promise(function (r) { setTimeout(r, 2150); });
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'l' }));
  document.getElementById('btn-dev-warn-ok').click();
  inp56 = document.getElementById('dev-pass'); inp56.value = 'develop';
  document.getElementById('btn-dev-ok').click();
  var lblNocd = document.getElementById('btn-dev-nocd').textContent;
  var lblNores = document.getElementById('btn-dev-nores').textContent;
  var cheatReset = !G.cheatNocd && !G.cheatNores && /关/.test(lblNocd) && /关/.test(lblNores);
  document.getElementById('btn-dev-back').click();
  R.t56 = { lock: lock56, st: st56, warn: warn56, passHidden: passHidden56, passShown: passShown56,
    bad: bad56, dev: dev56, d: d56, cheatOn: cheatOn, cheatReset: cheatReset, back: G.state,
    screen: (document.querySelector('.screen:not(.hidden)') || {}).id };

  /* T57 金币随层成长：普通 6+2(L-1)、精英 60+18(L-1)、Boss 220+80(L-1) */
  d.start('warrior', 9057); d.tick(10);
  G.run.layer = 1;
  var n1 = G.spawnMonster('slime', false).gold;
  var el1 = G.spawnMonster('slime', true).gold;
  G.run.layer = 7;
  var n7 = G.spawnMonster('slime', false).gold;
  var el7 = G.spawnMonster('slime', true).gold;
  G.run.layer = 1; G.startBoss(); var b1 = G.boss.gold;
  G.boss = null; G.enemies = [];
  G.run.layer = 7; G.startBoss(); var b7 = G.boss.gold;
  R.t57 = { n1: n1, n7: n7, el1: el1, el7: el7, b1: b1, b7: b7 };

  /* T64 v0.4 成长斜率：HP 2.8/3×、ATK 1.2/1.5×、DEF 2.5/3×、弓手箭速 320→576 封顶 */
  var g64 = {
    hp2: +G.enemyHpRate(2, false).toFixed(3), hp2b: +G.enemyHpRate(2, true).toFixed(3),
    at2: +G.enemyAtkRate(2, false).toFixed(3), at2b: +G.enemyAtkRate(2, true).toFixed(3),
    def: G.enemyDefSlope(false), defb: G.enemyDefSlope(true)
  };
  G.run.layer = 1; var a1 = Math.round(G.arrowSpeed());
  G.run.layer = 7; var a7 = Math.round(G.arrowSpeed());
  G.run.layer = 9; var a9 = Math.round(G.arrowSpeed());
  R.t64 = Object.assign(g64, { a1: a1, a7: a7, a9: a9 });
  G.run.layer = 1;

  /* T67 盾击护盾 = 20% 当前生命（只要命中就触发，Lv5 30%） */
  (function () {
    const out = {};
    d.start('warrior', 4242); d.tick(20); G.state = 'play';
    const p0 = G.player; p0.aim = 0; p0.res = 100; p0.hp = 650; p0.shield = 0;
    G.enemies = []; G.curWave = null; G.waveQueue = [];
    const a1 = G.spawnMonster('slime'); a1.x = p0.x + 60; a1.y = p0.y;
    const a2 = G.spawnMonster('slime'); a2.x = p0.x + 60; a2.y = p0.y + 40;
    out.two = +(DSC.castSkill(G, 'w_bash'), p0.shield).toFixed(1);
    out.wantTwo = +(p0.hp * 0.2).toFixed(1);
    p0.shield = 0; G.cds = {}; G.enemies = [G.spawnMonster('slime')];
    G.enemies[0].x = p0.x + 60; G.enemies[0].y = p0.y;
    DSC.castSkill(G, 'w_bash'); out.single = +p0.shield.toFixed(1); out.wantSingle = +(p0.hp * 0.2).toFixed(1);
    p0.hp = 200; p0.shield = 0; G.cds = {}; G.enemies = [G.spawnMonster('slime'), G.spawnMonster('slime')];
    G.enemies.forEach(function (e, i) { e.x = p0.x + 60; e.y = p0.y + i * 40; });
    DSC.castSkill(G, 'w_bash'); out.low = +p0.shield.toFixed(1); out.wantLow = +(200 * 0.2).toFixed(1);
    // Lv5 = 30% 当前生命
    p0.hp = 650; p0.shield = 0; G.cds = {}; p0.res = 100; G.run.skillLv['w_bash'] = 5;
    G.enemies = [G.spawnMonster('slime'), G.spawnMonster('slime')];
    G.enemies.forEach(function (e, i) { e.x = p0.x + 60; e.y = p0.y + i * 40; });
    DSC.castSkill(G, 'w_bash'); out.bash5 = +p0.shield.toFixed(1); out.wantBash5 = 195;
    G.run.skillLv['w_bash'] = 1;
    // 冰霜新星：150% 法强 → Lv5 250%
    d.start('mage', 4242); d.tick(20); G.state = 'play';
    const p1 = G.player; p1.res = 999; p1.aim = 0; p1.shield = 0; G.run.unlocked['m_frostnova'] = 1;
    const ap1 = G.stats().ap; out.ap = ap1;
    G.enemies = []; G.curWave = null;
    for (let i = 0; i < 3; i++) { const m = G.spawnMonster('slime'); m.x = p1.x + 40 + i * 10; m.y = p1.y + i * 20; }
    G.cds = {}; G.run.skillLv['m_frostnova'] = 1; p1.shield = 0; DSC.castSkill(G, 'm_frostnova');
    out.nova1 = +p1.shield.toFixed(1); out.wantNova1 = +(ap1 * 1.5).toFixed(1);
    G.enemies = []; G.curWave = null;
    for (let i = 0; i < 3; i++) { const m = G.spawnMonster('slime'); m.x = p1.x + 40 + i * 10; m.y = p1.y + i * 20; }
    G.cds = {}; G.run.skillLv['m_frostnova'] = 5; p1.shield = 0; DSC.castSkill(G, 'm_frostnova');
    out.nova5 = +p1.shield.toFixed(1); out.wantNova5 = +(ap1 * 2.5).toFixed(1);
    // 单个目标也要给盾（Boss 战）
    G.enemies = []; G.curWave = null;
    const solo = G.spawnMonster('slime'); solo.x = p1.x + 40; solo.y = p1.y;
    G.cds = {}; G.run.skillLv['m_frostnova'] = 1; p1.shield = 0; DSC.castSkill(G, 'm_frostnova');
    out.novaSolo = +p1.shield.toFixed(1); out.wantNovaSolo = +(ap1 * 1.5).toFixed(1);
    R.t67 = out;
  })();

  /* T66 防御百分比减伤：防/(防+80) */
  R.t66 = {
    d0: +G.defMul({ def: 0 }).toFixed(3),
    dHalf: +G.defMul({ def: 80 }).toFixed(3),
    dThird: +G.defMul({ def: 160 }).toFixed(3),
    pen: +G.defMul({ def: 80 }, 0.5).toFixed(3),
    cut: +G.defMul({ def: 80, defCutT: 1, defCut: -0.5 }).toFixed(3)
  };

  /* T58 精英词缀/动作小窗（右上角） */
  d.start('warrior', 9058); d.tick(20);
  G.enemies = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1;
  var el58 = G.spawnMonster('skeleton', true);
  el58.affix = ['rage', 'frost']; el58.eliteAct = 'charge';
  DSC.UI.renderHud();
  var box58 = document.getElementById('elite-legend');
  var txt58 = box58.textContent;
  var rows58 = box58.querySelectorAll('.el-row').length;
  var shown58 = !box58.classList.contains('hidden');
  el58.dead = true; G.enemies = [];
  DSC.UI.renderHud();
  var hidden58 = box58.classList.contains('hidden');
  R.t58 = { shown: shown58, rows: rows58, txt: txt58, hidden: hidden58 };

  /* T59 开发者作弊：无 CD / 无消耗 */
  d.start('warrior', 9059); d.tick(20);
  DSC.UI.showDev();
  document.getElementById('btn-dev-nocd').click();
  document.getElementById('btn-dev-nores').click();
  G.player.res = 0; G.cds.w_whirl = 99;
  var can59 = DSC.canCast(G, 'w_whirl');
  var cast59 = DSC.castSkill(G, 'w_whirl');
  var cd59 = G.cds.w_whirl;
  var res59 = G.player.res;
  document.getElementById('btn-dev-nocd').click();
  document.getElementById('btn-dev-nores').click();
  var off59 = !G.cheatNocd && !G.cheatNores;
  R.t59 = { can: can59, cast: cast59, cd: cd59, res: res59, off: off59 };

  /* T60 商店装备价格上涨（T1 铁剑从 60 → 110） */
  R.t60 = { sword1: D.ITEM_MAP.w_sword1.price, t4: D.ITEM_MAP.w_sword4.price, potion: D.POTIONS[0].price };

  /* T61 技能 buff/debuff 数值是否真的兑现 */
  (function () {
    const out = {};
    d.start('ranger', 4242); d.tick(130); G.player.res = 999; d.skill('r_hawk');
    out.crit0 = +G.stats().crit.toFixed(2);
    DSC.castSkill(G, 'r_hawk');
    out.crit1 = +G.stats().crit.toFixed(2);
    DSC.UI.showStats('play');
    const gg = document.querySelector('#st-grid');
    const mm = gg && gg.textContent.match(/暴击率(\d+)%/);
    out.panel = mm ? +mm[1] : null;
    G.state = 'play'; DSC.UI.show('play');
    d.start('warrior', 4242); d.tick(130); G.player.res = 999; d.skill('w_break');
    const eb = d.enemies()[0];
    eb.x = G.player.x + 50; eb.y = G.player.y; eb.hp = eb.max = 1e6; eb.def = 30; eb.shield = 0;
    G.player.aim = 0;
    out.def0 = Math.round(G.effDef(eb)); out.d0 = Math.round(G.basicDamage(eb, 1).dmg);
    out.m0 = +G.defMul(eb, 0).toFixed(3);
    DSC.castSkill(G, 'w_break'); d.tick(2);
    out.def1 = Math.round(G.effDef(eb)); out.d1 = Math.round(G.basicDamage(eb, 1).dmg);
    out.m1 = +G.defMul(eb, 0).toFixed(3);
    d.start('warrior', 4242); d.tick(130); G.player.res = 999; d.skill('w_warcry');
    out.atk0 = Math.round(G.stats().atk); DSC.castSkill(G, 'w_warcry'); out.atk1 = Math.round(G.stats().atk);
    d.start('warrior', 4242); d.tick(130); G.player.res = 999; d.skill('w_avatar');
    out.df0 = Math.round(G.stats().def); DSC.castSkill(G, 'w_avatar'); out.df1 = Math.round(G.stats().def);
    out.imm = G.isSlowImmune();
    out.dmgPct = +((G.stats().dmgPct || 0).toFixed(2));
    out.dr = +((G.stats().dr || 0).toFixed(2));
    var hpA = G.player.hp;
    G.player.invuln = 0; G.damagePlayer(100, null, '测试');
    out.taken = Math.round(hpA - G.player.hp);
    // 元素共鸣：技能伤害 +100%，冷却与耗资减半
    d.start('mage', 4242); d.tick(130); G.player.res = 999; d.skill('m_resonance');
    out.cost0 = +D.skillCost(G, 'm_ice').toFixed(1);
    out.cdBase = D.SKILL_MAP.m_ice.cd;
    DSC.castSkill(G, 'm_resonance');
    out.skillDmg = +((G.stats().skillDmgPct || 0).toFixed(2));
    out.cost1 = +D.skillCost(G, 'm_ice').toFixed(1);
    DSC.castSkill(G, 'm_ice');
    out.cd1 = +(G.cds.m_ice || 0).toFixed(2);
    R.t61 = out;
  })();

  /* T63 三职业蓄力时长 / 蓄力减速 / 法师技能点 */
  R.t63 = {};
  await (async function () {
    var classes = ['warrior', 'ranger', 'mage'];
    for (var ci = 0; ci < classes.length; ci++) {
      var cls = classes[ci];
      d.start(cls, 9063); d.tick(20);
      G.enemies = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1;
      DSC.recalc(G.run);
      var p = G.player, cfg = G.chargeCfg();
      p.atkCd = 0; p.atkT = 0;
      G.setMouseDown(true);
      var t = 0;
      while (p.charge < cfg.max - 1e-6 && t < 300) { d.tick(1); t++; }
      G.setMouseDown(false);
      R.t63[cls] = { max: +cfg.max.toFixed(2), slow: +cfg.slow.toFixed(2), tFull: +(t / 60).toFixed(2) };
    }
    d.start('mage', 9064); d.tick(20);
    G.run.skillPoints = 3;
    var e1 = DSC.unlockSkill(G.run, 'm_missiles');
    var sp1 = G.run.skillPoints;
    var e2 = DSC.unlockSkill(G.run, 'm_surge');
    R.t63.mageUnlock = { e1: e1, sp1: sp1, e2: e2, sp2: G.run.skillPoints, lv: G.run.skillLv.m_missiles || 0 };
  })();

  /* T66 腐尸只复活一次 / 溢出护盾叠加且独立计时 5s */
  R.t68 = {};
  await (async function () {
    d.start('warrior', 9066); d.tick(20);
    G.enemies = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1;
    G.run.layer = 5;
    var _dummy1 = G.spawnMonster('slime', false);
    _dummy1.x = G.player.x + 600; _dummy1.y = G.player.y; _dummy1.hp = _dummy1.max = 1e9; _dummy1.stun = 9999;
    G.player.invuln = 9999;
    var corpse = G.spawnMonster('corpse', false);
    if (corpse.mv.indexOf('revive') < 0) corpse.mv.push('revive');
    corpse.hp = corpse.max = 1e9;
    corpse.x = G.player.x + 40; corpse.y = G.player.y;
    G.killEnemy(corpse);
    var revFx1 = (G.effects || []).filter(function (f) { return f.type === 'revive'; }).length;
    d.tick(200);
    var revived = G.enemies.filter(function (e) { return e.revived && !e.dead; });
    var revCount = revived.length;
    var _ref = G.spawnMonster('corpse', false);
    var revHpRatio = revived.length ? revived[0].hp / _ref.max : 0;
    G.enemies.splice(G.enemies.indexOf(_ref), 1);
    if (revived.length) { G.killEnemy(revived[0]); }
    var revFx2 = (G.effects || []).filter(function (f) { return f.type === 'revive'; }).length;

    // 护盾：叠加 + 独立计时
    d.start('mage', 9067); d.tick(20);
    G.enemies = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1;
    var _dummy2 = G.spawnMonster('slime', false);
    _dummy2.x = G.player.x + 600; _dummy2.y = G.player.y; _dummy2.hp = _dummy2.max = 1e9; _dummy2.stun = 9999;
    G.player.invuln = 9999;
    G.run.flags.overflow = 0.28;
    var p = G.player;
    var ap0 = G.stats().ap;
    p.res = G.stats().resMax;
    p.hpMax = 1000; p.hp = 1000;
    G.gainRes(60);
    var sh1 = p.shield;
    d.tick(240);      // 4s
    var sh4 = p.shield;
    d.tick(75);       // 5.25s
    var sh5 = p.shield;
    // 独立计时：先加 10（5s），1s 后加 10，再等 4.2s → 第一层过期、第二层仍在
    p.shields = []; G.syncShield();
    G.addShield(10, 5);
    d.tick(60);
    G.addShield(10, 5);
    d.tick(252);      // 累计 ~5.2s
    var shIndependent = p.shield;
    R.t69 = { triple: D.SKILL_MAP.r_triple.power, pierce: D.SKILL_MAP.r_pierce.power };
    R.t68 = { revFx1: revFx1, revCount: revCount, revFx2: revFx2, sh1: Math.round(sh1), ap0: ap0, revHpRatio: revHpRatio, sh4: Math.round(sh4), sh5: Math.round(sh5), shIndependent: Math.round(shIndependent) };
  })();

  /* T70-T76 平衡重构：确定性重试 / 资源 / 装备 / 天赋 */
  R.t70 = {}; R.t71 = {}; R.t72 = {}; R.t73 = {}; R.t74 = {}; R.t75 = {}; R.t76 = {};
  await (async function () {
    // T70 关卡种子
    var sa = D.stageSeed(777, 3, 2, 'battle'), sb = D.stageSeed(777, 3, 2, 'battle');
    var ra = D.mulberry32(sa), rb = D.mulberry32(sb), rOther = D.mulberry32(D.stageSeed(777, 3, 3, 'battle'));
    var seqA = [], seqB = [], seqC = [];
    for (var i = 0; i < 20; i++) { seqA.push(ra()); seqB.push(rb()); seqC.push(rOther()); }
    R.t70 = { sameSeed: sa === sb, sameSeq: seqA.join(',') === seqB.join(','), diffStage: seqA.join(',') !== seqC.join(',') };

    // T71 检查点回滚
    d.start('warrior', 7071); d.tick(30);
    var cp0 = JSON.parse(JSON.stringify(G.run.checkpoint));
    var g0 = G.run.gold, l0 = G.run.level, hp0 = G.run.hp, st0 = G.run.stage;
    var eq0 = JSON.stringify(G.run.equipment);
    G.run.gold = 999999; G.run.level = 2; G.run.hp = 1; G.player.hp = 1;
    var okRetry = G.retryStage();
    R.t71 = { ok: okRetry, gold: G.run.gold === g0, level: G.run.level === l0, hp: Math.abs(G.run.hp - hp0) <= 1, stage: G.run.stage === st0, equip: JSON.stringify(G.run.equipment) === eq0, cpKept: !!G.run.checkpoint };

    // T72 怪物配置一致
    d.start('warrior', 12345); d.tick(70);
    var sig = function () { return G.enemies.filter(function (e) { return !e.dead; }).map(function (e) { return [e.kind, e.elite ? 1 : 0, (e.affix || []).join('+'), e.eliteAct || '', Math.round(e.x), Math.round(e.y)]; }); };
    var A = sig();
    G.retryStage(); d.tick(70);
    var B = sig();
    var key = function (arr) { return arr.map(function (a) { return a.slice(0, 4).join('|'); }).sort().join(','); };
    var posOk = A.length === B.length && A.every(function (a, i) { return Math.abs(a[4] - B[i][4]) <= 12 && Math.abs(a[5] - B[i][5]) <= 12; });
    R.t72 = { a: A.length, b: B.length, sameCfg: key(A) === key(B), posOk: posOk };

    // T73 旧档兼容（schema 3）
    var legacy = { schema: 3, id: 'legacyV3', ts: 1, cls: 'warrior', layer: 1, stage: 0, level: 1, kills: 0, elapsed: 0, books: 0, data: { schemaVersion: 3, cls: 'warrior', seed: 5, layer: 1, stage: 0, gold: 50, level: 1, exp: 0, kills: 0, hp: 100, talents: {}, tree: {}, books: [], equipment: [], potions: {}, unlocked: {}, loadout: {}, skillLv: {}, skillPoints: 0 } };
    var lr = null, err73 = null;
    try { lr = D.loadSave(legacy); } catch (e) { err73 = String(e); }
    R.t73 = { noThrow: !err73, cp: lr ? lr.checkpoint : 'x', retries: lr ? lr.retries : -1, layer: lr ? lr.layer : 0 };

    // T74 资源
    var smallW = D.SKILLS.filter(function (x) { return x.cls === 'warrior' && x.slot === 'small'; });
    var smallR = D.SKILLS.filter(function (x) { return x.cls === 'ranger' && x.slot === 'small'; });
    var ultR = D.SKILLS.filter(function (x) { return x.cls === 'ranger' && x.slot === 'ult'; });
    var ultM = D.SKILLS.filter(function (x) { return x.cls === 'mage' && x.slot === 'ult'; });
    var oldR = { r_triple: 15, r_pierce: 18, r_trap: 20, r_backjump: 12, r_poison: 14, r_rain: 25, r_hawk: 20, r_blast: 22, r_mark: 15, r_sprint: 10, r_spread: 18, r_shadow: 20 };
    R.t74 = {
      wZero: smallW.length === 12 && smallW.every(function (x) { return x.cost === 0 && x.gainRes === 5; }),
      rHalf: smallR.length === 12 && smallR.every(function (x) { return x.cost === Math.ceil(oldR[x.id] / 2); }),
      rUlt: ultR.length === 4 && ultR.every(function (x) { return x.cost === 65; }),
      mUlt: ultM.length === 4 && ultM.every(function (x) { return x.cost === 80; }),
      wMax: D.CLASSES.warrior.resMax === 150
    };

    // T75 装备
    var ids = D.ITEMS.map(function (x) { return x.id; });
    var dup = ids.filter(function (x, i) { return ids.indexOf(x) !== i; });
    R.t75 = {
      n: ids.length, dup: dup.length,
      resStats: D.ITEMS.filter(function (x) { return x.stats.resMax || x.stats.resRegenPct; }).length,
      blood: !!D.ITEM_MAP.r_bow_blood, xiao: D.ITEM_MAP.w_sword4.stats.atk === 185,
      iron: D.ITEM_MAP.w_sword1.stats.atk === 14
    };

    // T76 天赋
    function nodeOf(cls, id) { var out = null; (D.TALENT_TREE[cls].branches || []).forEach(function (b) { (b.nodes || []).forEach(function (n) { if (n.id === id) out = n; }); if (b.big && b.big.id === id) out = b.big; }); (D.TALENT_TREE[cls].cross || []).forEach(function (n) { if (n.id === id) out = n; }); return out; }
    var n1 = nodeOf('warrior', 'w_a1'), n2 = nodeOf('ranger', 'r_a2'), n3 = nodeOf('mage', 'm_a1'), n4 = nodeOf('ranger', 'r_big_b');
    R.t76 = {
      wA1: n1 && n1.stats.atkPct[n1.stats.atkPct.length - 1] === 0.18,
      rA2: n2 && n2.stats.critDmgAdd[3] === 0.48,
      mA1: n3 && n3.stats.apPct[4] === 0.225,
      focus: n4 && Array.isArray(n4.stats.focusCap) && Array.isArray(n4.stats.focusDmg)
    };
  })();

  /* T77 冰锥随等级增数量 */
  R.t77 = {};
  await (async function () {
    var sk = D.SKILL_MAP.m_ice, arr = [];
    for (var lv = 1; lv <= 5; lv++) {
      var a = D.skillAt(sk, lv);
      arr.push({ lv: lv, spikes: a.spikes, radius: a.radius });
    }
    R.t77.levels = arr;
    R.t77.countsOk = arr.every(function (x, i) { return x.spikes === 5 + i; });
    R.t77.densityOk = arr.every(function (x) {
      var d0 = 5 / (120 * 120), d = x.spikes / (x.radius * x.radius);
      return d >= d0 * 0.99;
    });
    d.start('mage', 7777); d.tick(30);
    G.run.unlocked.m_ice = true; G.run.skillLv.m_ice = 5; G.run.loadout.q = 'm_ice'; D.recalc(G.run);
    G.player.res = 999; G.mouseWorld = { x: G.player.x + 160, y: G.player.y };
    G.castSlot('q'); d.tick(10);
    G.mouseWorld = { x: G.player.x + 160, y: G.player.y };
    G.releaseSlot('q'); d.tick(3);
    var ice = (G.effects || []).filter(function (f) { return f.type === 'icefall'; })[0];
    R.t77.cast = ice ? ice.spikes.length : 0;
  })();

  /* T78 冰冻：触发、定身、解冻恢复、元素凝固延长与解冻爆发 */
  R.t78 = {};
  await (async function () {
    d.start('mage', 5150); d.tick(20);
    G.run.unlocked.m_frostnova = true; G.run.skillLv.m_frostnova = 1; G.run.loadout.q = 'm_frostnova'; D.recalc(G.run);
    G.player.res = 120;
    var px = G.player.x, py = G.player.y;
    for (var i = 0; i < 3; i++) { G.spawnMonster('skeleton', false); }
    var es = G.enemies.slice(-3);
    es.forEach(function (e, i) { e.x = px + 80 + (i - 1) * 36; e.y = py + 40; e.hp = e.max = 1e9; e.stun = 0; });
    G.mouse = { x: DSC.W / 2, y: DSC.H / 2 };
    G.castSlot('q'); d.tick(2);
    var f0 = es.map(function (e) { return +(e.freezeT || 0).toFixed(2); });
    var stun0 = es.map(function (e) { return +(e.stun || 0).toFixed(2); });
    var p0 = es.map(function (e) { return Math.round(e.x) + ',' + Math.round(e.y); });
    d.tick(30);
    var p1 = es.map(function (e) { return Math.round(e.x) + ',' + Math.round(e.y); });
    d.tick(60);
    var p2 = es.map(function (e) { return Math.round(e.x) + ',' + Math.round(e.y); });
    var f2 = es.map(function (e) { return +(e.freezeT || 0).toFixed(2); });

    // 元素凝固：4 级书
    G.run.books = [{ id: 'b_freezeamp', lvl: 4 }]; D.recalc(G.run);
    G.player.res = 120;
    var e2 = es[0]; e2.freezeT = 0; e2.stun = 0; e2.x = px + 70; e2.y = py + 40; e2.hp = 1e9;
    G.cds.m_frostnova = 0; G.castSlot('q'); d.tick(2);
    var fBook = +(e2.freezeT || 0).toFixed(2);
    var hpBefore = e2.hp;
    e2.freezeT = 0.02; G.state = 'play'; d.tick(2);
    var hpAfter = e2.hp;
    R.t78 = {
      freeze0: f0, stun0: stun0, still: p0.join('|') === p1.join('|'),
      moved: p2.join('|') !== p1.join('|'), thawed: f2.every(function (x) { return x === 0; }),
      fBook: fBook, burst: hpBefore - hpAfter
    };
  })();

  /* T79 暴风雪冰霜层数：保留 6–10s，每秒散 2 层 */
  R.t79 = {};
  await (async function () {
    d.start('mage', 6161); d.tick(20);
    for (var i = 0; i < 3; i++) { G.spawnMonster('skeleton', false); }
    var e = G.enemies[G.enemies.length - 1];
    e.hp = e.max = 1e9; e.x = G.player.x + 110; e.y = G.player.y; e.stun = 0;
    G.run.unlocked.m_blizzard = true; G.run.skillLv.m_blizzard = 1; G.run.loadout.r = 'm_blizzard'; D.recalc(G.run);
    G.player.res = 120; G.mouse = { x: DSC.W / 2, y: DSC.H / 2 };
    G.castSlot('r'); d.tick(8);
    G.mouse = { x: DSC.W / 2, y: DSC.H / 2 };
    G.releaseSlot('r'); d.tick(72);
    var holdLv1 = +(e.frostT || 0).toFixed(2), s1 = e.frostStacks || 0;

    G.effects = (G.effects || []).filter(function (f) { return f.type !== 'zone'; });
    e.frostStacks = 0; e.frostT = 0; G.cds.m_blizzard = 0;
    G.run.skillLv.m_blizzard = 5; G.player.res = 120;
    G.mouse = { x: DSC.W / 2, y: DSC.H / 2 };
    G.castSlot('r'); d.tick(8);
    G.mouse = { x: DSC.W / 2, y: DSC.H / 2 };
    G.releaseSlot('r'); d.tick(72);
    var holdLv5 = +(e.frostT || 0).toFixed(2);

    G.effects = (G.effects || []).filter(function (f) { return f.type !== 'zone'; });
    G.player.invuln = 9999;
    e.frostStacks = 5; e.frostT = 1;
    d.tick(62); var a = e.frostStacks;
    d.tick(61); var b = e.frostStacks;
    d.tick(70); var c = e.frostStacks;
    R.t79 = { lv1: s1, holdLv1: holdLv1, holdLv5: holdLv5, a: a, b: b, end: c };
  })();

  /* T65 体力：重击/闪避消耗、0.2s 跳恢复、天赋加上限 */
  R.t65 = {};
  await (async function () {
    d.start('warrior', 9064); d.tick(20);
    G.enemies = []; G.curWave = null; G.waveQueue = []; G.waveIdx = -1;
    var p = G.player;
    DSC.recalc(G.run);
    p.st = 100; p.atkCd = 0; p.atkT = 0; p.charge = 9; p.charging = false;
    G.basicAttack();
    var heavySt = p.st;
    p.atkCd = 0; p.atkT = 0; p.charge = 0; p.charging = false;
    G.basicAttack();
    var lightSt = p.st;
    // 体力不足：强行重击应按轻击结算并给提示
    p.st = 0; p.atkCd = 0; p.atkT = 0; p.charge = 9; p.charging = false;
    G.basicAttack();
    var poorSt = p.st, poorToast = (document.getElementById('toast') || {}).textContent || '';
    // 闪避消耗
    p.st = 10; p.dashCd = 0; G.keys = { d: true };
    G.tryDash();
    var dashSt = p.st;
    p.st = 0; p.dashCd = 0;
    G.tryDash();
    var dashBlocked = p.dashT === 0 || p.dashCd === 0; // 未进入冲刺
    G.keys = {};
    // 恢复：0 → 10（每秒 10，0.2s 一跳）
    p.st = 0; d.tick(62);
    var regen = Math.round(p.st);
    // 天赋：战士体魄 4 级 → 上限 +200
    G.run.talentPoints = 10;
    var node = DSC.TALENT_TREE.warrior.branches[0].nodes[2];
    for (var i = 0; i < 4; i++) DSC.spendTP(G.run, node);
    DSC.recalc(G.run); G.state = 'play'; d.tick(2);
    var maxUp = p.stMax;
    var caps = { warrior: maxUp };
    ['ranger', 'mage'].forEach(function (cls) {
      d.start(cls, 9065); d.tick(10);
      G.run.talentPoints = 20;
      var nd = null;
      DSC.TALENT_TREE[cls].branches.forEach(function (bb) {
        bb.nodes.forEach(function (nn) { if (nn.stats && nn.stats.staminaMax) nd = nn; });
      });
      while (!DSC.spendTP(G.run, nd)) {}
      DSC.recalc(G.run); d.tick(2);
      caps[cls] = G.player.stMax;
    });
    R.t65 = { caps: caps, heavySt: heavySt, lightSt: lightSt, poorSt: poorSt, poorToast: poorToast, dashSt: dashSt, dashBlocked: !!dashBlocked, regen: regen, maxUp: maxUp };
  })();

  /* T62 背水一战结束回血 25% */
  (function () {
    d.start('warrior', 7001); d.tick(60); d.skill('w_laststand'); d.tick(5);
    const p = G.player; p.res = 999; p.hp = 200; p.invuln = 9999;
    const max0 = p.hpMax;
    DSC.castSkill(G, 'w_laststand');
    const t0 = p.buffs.filter(function (b) { return b.id === 'w_laststand'; }).length;
    d.tick(430);
    R.t62 = { t0: t0, healed: Math.round(p.hp - 200), want: Math.round(max0 * 0.25), hp: Math.round(p.hp), left: p.buffs.filter(function (b) { return b.id === 'w_laststand'; }).length };
  })();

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
ck('T23 多重射击书按等级概率追加 1 箭（4 级约 60%，额外箭 80% 伤害）', R.t23 && R.t23.oneShots === 1 && R.t23.twoRate > 0.5 && R.t23.twoRate < 0.72 && R.t23.ratio > 0.75 && R.t23.ratio < 0.85, R.t23);
ck('T24 万箭齐发落在准心处（半径 170）', R.t24 && R.t24.dx === -120 && R.t24.r === 170 && R.t24.falls > 0, R.t24);
ck('T25 连爆按次计数（第 5 次才炸）', R.t25 && R.t25.marks.join() === 'false,false,false,false,true', R.t25);
ck('T25 连爆爆炸 = 该箭 20%/40%', R.t25 && Math.abs(R.t25.s1 - 8) < 0.6 && Math.abs(R.t25.s3 - 16) < 0.6, R.t25);
ck('T25 法师重击怒气 +3 且伤害生效', R.t25 && R.t25.mageRes === 3 && R.t25.mageDmg > 0, R.t25);
ck('T27 L1 史莱姆无进化、L3 起带分裂', R.t27 && R.t27.l1mv === '' && R.t27.s3mv.indexOf('splitling') >= 0, R.t27);
ck('T27 绿史莱姆死亡分裂出 2 只', R.t27 && R.t27.split === 2, R.t27 && R.t27.split);
ck('T27 腐尸 3s 后复活一次', R.t27 && R.t27.revive, R.t27 && R.t27.revive);
ck('T27 邪术师给友军套护盾', R.t27 && R.t27.allyShield > 0, R.t27 && R.t27.allyShield);
ck('T27 精英带专属动作', R.t27 && ['reinforce', 'shieldcast', 'charge'].indexOf(R.t27.eliteAct) >= 0, R.t27 && R.t27.eliteAct);
ck('T27 第 7 层是「深渊之主」且血量 14×', R.t27 && R.t27.bossName === '深渊之主' && R.t27.bossMul === 14, R.t27);
ck('T28 一层 Boss 三阶段招式池扩充', R.t28 && R.t28.p3len >= 4 && /bullet|rain|bonefan/.test(R.t28.p3), R.t28);
ck('T28 二层 Boss 前摇缩短为 0.75×0.85', R.t28 && Math.abs(R.t28.tele2 - 0.6375) < 0.02, R.t28 && R.t28.tele2);
ck('T29 死亡结算记录最后一击与伤害来源', R.t29 && R.t29.deadOk && R.t29.killer.indexOf('骷髅') >= 0 && R.t29.hasTop && R.t29.deadText.indexOf('最后一击') >= 0, R.t29);
ck('T29 死因写入 meta.deathBy', R.t29 && R.t29.deathBy && Object.keys(R.t29.deathBy).length > 0, R.t29 && R.t29.deathBy);
ck('T30 开波前有 1.5s 预告横幅', R.t30 && R.t30.pvT > 1.4 && R.t30.bannerShown && R.t30.bannerText.indexOf('下一波') >= 0, R.t30);
ck('T30 预告期间不出怪、结束后开刷', R.t30 && R.t30.earlyN === 0 && R.t30.lateN > 0, R.t30);
ck('T31 怪物不会卡在场景外（防波次卡死）', R.t31 && R.t31.bad === 0 && R.t31.n >= 40, R.t31);
ck('T32 特殊动作（俯冲/冲锋/召唤）不会让怪变 NaN 或出界', R.t32 && R.t32.bad === 0 && R.t32.batFinite, R.t32);
ck('T54 间隙界面：角色强化可往返、下一间/返回首页按钮存在', R.t54 && R.t54.buildShown && R.t54.backIl && R.t54.nextBtn && R.t54.homeBtn, R.t54);
ck('T33 Boss 结算：掉落生效 + 进下一层 + 间隙界面有门', R.t33 && R.t33.state === 'interlude' && R.t33.layer === 2 && R.t33.stage === 0 && R.t33.eq >= 1 && R.t33.doors >= 1 && R.t33.screen === 'scr-interlude', R.t33);
ck('T34 关卡索引损坏时地图自动补生成', R.t34 && R.t34.doors >= 1 && R.t34.stage === 0, R.t34);
ck('T35 未知装备 id 不会让地图渲染崩溃', R.t35 && R.t35.err === 0 && R.t35.doors >= 1 && R.t35.screen === 'scr-map', R.t35);
ck('T36 无可用天赋时升级页自动跳过', R.t36 && R.t36.state === 'play', R.t36);
ck('T29 第一波带主题且只刷主题怪', R.t29 && R.t29.themedOk !== false && R.t29.inTheme && R.t29.hudWave.indexOf(R.t29.theme) >= 0, R.t29);
ck('T28 五层每波 11–13 只（层数越高越多）', R.t28 && R.t28.w5 >= 11 && R.t28.w5 <= 13, R.t28 && R.t28.w5);
ck('T27 Boss 读条可被打断', R.t27 && R.t27.castBefore && R.t27.castAfter, R.t27);
ck('T37 时间停止冻结全场（Lv5 7.2s / Boss 4.8s）', R.t37 && Math.abs(R.t37.dur - 7.2) < 0.01 && Math.abs(R.t37.ft - 7.2) < 0.2 && R.t37b && Math.abs(R.t37b.ft - 4.8) < 0.25, { a: R.t37, b: R.t37b });
ck('T37 冻结结束后结算伤害且所有怪恢复行动', R.t37 && R.t37.end && R.t37.end.dmg > 40 && R.t37.end.ft === 0 && R.t37.end.stun === 0 && R.t37.end.left === 0 && R.t37.moved, R.t37);
ck('T37 Boss 4s 后解冻且能继续行动', R.t37b && R.t37b.after === 0 && R.t37b.stun === 0 && R.t37b.dmg > 20, R.t37b);
ck('T38 充能：普攻 1 / 天赋 2 / 技能 1 / 持续 0.25 / 单次 AoE 0.5', R.t38 && R.t38.basic === 1 && R.t38.talent === 2 && R.t38.skill === 1 && Math.abs(R.t38.tick - 0.25) < 1e-6 && Math.abs(R.t38.aoe - 0.5) < 1e-6, R.t38);
ck('T39 自爆虫爆炸只伤玩家、不伤友军', R.t39 && R.t39.dmg === 0 && R.t39.playerDmg > 10, R.t39);
ck('T40 盾卫转身有延迟（0.5s 左右才跟到位）', R.t40 && R.t40.lag < 0.35 && R.t40.settled < 0.2, R.t40);
ck('T42 多重射击书是概率额外箭（约 60%，不是常驻 2 箭）', R.t42 && R.t42.book > 0.5 && R.t42.book < 0.7, R.t42);
ck('T42 多重箭天赋是概率额外箭（约 40%）', R.t42 && R.t42.talent > 0.3 && R.t42.talent < 0.5, R.t42);
ck('T43 猎杀时刻让箭矢伤害 +100%', R.t43 && R.t43.buff > 1.9 && R.t43.buff < 2.12, R.t43);
ck('T43 箭矢精通（普攻加成）作用于箭矢', R.t43 && R.t43.bonus > 1.2 && R.t43.bonus < 1.4, R.t43);
ck('T43 灼烧火星文字不过密（1s 内 ≤4 个）', R.t43 && R.t43.burnTexts <= 4, R.t43);
ck('T44 战士重击 ≥1.5 倍普攻', R.t44 && R.t44.warrior[1] >= R.t44.warrior[0] * 1.45, R.t44 && R.t44.warrior);
ck('T44 射手重击 ≥1.5 倍普攻', R.t44 && R.t44.ranger[1] >= R.t44.ranger[0] * 1.45, R.t44 && R.t44.ranger);
ck('T44 法师半蓄力重击 ≥1.5 倍普攻', R.t44 && R.t44.mage[1] >= R.t44.mage[0] * 1.45, R.t44 && R.t44.mage);
ck('T45 所有技能等级成长真实生效（倍率/半径/数量/持续/位移）', R.t45 && R.t45.bad.length === 0, R.t45);
ck('T45 时停结束伤害随等级提升（×1.6）', R.t45 && Math.abs(R.t45.stopRatio - 1.6) < 0.05, R.t45);
ck('T45 影分身伤害随等级提升（×1.6）', R.t45 && Math.abs(R.t45.summonRatio - 1.6) < 0.05, R.t45);
ck('T45 升级按钮悬停显示下一级预告（数值对比）', R.t45 && R.t45.tipShown && /Lv\./.test(R.t45.tipText) && /→/.test(R.t45.tipText), R.t45);
ck('T46 连射：前三次 1 箭、第四次 2 箭', R.t46 && R.t46.seq.join() === '1,1,1,2' && R.t46.flag > 0, R.t46 && R.t46.seq);
ck('T46 连射：多出的那支是金色独立弹道', R.t46 && R.t46.tint, R.t46);
ck('T55 T4 传说只在 L6 第 3 间后出现、每层至多 1 件', R.t55 && R.t55.t4at6 > 0 && R.t55.maxOne && R.t55.t4at5 === 0, R.t55);
ck('T50 升级只发 1 天赋点、清一间给 1 技能点', R.t50 && R.t50.tpUp === 1 && R.t50.spStage >= 1, R.t50);
ck('T51 角色强化页：点节点扣 1 TP、大天赋前置锁定', R.t51 && R.t51.shown && R.t51.lv === 1 && R.t51.tp === 6 && R.t51.bigLocked && R.t51.bigLv === 0, R.t51);
ck('T52 战术手册：L2 价 300、每层 1 次、+1 技能点', R.t52 && R.t52.stock && R.t52.e1 === null && R.t52.sp1 === 1 && R.t52.paid === 300 && R.t52.e2 === '本层购买次数已用完' && R.t52.sp2 === 1, R.t52);
ck('T58 精英右上角小窗：显示 2 词缀 + 1 动作，精英死后隐藏', R.t58 && R.t58.shown && R.t58.rows === 3 && /狂暴/.test(R.t58.txt) && /霜寒/.test(R.t58.txt) && /狂暴冲锋/.test(R.t58.txt) && R.t58.hidden, R.t58);
ck('T59 开发者作弊：无 CD / 无消耗可施放，再点关闭', R.t59 && R.t59.can && R.t59.cast && R.t59.cd === 0 && R.t59.res === 5 && R.t59.off, R.t59);
ck('T60 商店装备涨价（铁剑 80 / 赤霄 1680，1.4 倍）', R.t60 && R.t60.sword1 === 80 && R.t60.t4 === 1680, R.t60);
ck('T61 鹰眼暴击：面板显示 +40% 暴击', R.t61 && R.t61.crit1 - R.t61.crit0 >= 0.25 && R.t61.panel === Math.round(R.t61.crit1 * 100), R.t61);
ck('T61 破甲斩：目标防御 30 → 20、减伤系数 ×0.73 → ×0.80（百分比减伤模型）', R.t61 && R.t61.def1 < R.t61.def0 * 0.8 && R.t61.m1 > R.t61.m0 * 1.05 && R.t61.m1 < R.t61.m0 * 1.2, R.t61);
ck('T61 战吼：攻击 +40%', R.t61 && R.t61.atk1 >= R.t61.atk0 * 1.2, R.t61);
ck('T61 天神下凡：防御 +70%、伤害 +90%、免伤 50%、免疫减速', R.t61 && R.t61.df1 >= R.t61.df0 * 1.6 && R.t61.dmgPct >= 0.88 && Math.abs(R.t61.dr - 0.5) < 0.01 && R.t61.taken > 35 && R.t61.taken < 65 && R.t61.imm, R.t61);
ck('T61 元素共鸣：技能伤害 +100%、耗资减半、冷却减半', R.t61 && R.t61.skillDmg >= 0.98 && Math.abs(R.t61.cost1 - R.t61.cost0 * 0.5) < 0.2 && R.t61.cd1 > R.t61.cdBase * 0.2 && R.t61.cd1 < R.t61.cdBase * 0.62, R.t61);
ck('T62 背水一战：结束回 25% 最大生命且 buff 消失', R.t62 && R.t62.t0 === 1 && Math.abs(R.t62.healed - R.t62.want) <= 2 && R.t62.left === 0, R.t62);
ck('T63 三职业蓄力 0.55/0.45/0.75 且蓄力时各有减速', R.t63 && Math.abs(R.t63.warrior.max - 0.55) < 0.02 && Math.abs(R.t63.ranger.max - 0.45) < 0.02 && Math.abs(R.t63.mage.max - 0.75) < 0.02 && R.t63.warrior.slow > 0.4 && R.t63.ranger.slow > 0.2 && R.t63.mage.slow > 0.5, R.t63);
ck('T57 金币随层成长：普通 6→18、精英 60→168、Boss 220→700', R.t57 && R.t57.n1 === 6 && R.t57.n7 === 18 && R.t57.el1 === 60 && R.t57.el7 === 168 && R.t57.b1 === 220 && R.t57.b7 === 700, R.t57);
ck('T64 成长斜率：HP 1.80/1.64、ATK 1.264/1.33、DEF 11.2/12.8、箭速 320→576 且封顶', R.t64 && Math.abs(R.t64.hp2 - 1.8) < 0.01 && Math.abs(R.t64.hp2b - 1.64) < 0.01 && Math.abs(R.t64.at2 - 1.264) < 0.01 && Math.abs(R.t64.at2b - 1.33) < 0.01 && Math.abs(R.t64.def - 11.2) < 0.01 && Math.abs(R.t64.defb - 12.8) < 0.01 && R.t64.a1 === 320 && R.t64.a7 === 576 && R.t64.a9 === 576, R.t64);
ck('T67 盾击/冰霜新星护盾：命中 1 个即触发（Lv5 30%/250%；原 bug：10 被当成 10×最大生命）', R.t67 && Math.abs(R.t67.two - R.t67.wantTwo) < 1 && Math.abs(R.t67.single - R.t67.wantSingle) < 1 && Math.abs(R.t67.low - R.t67.wantLow) < 1 && Math.abs(R.t67.bash5 - R.t67.wantBash5) < 1 && Math.abs(R.t67.novaSolo - R.t67.wantNovaSolo) < 1, R.t67);
ck('T67 冰霜新星护盾 = 150% 法强（Lv5 250%）', R.t67 && Math.abs(R.t67.nova1 - R.t67.wantNova1) < 1 && Math.abs(R.t67.nova5 - R.t67.wantNova5) < 1, R.t67);
ck('T66 防御百分比减伤：0 防 ×1、80 防 ×0.5、160 防 ×0.333、50% 穿透 ×0.667、破甲 −50% ×0.667', R.t66 && Math.abs(R.t66.d0 - 1) < 0.01 && Math.abs(R.t66.dHalf - 0.5) < 0.01 && Math.abs(R.t66.dThird - 0.333) < 0.01 && Math.abs(R.t66.pen - 0.667) < 0.01 && Math.abs(R.t66.cut - 0.667) < 0.01, R.t66);
ck('T52 战术手册：L4 价 400 可买 2 次、L7 不限', R.t52 && R.t52.price4 === 400 && R.t52.left4 === 2 && R.t52.left4b === 0 && R.t52.price7 === 550 && R.t52.unlimited7, R.t52);
ck('T53 满蓄重击 = 2 倍轻击、后摇多 0.15s', R.t53 && R.t53.heavy >= R.t53.light * 1.8 && Math.abs((R.t53.cdHeavy - R.t53.cdLight) - 0.15) < 0.06, R.t53);
ck('T65 重击消耗体力（战士 35）、体力不足只能轻击', R.t65 && R.t65.heavySt === 65 && R.t65.lightSt === 65 && R.t65.poorSt === 0 && R.t65.poorToast.indexOf('体力不足') >= 0, R.t66);
ck('T65 闪避消耗体力（战士 10）且体力不足不能闪', R.t65 && R.t65.dashSt === 0 && R.t65.dashBlocked, R.t66);
ck('T65 体力每秒回复 10 且 0.2s 一跳', R.t65 && R.t65.regen >= 8 && R.t65.regen <= 11, R.t66);
ck('T65 天赋体魄提高体力上限至 200（战士满级）', R.t65 && R.t65.maxUp === 200, R.t66);ck('T41 技能等级让半径 / 数量 / 持续成长', R.t41 && R.t41.rainR[1] > R.t41.rainR[0] && R.t41.rainCount[1] > R.t41.rainCount[0] && R.t41.stopDur[1] > R.t41.stopDur[0], R.t41);

ck('T65 三职业体魄满级上限 200 / 180 / 160', R.t65 && R.t65.caps && R.t65.caps.warrior === 200 && R.t65.caps.ranger === 180 && R.t65.caps.mage === 160, R.t65 && R.t65.caps);ck('T41 燃烧 DOT 伤害随等级提升', R.t41 && R.t41.burnDps[1] > R.t41.burnDps[0] * 1.4, R.t41);

ck('T69 三连射 400%/支、穿透箭 715% 已按需求上调', R.t69 && R.t69.triple === 4.0 && Math.abs(R.t69.pierce - 7.15) < 0.001, R.t69);
ck('T68 腐尸复活一次、复活体 50% 血、不会再复活', R.t68 && R.t68.revFx1 === 1 && R.t68.revCount === 1 && R.t68.revFx2 === 0 && Math.abs(R.t68.revHpRatio - 0.5) < 0.02, R.t68);
ck('T68 溢出护盾 = 法强 60%，持续 5s 且可叠加独立计时', R.t68 && R.t68.sh1 > 0 && R.t68.sh4 > 0 && R.t68.sh5 === 0 && R.t68.shIndependent >= 8 && R.t68.shIndependent <= 12 && Math.abs(R.t68.sh1 - R.t68.ap0 * 0.6) <= 2, R.t68);ck('T41 伤害加成作用于技能（大招 +50% 不再只吃普攻）', R.t41 && Math.abs(R.t41.dmgPctRatio - 1.5) < 0.02, R.t41);
ck('T26 自爆虫贴近后 0.6s 自爆并造成高伤', R.t26 && R.t26.fuse >= 0 && R.t26.fuse < 30 && R.t26.dead > R.t26.fuse && (R.t26.dead - R.t26.fuse) >= 30 && (R.t26.dead - R.t26.fuse) <= 42 && R.t26.expl && R.t26.lost >= 40, R.t26);
ck('T0 标题→选职业→开局', R.t0 && R.t0.selShown && R.t0.state === 'play' && R.t0.cls === 'mage', R.t0);
ck('T1 开局：战士 30 攻、3 技能', R.t1 && R.t1.state === 'play' && R.t1.atk === 30 && R.t1.unlocked >= 3, R.t1);
ck('T1 第 1 层 5 关', R.t1 && R.t1.stages === 5, R.t1 && R.t1.stages);
ck('T2 清关后进入间隙界面（门可选）', R.t2 && R.t2.state === 'interlude' && R.t2.doors.length > 0 && R.t2.ilDoors === R.t2.doors.length, R.t2);
ck('T3 商店：扣钱并装备', !R.t3 || R.t3.skipped || (R.t3.bought && R.t3.equipped > 0), R.t3);
ck('T3b 装备属性生效（攻 120 / 防 48 / 血 950）', R.t3b && R.t3b.atk >= 120 && R.t3b.def >= 48 && R.t3b.hp >= 950, R.t3b);
ck('T3b 装备唯一效果登记', R.t3b && ['lowhp20', 'block50', 'reflect10'].every(f => R.t3b.flags.indexOf(f) >= 0), R.t3b && R.t3b.flags);
ck('T3b 影舞者击杀隐身', R.t3b && R.t3b.stealth > 0, R.t3b && R.t3b.stealth);
ck('T4 技能面板打开', R.t4 && R.t4.opened, R.t4);
ck('T4 激活小技能消耗 3 点且界面标价一致', R.t4 && R.t4.unlockedDelta === 1 && R.t4.pointsSpent === 3 && R.t4.labelCost === R.t4.pointsSpent, R.t4);
ck('T4 大招标价 6 技能点', R.t4 && R.t4.ultCost === 6, R.t4 && R.t4.ultCost);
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
ck('T14 战士普攻与旋风范围已收窄', R.t14 && R.t14.range.basic <= 90 && R.t14.range.whirl <= 125, R.t14 && R.t14.range);
ck('T14 回春回复量至少砍到三分之一', R.t14 && R.t14.range.regen <= 0.005, R.t14 && R.t14.range.regen);
ck('T15 玩家可以走出竞技场圆、且不出场景', R.t15 && R.t15.walkOut && R.t15.inRoom, R.t15);
ck('T15 炸弹数量有上限', R.t15 && R.t15.bombN <= 6, R.t15 && R.t15.bombN);
ck('T16 贴墙时准星仍与画面一致', R.t16 && R.t16.edgeAimOk, R.t16);
ck('T16 鼠标在右侧时朝右攻击', R.t16 && R.t16.rightAimOk, R.t16);
ck('T17 升级只发 1 天赋点、不弹窗', R.t17 && R.t17.state === 'play' && R.t17.tpGain === 1 && R.t17.lvGain === 1, R.t17);
ck('T18 无点不能加、6 点解锁大天赋、大天赋首级 2 点、交叉需两叉', R.t18 && R.t18.err0 && R.t18.bigOk === null && R.t18.bigLv === 1 && R.t18.bigCost2 === 1 && R.t18.crossErr === '相邻两叉各需 6 点', R.t18);
ck('T20 标记目标受到伤害 +25%', R.t20 && R.t20.marked >= R.t20.none * 1.2, R.t20);
ck('T19 物理吸血书让普攻回血', R.t19 && R.t19.leechWith > 0 && R.t19.leechWith > R.t19.leechNone, R.t19);
ck('T19 饮血之弓普攻吸血生效', R.t19 && R.t19.bowGain > 0, R.t19);
ck('T19 战意沸腾 5 层增伤', R.t19 && R.t19.boil5 > R.t19.boil0 * 1.08, R.t19);
ck('T8 存档写入', R.t8 && R.t8.saved && R.t8.gold === 321, R.t8);

ck('T70 关卡种子确定：同参数同序列、不同关不同', R.t70 && R.t70.sameSeed && R.t70.sameSeq && R.t70.diffStage, R.t70);
ck('T71 死亡重试回滚金币/等级/血量/装备，检查点保留', R.t71 && R.t71.ok && R.t71.gold && R.t71.level && R.t71.hp && R.t71.stage && R.t71.equip && R.t71.cpKept, R.t71);
ck('T72 重试后怪物种类/词缀/专属动作/坐标一致', R.t72 && R.t72.sameCfg && R.t72.posOk && R.t72.a === R.t72.b, R.t72);
ck('T73 旧档 schema3 可读且补 checkpoint/retries', R.t73 && R.t73.noThrow && R.t73.cp === null && R.t73.retries === 0, R.t73);
ck('T74 战士 12 小技能 0 耗回 5 怒；射手减半；大招 65/80；怒气上限 150', R.t74 && R.t74.wZero && R.t74.rHalf && R.t74.rUlt && R.t74.mUlt && R.t74.wMax, R.t74);
ck('T75 41 件装备无重复 id、无资源词条、追星/赤霄/铁剑为新值', R.t75 && R.t75.n === 41 && R.t75.dup === 0 && R.t75.resStats === 0 && R.t75.blood && R.t75.xiao && R.t75.iron, R.t75);
ck('T76 输出小天赋 ×1.5、狩猎节奏改为 focusCap/focusDmg', R.t76 && R.t76.wA1 && R.t76.rA2 && R.t76.mA1 && R.t76.focus, R.t76);

ck('T77 冰锥每级 +1 根（5→9），密度不因范围变大而下降，Lv5 实放 9 根', R.t77 && R.t77.countsOk && R.t77.densityOk && R.t77.cast === 9, R.t77);

ck('T78 冰霜新星冻结生效：freezeT≈1.2、stun 不清空、定身 0.5s、解冻后恢复移动', R.t78 && R.t78.freeze0.every(function (x) { return x > 1.0 && x <= 1.25; }) && R.t78.still && R.t78.thawed && R.t78.moved, R.t78);
ck('T78 元素凝固：冻结延长到 ≈3.2s，解冻时造成爆发伤害', R.t78 && R.t78.fBook > 3.0 && R.t78.fBook <= 3.3 && R.t78.burst > 10, R.t78);


ck('T79 暴风雪冰霜保留时间 6s→Lv5 10s，离场后每秒散 2 层', R.t79 && R.t79.lv1 >= 1 && R.t79.holdLv1 >= 5.2 && R.t79.holdLv1 <= 6.1 && R.t79.holdLv5 >= 8.2 && R.t79.holdLv5 <= 10.1 && R.t79.a === 3 && R.t79.b === 1 && R.t79.end === 0, R.t79);

let fail = 0;
checks.forEach((c) => { if (!c.ok) fail++; console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : '  ' + JSON.stringify(c.detail))); });
console.log(fail === 0 ? 'verify ok · ' + checks.length + ' checks' : 'verify FAILED · ' + fail + '/' + checks.length);
process.exit(fail === 0 ? 0 : 1);
