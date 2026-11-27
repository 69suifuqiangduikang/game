/* run.js — 一局的运行状态：层/关/门、商店、战利品、事件、装备、存档 */
(function () {
  var D = (window.DSC = window.DSC || {});
  var SAVE_KEY = 'descent.saves.v2';
  var MAX_SAVES = 8;
  var SCHEMA = 2;

  function rnd(run, a, b) {
    if (b === undefined) { b = a; a = 0; }
    return a + Math.floor(run.rng() * (b - a));
  }
  function pick(run, arr) { return arr[Math.floor(run.rng() * arr.length)]; }

  /* ---------------- 新建一局 ---------------- */
  D.newRun = function (cls, seed) {
    var C = D.CLASSES[cls] || D.CLASSES.warrior;
    var run = {
      schema: SCHEMA,
      id: 'r' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36),
      cls: cls, seed: seed || (Date.now() & 0x7fffffff),
      rng: null,
      layer: 1, stage: 0,
      gold: 120, level: 1, exp: 0, expNeed: 40,
      kills: 0, startedAt: Date.now(), elapsed: 0,
      hp: C.hp,
      talents: {}, books: [],
      equipment: [null, null, null, null, null, null],
      potions: {},
      unlocked: {}, loadout: { q: null, e: null, f: null, r: null }, skillLv: {},
      skillPoints: 0,
      curses: { hpPct: 0, spdPct: 0, enemyBuff: 0 },
      layerData: null,
      flags: {}
    };
    run.rng = D.mulberry32(run.seed);
    // 初始技能：两个小技能槽（Q / E）各一个 + 一个大招
    // 注意：战场只有 Q / E 两个小技能位，没有 F 位；F 字段保留仅为兼容旧存档，始终为空。
    var smalls = D.skillsOf(cls, 'small'), ults = D.skillsOf(cls, 'ult');
    run.loadout.q = smalls[0].id;
    run.loadout.e = smalls[1].id;
    run.loadout.f = null;
    run.loadout.r = ults[0].id;
    [run.loadout.q, run.loadout.e, run.loadout.f, run.loadout.r].forEach(function (id) {
      if (!id) return;
      run.unlocked[id] = true; run.skillLv[id] = 1;
    });
    D.recalc(run);
    run.hp = run.stats.hpMax;
    D.genLayer(run);
    return run;
  };

  /* ---------------- 层生成 ---------------- */
  D.stagesInLayer = function (layer) {
    if (layer <= 1) return 5;
    return layer + 3;
  };

  D.genLayer = function (run) {
    var L = run.layer, count = D.stagesInLayer(L), stages = [];
    var shops = 0, shopCap = L >= 4 ? 2 : 1;
    for (var i = 0; i < count; i++) {
      if (i === count - 1) { stages.push({ doors: [{ type: 'boss' }], done: false }); continue; }
      var doors = [];
      var n = rnd(run, 2, 4); // 2-3
      var used = {};
      var wantShop = (i >= 2 && shops < shopCap && (i === 2 || run.rng() < 0.35));
      for (var k = 0; k < n; k++) {
        var t = rollType(run);
        var guard = 0;
        while (used[t] && guard++ < 8) t = rollType(run);
        if (wantShop && k === 0) { t = 'shop'; wantShop = false; shops++; }
        if (used[t]) continue;
        used[t] = 1;
        doors.push({ type: t });
      }
      if (!doors.length) doors.push({ type: 'battle' });
      // 保证每层至少一个商店
      if (i === count - 2 && shops === 0) {
        doors[doors.length - 1] = { type: 'shop' }; shops++;
      }
      stages.push({ doors: doors, done: false });
    }
    run.layerData = { index: L, stage: 0, stages: stages, shops: shops, triedEvents: {} };
    run.stage = 0;
    if (!run.shopStock || run.shopLayer !== L) {
      run.shopStock = D.rollShop(run);
      run.shopLayer = L;
    }
    return run.layerData;
  };

  function rollType(run) {
    var r = run.rng();
    if (r < 0.55) return 'battle';
    if (r < 0.70) return 'elite';
    if (r < 0.90) return 'event';
    return 'shop';
  }

  D.currentStage = function (run) {
    var ld = run.layerData;
    if (!ld) return null;
    return ld.stages[run.stage] || null;
  };

  /* ---------------- 商店 ---------------- */
  D.rollShop = function (run) {
    var pool = D.itemsOf(run.cls);
    var tierCap = run.layer >= 4 ? 3 : (run.layer >= 2 ? 2 : 1);
    var usable = pool.filter(function (it) { return it.tier <= tierCap; });
    var stock = [], seen = {};
    var guard = 0;
    while (stock.length < 4 && guard++ < 60) {
      var it = pick(run, usable);
      if (seen[it.id]) continue;
      seen[it.id] = 1;
      stock.push(it.id);
    }
    var pots = [], pg = 0;
    while (pots.length < 3 && pg++ < 30) {
      var p = pick(run, D.POTIONS.filter(function (x) { return x.flag !== 'book'; }));
      if (pots.indexOf(p.id) < 0) pots.push(p.id);
    }
    return { items: stock, potions: pots, bookBought: false, layer: run.layer };
  };

  D.owned = function (run, itemId) {
    return run.equipment.indexOf(itemId) >= 0;
  };

  D.canBuy = function (run, item) {
    if (run.gold < item.price) return '金币不足';
    if (D.owned(run, item.id)) return '已拥有同名装备';
    if (item.req && item.req.length) {
      var ok = item.req.every(function (r) { return D.owned(run, r); });
      if (!ok) return '需要前置装备';
    }
    return null;
  };

  D.buyItem = function (run, itemId) {
    var it = D.ITEM_MAP[itemId];
    var err = D.canBuy(run, it);
    if (err) return err;
    run.gold -= it.price;
    D.equip(run, it);
    return null;
  };

  D.equip = function (run, item) {
    if (typeof item === 'string') item = D.ITEM_MAP[item];
    if (!item) return;
    var idx = -1;
    for (var i = 0; i < D.SLOTS.length; i++) {
      if (D.SLOTS[i] !== item.slot) continue;
      if (!run.equipment[i]) { idx = i; break; }
    }
    if (idx < 0) {
      // 同槽替换：选最便宜的已有件
      var worst = Infinity;
      for (var j = 0; j < D.SLOTS.length; j++) {
        if (D.SLOTS[j] !== item.slot || !run.equipment[j]) continue;
        var cur = D.ITEM_MAP[run.equipment[j]];
        if (cur.price < worst) { worst = cur.price; idx = j; }
      }
    }
    if (idx < 0) return;
    run.equipment[idx] = item.id;
    D.recalc(run);
  };

  D.sellItem = function (run, slotIdx) {
    var id = run.equipment[slotIdx];
    if (!id) return;
    var it = D.ITEM_MAP[id];
    run.gold += Math.floor(it.price * 0.4);
    run.equipment[slotIdx] = null;
    D.recalc(run);
  };

  /* ---------------- 属性汇总 ---------------- */
  D.recalc = function (run) {
    var C = D.CLASSES[run.cls];
    var m = {
      hpPct: 0, atkPct: 0, apPct: 0, defPct: 0, spdPct: 0, critAdd: 0, critDmgAdd: 0, spellPen: 0,
      basicBonus: 0, dmgPct: 0, dmgTakenPct: 0, skillDmgPct: 0, cdrPct: 0,
      lifesteal: 0, spellLifesteal: 0, thorns: 0, basicPen: 0, dodge: 0,
      rangePct: 0, atkSpdPct: 0, resPct: 0, resRegenAdd: 0, regenPct: 0, resRegenPct: 0,
      goldPct: 0, expPct: 0, shieldPct: 0, basicLifesteal: 0, chargeSpdPct: 0, miniblastDmg: 0
    };
    var flat = { hp: 0, atk: 0, ap: 0, def: 0, resMax: 0, spd: 0 };
    var flags = {};

    function eat(stats, tier, coef) {
      if (!stats) return;
      for (var k in stats) {
        var raw = stats[k], v = Array.isArray(raw) ? raw[tier - 1] : raw;
        if (v === undefined) continue;
        if (k === 'atk' && coef) v *= coef;
        if (flat[k] !== undefined) flat[k] += v;
        else if (m[k] !== undefined) m[k] += v;
      }
    }

    D.talentsOf(run.cls).forEach(function (t) {
      var tier = run.talents[t.id] || 0;
      if (tier > 0) { eat(t.stats, tier); if (t.flag) flags[t.flag] = t.v ? t.v[tier - 1] : tier; }
    });
    run.books.forEach(function (b) {
      var def = D.BOOK_MAP[b.id];
      if (!def) return;
      eat(def.stats, b.lvl);
      if (def.flag) flags[def.flag] = def.v ? def.v[b.lvl - 1] : b.lvl;
      if (def.stats && def.stats.atkSpdPct && b.id === 'b_fury') m.dmgTakenPct += 0.05;
    });
    run.equipment.forEach(function (id) {
      if (!id) return;
      var it = D.ITEM_MAP[id];
      if (!it) return;
      eat(it.stats, 1, C.coef);
      if (it.flag) flags[it.flag] = (flags[it.flag] || 0) + 1;
    });

    var lv = run.level;
    var hpMax = (C.hp + flat.hp) * (1 + m.hpPct + run.curses.hpPct) * (1 + 0.05 * (lv - 1));
    var atk = (C.atk + flat.atk) * (1 + m.atkPct) * (1 + 0.04 * (lv - 1));
    var ap = (C.ap + flat.ap) * (1 + m.apPct) * (1 + 0.04 * (lv - 1));
    var def = (C.def + flat.def) * (1 + m.defPct) + 1.2 * (lv - 1);
    var spd = C.spd * (1 + m.spdPct + run.curses.spdPct);
    var crit = Math.min(0.75, C.crit + m.critAdd);
    var critDmg = C.critDmg + m.critDmgAdd;
    var resMax = (C.resMax + flat.resMax) * (1 + m.resPct);
    var resRegen = C.resRegen + m.resRegenAdd;

    run.stats = {
      hpMax: Math.round(hpMax), atk: atk, ap: ap, def: def, spd: spd,
      crit: crit, critDmg: critDmg, resMax: resMax, resRegen: resRegen,
      basicBonus: m.basicBonus, dmgPct: m.dmgPct, dmgTakenPct: m.dmgTakenPct,
      skillDmgPct: m.skillDmgPct, spellPen: m.spellPen, cdrPct: Math.min(0.5, m.cdrPct),
      lifesteal: m.lifesteal, spellLifesteal: m.spellLifesteal, thorns: m.thorns,
      basicPen: m.basicPen, dodge: Math.min(0.4, m.dodge), rangePct: m.rangePct,
      atkSpdPct: m.atkSpdPct, regenPct: m.regenPct, goldPct: m.goldPct,
      expPct: m.expPct, shieldPct: m.shieldPct, basicLifesteal: m.basicLifesteal, resRegenPct: m.resRegenPct,
      chargeSpdPct: m.chargeSpdPct, miniblastDmg: m.miniblastDmg,
      coef: C.coef
    };
    run.flags = flags;
    if (run.hp > run.stats.hpMax) run.hp = run.stats.hpMax;
    return run.stats;
  };

  D.expNeed = function (lv) { return Math.floor(44 * Math.pow(lv, 1.24)); };

  /* ---------------- 战利品 ---------------- */
  D.rollLoot = function (run) {
    var books = D.booksOf(run.cls);
    var owned = {};
    run.books.forEach(function (b) { owned[b.id] = b.lvl; });
    var fresh = books.filter(function (b) { return !owned[b.id]; });
    var picked = [];
    var copy = fresh.slice();
    for (var i = 0; i < 2 && copy.length; i++) {
      picked.push(copy.splice(Math.floor(run.rng() * copy.length), 1)[0].id);
    }
    var upgradeable = run.books.filter(function (b) { return b.lvl < 4; }).map(function (b) { return b.id; });
    return { books: picked, upgradeable: upgradeable, gold: 120 };
  };

  D.takeBook = function (run, id, replaceIdx) {
    var has = run.books.filter(function (b) { return b.id === id; })[0];
    if (has) { if (has.lvl < 4) has.lvl++; }
    else if (run.books.length < 5) { run.books.push({ id: id, lvl: 1 }); }
    else if (replaceIdx == null) { return { needReplace: true }; }
    else { run.books[replaceIdx] = { id: id, lvl: 1 }; }
    D.recalc(run);
    return { ok: true };
  };

  D.upgradeBook = function (run, id) {
    var b = run.books.filter(function (x) { return x.id === id; })[0];
    if (b && b.lvl < 4) b.lvl++;
    D.recalc(run);
  };

  /* ---------------- 事件 ---------------- */
  D.applyEvent = function (run, effect) {
    var r = null;
    switch (effect) {
      case 'blood_altar':
        run.hp -= run.stats.hpMax * 0.30; if (run.hp < 1) run.hp = 1;
        run.curses.hpPct -= 0.30; D.recalc(run);
        r = { msg: '生命被抽走了一大截。', book: true, skillPoint: 1 };
        break;
      case 'gamble':
        if (run.gold < 200) return { msg: '金币不足。' };
        run.gold -= 200;
        if (run.rng() < 0.55) { run.gold += 400; r = { msg: '骰子站在你这边。+200 金' }; }
        else r = { msg: '骰子没有站在你这边。' };
        break;
      case 'smith_upgrade': {
        if (run.gold < 250) return { msg: '金币不足。' };
        var idx = -1;
        for (var i = 0; i < run.equipment.length; i++) if (run.equipment[i]) { idx = i; break; }
        if (idx < 0) return { msg: '没有可升级的装备。' };
        run.gold -= 250;
        var it = D.ITEM_MAP[run.equipment[idx]];
        var better = D.itemsOf(run.cls).filter(function (x) {
          return x.slot === it.slot && x.tier === it.tier + 1 && (!x.req || x.req.indexOf(it.id) >= 0);
        })[0];
        if (better) { run.equipment[idx] = better.id; D.recalc(run); r = { msg: '装备升级为「' + better.name + '」。' }; }
        else { run.gold += 250; r = { msg: '铁匠摇了摇头：这件已是极限。' }; }
        break;
      }
      case 'smith_melt': {
        var idx2 = -1;
        for (var j = 0; j < run.equipment.length; j++) if (run.equipment[j]) { idx2 = j; break; }
        if (idx2 < 0) return { msg: '没有可熔的装备。' };
        var lost = D.ITEM_MAP[run.equipment[idx2]];
        run.equipment[idx2] = null; run.skillPoints += 1; D.recalc(run);
        r = { msg: '「' + lost.name + '」熔成了 1 技能点。' };
        break;
      }
      case 'spring_heal':
        run.hp = Math.min(run.stats.hpMax, run.hp + run.stats.hpMax * 0.5);
        r = { msg: '伤口愈合了。' };
        break;
      case 'spring_power':
        run.curses.hpPct += 0.08; run.curses.spdPct -= 0.10; D.recalc(run);
        run.hp = Math.min(run.stats.hpMax, run.hp);
        r = { msg: '身体变得更沉重，也更坚韧。' };
        break;
      case 'cursed_chest':
        run.gold += 300; run.curses.hpPct -= 0.18; run.curses.enemyBuff += 0.15;
        D.recalc(run); run.hp = Math.min(run.hp, run.stats.hpMax);
        r = { msg: '箱子里是金币和书，锁链缠上了你的脚踝。', book: true };
        break;
      case 'reset_talents':
        run.talents = {}; D.recalc(run); r = { msg: '天赋已重置，点数已返还。', refund: true };
        break;
      case 'train_cost':
        run.skillPoints += 1; run.curses.hpPct -= 0.12; D.recalc(run);
        run.hp = Math.min(run.hp, run.stats.hpMax);
        r = { msg: '1 技能点，换来一副更轻的骨架。' };
        break;
      default:
        r = { msg: '你离开了。' };
    }
    return r;
  };

  /* ---------------- 技能激活 / 升级 / 装配 ---------------- */
  D.SKILL_UP_COST = [0, 0, 150, 300, 600, 1000];  // 升到第 n 级的花费
  D.skillUpCost = function (lv) { return D.SKILL_UP_COST[lv + 1] || 0; };
  D.unlockSkill = function (run, id) {
    var s = D.SKILL_MAP[id];
    if (!s) return '没有这个技能';
    if (run.unlocked[id]) return '已经激活';
    if (run.skillPoints <= 0) return '没有技能点';
    run.skillPoints -= 1; run.unlocked[id] = true; run.skillLv[id] = 1;
    D.recalc(run);
    return null;
  };
  D.upgradeSkill = function (run, id) {
    if (!run.unlocked[id]) return '尚未激活';
    var lv = run.skillLv[id] || 1;
    if (lv >= 5) return '已满级';
    var cost = D.skillUpCost(lv);
    if (run.gold < cost) return '金币不足（需 ' + cost + '）';
    run.gold -= cost; run.skillLv[id] = lv + 1;
    D.recalc(run);
    return null;
  };
  D.equipSkill = function (run, slot, id) {
    var s = D.SKILL_MAP[id];
    if (!s) return '没有这个技能';
    if (!run.unlocked[id]) return '尚未激活';
    if (slot === 'r' && s.slot !== 'ult') return 'R 槽只能放大招';
    if (slot !== 'r' && s.slot !== 'small') return 'Q/E/F 槽只能放小技能';
    if (s.cls !== run.cls) return '不是本职业技能';
    run.loadout[slot] = id;
    return null;
  };

  /* ---------------- 存档 ---------------- */
  D.saveRun = function (run) {
    try {
      run.elapsed = Math.floor((Date.now() - run.startedAt) / 1000);
      var list = D.listSaves();
      var rec = {
        schema: SCHEMA, id: run.id, ts: Date.now(), cls: run.cls,
        layer: run.layer, stage: run.stage, level: run.level,
        kills: run.kills, elapsed: run.elapsed, books: run.books.length,
        data: JSON.parse(JSON.stringify({
          cls: run.cls, seed: run.seed, layer: run.layer, stage: run.stage,
          gold: run.gold, level: run.level, exp: run.exp, kills: run.kills,
          hp: run.hp, talents: run.talents, books: run.books,
          equipment: run.equipment, potions: run.potions, unlocked: run.unlocked,
          loadout: run.loadout, skillLv: run.skillLv, skillPoints: run.skillPoints,
          curses: run.curses, layerData: run.layerData, startedAt: run.startedAt,
          shopStock: run.shopStock, shopLayer: run.shopLayer
        }))
      };
      var i = -1;
      for (var k = 0; k < list.length; k++) if (list[k].id === run.id) i = k;
      if (i >= 0) list[i] = rec; else list.unshift(rec);
      list = list.slice(0, MAX_SAVES);
      localStorage.setItem(SAVE_KEY, JSON.stringify(list));
      return true;
    } catch (e) { return false; }
  };

  D.listSaves = function () {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (r) { return r && r.schema === SCHEMA; });
    } catch (e) { return []; }
  };

  D.deleteSave = function (id) {
    try {
      var list = D.listSaves().filter(function (r) { return r.id !== id; });
      localStorage.setItem(SAVE_KEY, JSON.stringify(list));
      return true;
    } catch (e) { return false; }
  };

  D.loadSave = function (rec) {
    var d = rec.data;
    var run = D.newRun(d.cls, d.seed);
    run.id = rec.id;
    run.layer = d.layer; run.stage = d.stage;
    run.gold = d.gold; run.level = d.level; run.exp = d.exp; run.kills = d.kills;
    run.talents = d.talents || {}; run.books = d.books || [];
    run.equipment = d.equipment || [null, null, null, null, null, null];
    run.potions = d.potions || {};
    run.unlocked = d.unlocked || run.unlocked;
    run.loadout = d.loadout || run.loadout;
    run.skillLv = d.skillLv || run.skillLv;
    run.skillPoints = d.skillPoints || 0;
    run.curses = d.curses || { hpPct: 0, spdPct: 0, enemyBuff: 0 };
    run.layerData = d.layerData || null;
    run.startedAt = d.startedAt || Date.now();
    run.shopStock = d.shopStock || null;
    run.shopLayer = d.shopLayer || run.layer;
    run.expNeed = D.expNeed(run.level);
    D.recalc(run);
    run.hp = Math.min(d.hp, run.stats.hpMax);
    if (!run.layerData) D.genLayer(run);
    return run;
  };

  /* ---------------- 元进度 ---------------- */
  D.META_KEY = 'descent.meta.v1';
  D.loadMeta = function () {
    try {
      var m = JSON.parse(localStorage.getItem(D.META_KEY) || '{}');
      return {
        schemaVersion: 1, bestLevel: m.bestLevel || 0, bestKills: m.bestKills || 0,
        runs: m.runs || 0, totalKills: m.totalKills || 0,
        bestByClass: m.bestByClass || {}, clears: m.clears || 0
      };
    } catch (e) { return { schemaVersion: 1, bestLevel: 0, bestKills: 0, runs: 0, totalKills: 0, bestByClass: {}, clears: 0 }; }
  };
  D.saveMeta = function (m) {
    try { localStorage.setItem(D.META_KEY, JSON.stringify(m)); } catch (e) {}
  };
  D.fmtTime = function (sec) {
    sec = Math.max(0, sec | 0);
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  };
})();
