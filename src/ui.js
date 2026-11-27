/* ui.js — DOM 界面、输入、主循环 */
(function () {
  var D = (window.DSC = window.DSC || {});
  var G, keys = {}, last = 0, els = {}, screens = {}, cur = 'title', tipEl = null;

  var LAYER_NAMES = ['碎石地窖', '沉没回廊', '白骨墓室', '熔火裂谷', '深渊裂缝', '虚空回廊', '王座之间'];
  var DOOR_INFO = {
    battle: { icon: '⚔', name: '战斗', desc: '普通怪群 · 经验与金币', color: '#8fb4d9' },
    elite: { icon: '☠', name: '精英', desc: '精英怪 · 高额掉落', color: '#e0a040' },
    event: { icon: '?', name: '事件', desc: '未知的遭遇', color: '#b98ce0' },
    shop: { icon: '⌂', name: '商店', desc: '购买装备与药水', color: '#68c98f' },
    boss: { icon: '♛', name: '守层者', desc: 'Boss 战 · 技能点 + 装备', color: '#e2574c' }
  };
  var TALENT_BRANCH = {};
  var BRANCH_PAL = {
    warrior: ['#f0a43c', '#6ec6ff', '#ff6b5c'],
    ranger: ['#8fe07f', '#4fd1c5', '#e8c547'],
    mage: ['#b98cff', '#ff9a5c', '#7fd0ff']
  };
  (function () {
    ['warrior', 'ranger', 'mage'].forEach(function (cls) {
      var list = D.talentsOf(cls), k = 0;
      list.forEach(function (t, i) {
        k = Math.min(2, Math.floor(i / Math.max(1, Math.ceil(list.length / 3))));
        TALENT_BRANCH[t.id] = (BRANCH_PAL[cls] || BRANCH_PAL.warrior)[k];
      });
    });
  })();

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]; }); }
  function pct(v) { return Math.round(v * 100) + '%'; }
  function num(v) { return Math.round(v); }

  /* ---------------- 技能数值展示 ----------------
     所有数字都从 data.js 的 skillAt / skillMult 取，和实际施放同源。 */
  var SK_LABEL = {
    atkPct: '攻击', dmgPct: '伤害', spdPct: '移速', atkSpdPct: '攻速', apPct: '法强',
    critAdd: '暴击', critDmgAdd: '爆伤', skillDmgPct: '技能伤害', cdrPct: '冷却缩减',
    lifesteal: '吸血', basicSplash: '溅射', nextHit: '下一击', defPct: '防御', drPct: '减伤'
  };
  function skStats(sk, lv) {
    lv = lv || 1;
    var st = D.skillAt ? D.skillAt(sk, lv) : sk;
    var m = D.skillMult ? D.skillMult(sk, lv) : 1;
    var out = [], t = sk.type;
    if (t === 'nova' || t === 'arc' || t === 'trap' || t === 'meteor' || t === 'icefall' || t === 'rain' || t === 'zone' || t === 'dot') out.push(['伤害', pct(st.power * m)]);
    else if (t === 'shot') out.push([st.count > 1 ? '每支' : '伤害', pct(st.power * m)]);
    else if (t === 'chain') out.push(['首跳', pct(st.power * m)]);
    else if (t === 'beam') out.push(['每秒', pct(st.dps * m)]);
    else if (t === 'dash') { if (st.power) out.push(['伤害', pct(st.power * m)]); else if (st.shot) out.push(['每箭', pct(st.shot.power * m)]); }
    else if (t === 'shield') out.push(['护盾', pct(st.shield * m)]);
    else if (t === 'mark') out.push(['增伤', pct(st.amp * (1 + 0.10 * (lv - 1)))]);
    else if (t === 'stop') out.push(['结束伤害', pct(st.power * m)]);
    else if (t === 'stance') out.push(['反击', pct(st.counter * m)]);
    else if (t === 'summon') out.push([st.shot ? '分身每发' : '分身', st.shot ? pct(st.shot.power * m) : '—']);
    else if (t === 'channel') out.push(['爆炸', pct(st.power * m)]);
    else if (t === 'blink') {
      if (st.landPower) out.push(['落地', pct(st.landPower * m)]);
      if (st.shot) out.push(['射击', pct(st.shot.power * m)]);
    } else if (t === 'buff' && st.buff) {
      Object.keys(st.buff).forEach(function (k) {
        var v = st.buff[k];
        if (k === 'undying') out.push(['免死', '✓']);
        else if (k === 'slowImmune') out.push(['免疫减速', '✓']);
        else if (typeof v === 'number') out.push([SK_LABEL[k] || k, '+' + pct(v * m)]);
      });
    }
    if (st.radius) out.push(['半径', st.radius + 'px']);
    if (st.dist) out.push(['位移', Math.round(st.dist) + 'px']);
    if (st.dur) out.push(['持续', st.dur + 's']);
    if (st.count && st.count > 1) out.push(['数量', '×' + st.count]);
    if (sk.range) out.push(['射程', sk.range + 'px']);
    return out;
  }
  function skStatLine(sk, lv) {
    var bits = skStats(sk, lv).map(function (x) { return x[0] + ' ' + x[1]; });
    bits.push('冷却 ' + sk.cd + 's');
    return bits.join(' · ');
  }
  function skillTipHtml(sk, lv) {
    var a = skStats(sk, lv), b = skStats(sk, lv + 1), map = {};
    b.forEach(function (x) { map[x[0]] = x[1]; });
    var lines = [];
    a.forEach(function (x) {
      var nx = map[x[0]];
      if (nx != null && nx !== x[1]) lines.push(x[0] + ' ' + x[1] + ' → <b>' + nx + '</b>');
    });
    if (!lines.length) lines.push('数值不变（只提升等级）');
    return '<b>' + sk.name + ' · Lv.' + lv + ' → Lv.' + (lv + 1) + '</b>' +
      lines.map(function (x) { return '<span>' + x + '</span>'; }).join('') +
      '<span class="tip-cost">升级花费 ' + D.skillUpCost(lv) + ' 金</span>';
  }
  function ensureTip() { if (!tipEl) tipEl = $('tip'); return tipEl; }
  function showTip(html, x, y) {
    var t = ensureTip();
    if (!t) return;
    t.innerHTML = html;
    t.classList.remove('hidden');
    moveTip(x, y);
  }
  function moveTip(x, y) {
    var t = ensureTip();
    if (!t) return;
    var w = t.offsetWidth || 220, h = t.offsetHeight || 80;
    t.style.left = Math.max(8, Math.min(window.innerWidth - w - 10, x + 14)) + 'px';
    t.style.top = Math.max(8, Math.min(window.innerHeight - h - 10, y + 14)) + 'px';
  }
  function hideTip() { var t = ensureTip(); if (t) t.classList.add('hidden'); }

  /* ---------------- 初始化 ---------------- */
  D.UI = {
    init: boot,
    toast: toast,
    show: show,
    renderHud: renderHud,
    showMap: showMap,
    showShop: showShop,
    showEvent: showEvent,
    showEventResult: showEventResult,
    showLoot: showLoot,
    showLevelUp: showLevelUp,
    showDead: showDead,
    waveBanner: waveBanner,
    showClear: showClear,
    showTitle: showTitle,
    showStats: showStats,
    showSkills: showSkills,
    showBestiary: showBestiary
  };

  function boot() {
    G = D.game;
    D.canvas = $('cv');
    D.ctx = D.canvas.getContext('2d');
    D.W = window.innerWidth; D.H = window.innerHeight;
    D.zoom = 1;
    resize();
    window.addEventListener('resize', resize);

    ['title', 'select', 'map', 'shop', 'event', 'eventresult', 'loot', 'levelup', 'pause', 'dead', 'clear', 'help', 'saves', 'skills', 'stats', 'bestiary'].forEach(function (n) {
      screens[n] = $('scr-' + n);
    });
    els.toast = $('toast');
    els.hud = $('hud');

    bindInput();
    paintClassCards();
    refreshTitle();
    show('title');
    requestAnimationFrame(frame);
  }

  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    D.W = window.innerWidth; D.H = window.innerHeight;
    D.canvas.width = Math.floor(D.W * dpr);
    D.canvas.height = Math.floor(D.H * dpr);
    D.canvas.style.width = D.W + 'px';
    D.canvas.style.height = D.H + 'px';
    D.dpr = dpr;
    D.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (G) G.zoom = Math.max(0.9, Math.min(1.25, D.W / 1250));
  }

  function frame(t) {
    var dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    try {
      if (G && (G.state === 'play')) G.update(dt);
      if (G && G.run && (G.state === 'play' || G.state === 'pause')) {
        D.Render(G);
        if (G.state === 'play') renderHud();
      }
    } catch (err) {
      // 单帧异常只报一次，绝不能让 requestAnimationFrame 断链（否则表现为整个游戏卡死）
      if (!frame.errShown) {
        frame.errShown = 1;
        try { console.error('frame error', err); } catch (e) {}
        try { toast('运行出错：' + ((err && err.message) || err)); } catch (e) {}
      }
    }
    requestAnimationFrame(frame);
  }

  /* ---------------- 屏 ---------------- */
  function waveBanner(title, sub, dur) {
    var el = $('wave-banner');
    if (!el) return;
    $('wb-title').textContent = title || '';
    $('wb-sub').textContent = sub || '';
    el.classList.remove('hidden');
    clearTimeout(waveBanner._t);
    waveBanner._t = setTimeout(function () { el.classList.add('hidden'); }, Math.max(400, (dur || 1.5) * 1000));
  }

  function show(name) {
    hideTip();
    cur = name;
    for (var k in screens) screens[k].classList.toggle('hidden', k !== name);
    els.hud.classList.toggle('hidden', name !== 'play');
    document.body.classList.toggle('in-game', name === 'play');
    document.body.classList.toggle('in-screen', name !== 'play');
    if (name === 'title') refreshTitle();
  }

  function refreshTitle() {
    var meta = D.loadMeta();
    $('meta-line').textContent = meta.bestLevel
      ? '最深层数 ' + meta.bestLevel + ' · 单局最多击杀 ' + (meta.bestKills || 0) + ' · 累计击杀 ' + (meta.totalKills || 0) + ' · 下潜 ' + (meta.runs || 0) + ' 次'
      : '还没有人从下面回来过。';
    var saves = D.listSaves();
    $('btn-continue').classList.toggle('hidden', !saves.length);
    $('btn-load').classList.toggle('hidden', !saves.length);
  }

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { els.toast.classList.remove('show'); }, 2200);
  }

  /* ---------------- 标题/选职业 ---------------- */
  function paintClassCards() {
    ['warrior', 'ranger', 'mage'].forEach(function (cls) {
      var card = document.querySelector('.class-card[data-class="' + cls + '"]');
      if (!card) return;
      var cv = card.querySelector('canvas');
      if (!cv) return;
      var g = cv.getContext('2d');
      g.clearRect(0, 0, cv.width, cv.height);
      // 优先使用 AI 立绘（src/portrait.js）；不可用时回退到局内小人偶
      if (D.drawClassPortrait && D.drawClassPortrait(g, cls, cv.width, cv.height, 1.6)) return;
      var grd = g.createRadialGradient(cv.width / 2, cv.height * 0.66, 8, cv.width / 2, cv.height * 0.66, cv.width * 0.6);
      grd.addColorStop(0, 'rgba(240,164,60,0.22)');
      grd.addColorStop(1, 'rgba(240,164,60,0)');
      g.fillStyle = grd; g.fillRect(0, 0, cv.width, cv.height);
      var view = {
        x: cv.width / 2, y: cv.height * 0.92, time: 0, aim: -0.62, faceLeft: false,
        moving: false, walkPhase: 0, atkT: 0, atkDur: 0.4, scale: 3.55, flash: 0,
        pal: cls === 'ranger' ? D.PAL.ranger : cls === 'mage' ? D.PAL.mage : D.PAL.hero
      };
      if (cls === 'ranger') D.drawRanger(g, view);
      else if (cls === 'mage') D.drawMage(g, view);
      else D.drawHero(g, view);
    });
  }


  var statsBack = 'play';

  function statRows() {
    var run = G.run, st = run.stats, p = G.player;
    return [
      ['生命', Math.round(p.hp) + ' / ' + Math.round(p.hpMax)],
      ['攻击', Math.round(st.atk)],
      ['法强', Math.round(st.ap || 0)],
      ['防御', Math.round(st.def || 0)],
      ['暴击率', Math.round((st.crit || 0) * 100) + '%'],
      ['暴击伤害', Math.round((st.critDmg || 1.5) * 100) + '%'],
      ['移速', Math.round(st.spd)],
      ['冷却缩减', Math.round((st.cdrPct || 0) * 100) + '%'],
      ['普攻加成', Math.round((st.basicBonus || 0) * 100) + '%'],
      ['普攻吸血', Math.round((st.basicLifesteal || 0) * 100) + '%'],
      ['技能伤害', Math.round((st.skillDmgPct || 0) * 100) + '%'],
      ['金币', run.gold]
    ];
  }

  function pauseForPanel(from) { if (from === 'play' && G.state === 'play') G.state = 'pause'; }
  function closePanel(back) {
    if (back === 'play' && G && G.run) { G.state = 'play'; show('play'); }
    else show(back || 'title');
  }

  function showStats(from) {
    statsBack = from || (G.state === 'pause' ? 'pause' : 'play');
    pauseForPanel(statsBack);
    var run = G.run, p = G.player, D2 = DSC;
    var cls = D2.CLASSES[run.cls];
    $('st-title').textContent = cls.name + ' · Lv.' + run.level;
    $('st-sub').textContent = '第 ' + run.layer + ' 层 · 第 ' + (run.stage + 1) + ' / ' + D2.stagesInLayer(run.layer) + ' 关';
    $('st-meta').innerHTML = '<span class="pt-pill">技能点 <b>' + run.skillPoints + '</b></span><span class="pt-pill">金币 <b>' + run.gold + '</b></span>';

    var g = $('st-grid'); g.innerHTML = '';
    statRows().forEach(function (r) {
      var b = el('div', 'st-cell');
      b.innerHTML = '<i>' + r[0] + '</i><b>' + r[1] + '</b>';
      g.appendChild(b);
    });

    var tl = $('st-talents'); tl.innerHTML = '';
    D2.talentsOf(run.cls).forEach(function (t) {
      var lv = run.talents[t.id] || 0;
      var row = el('div', 'st-talent' + (lv ? '' : ' dim'));
      var pips = '';
      for (var i = 0; i < 3; i++) pips += '<i class="' + (i < lv ? 'on' : '') + '"></i>';
      row.innerHTML = '<div class="st-tname"><b>' + t.name + '</b><span class="pips">' + pips + '</span></div><p>' + t.desc + '</p>';
      tl.appendChild(row);
    });

    var bk = $('st-books'); bk.innerHTML = '';
    for (var j = 0; j < 5; j++) {
      var b2 = el('div', 'st-book' + (run.books[j] ? '' : ' empty'));
      if (run.books[j]) {
        var bd = D2.BOOK_MAP[run.books[j].id];
        b2.innerHTML = '<i>书</i><b>' + (bd ? bd.name : run.books[j].id) + '</b><span>Lv.' + run.books[j].lvl + '</span>';
      } else b2.innerHTML = '<i>书</i><b>空槽</b><span>—</span>';
      bk.appendChild(b2);
    }

    var eq = $('st-equip'); eq.innerHTML = '';
    D2.SLOTS.forEach(function (slot, i) {
      var it = run.equipment[i] ? D2.ITEM_MAP[run.equipment[i]] : null;
      var row = el('div', 'st-eq' + (it ? '' : ' empty'));
      row.innerHTML = '<i>' + (D2.SLOT_NAME[slot] || slot) + '</i><b>' + (it ? it.name : '空') + '</b>' +
        '<span>' + (it ? ('T' + it.tier + ' · ' + itemStats(it)) : '—') + '</span>';
      eq.appendChild(row);
    });

    D.UI.show('stats');
  }

  function showTitle() {
    refreshTitle();
    show('title');
  }

  function showSelect() {
    refreshTitle();
    show('select');
  }

  /* ---------------- 地图 ---------------- */
  function showMap(msg) {
    var run = G.run;
    var st = D.currentStage(run);
    if (!st) {
      // 存档/流程异常导致关卡数据缺失时，就地补生成，绝不渲染空地图
      try { D.genLayer(run); } catch (e) {}
      st = D.currentStage(run);
    }
    $('map-title').textContent = '第 ' + run.layer + ' 层 · ' + (LAYER_NAMES[run.layer - 1] || '未知深处');
    $('map-sub').textContent = '第 ' + (run.stage + 1) + ' / ' + D.stagesInLayer(run.layer) + ' 关' + (msg ? ' · ' + msg : '');
    var box = $('map-doors');
    box.innerHTML = '';
    if (st) {
      st.doors.forEach(function (door, i) {
        var info = DOOR_INFO[door.type] || DOOR_INFO.battle;
        var b = el('button', 'door');
        b.style.borderColor = info.color + '55';
        b.innerHTML = '<span class="door-icon" style="color:' + info.color + '">' + info.icon + '</span>' +
          '<span class="door-name">' + info.name + '</span>' +
          '<span class="door-desc">' + info.desc + '</span>';
        b.onclick = function () { G.chooseDoor(i); };
        box.appendChild(b);
      });
    }
    try { renderRunSummary(); } catch (e) { try { console.warn('summary', e); } catch (x) {} }
    show('map');
  }

  function renderRunSummary() {
    var run = G.run, st = run.stats;
    $('map-gold').textContent = run.gold;
    $('map-hp').textContent = num(run.hp) + ' / ' + num(st.hpMax);
    $('map-lv').textContent = 'Lv.' + run.level;
    var books = $('map-books');
    books.innerHTML = '';
    for (var i = 0; i < 5; i++) {
      var b = run.books[i];
      var d = el('span', 'mini-book' + (b ? '' : ' empty'));
      if (b) {
        var def = D.BOOK_MAP[b.id];
        d.textContent = def ? def.name.slice(0, 2) : '?';
        d.title = (def ? def.name : '') + ' Lv' + b.lvl;
        d.classList.add('lv' + b.lvl);
      }
      books.appendChild(d);
    }
    var eq = $('map-equip');
    eq.innerHTML = '';
    run.equipment.forEach(function (id) {
      var it = id ? D.ITEM_MAP[id] : null;
      var d = el('span', 'mini-eq' + (it ? '' : ' empty'));
      d.textContent = it ? it.name.slice(0, 2) : '·';
      if (it) d.title = it.name;
      eq.appendChild(d);
    });
  }

  /* ---------------- 商店 ---------------- */
  /* ---------------- 技能面板 ---------------- */
  var skillsBack = 'map';
  /* 与 skills.js 的成长规则保持一致：伤害每级 +15%，半径 +6%/级，持续 +5%/级，数量每 2 级 +1 */
  function skillGrowth(sk, lv) {
    var g = lv - 1;
    if (g <= 0) return '';
    var gp = Math.round(((typeof sk.grow === 'number') ? sk.grow : 0.15) * 100);
    var word = (sk.type === 'buff' || sk.type === 'shield') ? '数值' : '伤害';
    var bits = [word + ' +' + (gp * g) + '%'];
    if (sk.radius) bits.push('半径 +' + (6 * g) + '%');
    if (sk.dur) bits.push('持续 +' + (5 * g) + '%');
    if (sk.count && sk.count > 1) bits.push('数量 +' + Math.floor(g / 2));
    return bits.join(' · ');
  }
  function showSkills(from) {
    skillsBack = from || 'map';
    pauseForPanel(skillsBack);
    var run = G.run;
    if (!run) return;
    $('sk-gold').textContent = run.gold;
    $('sk-points').textContent = run.skillPoints;
    var lo = $('sk-loadout');
    lo.innerHTML = '';
    ['q', 'e', 'r'].forEach(function (slot) {
      var id = run.loadout[slot], def = id ? D.SKILL_MAP[id] : null;
      var b = el('div', 'lo-slot' + (def ? '' : ' empty'));
      b.innerHTML = '<i>' + slot.toUpperCase() + '</i><b>' + (def ? def.name : '空') + '</b>' +
        (def ? '<span>Lv.' + (run.skillLv[id] || 1) + '</span>' : '');
      lo.appendChild(b);
    });

    var list = $('sk-list');
    list.innerHTML = '';
    var skills = D.skillsOf(run.cls).slice();
    skills.sort(function (a, b) { return (a.slot === b.slot) ? 0 : (a.slot === 'ult' ? 1 : -1); });
    skills.forEach(function (sk) {
      var unlocked = !!run.unlocked[sk.id], lv = run.skillLv[sk.id] || 0;
      var row = el('div', 'skill-row' + (unlocked ? ' on' : ' locked'));
      var slotTag = sk.slot === 'ult' ? '<em class="sk-ult">大招</em>' : '<em>小技能</em>';
      var equipped = run.loadout.q === sk.id ? 'Q' : (run.loadout.e === sk.id ? 'E' : (run.loadout.r === sk.id ? 'R' : null));
      row.innerHTML = '<div class="sk-main"><div class="sk-name"><b>' + sk.name + '</b>' + slotTag +
        (unlocked ? '<span class="sk-lv">Lv.' + lv + ' / 5</span>' : '<span class="sk-lv dim">未激活</span>') + '</div>' +
        '<p>' + sk.desc + '</p>' +
        '<span class="sk-info">' + sk.cost + ' 资源 · 冷却 ' + sk.cd + 's</span>' +
        '<span class="sk-stats">Lv.' + Math.max(1, lv) + '：' + skStatLine(sk, Math.max(1, lv)) + '</span>' +
        (unlocked && lv > 1 ? '<span class="sk-grow">等级加成：' + skillGrowth(sk, lv) + '</span>' : '') + '</div>';
      var acts = el('div', 'sk-acts');
      if (!unlocked) {
        var b1 = el('button', 'mini-btn primary');
        b1.textContent = '激活 · 1 点';
        if (run.skillPoints <= 0) b1.classList.add('disabled');
        b1.onclick = function () { var e = D.unlockSkill(run, sk.id); toast(e || ('已激活 ' + sk.name)); if (!e) showSkills(skillsBack); };
        acts.appendChild(b1);
      } else {
        var slots = sk.slot === 'ult' ? ['r'] : ['q', 'e'];
        slots.forEach(function (slot) {
          var b2 = el('button', 'mini-btn' + (equipped === slot.toUpperCase() ? ' on' : ''));
          b2.textContent = equipped === slot.toUpperCase() ? ('已装 ' + slot.toUpperCase()) : ('装 ' + slot.toUpperCase());
          b2.onclick = function () { var e = D.equipSkill(run, slot, sk.id); toast(e || ('已装配 ' + sk.name + ' 到 ' + slot.toUpperCase())); if (!e) showSkills(skillsBack); };
          acts.appendChild(b2);
        });
        var up = el('button', 'mini-btn gold');
        if (lv >= 5) { up.textContent = '满级'; up.classList.add('disabled'); }
        else {
          up.textContent = '升级 · ' + D.skillUpCost(lv) + ' 金';
          if (run.gold < D.skillUpCost(lv)) up.classList.add('disabled');
          up.addEventListener('mouseenter', function (ev) { showTip(skillTipHtml(sk, lv), ev.clientX, ev.clientY); });
          up.addEventListener('mousemove', function (ev) { moveTip(ev.clientX, ev.clientY); });
          up.addEventListener('mouseleave', hideTip);
        }
        up.onclick = function () { hideTip(); var e = D.upgradeSkill(run, sk.id); toast(e || (sk.name + ' → Lv.' + run.skillLv[sk.id])); if (!e) showSkills(skillsBack); };
        acts.appendChild(up);
      }
      row.appendChild(acts);
      list.appendChild(row);
    });
    renderHud();
    show('skills');
  }

  var bestiaryBack = 'pause';
  function showBestiary(from) {
    bestiaryBack = from || 'pause';
    pauseForPanel(bestiaryBack);
    var grid = $('bst-grid');
    grid.innerHTML = '';
    (D.MONSTERS || []).forEach(function (mon) {
      var card = el('div', 'bst-card');
      var art = document.createElement('canvas');
      art.className = 'bst-art';
      var dpr = D.dpr || 1;
      art.width = 132 * dpr; art.height = 132 * dpr;
      art.style.width = '132px'; art.style.height = '132px';
      var g = art.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, 132, 132);
      try { D.drawMonsterIcon(g, mon.id, 66, 86, 0.6, 2.1); } catch (err) { /* 图标失败不影响文本 */ }
      card.appendChild(art);
      var body = el('div', 'bst-body');
      body.innerHTML = '<div class="bst-name"><b>' + mon.name + '</b><em>' + (mon.tag || '') + '</em></div>' +
        '<p class="bst-desc">' + (mon.desc || '') + '</p>';
      card.appendChild(body);
      grid.appendChild(card);
    });
    show('bestiary');
  }

  function showShop() {
    var run = G.run, shop = G.shop;
    $('shop-gold').textContent = run.gold;
    var box = $('shop-items');
    box.innerHTML = '';
    shop.items.forEach(function (id) {
      var it = D.ITEM_MAP[id];
      var err = D.canBuy(run, it);
      var ownIdx = -1, ownIt = null;
      for (var qi = 0; qi < D.SLOTS.length; qi++) {
        if (D.SLOTS[qi] === it.slot && run.equipment[qi]) { ownIdx = qi; ownIt = D.ITEM_MAP[run.equipment[qi]]; break; }
      }
      var b = el('button', 'shop-card' + (err ? ' disabled' : ''));
      b.innerHTML = '<span class="sc-top"><b>' + it.name + '</b><i>T' + it.tier + '</i></span>' +
        '<span class="sc-slot">' + (D.SLOT_NAME[it.slot] || it.slot) + '</span>' +
        '<span class="sc-stats">' + itemStats(it) + '</span>' +
        '<span class="sc-price">' + it.price + ' 金' + (err ? ' · ' + err : '') + '</span>' +
        (ownIt ? '<span class="sc-warn">将替换 ' + ownIt.name + '</span>' : '');
      b.onclick = function () {
        var e = D.buyItem(run, id);
        if (e) { toast(e); return; }
        toast('已装备 ' + it.name);
        showShop();
      };
      box.appendChild(b);
    });

    var ob = $('shop-owned');
    ob.innerHTML = '';
    run.equipment.forEach(function (id2, idx2) {
      if (!id2) return;
      var oit = D.ITEM_MAP[id2];
      var row = el('div', 'own-row');
      row.innerHTML = '<span class="own-name">' + oit.name + '</span><span class="own-stat">' + itemStats(oit) + '</span>';
      var sb = el('button', 'mini-btn');
      sb.textContent = '出售 +' + Math.floor(oit.price * 0.4);
      sb.onclick = function () { D.sellItem(run, idx2); toast('已出售 ' + oit.name); showShop(); };
      row.appendChild(sb);
      ob.appendChild(row);
    });

    var pb = $('shop-potions');
    pb.innerHTML = '';
    shop.potions.forEach(function (id) {
      var p = D.POTIONS.filter(function (x) { return x.id === id; })[0];
      var b = el('button', 'shop-potion' + (run.gold < p.price ? ' disabled' : ''));
      b.innerHTML = '<b>' + p.name + '</b><span>' + p.desc + '</span><i>' + p.price + ' 金</i>';
      b.onclick = function () {
        if (run.gold < p.price) return;
        run.gold -= p.price;
        run.potions[id] = (run.potions[id] || 0) + 1;
        toast('买下 ' + p.name);
        showShop();
      };
      pb.appendChild(b);
    });

    var bb = $('shop-book');
    bb.classList.toggle('disabled', run.gold < 350 || shop.bookBought);
    bb.innerHTML = '<b>技能书机会</b><span>立刻触发一次技能书选择</span><i>' + (shop.bookBought ? '已购买' : '350 金') + '</i>';
    bb.onclick = function () {
      if (shop.bookBought || run.gold < 350) return;
      run.gold -= 350; shop.bookBought = true;
      G.loot = D.rollLoot(run);
      G.lootAdvance = false;
      G.state = 'loot';
      showLoot();
    };
    show('shop');
  }

  function itemStats(it) {
    var map = { atk: '攻击', ap: '法强', def: '防御', hp: '生命', spd: '移速', spdPct: '移速', crit: '暴击', critDmg: '爆伤', basicBonus: '普攻加成', dmgPct: '伤害', cdrPct: '冷却缩减', lifesteal: '吸血', basicLifesteal: '普攻吸血', resMax: '资源', regenPct: '回复', dodge: '闪避', skillDmgPct: '技能伤害', spellPen: '法术穿透', resPerHit: '资源/击', atkSpdPct: '攻速', resPct: '资源回复', resRegenPct: '怒气获取' };
    var out = [];
    if (!it.stats) return '';
    for (var k in it.stats) {
      var raw = it.stats[k], v = Array.isArray(raw) ? raw[0] : raw;
      if (v === undefined) continue;
      var name = map[k] || k;
      out.push(name + ' +' + (Math.abs(v) < 1 ? Math.round(v * 100) + '%' : Math.round(v)));
    }
    return out.join(' · ');
  }

  /* ---------------- 事件 ---------------- */
  function showEvent() {
    var ev = G.event;
    $('ev-name').textContent = ev.name;
    $('ev-desc').textContent = ev.desc;
    var box = $('ev-options');
    box.innerHTML = '';
    ev.options.forEach(function (opt, i) {
      var b = el('button', 'ev-opt');
      b.innerHTML = '<b>' + opt.label + '</b>';
      b.onclick = function () { G.resolveEvent(i); };
      box.appendChild(b);
    });
    show('event');
  }

  function showEventResult() {
    $('evr-msg').textContent = (G.eventResult && G.eventResult.msg) || '什么也没有发生。';
    show('eventresult');
  }

  /* ---------------- 战利品 ---------------- */
  function showLoot() {
    var run = G.run, loot = G.loot;
    var box = $('loot-cards');
    box.innerHTML = '';
    if (G.pendingBook) {
      $('loot-sub').textContent = '技能书已满 5 槽 · 选择要替换的一本（或用「放弃」保留原来的书）';
      run.books.forEach(function (b, i) {
        var def = D.BOOK_MAP[b.id];
        var btn = el('button', 'loot-card book');
        btn.innerHTML = '<span class="lc-tag">替换</span><b>' + def.name + ' Lv' + b.lvl + '</b>' +
          '<span class="lc-desc">' + bookDesc(def, b.lvl) + '</span>';
        btn.onclick = function () { var id = G.pendingBook; G.pendingBook = null; G.takeLoot('book', id, i); };
        box.appendChild(btn);
      });
      var cancel = el('button', 'loot-card gold');
      cancel.innerHTML = '<span class="lc-tag">放弃</span><b>不替换</b><span class="lc-desc">保留当前五本书。</span>';
      cancel.onclick = function () { G.pendingBook = null; showLoot(); };
      box.appendChild(cancel);
      show('loot');
      return;
    }
    $('loot-sub').textContent = '选择一份战利品 · 技能书已占 ' + run.books.length + ' / 5';

    loot.books.forEach(function (id) {
      var def = D.BOOK_MAP[id];
      var owned = run.books.filter(function (b) { return b.id === id; })[0];
      var b = el('button', 'loot-card book');
      b.innerHTML = '<span class="lc-tag">技能书</span><b>' + def.name + '</b>' +
        '<span class="lc-sub">' + (owned ? 'Lv' + owned.lvl + ' → Lv' + Math.min(4, owned.lvl + 1) : '新 · Lv1') + '</span>' +
        '<span class="lc-desc">' + bookDesc(def, owned ? Math.min(4, owned.lvl + 1) : 1) + '</span>';
      b.onclick = function () { G.takeLoot('book', id); };
      box.appendChild(b);
    });

    loot.upgradeable.slice(0, 3).forEach(function (id2) {
      var def2 = D.BOOK_MAP[id2];
      var cur = run.books.filter(function (x) { return x.id === id2; })[0];
      if (!cur) return;
      var b2 = el('button', 'loot-card up');
      b2.innerHTML = '<span class="lc-tag">精进</span><b>' + def2.name + '</b>' +
        '<span class="lc-sub">Lv' + cur.lvl + ' → Lv' + (cur.lvl + 1) + '</span>' +
        '<span class="lc-desc">' + bookDesc(def2, cur.lvl + 1) + '</span>';
      b2.onclick = function () { G.takeLoot('upgrade', id2); };
      box.appendChild(b2);
    });

    var b3 = el('button', 'loot-card gold');
    b3.innerHTML = '<span class="lc-tag">盘缠</span><b>+120 金币</b><span class="lc-desc">留着在商店里换成力量。</span>';
    b3.onclick = function () { G.takeLoot('gold'); };
    box.appendChild(b3);
    show('loot');
  }

  function bookDesc(def, lvl) {
    var s = def.desc || '';
    if (def.v && def.v[lvl - 1] !== undefined) {
      s = s.replace(/\{v\}/g, def.v[lvl - 1] < 1 ? Math.round(def.v[lvl - 1] * 100) + '%' : def.v[lvl - 1]);
    }
    return s;
  }

  /* ---------------- 升级 ---------------- */
  function showLevelUp() {
    var run = G.run;
    if (!(G.levelChoices || []).length) {
      G.state = 'play'; show('play'); return;
    }
    $('lu-sub').textContent = 'Lv.' + run.level + ' · 三选一：1–2 项已有天赋 + 新天赋';
    var box = $('lu-cards');
    box.innerHTML = '';
    G.luUntil = (G.time || 0) + 0.7;
    G.luUntilReal = Date.now() + 700;
    box.classList.add('locked');
    var panel = document.querySelector('#scr-levelup .panel');
    if (panel) { panel.style.animation = 'none'; void panel.offsetWidth; panel.style.animation = ''; }
    setTimeout(function () { box.classList.remove('locked'); }, 720);
    (G.levelChoices || []).forEach(function (t) {
      var tier = (run.talents[t.id] || 0), maxed = tier >= t.max;
      var b = el('button', 'talent-card' + (maxed ? ' maxed' : ''));
      var color = TALENT_BRANCH[t.id] || '#f0a43c';
      b.style.borderTopColor = color;
      b.innerHTML = '<span class="tc-name" style="color:' + color + '">' + t.name + '</span>' +
        '<span class="tc-pips">' + Array.apply(null, { length: t.max }).map(function (_, k) { return '<i class="' + (k + 1 <= tier ? 'on' : '') + '"></i>'; }).join('') + '</span>' +
        '<span class="tc-desc">' + (t.desc || '') + '</span>' +
        '<span class="tc-foot">' + (maxed ? '已满 ' + t.max + ' / ' + t.max : '第 ' + (tier + 1) + ' / ' + t.max + ' 层') + '</span>';
      b.onclick = function () { G.takeTalent(t.id); };
      box.appendChild(b);
    });
    show('levelup');
  }

  /* ---------------- 结算 ---------------- */
  function showDead() {
    var run = G.run;
    var info = G.deathInfo || { killer: '未知', top: [], total: 0 };
    var src = (info.top || []).map(function (t) {
      var pct = info.total > 0 ? Math.round(t.n / info.total * 100) : 0;
      return t.label + ' ' + pct + '%';
    }).join(' · ');
    $('dead-stats').innerHTML = statGrid([
      ['抵达', '第 ' + run.layer + ' 层 · 第 ' + (run.stage + 1) + ' 关'],
      ['等级', 'Lv.' + run.level],
      ['击杀', run.kills],
      ['用时', D.fmtTime(run.elapsed || 0)],
      ['最后一击', info.killer],
      ['伤害来源', src || '—']
    ]);
    show('dead');
  }

  function showClear() {
    var run = G.run;
    $('clear-stats').innerHTML = statGrid([
      ['通关', '第 7 层 · 王座之间'],
      ['等级', 'Lv.' + run.level],
      ['击杀', run.kills],
      ['用时', D.fmtTime(run.elapsed || 0)]
    ]);
    show('clear');
  }

  function statGrid(rows) {
    return rows.map(function (r) { return '<div class="stat"><i>' + r[0] + '</i><b>' + r[1] + '</b></div>'; }).join('');
  }

  /* ---------------- 暂停/帮助 ---------------- */
  function showPause() {
    show('pause');
  }
  function showHelp() {
    show('help');
  }
  function showSaves() {
    var box = $('save-list');
    box.innerHTML = '';
    var saves = D.listSaves();
    if (!saves.length) box.innerHTML = '<p class="empty-tip">没有存档。</p>';
    saves.forEach(function (sv) {
      var C = D.CLASSES[sv.cls] || D.CLASSES.warrior;
      var row = el('div', 'save-row');
      row.innerHTML = '<span class="sv-cls">' + C.name + '</span>' +
        '<span class="sv-main">第 ' + sv.layer + ' 层 · ' + (LAYER_NAMES[sv.layer - 1] || '') + ' · Lv.' + sv.level + '</span>' +
        '<span class="sv-sub">' + D.fmtTime(sv.elapsed || 0) + ' · ' + (sv.books || 0) + ' 本书 · ' + ago(sv.ts) + '</span>';
      var load = el('button', 'mini-btn', '载入');
      load.onclick = function () { G.resumeRun(sv); };
      var del = el('button', 'mini-btn ghost', '删除');
      del.onclick = function () { D.deleteSave(sv.id); showSaves(); };
      row.appendChild(load); row.appendChild(del);
      box.appendChild(row);
    });
    show('saves');
  }
  function ago(ts) {
    var m = Math.floor((Date.now() - (ts || Date.now())) / 60000);
    if (m < 1) return '刚刚';
    if (m < 60) return m + ' 分钟前';
    var h = Math.floor(m / 60);
    if (h < 24) return h + ' 小时前';
    return Math.floor(h / 24) + ' 天前';
  }

  /* ---------------- HUD ---------------- */
  function renderHud() {
    var run = G.run, p = G.player, st = run.stats;
    if (!run || !p) return;
    var hpPct = Math.max(0, Math.min(1, p.hp / p.hpMax));
    $('hp-fill').style.width = (hpPct * 100) + '%';
    $('hp-text').textContent = num(p.hp) + ' / ' + num(p.hpMax);
    var resPct = Math.max(0, Math.min(1, p.res / st.resMax));
    var clsDef = D.CLASSES[run.cls] || {};
    var rageEl = $('rage');
    $('rage-fill').style.width = (resPct * 100) + '%';
    $('rage-num').textContent = num(p.res) + ' / ' + num(st.resMax);
    $('rage-lab').textContent = clsDef.res || '资源';
    var ultSk = D.SKILL_MAP[run.loadout.r];
    var ultReady = !!ultSk && p.res >= ultSk.cost && (G.cds[ultSk.id] || 0) <= 0 && !G.ultUsed;
    if (rageEl) {
      rageEl.classList.toggle('low', resPct < 0.18);
      rageEl.classList.toggle('ready', ultReady);
    }
    var need = run.expNeed || D.expNeed(run.level);
    $('exp-fill').style.width = Math.max(0, Math.min(1, run.exp / need)) * 100 + '%';
    $('lv-text').textContent = 'Lv.' + run.level;
    $('floor-text').textContent = '第 ' + run.layer + ' 层 · ' + (run.stage + 1) + ' / ' + D.stagesInLayer(run.layer);
    $('gold-text').textContent = run.gold;
    var pt = $('pt-badge');
    if (pt) {
      pt.classList.toggle('hidden', !(run.skillPoints > 0));
      $('pt-badge-n').textContent = run.skillPoints;
    }
    var alive = G.enemies.filter(function (e) { return !e.dead; }).length;
    var themeNow = G.curWave && G.curWave.theme;
    var wv = G.stageType === 'boss' ? (G.boss ? '守层者' : '')
      : (G.curWave && G.curWave.previewT > 0 ? (G.curWave.previewTitle || '下一波') : ('剩余 ' + alive + (themeNow ? ' · ' + themeNow.name : '')));
    $('wave-text').textContent = wv;
    document.body.classList.toggle('boss-on', !!(G.boss && !G.boss.dead && G.stageType === 'boss'));
    var bb = $('boss-bar');
    if (G.boss && !G.boss.dead && G.stageType === 'boss') {
      bb.classList.remove('hidden');
      var bossDef = D.BOSSES[(run.layer - 1) % D.BOSSES.length] || {};
      var frac = G.boss.hp / G.boss.max;
      var phase = frac > 0.6 ? 1 : (frac > 0.3 ? 2 : 3);
      $('boss-name').textContent = (G.boss.name || bossDef.name || '守层者') + ' · 第 ' + phase + ' 阶段' + (G.boss.phaseName ? ' · ' + G.boss.phaseName : '');
      $('boss-fill').style.width = Math.max(0, G.boss.hp / G.boss.max) * 100 + '%';
    } else bb.classList.add('hidden');

    // 技能槽
    ['q', 'e', 'r'].forEach(function (slot) {
      var id = run.loadout[slot];
      var box = $('slot-' + slot);
      if (!box) return;
      var sk = D.SKILL_MAP[id];
      box.classList.toggle('empty', !sk);
      box.querySelector('.sk-name').textContent = sk ? sk.name : '—';
      var cd = G.cds[id] || 0;
      var total = sk ? sk.cd * (1 - (st.cdrPct || 0)) : 1;
      var costEl = $('cost-' + slot);
      if (costEl) costEl.textContent = sk ? (sk.cost > 0 ? sk.cost : '') : '';
      var enough = !sk || sk.cost <= p.res;
      box.classList.toggle('nores', !!sk && !enough && cd <= 0);
      var mask = box.querySelector('.sk-cd');
      mask.style.height = cd > 0 ? (Math.min(1, cd / total) * 100) + '%' : '0%';
      mask.textContent = cd > 0 ? Math.ceil(cd) : '';
      box.classList.toggle('ult', slot === 'r');
      box.classList.toggle('aiming', !!(G.aiming && G.aiming.slot === slot));
      box.classList.remove('used');
    });

    // 状态条
    var bf = $('buff-bar');
    if (bf) {
      var chips = [];
      var chip = function (name, val, col, pct) {
        return '<span class="buff-chip" style="--bc:' + (col || '#7fb2ff') + '"><b>' + name + '</b><i>' + val +
          '</i><u style="width:' + Math.max(0, Math.min(100, pct == null ? 100 : pct)).toFixed(0) + '%"></u></span>';
      };
      (p.buffs || []).forEach(function (b) {
        if (!b) return;
        var nm = b.name || (b.s && b.s.name) || '强化';
        var col = (b.vis && b.vis.aura) || '#8fc7ff';
        var left = Math.max(0, b.t);
        var pct = b.dur ? left / b.dur * 100 : 100;
        chips.push(chip(nm, left.toFixed(1) + 's', col, pct));
      });
      if (p.channel) chips.push(chip('吟唱·' + p.channel.s.name, Math.max(0, p.channel.dur - p.channel.t).toFixed(1) + 's', '#ff9a3c',
        (1 - p.channel.t / p.channel.dur) * 100));
      if (p.charging) chips.push(chip('蓄力', Math.floor(p.charge * 100) + '%', '#ffd479', p.charge / 0.45 * 100));
      if (G.run.flags.every4shot) {
        var c4 = (p.comboCount || 0) % 4;
        chips.push(chip('连射', c4 + '/4', '#ffd479', c4 / 4 * 100));
      }
      if (p.shield > 0) chips.push(chip('护盾', Math.round(p.shield), '#7fd0ff', 100));
      if (G.aiming) chips.push(chip('选择目标', G.aiming.s.name, '#ffcf7a', 100));
      var sig = chips.join('');
      if (bf._sig !== sig) { bf._sig = sig; bf.innerHTML = sig; }
    }

    // 药水
    var pb = $('potion-bar');
    if (pb) {
      var keys2 = Object.keys(run.potions).filter(function (k) { return run.potions[k] > 0; });
      var sig = keys2.map(function (k) { return k + ':' + run.potions[k]; }).join(',');
      if (sig !== pb._sig) {
        pb._sig = sig;
        pb.innerHTML = keys2.map(function (id) {
          var p2 = D.POTIONS.filter(function (x) { return x.id === id; })[0];
          return '<button class="potion" data-p="' + id + '"><b>' + p2.name.slice(0, 1) + '</b><i>' + run.potions[id] + '</i></button>';
        }).join('');
        Array.prototype.forEach.call(pb.querySelectorAll('.potion'), function (b) {
          b.onclick = function () { usePotion(b.getAttribute('data-p')); };
        });
      }
    }
  }

  function usePotion(id) {
    var run = G.run;
    if (!run.potions[id]) return;
    var p = G.player, st = run.stats;
    if (id === 'p_hp') { G.heal(st.hpMax * 0.35); }
    else if (id === 'p_mana') { p.res = Math.min(st.resMax, p.res + st.resMax * 0.4); }
    else if (id === 'p_shield') { G.shield(st.hpMax * 0.25, 8); }
    else if (id === 'p_power') { G.addBuff({ atk: Math.round(st.atk * 0.15) }, 9999); G.text(p.x, p.y - 34, '力量 +15%', '#ffd479'); }
    else if (id === 'p_book') { G.loot = D.rollLoot(run); G.state = 'loot'; showLoot(); }
    run.potions[id]--;
    if (run.potions[id] <= 0) delete run.potions[id];
    renderHud();
  }

  /* ---------------- 输入 ---------------- */
  function bindInput() {
    window.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'escape') {
        if (G.aiming) { G.cancelCast(); return; }
        if (G.player && G.player.channel) { G.beginCast('r'); return; }
        if (cur === 'pause') { G.state = 'play'; show('play'); }
        else if (cur === 'play') { G.state = 'pause'; showPause(); }
        else if (cur === 'skills') closePanel(skillsBack);
        else if (cur === 'stats') closePanel(statsBack);
        else if (cur === 'help') show(cur === 'help' && G.state === 'pause' ? 'pause' : 'title');
        return;
      }
      if (cur === 'levelup' && ['1', '2', '3'].indexOf(k) >= 0) {
        var t = G.levelChoices[+k - 1];
        if (t) G.takeTalent(t.id);
        return;
      }
      if (k === 'k' && (cur === 'map' || cur === 'pause' || cur === 'play')) { showSkills(cur); return; }
      if (k === 'c' && (cur === 'play' || cur === 'pause')) { showStats(cur === 'pause' ? 'pause' : 'play'); return; }
      if (cur === 'map') {
        var idx = ['1', '2', '3', '4'].indexOf(k);
        if (idx >= 0) { G.chooseDoor(idx); return; }
      }
      if (G.state !== 'play') return;
      keys[k] = true;
      if (k === 'tab') { e.preventDefault(); if (G.cycleTarget) G.cycleTarget(); return; }
      if (k === ' ') { e.preventDefault(); G.tryDash(); }
      if (k === 'q' || k === 'e' || k === 'r') {
        e.preventDefault();
        if (!e.repeat) {
          if (G.beginCast) G.beginCast(k); else G.castSlot(k);
        }
      }
    });
    window.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      keys[k] = false;
      if (k === 'q' || k === 'e' || k === 'r') {
        if (G.releaseSlot) G.releaseSlot(k);
      }
    });

    D.canvas.addEventListener('mousemove', function (e) { G.setMouse(e.clientX, e.clientY); });
    D.canvas.addEventListener('mousedown', function (e) {
      if (e.button === 2) { if (G.cancelCast) G.cancelCast(); return; }
      if (e.button !== 0) return;
      if (G.state !== 'play') return;
      G.setMouse(e.clientX, e.clientY);
      G.setMouseDown(true);
    });
    window.addEventListener('mouseup', function () { G.setMouseDown(false); });
    D.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); if (G.cancelCast) G.cancelCast(); });

    // 每帧把键盘向量写进 G.keys
    (function poll() {
      if (G) {
        G.keys = G.keys || {};
        G.keys.w = !!(keys['w'] || keys['arrowup']);
        G.keys.s = !!(keys['s'] || keys['arrowdown']);
        G.keys.a = !!(keys['a'] || keys['arrowleft']);
        G.keys.d = !!(keys['d'] || keys['arrowright']);
      }
      requestAnimationFrame(poll);
    })();

    /* 标题 */
    $('btn-start').onclick = showSelect;
    $('btn-continue').onclick = function () {
      var saves = D.listSaves();
      if (saves.length) G.resumeRun(saves[0]);
    };
    $('btn-load').onclick = showSaves;
    $('btn-help').onclick = function () { helpBack = 'title'; showHelp(); };
    $('btn-help-back').onclick = function () { show(helpBack || 'title'); };
    $('btn-saves-back').onclick = function () { show('title'); };

    /* 选职业 */
    Array.prototype.forEach.call(document.querySelectorAll('.class-card:not(.locked)'), function (card) {
      card.onclick = function () { G.newRun(card.getAttribute('data-class')); };
    });

    /* 暂停 */
    $('btn-resume').onclick = function () { G.state = 'play'; show('play'); };
    $('btn-pause-save').onclick = function () { D.saveRun(G.run); G.exitToTitle(); };
    $('btn-pause-abandon').onclick = function () { G.abandon(); };
    $('btn-pause-skills').onclick = function () { showSkills('pause'); };
    $('btn-pause-bestiary').onclick = function () { showBestiary('pause'); };
    $('btn-pause-help').onclick = function () { helpBack = 'pause'; showHelp(); };

    /* 结算 */
    $('btn-retry').onclick = function () { showSelect(); };
    $('btn-dead-title').onclick = function () { show('title'); G.state = 'title'; };
    $('btn-clear-title').onclick = function () { show('title'); G.state = 'title'; };

    /* 事件结果 */
    $('btn-evr-ok').onclick = function () { G.eventDone(); };

    /* 商店离开 */
    $('btn-shop-leave').onclick = function () { G.leaveShop(); };

    /* 地图：属性速览 */
    $('btn-map-skills').onclick = function () { showSkills('map'); };
    if ($('pt-badge')) $('pt-badge').onclick = function () { showSkills('play'); };
    $('btn-map-help').onclick = function () { helpBack = 'map'; showHelp(); };
    $('btn-skills-back').onclick = function () { closePanel(skillsBack); };
    $('btn-bestiary-back').onclick = function () { closePanel(bestiaryBack); };
    $('btn-stats-back').onclick = function () { closePanel(statsBack); };
  }

  var helpBack = 'title';

})();
