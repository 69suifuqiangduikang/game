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
  var CLS_ORDER = ['warrior', 'ranger', 'mage'];
  var CLS_UI = {
    warrior: {
      icon: '⚔', color: '#f0a43c',
      tags: ['怒气', '护盾', '斩杀'],
      play: '短扇形普攻贴脸压血，用盾击、铁壁吃下伤害，处决收掉残血。怒气就是爆发条：攒满再开剑刃风暴。腿短，别被远程放风筝。'
    },
    ranger: {
      icon: '➶', color: '#8fe07f',
      tags: ['专注', '穿透', '距离'],
      play: '直线弹道，靠走位保持距离；重击蓄力可穿透，装备收益最高。被贴脸时用后跃、陷阱和疾跑重新拉开。'
    },
    mage: {
      icon: '✶', color: '#b98cff',
      tags: ['法力', '范围', '吟唱'],
      play: '法弹偏弱，伤害主要来自技能。管理法力与冷却，重击在准心炸开范围伤害；吟唱与陨石需要站定，挑安全窗口再读条。'
    }
  };
  var MODE_LABEL = { self: '自身', cone: '扇形', dir: '方向', ground: '落点', lock: '锁定', channel: '吟唱' };
  var LAYER_META = [
    { tag: '起点', desc: '矿道塌陷后的第一层。绿史莱姆与骷髅战士试探你的走位，门后多是普通怪群。' },
    { tag: '远程压制', desc: '潮水灌进回廊，骷髅弓手开始占据长直通道，冲锋阵与远程压制轮换出现。' },
    { tag: '盾阵 · 毒雾', desc: '骨堆与墓室构成的中层。盾阵、毒雾与自爆虫开始组合，精英门更值得赌。' },
    { tag: '精英', desc: '地脉裂开，熔岩照亮精英的词缀。这一层起商店可能同时出现两家。' },
    { tag: '三阶段', desc: '深渊的裂缝撕开地面，守层者的招式进入第二阶段，别把闪避交给运气。' },
    { tag: '资源抉择', desc: '没有尽头的虚空回廊。事件与商店密度最高，也是最容易做出资源取舍的一层。' },
    { tag: '终局', desc: '深渊之主的王座。最终守层者三段变招，50 关的终点。' }
  ];
  var EVENT_NOTE = {
    blood: '献祭 30% 最大生命，换取力量。',
    gambler: '押 200 金赌一把，输赢都不太体面。',
    smith: '250 金升级装备，或熔掉一件装备换 1 技能点。',
    spring: '回复生命，或最大生命 +8% / 移速 −10%。',
    chest: '300 金 + 技能书，代价是 −18% 生命且下关敌人 +15%。',
    arena: '重置天赋，或 1 技能点换 −12% 最大生命。'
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
    if (st.spikes) out.push(['冰锥', st.spikes + ' 根']);
    if (sk.range) out.push(['射程', sk.range + 'px']);
    return out;
  }
  function skStatLine(sk, lv) {
    var bits = skStats(sk, lv).map(function (x) { return x[0] + ' ' + x[1]; });
    bits.push('冷却 ' + sk.cd + 's');
    return bits.join(' · ');
  }
  function skNextChanges(sk, lv) {
    var a = skStats(sk, lv), b = skStats(sk, lv + 1), map = {};
    b.forEach(function (x) { map[x[0]] = x[1]; });
    var lines = [];
    a.forEach(function (x) {
      var nx = map[x[0]];
      if (nx != null && nx !== x[1]) lines.push({ label: x[0], from: x[1], to: nx });
    });
    return lines;
  }
  function skillTipHtml(sk, lv) {
    var lines = skNextChanges(sk, lv);
    return '<b>' + sk.name + ' · Lv.' + lv + ' → Lv.' + (lv + 1) + '</b>' +
      (lines.length
        ? lines.map(function (x) { return '<span>' + x.label + ' ' + x.from + ' → <b>' + x.to + '</b></span>'; }).join('')
        : '<span>数值不变（只提升等级）</span>') +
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
  function bindTip(node, html) {
    node.addEventListener('mouseenter', function (ev) {
      showTip(typeof html === 'function' ? html() : html, ev.clientX, ev.clientY);
    });
    node.addEventListener('mousemove', function (ev) { moveTip(ev.clientX, ev.clientY); });
    node.addEventListener('mouseleave', hideTip);
  }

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
    showCodex: showCodex,
    showStats: showStats,
    showSkills: showSkills,
    showBestiary: showBestiary,
    showBuild: showBuild,
    showDevLock: openDevLock,
    showDev: showDev,
    showInterlude: showInterlude
  };

  function boot() {
    G = D.game;
    D.canvas = $('cv');
    D.ctx = D.canvas.getContext('2d');
    D.W = window.innerWidth; D.H = window.innerHeight;
    D.zoom = 1;
    resize();
    window.addEventListener('resize', resize);

    ['title', 'select', 'codex', 'map', 'shop', 'event', 'eventresult', 'loot', 'levelup', 'build', 'interlude', 'pause', 'dead', 'clear', 'help', 'saves', 'skills', 'stats', 'bestiary', 'devlock', 'dev'].forEach(function (n) {
      screens[n] = $('scr-' + n);
    });
    els.toast = $('toast');
    els.hud = $('hud');

    bindInput();
    bindDev();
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
    var run = G.run, st = G.stats(), p = G.player;
    return [
      ['生命', Math.round(p.hp) + ' / ' + Math.round(p.hpMax), '本局的生命上限。生命归零时下潜结束。'],
      ['攻击', Math.round(st.atk), '普攻与技能的基础伤害。最终伤害 ≈ 攻击 × 倍率 − 敌人防御。'],
      ['法强', Math.round(st.ap || 0), '法师技能的法术强度加成；对物理职业没有收益。'],
      ['防御', Math.round(st.def || 0), '按“攻击 − 防御”减免伤害，每次至少受到 1 点。'],
      ['暴击率', Math.round((st.crit || 0) * 100) + '%', '普攻与技能命中时触发暴击的概率。'],
      ['暴击伤害', Math.round((st.critDmg || 1.5) * 100) + '%', '暴击时造成的伤害倍率。'],
      ['移速', Math.round(st.spd), '每秒移动的像素距离；冲刺与减速会临时改变它。'],
      ['冷却缩减', Math.round((st.cdrPct || 0) * 100) + '%', '缩短 Q / E / R 的冷却时间。'],
      ['普攻加成', Math.round((st.basicBonus || 0) * 100) + '%', '只作用于普通攻击的额外伤害。'],
      ['普攻吸血', Math.round((st.basicLifesteal || 0) * 100) + '%', '普攻造成伤害时，按比例回复生命。'],
      ['技能伤害', Math.round((st.skillDmgPct || 0) * 100) + '%', '只作用于 Q / E / R 的额外伤害。'],
      ['金币', run.gold, '在商人处购买装备、药水与技能书。']
    ];
  }

  function pauseForPanel(from) { if (from === 'play' && G.state === 'play') G.state = 'pause'; }
  function closePanel(back) {
    if (back === 'play' && G && G.run) { G.state = 'play'; show('play'); }
    else if (back === 'interlude' && G && G.run) { G.state = 'interlude'; showInterlude(); }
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
      if (r[2]) bindTip(b, '<b>' + r[0] + '</b><span>' + r[2] + '</span>');
      g.appendChild(b);
    });

    var tl = $('st-talents'); tl.innerHTML = '';
    D2.talentsOf(run.cls).forEach(function (t) {
      var lv = run.talents[t.id] || 0;
      var row = el('div', 'st-talent' + (lv ? '' : ' dim'));
      var pips = '';
      for (var i = 0; i < 3; i++) pips += '<i class="' + (i < lv ? 'on' : '') + '"></i>';
      row.innerHTML = '<div class="st-tname"><b>' + t.name + '</b><span class="pips">' + pips + '</span></div><p>' + t.desc + '</p>';
      bindTip(row, '<b>' + t.name + ' · ' + lv + ' / 3</b><span>' + t.desc + '</span>' +
        (lv < 3 ? '<span class="tip-cost">还可投入 ' + (3 - lv) + ' 点</span>' : '<span class="tip-cost">已满级</span>'));
      tl.appendChild(row);
    });

    var bk = $('st-books'); bk.innerHTML = '';
    for (var j = 0; j < 5; j++) {
      var b2 = el('div', 'st-book' + (run.books[j] ? '' : ' empty'));
      if (run.books[j]) {
        var bd = D2.BOOK_MAP[run.books[j].id];
        var blv = run.books[j].lvl;
        b2.innerHTML = '<i>书</i><b>' + (bd ? bd.name : run.books[j].id) + '</b><span>Lv.' + blv + '</span>';
        if (bd) bindTip(b2, '<b>' + bd.name + ' · Lv.' + blv + ' / 4</b><span>' + bd.desc + '</span><span class="tip-cost">当前档位：' + blv + '</span>');
      } else b2.innerHTML = '<i>书</i><b>空槽</b><span>—</span>';
      bk.appendChild(b2);
    }

    var eq = $('st-equip'); eq.innerHTML = '';
    D2.SLOTS.forEach(function (slot, i) {
      var it = run.equipment[i] ? D2.ITEM_MAP[run.equipment[i]] : null;
      var row = el('div', 'st-eq' + (it ? '' : ' empty'));
      row.innerHTML = '<i>' + (D2.SLOT_NAME[slot] || slot) + '</i><b>' + (it ? it.name : '空') + '</b>' +
        '<span>' + (it ? ('T' + it.tier + ' · ' + itemStats(it)) : '—') + '</span>';
      if (it) bindTip(row, '<b>' + it.name + '</b><span>' + (D2.SLOT_NAME[slot] || slot) + ' · T' + it.tier + '</span><span>' + itemStats(it) + '</span>');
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

  /* ---------------- 下潜档案 ---------------- */
  var cdxTab = 'class', cdxClass = 'warrior', cdxSkillCls = 'warrior', cdxLayer = 1;

  function cdxCost(sk, cls) {
    var C = D.CLASSES[cls] || D.CLASSES.warrior;
    if (sk.hpCost) return Math.round(sk.hpCost * 100) + '% 生命';
    if (!sk.cost) return '无消耗';
    return sk.cost + ' ' + (C.res || '资源');
  }
  function cdxGrowRate(sk) {
    var g = (typeof sk.grow === 'number') ? sk.grow : 0.15;
    return Math.round(g * 100);
  }
  function cdxGrowthRows(sk) {
    var a = skStats(sk, 1), b = skStats(sk, 5), bm = {}, rows = [];
    b.forEach(function (x) { bm[x[0]] = x[1]; });
    a.forEach(function (x) {
      if (bm[x[0]] != null && bm[x[0]] !== x[1]) rows.push([x[0], x[1], bm[x[0]]]);
    });
    return rows.slice(0, 3);
  }
  function cdxSkillCard(sk, cls) {
    var C = D.CLASSES[cls] || D.CLASSES.warrior;
    var rows = cdxGrowthRows(sk);
    var ult = sk.slot === 'ult';
    var grow = cdxGrowRate(sk);
    var growCls = grow > 15 ? ' fast' : (grow < 15 ? ' slow' : '');
    return '<article class="cdx-skill' + (ult ? ' ult' : '') + '">' +
      '<div class="cdx-sk-h"><b>' + esc(sk.name) + '</b>' + (ult ? '<span class="cdx-ult">大招</span>' : '') +
      '<em>' + (ult ? 'R' : 'Q / E / F') + '</em></div>' +
      '<div class="cdx-sk-meta"><span>' + (MODE_LABEL[sk.mode] || sk.mode) + '</span>' +
      '<span>' + cdxCost(sk, cls) + '</span><span>CD ' + sk.cd + 's</span>' +
      '<span class="cdx-growth' + growCls + '">每级 +' + grow + '%</span></div>' +
      '<p>' + esc(sk.desc) + '</p>' +
      '<div class="cdx-grow"><i>Lv.1 → Lv.5</i>' +
      (rows.length
        ? rows.map(function (r) { return '<span>' + esc(r[0]) + ' <b>' + esc(r[1]) + '</b><em>→</em><b>' + esc(r[2]) + '</b></span>'; }).join('')
        : '<span class="cdx-flat">机制型成长，详见技能说明</span>') +
      '</div></article>';
  }

  function cdxClassTab() {
    var C = D.CLASSES[cdxClass], ui = CLS_UI[cdxClass];
    var html = '<div class="cdx-classpick">';
    CLS_ORDER.forEach(function (k) {
      var c = D.CLASSES[k], u = CLS_UI[k];
      html += '<button class="cdx-class' + (k === cdxClass ? ' on' : '') + '" data-cls="' + k + '" style="--cc:' + u.color + '">' +
        '<span class="ci">' + u.icon + '</span><b>' + c.name + '</b><i>' + c.role + '</i><em>' + u.tags.join(' · ') + '</em></button>';
    });
    html += '</div>';

    var basicName = C.basic === 'arc' ? '短扇形' : (C.basic === 'shot' ? '直线单发' : '法弹');
    var heavy = cdxClass === 'warrior'
      ? '蓄力 ' + C.chargeMax + 's · ' + C.heavyRange + 'px / ' + C.heavyArc + '° · 击退'
      : (cdxClass === 'ranger'
        ? '蓄力 ' + C.chargeMax + 's · 穿透 2 个目标 · 移速 −' + Math.round(C.chargeSlow * 100) + '%'
        : '蓄力 ' + C.chargeMax + 's · 准心 42→84px · 移速 −' + Math.round(C.chargeSlow * 100) + '%');

    html += '<div class="cdx-hero"><div class="cdx-ident" style="--cc:' + ui.color + '">' +
      '<h3>' + C.name + '<em>' + C.role + '</em></h3>' +
      '<p>' + esc(C.desc) + ' ' + esc(ui.play) + '</p>' +
      '<div class="cdx-tagrow">' + ui.tags.map(function (t) { return '<span class="cdx-tag">' + t + '</span>'; }).join('') + '</div>' +
      '</div><div class="cdx-statgrid">' +
      '<div class="cdx-stat"><i>生命</i><b>' + C.hp + '</b></div>' +
      '<div class="cdx-stat"><i>攻击</i><b>' + C.atk + '</b></div>' +
      '<div class="cdx-stat"><i>法强</i><b>' + C.ap + '</b></div>' +
      '<div class="cdx-stat"><i>防御</i><b>' + C.def + '</b></div>' +
      '<div class="cdx-stat"><i>移速</i><b>' + C.spd + '<em>px/s</em></b></div>' +
      '<div class="cdx-stat"><i>暴击</i><b>' + pct(C.crit) + '</b></div>' +
      '<div class="cdx-stat"><i>资源</i><b>' + C.resMax + '<em>' + C.res + '</em></b></div>' +
      '<div class="cdx-stat"><i>装备收益</i><b>×' + C.coef.toFixed(2) + '</b></div>' +
      '</div></div>';

    var combatHtml = '<div class="cdx-combat">' +
      '<div class="cdx-com"><i>普攻 · ' + basicName + '</i><b>' + C.basicRange + 'px · ' + C.basicCd + 's</b>' +
      '<span>命中回复 ' + C.resPerHit + ' 点' + C.res + '；重击是主要的清场与起手手段。</span></div>' +
      '<div class="cdx-com"><i>重击 · 按住左键</i><b>' + esc(heavy) + '</b>' +
      '<span>蓄力时移速降低，松手打出；取消蓄力不消耗资源。</span></div></div>';

    var sig = { warrior: ['w_whirl', 'w_bash', 'w_ironwall', 'w_execute', 'w_storm'], ranger: ['r_triple', 'r_pierce', 'r_trap', 'r_mark', 'r_snipe'], mage: ['m_fireball', 'm_ice', 'm_blink', 'm_frostnova', 'm_blizzard'] }[cdxClass];
    html += '<div class="cdx-h"><span>代表技能</span><button class="cdx-linkbtn" data-act="allskills" data-cls="' + cdxClass + '">查看' + C.name + '全部 16 个技能 →</button></div><div class="cdx-sig">';
    sig.forEach(function (id) {
      var sk = D.SKILL_MAP[id];
      if (!sk) return;
      html += '<div class="cdx-sigcard"><header><b>' + esc(sk.name) + '</b><em>' + (sk.slot === 'ult' ? 'R · 大招' : (MODE_LABEL[sk.mode] || sk.mode)) + '</em></header>' +
        '<p>' + esc(sk.desc) + '</p></div>';
    });
    html += '</div>';
    html += combatHtml;
    return html;
  }

  function cdxSkillsTab() {
    var C = D.CLASSES[cdxSkillCls] || D.CLASSES.warrior;
    var html = '<div class="cdx-h"><span>成长规则</span><em>所有数值与实战同源</em></div>' +
      '<div class="cdx-rules">' +
      '<div class="cdx-rule"><i>伤害 / 护盾 / 增益</i><b>×1.15 / 级</b><span>Lv.5 是 Lv.1 的 1.6 倍</span></div>' +
      '<div class="cdx-rule"><i>范围半径</i><b>+6% / 级</b><span>落点、光环与爆炸同步扩大</span></div>' +
      '<div class="cdx-rule"><i>持续 / 控制 / 位移</i><b>+5% / 级</b><span>眩晕、减速、位移距离都受益</span></div>' +
      '<div class="cdx-rule"><i>数量</i><b>每 2 级 +1</b><span>只作用于多发、多段的技能</span></div>' +
      '</div>' +
      '<div class="cdx-callout"><b>例外：</b>闪电链每级 +19%，奥术飞弹 +25%，陨石 +12%。成长率不同，以卡片上的 Lv.1 → Lv.5 为准。</div>' +
      '<div class="cdx-h"><span>解锁与升级</span><em>金币只用于升级</em></div>' +
      '<div class="cdx-eco">' +
      '<div class="cdx-rule"><i>激活小技能</i><b>3 技能点</b><span>装配到 Q / E / F</span></div>' +
      '<div class="cdx-rule"><i>激活大招</i><b>6 技能点</b><span>只能装配到 R</span></div>' +
      '<div class="cdx-rule"><i>升级费用</i><b>150 / 300 / 600 / 1000</b><span>依次升到 Lv.2–Lv.5</span></div>' +
      '</div>' +
      '<div class="cdx-chips">';
    CLS_ORDER.forEach(function (k) {
      var c = D.CLASSES[k], u = CLS_UI[k];
      html += '<button class="cdx-chip' + (k === cdxSkillCls ? ' on' : '') + '" data-cls="' + k + '">' + u.icon + ' ' + c.name + '</button>';
    });
    html += '</div><div class="cdx-h"><span>' + C.name + ' · 技能图鉴</span><em>12 小技能 · 4 大招</em></div><div class="cdx-skillgrid">';
    D.skillsOf(cdxSkillCls).forEach(function (sk) { html += cdxSkillCard(sk, cdxSkillCls); });
    html += '</div>';
    return html;
  }

  function cdxStagesTab() {
    var total = 0;
    for (var i = 1; i <= 7; i++) total += D.stagesInLayer(i);
    var html = '<div class="cdx-overview">' +
      '<div class="cdx-ov"><i>层域</i><b>7 层</b><span>碎石地窖 → 王座之间</span></div>' +
      '<div class="cdx-ov"><i>关卡</i><b>' + total + ' 关</b><span>5 / 5 / 6 / 7 / 8 / 9 / 10</span></div>' +
      '<div class="cdx-ov"><i>守层者</i><b>5 原型</b><span>第 7 层 · 深渊之主</span></div>' +
      '</div><div class="cdx-h"><span>七层进度</span><em>点击查看当层</em></div><div class="cdx-layers">';
    LAYER_META.forEach(function (m, idx) {
      var n = idx + 1;
      html += '<button class="cdx-layer' + (n === cdxLayer ? ' on' : '') + (n === 7 ? ' final' : '') + '" data-layer="' + n + '">' +
        '<span class="ln">LAYER 0' + n + '</span><b>' + LAYER_NAMES[idx] + '</b><i>' + D.stagesInLayer(n) + ' 关</i><em>' + m.tag + '</em></button>';
    });
    html += '</div>';

    var meta = LAYER_META[cdxLayer - 1];
    var boss = cdxLayer === 7 ? '深渊之主 · 三阶段' : '5 个原型轮换 · 三阶段';
    var shopNote = cdxLayer >= 4 ? '第 3 间保底 · 最多 2 家' : '第 3 间保底 · 1 家';
    html += '<div class="cdx-layer-detail"><div><h3>第 ' + cdxLayer + ' 层 · ' + LAYER_NAMES[cdxLayer - 1] + '<span>' + meta.tag + '</span></h3>' +
      '<p>' + meta.desc + '</p></div><div class="cdx-facts">' +
      '<div class="cdx-fact"><i>关卡数</i><b>' + D.stagesInLayer(cdxLayer) + ' 关</b></div>' +
      '<div class="cdx-fact"><i>每关门数</i><b>2–3 扇</b></div>' +
      '<div class="cdx-fact"><i>商店</i><b>' + shopNote + '</b></div>' +
      '<div class="cdx-fact"><i>守层者</i><b>' + boss + '</b></div>' +
      '</div></div>';

    html += '<div class="cdx-h"><span>门型与概率</span><em>同关不重复</em></div><div class="cdx-doors">';
    [['battle', '55%'], ['elite', '15%'], ['event', '20%'], ['shop', '10%'], ['boss', '末关']].forEach(function (x) {
      var info = DOOR_INFO[x[0]];
      html += '<div class="cdx-door" style="--dc:' + info.color + '"><span class="di">' + info.icon + '</span>' +
        '<b>' + info.name + '</b><em>' + x[1] + '</em><span>' + info.desc + '</span></div>';
    });
    html += '</div><div class="cdx-callout"><b>路线：</b>第 3 间商店保底，第 4 层起每层最多 2 家；末关固定 Boss。战利品三选一：技能书 ×2 选 1 / 精进 / 盘缠 +120 金。</div>';

    html += '<div class="cdx-h"><span>事件</span><em>每次遇到可从选项中选择</em></div><div class="cdx-events">';
    D.EVENTS.forEach(function (ev) {
      html += '<div class="cdx-event"><b>' + esc(ev.name) + '</b><span>' + esc(EVENT_NOTE[ev.id] || ev.desc) + '</span></div>';
    });
    html += '</div><div class="cdx-h"><span>守层者</span><em>第 7 层为最终战</em></div><div class="cdx-bosses">';
    D.BOSSES.forEach(function (b) {
      html += '<span class="cdx-boss' + (b.final ? ' final' : '') + '">' + esc(b.name) + (b.final ? ' · 最终' : '') + '</span>';
    });
    html += '</div><div class="cdx-callout"><b>金币：</b>普通怪 6 + 2×(层−1) · 精英 60 + 18×(层−1) · Boss 220 + 80×(层−1)，另加清层 220。Boss 还掉落技能点 / 天赋点 / 装备并回复 30% 生命。</div>';
    return html;
  }

  function cdxWire() {
    var body = $('cdx-body');
    if (!body) return;
    Array.prototype.forEach.call(body.querySelectorAll('.cdx-class'), function (b) {
      b.onclick = function () {
        cdxClass = b.getAttribute('data-cls');
        if (cdxTab === 'skills') cdxSkillCls = cdxClass;
        renderCodex(true);
      };
    });
    Array.prototype.forEach.call(body.querySelectorAll('.cdx-chip'), function (b) {
      b.onclick = function () { cdxSkillCls = b.getAttribute('data-cls'); renderCodex(true); };
    });
    Array.prototype.forEach.call(body.querySelectorAll('.cdx-layer'), function (b) {
      b.onclick = function () { cdxLayer = +b.getAttribute('data-layer'); renderCodex(true); };
    });
    var all = body.querySelector('[data-act="allskills"]');
    if (all) all.onclick = function () {
      cdxSkillCls = all.getAttribute('data-cls');
      cdxTab = 'skills';
      renderCodex(false);
    };
  }

  function renderCodex(keepScroll) {
    var body = $('cdx-body');
    if (!body) return;
    var sc = keepScroll ? body.scrollTop : 0;
    var titles = {
      class: ['职业档案', '开始之前，先看清三种下潜者。'],
      skills: ['技能图鉴', '48 个技能 · Lv.1 → Lv.5 的成长、解锁与升级。'],
      stages: ['层域纪要', '7 层 50 关 · 门、商店、事件与守层者。']
    };
    $('cdx-title').textContent = titles[cdxTab][0];
    $('cdx-sub').textContent = titles[cdxTab][1];
    Array.prototype.forEach.call(document.querySelectorAll('.cdx-tab'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === cdxTab);
    });
    body.innerHTML = cdxTab === 'class' ? cdxClassTab() : (cdxTab === 'skills' ? cdxSkillsTab() : cdxStagesTab());
    if (sc) body.scrollTop = sc;
    var note = $('cdx-foot-note');
    var syncFoot = function () {
      var scrollable = body.scrollHeight > body.clientHeight + 4;
      var atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - 2;
      body.classList.toggle('can-scroll', scrollable && !atEnd);
      if (note) {
        note.textContent = !scrollable ? '开局前阅读 · 不影响当前下潜'
          : (atEnd ? '已到档案末尾 · 不影响当前下潜' : '↓ 向下滚动查看完整档案 · 不影响当前下潜');
        note.classList.toggle('is-scroll', scrollable && !atEnd);
      }
    };
    body.onscroll = syncFoot;
    // 面板从 display:none 显示后，高度要等下一帧才稳定
    requestAnimationFrame(syncFoot);
    cdxWire();
  }

  function showCodex(tab) {
    if (tab) cdxTab = tab;
    if (cdxTab === 'skills') cdxSkillCls = cdxClass;
    renderCodex(false);
    show('codex');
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
    if ($('map-tp')) $('map-tp').textContent = run.talentPoints || 0;
    if ($('map-sp')) $('map-sp').textContent = run.skillPoints || 0;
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

  /* ---------------- 角色强化（v0.3 天赋树） ---------------- */
  var buildBack = 'map';

  function showBuild(from) {
    buildBack = from || 'map';
    pauseForPanel(buildBack);
    renderBuild();
    show('build');
  }

  function nodeRow(node, run, cls) {
    var lv = D.levelOf(run, node.id);
    var err = D.spendError(run, node);
    var cost = D.nodeCost(node, lv);
    var row = el('button', 'tnode' + (lv > 0 ? ' on' : '') + (lv >= node.max ? ' maxed' : '') + (err ? ' locked' : ''));
    row.setAttribute('data-node', node.id);
    row.innerHTML = '<span class="tn-name">' + node.name + '</span>' +
      '<span class="tn-lv">' + lv + '/' + node.max + '</span>' +
      '<span class="tn-desc">' + node.desc + '</span>' +
      '<span class="tn-cost">' + (lv >= node.max ? '已满' : (err || '● ' + cost)) + '</span>';
    return row;
  }

  function renderBuild() {
    var run = G.run, cls = run.cls, tree = D.treeOf(cls);
    $('bd-sub').textContent = (D.CLASSES[cls].name || '') + ' · Lv.' + run.level +
      ' · 已用 ' + D.totalSpent(run, cls) + ' / 48 点';
    $('bd-tp').textContent = run.talentPoints || 0;
    $('bd-sp').textContent = run.skillPoints || 0;
    var box = $('bd-tree');
    box.innerHTML = '';
    tree.branches.forEach(function (b) {
      var col = el('div', 'tree-col');
      var head = el('div', 'tree-head');
      head.style.borderColor = b.color;
      head.innerHTML = '<b>' + b.name + '</b><span>' + D.branchSpent(run, cls, b.id) + ' 点</span>';
      col.appendChild(head);
      b.nodes.forEach(function (n) { col.appendChild(nodeRow(n, run, cls)); });
      col.appendChild(nodeRow(b.big, run, cls));
      box.appendChild(col);
    });
    var cross = el('div', 'tree-cross');
    var ch = el('div', 'tree-head');
    ch.innerHTML = '<b>交叉</b><span>相邻两叉各 6 点</span>';
    cross.appendChild(ch);
    tree.cross.forEach(function (n) { cross.appendChild(nodeRow(n, run, cls)); });
    box.appendChild(cross);

    var st = run.stats;
    $('bd-side').innerHTML =
      '<div class="bs-row"><span>攻击</span><b>' + num(st.atk) + '</b></div>' +
      '<div class="bs-row"><span>法强</span><b>' + num(st.ap) + '</b></div>' +
      '<div class="bs-row"><span>防御</span><b>' + num(st.def) + '</b></div>' +
      '<div class="bs-row"><span>生命</span><b>' + num(st.hpMax) + '</b></div>' +
      '<div class="bs-row"><span>体力</span><b>' + Math.round(100 + (st.staminaMax || 0)) + '</b></div>' +
      '<div class="bs-row"><span>暴击</span><b>' + Math.round(st.crit * 100) + '%</b></div>' +
      '<div class="bs-row"><span>攻速</span><b>+' + Math.round((st.atkSpdPct || 0) * 100) + '%</b></div>' +
      '<p class="bs-hint">点击节点 +1 级；Shift+点击一次加满。<br>大天赋需本叉 6 点，交叉需相邻两叉各 6 点。</p>';

    Array.prototype.forEach.call(box.querySelectorAll('[data-node]'), function (row) {
      row.onclick = function (ev) {
        var node = D.TREE_MAP[row.getAttribute('data-node')];
        var guard = 0, err = null;
        do {
          err = D.spendTP(run, node);
          guard++;
        } while (!err && ev.shiftKey && guard < 12);
        if (err && guard === 1) D.UI.toast(err);
        renderBuild();
        if ($('map-tp')) $('map-tp').textContent = run.talentPoints || 0;
        if (D.game && D.game.player) D.game.player.stMax = 100 + (run.stats.staminaMax || 0);
      };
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
    if (sk.shieldIfCur) bits.push('护盾 ' + Math.round((sk.shieldIfCur + 0.025 * g) * 100) + '% 当前生命');
    if (sk.shieldAp) bits.push('护盾 ' + Math.round((sk.shieldAp + 0.25 * g) * 100) + '% 法强');
    if (sk.type === 'shield' && sk.shield) bits.push('护盾 ' + Math.round(sk.shield * (1 + gp * g / 100) * 100) + '% 最大生命');
    return bits.join(' · ');
  }
  var skSel = null, skGrp = 'all', skQ = '', skWired = false;
  var SK_MODE = { self: '自身', cone: '扇形', dir: '方向', point: '落点', lock: '锁定', cast: '吟唱', ground: '落点' };
  function skEquipSlot(run, id) {
    if (run.loadout.q === id) return 'Q';
    if (run.loadout.e === id) return 'E';
    if (run.loadout.f === id) return 'F';
    if (run.loadout.r === id) return 'R';
    return null;
  }
  // 技能图标：按类型 + 个别技能给不同的字形，槽位不再只有文字
  var SK_ICON = {
    nova: '✳', arc: '⚔', dash: '»', buff: '✦', shield: '◈', dot: '☄', shot: '➶',
    trap: '◎', chain: '⚡', meteor: '☄', beam: '⌁', zone: '◉', rain: '☂',
    summon: '❖', blink: '✧', mark: '◈', stance: '⛨', stop: '◷', channel: '✹',
    icefall: '❄', execute: '⚔', ult: '★'
  };
  function skIcon(sk) {
    if (!sk) return '·';
    if (sk.id === 'w_soulcut') return '☠';
    if (sk.id === 'w_axe') return '⚒';
    if (sk.id === 'r_snipe') return '➵';
    if (sk.id === 'm_ray') return '⌁';
    if (sk.id === 'm_blizzard') return '✻';
    if (sk.id === 'm_stop') return '◷';
    if (sk.id === 'w_avatar') return '✧';
    if (sk.id === 'w_laststand') return '✚';
    if (sk.id === 'w_storm') return '✺';
    if (sk.id === 'r_volley') return '☂';
    if (sk.id === 'r_clone') return '❖';
    if (sk.id === 'r_hunt') return '☾';
    if (sk.id === 'm_resonance') return '✦';
    return SK_ICON[sk.type] || (sk.slot === 'ult' ? '★' : '·');
  }
  function skMatch(run, sk) {
    if (skGrp === 'small' && sk.slot === 'ult') return false;
    if (skGrp === 'ult' && sk.slot !== 'ult') return false;
    if (skGrp === 'equipped' && !skEquipSlot(run, sk.id)) return false;
    if (skGrp === 'upgradable' && (!run.unlocked[sk.id] || (run.skillLv[sk.id] || 0) >= 5)) return false;
    if (skQ) {
      var hay = (sk.name + ' ' + (sk.desc || '')).toLowerCase();
      if (hay.indexOf(skQ) < 0) return false;
    }
    return true;
  }
  function skFiltered(run) {
    return D.skillsOf(run.cls).filter(function (sk) { return skMatch(run, sk); });
  }
  function wireSkills() {
    if (skWired) return;
    skWired = true;
    var tabs = $('sk-tabs');
    if (tabs) tabs.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button[data-grp]') : null;
      if (!b) return;
      skGrp = b.getAttribute('data-grp');
      Array.prototype.forEach.call(tabs.querySelectorAll('button'), function (x) {
        x.classList.toggle('on', x === b);
      });
      if (G.run) renderSkillViews(G.run);
    });
    var q = $('sk-search');
    if (q) q.addEventListener('input', function () {
      skQ = (q.value || '').trim().toLowerCase();
      if (G.run) renderSkillViews(G.run);
    });
  }
  function renderSkillNav(run, list) {
    var nav = $('sk-list');
    if (!nav) return;
    var sc = nav.scrollTop;
    nav.innerHTML = '';
    if (!list.length) {
      var empty = el('div', 'sk-empty');
      empty.textContent = skQ ? '没有匹配「' + skQ + '」的技能' : '这里还没有技能';
      nav.appendChild(empty);
      nav.scrollTop = 0;
      return;
    }
    var groups = [];
    if (skGrp === 'small') groups.push(['小技能', list]);
    else if (skGrp === 'ult') groups.push(['大招', list]);
    else {
      var small = list.filter(function (s) { return s.slot !== 'ult'; });
      var ult = list.filter(function (s) { return s.slot === 'ult'; });
      if (small.length) groups.push(['小技能', small]);
      if (ult.length) groups.push(['大招', ult]);
    }
    groups.forEach(function (g) {
      var h = el('div', 'sk-group');
      h.textContent = g[0] + ' · ' + g[1].length;
      nav.appendChild(h);
      g[1].forEach(function (sk) {
        var unlocked = !!run.unlocked[sk.id], lv = run.skillLv[sk.id] || 0;
        var eq = skEquipSlot(run, sk.id);
        var canUp = unlocked && lv < 5;
        var b = el('button', 'sk-item' + (skSel === sk.id ? ' on' : '') + (unlocked ? '' : ' locked'));
        b.type = 'button';
        b.innerHTML = '<i class="sk-li">' + skIcon(sk) + '</i><b>' + sk.name + '</b>' +
          (sk.slot === 'ult' ? '<em class="sk-ult-tag">大招</em>' : '') +
          (eq ? '<em class="sk-badge">' + eq + '</em>' : '') +
          (canUp ? '<i class="sk-dot" title="可升级"></i>' : '') +
          '<span class="sk-lv' + (unlocked ? '' : ' dim') + '">' + (unlocked ? 'Lv.' + lv : '未激活') + '</span>';
        b.addEventListener('click', function () {
          skSel = sk.id;
          renderSkillViews(run);
        });
        nav.appendChild(b);
      });
    });
    nav.scrollTop = sc;
  }
  function renderSkillDetail(run, list) {
    var box = $('sk-detail');
    if (!box) return;
    var sk = list.filter(function (s) { return s.id === skSel; })[0];
    if (!sk) {
      sk = list.filter(function (s) { return s.id === run.loadout.q; })[0] || list[0];
    }
    if (!sk) {
      box.innerHTML = '<div class="sk-empty">没有可显示的技能。<br>清空筛选或搜索后再试。</div>';
      return;
    }
    skSel = sk.id;
    var unlocked = !!run.unlocked[sk.id], lv = run.skillLv[sk.id] || 0;
    var showLv = Math.max(1, lv);
    var eq = skEquipSlot(run, sk.id);
    var chips = skStats(sk, showLv).map(function (x) {
      return '<span class="sk-chip">' + x[0] + ' <b>' + x[1] + '</b></span>';
    });
    chips.push('<span class="sk-chip">资源 <b>' + (sk.hpCost ? Math.round(sk.hpCost * 100) + '% 生命' : sk.cost) + '</b></span>');
    chips.push('<span class="sk-chip">冷却 <b>' + sk.cd + 's</b></span>');
    var next = '';
    var unlockCost = D.SKILL_COST[sk.slot] || 3;
    if (!unlocked) {
      next = '<div class="sk-next"><b>尚未激活</b><span>消耗 ' + unlockCost + ' 点技能点激活，之后可装配到 ' +
        (sk.slot === 'ult' ? 'R' : 'Q / E / F') + '，并用金币升到 Lv.5。</span>' +
        (run.skillPoints < unlockCost ? '<span class="sk-next-warn">技能点不足：当前 ' + run.skillPoints + ' / 需要 ' + unlockCost + '</span>' : '') + '</div>';
    } else if (lv < 5) {
      var changes = skNextChanges(sk, lv);
      next = '<div class="sk-next"><b>下一级预览 · Lv.' + lv + ' → Lv.' + (lv + 1) + '</b>' +
        (changes.length
          ? changes.map(function (x) {
            return '<span>' + x.label + ' <b>' + x.from + '</b> → <em>' + x.to + '</em></span>';
          }).join('')
          : '<span>数值不变，只提升等级。</span>') +
        '<span class="sk-next-cost">升级花费 ' + D.skillUpCost(lv) + ' 金</span></div>';
    } else {
      next = '<div class="sk-next"><b>已满级 · Lv.5</b><span>该技能已达到当前上限。</span></div>';
    }
    var acts = '<div class="sk-dacts">';
    if (!unlocked) {
      acts += '<button class="mini-btn primary" id="sk-act-unlock"' + (run.skillPoints < unlockCost ? ' disabled' : '') + '>激活 · ' + unlockCost + ' 技能点</button>';
    } else {
      var slots = sk.slot === 'ult' ? ['r'] : ['q', 'e', 'f'];
      slots.forEach(function (slot) {
        var on = eq === slot.toUpperCase();
        acts += '<button class="mini-btn' + (on ? ' on' : '') + '" data-equip="' + slot + '">' +
          (on ? '已装 ' + slot.toUpperCase() : '装 ' + slot.toUpperCase()) + '</button>';
      });
      if (lv >= 5) acts += '<button class="mini-btn gold disabled" disabled>满级</button>';
      else acts += '<button class="mini-btn gold' + (run.gold < D.skillUpCost(lv) ? ' disabled' : '') +
        '" id="sk-act-up">升级 · ' + D.skillUpCost(lv) + ' 金</button>';
    }
    acts += '</div>';
    box.innerHTML =
      '<div class="sk-dhead"><div><h3>' + sk.name + '</h3><p class="sk-dsub">' +
      (sk.slot === 'ult' ? '大招' : '小技能') + ' · ' + (SK_MODE[sk.mode] || sk.mode || '施放') +
      (eq ? ' · 已装配 ' + eq : '') + '</p></div><div class="sk-dlv">Lv.<b>' +
      (unlocked ? lv : '—') + '</b><span> / 5</span></div></div>' +
      '<p class="sk-desc">' + sk.desc + '</p>' +
      '<div class="sk-chips">' + chips.join('') + '</div>' +
      next + acts;
    var u = $('sk-act-unlock');
    if (u) u.addEventListener('click', function () {
      var e = D.unlockSkill(run, sk.id);
      toast(e || ('已激活 ' + sk.name));
      if (!e) showSkills(skillsBack);
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-equip]'), function (b) {
      b.addEventListener('click', function () {
        var slot = b.getAttribute('data-equip');
        var e = D.equipSkill(run, slot, sk.id);
        toast(e || ('已装配 ' + sk.name + ' 到 ' + slot.toUpperCase()));
        if (!e) showSkills(skillsBack);
      });
    });
    var up = $('sk-act-up');
    if (up) {
      bindTip(up, skillTipHtml(sk, lv));
      up.addEventListener('click', function () {
        hideTip();
        var e = D.upgradeSkill(run, sk.id);
        toast(e || (sk.name + ' → Lv.' + run.skillLv[sk.id]));
        if (!e) showSkills(skillsBack);
      });
    }
  }
  function renderSkillViews(run) {
    var list = skFiltered(run);
    renderSkillNav(run, list);
    renderSkillDetail(run, list);
  }
  function showSkills(from) {
    skillsBack = from || 'map';
    pauseForPanel(skillsBack);
    var run = G.run;
    if (!run) return;
    wireSkills();
    $('sk-gold').textContent = run.gold;
    $('sk-points').textContent = run.skillPoints;
    var lo = $('sk-loadout');
    lo.innerHTML = '';
    ['q', 'e', 'f', 'r'].forEach(function (slot) {
      var id = run.loadout[slot], def = id ? D.SKILL_MAP[id] : null;
      var b = el('div', 'lo-slot' + (def ? '' : ' empty'));
      b.innerHTML = '<i>' + slot.toUpperCase() + '</i><b>' + (def ? skIcon(def) + ' ' + def.name : '空') + '</b>' +
        (def ? '<span>Lv.' + (run.skillLv[id] || 1) + '</span>' : '');
      lo.appendChild(b);
    });
    renderSkillViews(run);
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
    var hb = $('shop-handbook');
    if (hb) {
      var hbPrice = shop.handbookPrice || D.handbookCost(run);
      var hbLeft = shop.handbookLeft != null ? shop.handbookLeft : D.handbookLeft(run);
      var hbLimit = D.handbookLimit(run);
      var hbOk = hbLeft > 0 && run.gold >= hbPrice;
      hb.classList.toggle('disabled', !hbOk);
      hb.innerHTML = '<b>战术手册</b><span>立刻获得 1 技能点（本层 ' + (hbLimit === Infinity ? '不限' : ('限 ' + hbLimit + ' 次')) +
        '，剩余 ' + (hbLeft === Infinity ? '∞' : hbLeft) + '）</span><i>' + (hbLeft > 0 ? hbPrice + ' 金' : '本层已购完') + '</i>';
      hb.onclick = function () {
        var e = D.buyHandbook(run);
        if (e) { toast(e); return; }
        toast('技能点 +1');
        showShop();
      };
    }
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
      ['伤害来源', src || '—'],
      ['尝试', '第 ' + ((run.retries || 0) + 1) + ' 次']
    ]);
    var hint = $('dead-hint');
    if (hint) hint.textContent = '敌人配置保持不变 · 从进关时的状态重来' + ((run.retries || 0) > 0 ? '（本关已重试 ' + run.retries + ' 次）' : '');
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
  var legendSig = '';
  function renderEliteLegend() {
    var box = $('elite-legend'), body = $('el-body');
    if (!box || !body) return;
    var list = (G.enemies || []).filter(function (e) { return !e.dead && e.elite; });
    if (!list.length) { box.classList.add('hidden'); legendSig = ''; return; }
    var affs = {}, acts = {};
    list.forEach(function (e) {
      (e.affix || []).forEach(function (a) { affs[a] = 1; });
      if (e.eliteAct) acts[e.eliteAct] = 1;
    });
    var sig = Object.keys(affs).join(',') + '|' + Object.keys(acts).join(',');
    box.classList.remove('hidden');
    if (sig === legendSig) return;
    legendSig = sig;
    var html = '';
    Object.keys(affs).forEach(function (a) {
      var d = D.AFFIX_MAP[a]; if (!d) return;
      html += '<div class="el-row"><i style="background:' + d.color + '"></i><b>' + d.name + '</b><span>' + d.desc + '</span></div>';
    });
    Object.keys(acts).forEach(function (a) {
      var d = D.ELITE_ACT_MAP[a]; if (!d) return;
      html += '<div class="el-row act"><i></i><b>' + d.name + '</b><span>' + d.desc + '</span></div>';
    });
    body.innerHTML = html;
  }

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
    var stMax = p.stMax || 100;
    var stPct = Math.max(0, Math.min(1, (p.st || 0) / stMax));
    if ($('stam-fill')) {
      $('stam-fill').style.width = (stPct * 100) + '%';
      $('stam-num').textContent = Math.ceil(p.st || 0) + ' / ' + Math.round(stMax);
      var stamEl = $('stam');
      if (stamEl) stamEl.classList.toggle('low', stPct < 0.2);
    }
    var need = run.expNeed || D.expNeed(run.level);
    $('exp-fill').style.width = Math.max(0, Math.min(1, run.exp / need)) * 100 + '%';
    $('lv-text').textContent = 'Lv.' + run.level;
    $('floor-text').textContent = '第 ' + run.layer + ' 层 · ' + (run.stage + 1) + ' / ' + D.stagesInLayer(run.layer);
    $('gold-text').textContent = run.gold;
    renderEliteLegend();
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
    ['q', 'e', 'f', 'r'].forEach(function (slot) {
      var id = run.loadout[slot];
      var box = $('slot-' + slot);
      if (!box) return;
      var sk = D.SKILL_MAP[id];
      box.classList.toggle('empty', !sk);
      box.querySelector('.sk-name').textContent = sk ? sk.name : '—';
      var ico = box.querySelector('.sk-ico');
      if (ico) ico.textContent = skIcon(sk);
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
  var ilPick = 0;
  function showInterlude() {
    var run = G.run, st = D.currentStage(run);
    if (!st) { try { D.genLayer(run); } catch (e) {} st = D.currentStage(run); }
    G.state = 'interlude';
    $('il-title').textContent = '第 ' + run.layer + ' 层 · 第 ' + (run.stage + 1) + ' 间';
    $('il-sub').textContent = LAYER_NAMES[run.layer - 1] + ' · 共 ' + D.stagesInLayer(run.layer) + ' 间';
    $('il-gold').textContent = run.gold;
    $('il-hp').textContent = Math.round(run.hp) + ' / ' + Math.round(run.stats.hpMax);
    $('il-lv').textContent = 'Lv.' + run.level;
    $('il-tp').textContent = run.talentPoints || 0;
    $('il-sp').textContent = run.skillPoints || 0;
    var books = $('il-books'); books.innerHTML = '';
    (run.books || []).slice(0, 5).forEach(function (b) {
      var it = D.BOOK_MAP[b.id]; if (!it) return;
      var s = el('span', 'mini-slot on'); s.textContent = it.name; books.appendChild(s);
    });
    if (!books.children.length) { var s2 = el('span', 'mini-slot'); s2.textContent = '无'; books.appendChild(s2); }
    var last = run.lastStage || null;
    $('il-last').textContent = last ? ('上一间：' + (last.type || '战斗') + ' ✓　击杀 ' + (last.kills || 0) + '　用时 ' + (last.time || '0:00')) : '准备进入下一间。';
    var box = $('il-doors'); box.innerHTML = '';
    if (st) {
      st.doors.forEach(function (door, i) {
        var info = DOOR_INFO[door.type] || DOOR_INFO.battle;
        var b = el('button', 'door' + (i === ilPick ? ' picked' : ''));
        b.style.borderColor = info.color + '55';
        b.innerHTML = '<span class="door-icon" style="color:' + info.color + '">' + info.icon + '</span>' +
          '<span class="door-name">门 ' + 'ABC'[i] + ' · ' + info.name + '</span>' +
          '<span class="door-desc">' + info.desc + '</span>';
        b.onclick = function () { ilPick = i; showInterlude(); };
        box.appendChild(b);
      });
    }
    show('interlude');
  }
  function interludeNext() {
    var run = G.run, st = D.currentStage(run);
    if (!st || !st.doors || !st.doors[ilPick]) return;
    G.chooseDoor(ilPick);
  }
  function interludeHome() {
    if (!G.run) { show('title'); return; }
    D.saveRun(G.run);
    G.exitToTitle();
  }


  /* ---------------- 开发者面板 ---------------- */
  var DEV_PASS = 'develop';
  var devBack = 'title', devHoldT = null;

  function openDevLock() {
    if (cur === 'devlock' || cur === 'dev') return;
    if (G) { G.cheatNocd = false; G.cheatNores = false; }
    var _w = $('dev-warn'), _pw = $('dev-pass-wrap');
    if (_w) _w.classList.remove('hidden');
    if (_pw) _pw.classList.add('hidden');
    devBack = (G && G.state === 'play') ? 'play' : (G && G.state === 'pause' ? 'pause' : 'title');
    if (G && G.state === 'play') G.state = 'pause';
    var inp = $('dev-pass'), hint = $('dev-hint');
    if (inp) inp.value = '';
    if (hint) hint.textContent = '';
    show('devlock');
    if (inp) setTimeout(function () { try { inp.focus(); } catch (e) {} }, 30);
  }

  function closeDevLock() {
    if (devBack === 'play' && G && G.run) { G.state = 'play'; show('play'); }
    else if (devBack === 'pause' && G && G.run) { G.state = 'pause'; showPause(); }
    else show('title');
  }

  function devStatus() {
    var el = $('dev-stats');
    if (!el) return;
    if (!G || !G.run) { el.textContent = '当前没有进行中的下潜：先开始一局，再加资源。'; return; }
    el.innerHTML = '技能点 <b>' + G.run.skillPoints + '</b> · 天赋点 <b>' + G.run.talentPoints +
      '</b> · 金币 <b>' + G.run.gold + '</b> · 第 ' + G.run.layer + ' 层';
  }

  function showDev() { devStatus(); devCheatLabels(); show('dev'); }

  function devCheatLabels() {
    var nc = $('btn-dev-nocd'), nr = $('btn-dev-nores');
    if (nc) {
      nc.textContent = '技能无 CD：' + (G && G.cheatNocd ? '开' : '关');
      nc.classList.toggle('on', !!(G && G.cheatNocd));
    }
    if (nr) {
      nr.textContent = '技能无消耗：' + (G && G.cheatNores ? '开' : '关');
      nr.classList.toggle('on', !!(G && G.cheatNores));
    }
  }

  function devConfirmWarn() {
    var _w = $('dev-warn'), _pw = $('dev-pass-wrap'), _i = $('dev-pass');
    if (_w) _w.classList.add('hidden');
    if (_pw) _pw.classList.remove('hidden');
    if (_i) { _i.value = ''; _i.focus(); }
    var _h = $('dev-hint'); if (_h) _h.textContent = '';
  }

  function submitDev() {
    var inp = $('dev-pass'), hint = $('dev-hint');
    var v = ((inp && inp.value) || '').trim().toLowerCase();
    if (v !== DEV_PASS) {
      if (hint) hint.textContent = '密码错误';
      if (inp) { inp.value = ''; inp.focus(); }
      return;
    }
    showDev();
  }

  function devAdd(fn) {
    if (!G || !G.run) { toast('先开始一局再加资源'); return; }
    fn();
    devStatus();
    toast('已添加');
  }

  function bindDev() {
    var t = $('btn-title-dev'); if (t) t.onclick = function () { devBack = 'title'; openDevLock(); };
    var ok = $('btn-dev-ok'); if (ok) ok.onclick = submitDev;
    var ca = $('btn-dev-cancel'); if (ca) ca.onclick = closeDevLock;
    var wk = $('btn-dev-warn-ok'); if (wk) wk.onclick = devConfirmWarn;
    var wb = $('btn-dev-warn-back'); if (wb) wb.onclick = closeDevLock;
    var bk = $('btn-dev-back'); if (bk) bk.onclick = function () {
      if (G && G.run) { G.state = 'play'; show('play'); } else show('title');
    };
    var sp = $('btn-dev-sp'); if (sp) sp.onclick = function () { devAdd(function () { G.run.skillPoints += 200; }); };
    var tp = $('btn-dev-tp'); if (tp) tp.onclick = function () { devAdd(function () { G.run.talentPoints += 200; }); };
    var gd = $('btn-dev-gold'); if (gd) gd.onclick = function () { devAdd(function () { G.run.gold += 20000; }); };
    var nc = $('btn-dev-nocd'); if (nc) nc.onclick = function () { G.cheatNocd = !G.cheatNocd; devCheatLabels(); };
    var nr = $('btn-dev-nores'); if (nr) nr.onclick = function () { G.cheatNores = !G.cheatNores; devCheatLabels(); };
    devCheatLabels();
    var inp = $('dev-pass');
    if (inp) {
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); submitDev(); }
        if (e.key === 'Escape') { e.preventDefault(); closeDevLock(); }
      });
    }
  }

  function bindInput() {
    window.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'l' && cur === 'play' && G.state === 'play' && !e.repeat) {
        if (!devHoldT) {
          devHoldT = setTimeout(function () { devHoldT = null; openDevLock(); }, 2000);
          toast('长按 L 2 秒进入开发者…');
        }
      }
      if (k === 'escape') {
        if (G.aiming) { G.cancelCast(); return; }
        if (G.player && G.player.channel) { G.cancelCast(); return; }
        if (cur === 'devlock') { closeDevLock(); return; }
        if (cur === 'dev') { if (G && G.run) { G.state = 'play'; show('play'); } else show('title'); return; }
        if (cur === 'select' || cur === 'codex') { showTitle(); return; }
        if (cur === 'pause') { G.state = 'play'; show('play'); }
        else if (cur === 'play') { G.state = 'pause'; showPause(); }
        else if (cur === 'build') { show('map'); }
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
      if (cur === 'select' && ['1', '2', '3'].indexOf(k) >= 0) {
        G.newRun(CLS_ORDER[+k - 1]);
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
      if (k === 'q' || k === 'e' || k === 'f' || k === 'r') {
        e.preventDefault();
        if (!e.repeat) {
          if (G.beginCast) G.beginCast(k); else G.castSlot(k);
        }
      }
    });
    window.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'l' && devHoldT) { clearTimeout(devHoldT); devHoldT = null; }
      keys[k] = false;
      if (k === 'q' || k === 'e' || k === 'f' || k === 'r') {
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

    /* 下潜档案 */
    $('btn-codex-class').onclick = function () { showCodex('class'); };
    $('btn-codex-skills').onclick = function () { showCodex('skills'); };
    $('btn-codex-stages').onclick = function () { showCodex('stages'); };
    $('btn-codex-back').onclick = showTitle;
    $('btn-select-back').onclick = showTitle;
    $('cdx-tabs').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.cdx-tab') : null;
      if (!b) return;
      cdxTab = b.getAttribute('data-tab');
      if (cdxTab === 'skills') cdxSkillCls = cdxClass;
      renderCodex(false);
    });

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
    $('btn-retry').onclick = function () { if (!G.retryStage || !G.retryStage()) showSelect(); };
    $('btn-dead-abandon').onclick = function () { G.abandon(); };
    $('btn-dead-title').onclick = function () { if (G.exitToTitle) G.exitToTitle(); else { show('title'); G.state = 'title'; } };
    $('btn-clear-title').onclick = function () { show('title'); G.state = 'title'; };

    /* 事件结果 */
    $('btn-evr-ok').onclick = function () { G.eventDone(); };

    /* 商店离开 */
    $('btn-shop-leave').onclick = function () { G.leaveShop(); };

    /* 地图：属性速览 */
    $('btn-map-skills').onclick = function () { showSkills('map'); };
    $('btn-map-build').onclick = function () { showBuild('map'); };
    $('btn-il-build').onclick = function () { showBuild('interlude'); };
    $('btn-il-next').onclick = interludeNext;
    $('btn-il-home').onclick = interludeHome;
    $('btn-build-back').onclick = function () { closePanel(buildBack); };
    $('btn-build-respec').onclick = function () {
      if (D.totalSpent(G.run, G.run.cls) <= 0) { D.UI.toast('还没有可重置的天赋'); return; }
      if (G.run.gold < 300) { D.UI.toast('金币不足（需 300）'); return; }
      G.run.gold -= 300;
      var n = D.respecTP(G.run);
      if (D.game && D.game.player) D.game.player.stMax = 100 + (G.run.stats.staminaMax || 0);
      renderBuild();
      D.UI.toast('洗点完成，返还 ' + n + ' 天赋点');
    };
    if ($('pt-badge')) $('pt-badge').onclick = function () { showSkills('play'); };
    $('btn-map-help').onclick = function () { helpBack = 'map'; showHelp(); };
    $('btn-skills-back').onclick = function () { closePanel(skillsBack); };
    $('btn-bestiary-back').onclick = function () { closePanel(bestiaryBack); };
    $('btn-stats-back').onclick = function () { closePanel(statsBack); };
  }

  var helpBack = 'title';

})();
