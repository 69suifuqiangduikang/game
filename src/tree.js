/* tree.js — v0.3 天赋树数据与规则（3 叉 × 3 小节点 + 1 大天赋 + 3 交叉）
   小节点：1 TP/级；大天赋：Lv1 花 2 TP、之后 1 TP/级；交叉：1 TP/1 级。
   前置：大天赋需本叉小节点累计 ≥6 点；交叉需相邻两叉小节点各 ≥6 点。
   纯数据 + 规则函数；属性汇总在 run.js 的 recalc 里。 */
(function () {
  var D = (window.DSC = window.DSC || {});

  function N(id, name, max, desc, stats, flag, fv) {
    return { id: id, name: name, max: max, desc: desc || '', stats: stats || null, flag: flag || null, fv: fv || null };
  }

  D.TALENT_TREE = {
    warrior: {
      branches: [
        {
          id: 'a', name: '锋刃', color: '#e0a34a',
          nodes: [
            N('w_a1', '力劈', 4, '攻击 +4.5%/级（满级 +18%）', { atkPct: [0.045, 0.09, 0.135, 0.18] }),
            N('w_a2', '破甲', 4, '普攻无视 7.5%/级 防御（满级 30%）', { basicPen: [0.075, 0.15, 0.225, 0.30] }),
            N('w_a3', '体魄', 4, '体力上限 +25/50/75/100（满级 200）', { staminaMax: [25, 50, 75, 100] })
          ],
          big: N('w_big_a', '防御转攻', 3, '攻击 += 防御 × 20/30/40%', { atkFromDef: [0.20, 0.30, 0.40] })
        },
        {
          id: 'b', name: '暴烈', color: '#e06a5a',
          nodes: [
            N('w_b1', '锐目', 4, '暴击 +2.25%/级（满级 +9%）', { critAdd: [0.0225, 0.045, 0.0675, 0.09] }),
            N('w_b2', '重锤', 3, '重击伤害 +9%/级（满级 +27%）', { heavyDmg: [0.09, 0.18, 0.27] }),
            N('w_b3', '嗜血', 3, '暴击时回复 0.5%/级 最大生命', { critHeal: [0.005, 0.010, 0.015] })
          ],
          big: N('w_big_b', '杀戮回响', 3, '击杀回复 4/6/8% 生命，并获得 2s 攻速 +12%', { killHeal: [0.04, 0.06, 0.08] }, 'killrush', [0.04, 0.06, 0.08])
        },
        {
          id: 'c', name: '铁壁', color: '#7fa7d0',
          nodes: [
            N('w_c1', '铁骨', 4, '防御 +5%/级（满级 +20%）', { defPct: [0.05, 0.10, 0.15, 0.20] }),
            N('w_c2', '韧皮', 4, '受到伤害 −2%/级（满级 −8%）', { dmgTakenPct: [-0.02, -0.04, -0.06, -0.08] }),
            N('w_c3', '血厚', 3, '最大生命 +4%/级（满级 +12%）', { hpPct: [0.04, 0.08, 0.12] })
          ],
          big: N('w_big_c', '余震', 3, '重击命中回复 3/4.5/6% 生命，目标减速 25% 持续 1.5s', { heavyHeal: [0.03, 0.045, 0.06] }, 'aftershock', [0.03, 0.045, 0.06])
        }
      ],
      cross: [
        N('w_x_ab', '暴怒', 1, '暴击时攻速 +8%，叠 3 层，持续 3s', null, 'critspd', [1]),
        N('w_x_ac', '铁血', 1, '生命 <35% 时防御 +30%', null, 'lowdef', [1]),
        N('w_x_bc', '不屈', 1, '受致命伤时保留 1 点生命，冷却 90s', null, 'undying', [1])
      ]
    },

    ranger: {
      branches: [
        {
          id: 'a', name: '精准', color: '#8fd06a',
          nodes: [
            N('r_a1', '鹰眼', 4, '暴击 +2.25%/级（满级 +9%）', { critAdd: [0.0225, 0.045, 0.0675, 0.09] }),
            N('r_a2', '致命', 4, '爆伤 +12%/级（满级 +48%）', { critDmgAdd: [0.12, 0.24, 0.36, 0.48] }),
            N('r_a3', '体魄', 4, '体力上限 +20/40/60/80（满级 180）', { staminaMax: [20, 40, 60, 80] })
          ],
          big: N('r_big_a', '连珠', 3, '每 5/4/3 次普攻追加 1 箭（50/60/70% 伤害）', { volleyN: [5, 4, 3], volleyDmg: [0.50, 0.60, 0.70] })
        },
        {
          id: 'b', name: '疾速', color: '#6fd0b0',
          nodes: [
            N('r_b1', '疾风', 4, '攻速 +4.5%/级（满级 +18%）', { atkSpdPct: [0.045, 0.09, 0.135, 0.18] }),
            N('r_b2', '轻盈', 4, '移速 +2.5%/级（满级 +10%）', { spdPct: [0.025, 0.05, 0.075, 0.10] }),
            N('r_b3', '蓄势', 3, '蓄力时长 −5%/级（满级 −15%）', { chargeMaxPct: [0.05, 0.10, 0.15] })
          ],
          big: N('r_big_b', '狩猎节奏', 3, '连续命中同一目标每层 +6/9/12% 伤害，上限 5/6/7 层', { focusCap: [5, 6, 7], focusDmg: [0.06, 0.09, 0.12] })
        },
        {
          id: 'c', name: '游击', color: '#d0c060',
          nodes: [
            N('r_c1', '耐力', 4, '最大生命 +3%/级（满级 +12%）', { hpPct: [0.03, 0.06, 0.09, 0.12] }),
            N('r_c2', '轻步', 3, '闪避 +2.5%/级（满级 +7.5%）', { dodge: [0.025, 0.05, 0.075] }),
            N('r_c3', '远射', 3, '射程 +4%/级（满级 +12%）', { rangePct: [0.04, 0.08, 0.12] })
          ],
          big: N('r_big_c', '影袭', 3, '击杀后 1.5/2/2.5s 移速 +30/35/40%，下一箭必暴', { killspeed: [1.5, 2, 2.5] }, 'killspeed', [1.5, 2, 2.5])
        }
      ],
      cross: [
        N('r_x_ab', '顺风', 1, '攻速 +6% 且暴击 +4%', { atkSpdPct: [0.06], critAdd: [0.04] }),
        N('r_x_ac', '拾荒', 1, '金币获取 +20%', { goldPct: [0.20] }),
        N('r_x_bc', '猎手直觉', 1, '击杀回复 2% 生命并回复 8 资源', null, 'hunterinstinct', [1])
      ]
    },

    mage: {
      branches: [
        {
          id: 'a', name: '奥术', color: '#9a7fe0',
          nodes: [
            N('m_a1', '奥术精通', 5, '法强 +4.5%/级（满级 +22.5%）', { apPct: [0.045, 0.09, 0.135, 0.18, 0.225] }),
            N('m_a2', '元素亲和', 4, '技能伤害 +4.5%/级（满级 +18%）', { skillDmgPct: [0.045, 0.09, 0.135, 0.18] }),
            N('m_a3', '穿透', 3, '技能无视 6%/级 防御（满级 18%）', { spellPen: [0.06, 0.12, 0.18] })
          ],
          big: N('m_big_a', '奥术洪流', 3, '每消耗 10 法力，下个技能 +6/9/12% 伤害（最多 5 层）', { arcanesurge: [0.06, 0.09, 0.12] })
        },
        {
          id: 'b', name: '元素', color: '#e0864a',
          nodes: [
            N('m_b1', '灼烧', 4, '灼烧/中毒伤害 +7.5%/级（满级 +30%）', { dotDmgPct: [0.075, 0.15, 0.225, 0.30] }),
            N('m_b2', '冰冷', 4, '减速/冻结时长 +4%/级（满级 +16%）', { ccDurPct: [0.04, 0.08, 0.12, 0.16] }),
            N('m_b3', '扩散', 3, '技能半径 +4%/级（满级 +12%）', { radiusPct: [0.04, 0.08, 0.12] })
          ],
          big: N('m_big_b', '元素共鸣', 3, '目标同时灼烧 + 减速/冻结时，受到伤害 +12/18/25%', { resonance: [0.12, 0.18, 0.25] })
        },
        {
          id: 'c', name: '秘法', color: '#6fa8d0',
          nodes: [
            N('m_c1', '法力泉', 3, '最大法力 +5%/级（满级 +15%）', { resPct: [0.05, 0.10, 0.15] }),
            N('m_c2', '冥想', 4, '回蓝 +5%/级（满级 +20%）', { resRegenPct: [0.05, 0.10, 0.15, 0.20] }),
            N('m_c3', '体魄', 3, '体力上限 +20/40/60（满级 160）', { staminaMax: [20, 40, 60] })
          ],
          big: N('m_big_c', '法力护体', 3, '法力 >50% 时受到伤害 −10/15/20%', { managuard: [0.10, 0.15, 0.20] })
        }
      ],
      cross: [
        N('m_x_ab', '灵光', 1, '经验 +10%', { expPct: [0.10] }),
        N('m_x_ac', '咒术', 1, '技能冷却 −6%', { cdrPct: [0.06] }),
        N('m_x_bc', '冰火同源', 1, '对灼烧目标暴击 +10%', null, 'icefire', [1])
      ]
    }
  };

  /* ---------------- 索引与规则 ---------------- */
  D.TREE_MAP = {};
  D.TREE_LIST = {};
  Object.keys(D.TALENT_TREE).forEach(function (cls) {
    var t = D.TALENT_TREE[cls], list = [];
    t.branches.forEach(function (b, bi) {
      b.nodes.forEach(function (n) { n.branch = b.id; n.bi = bi; n.kind = 'small'; n.cls = cls; list.push(n); D.TREE_MAP[n.id] = n; });
      b.big.branch = b.id; b.big.bi = bi; b.big.kind = 'big'; b.big.cls = cls; list.push(b.big); D.TREE_MAP[b.big.id] = b.big;
    });
    t.cross.forEach(function (n, ci) {
      n.kind = 'cross'; n.cls = cls; n.bi = -1; n.ci = ci;
      var pair = [[0, 1], [0, 2], [1, 2]][ci] || [0, 1];
      n.needs = [t.branches[pair[0]].id, t.branches[pair[1]].id];
      list.push(n); D.TREE_MAP[n.id] = n;
    });
    D.TREE_LIST[cls] = list;
  });

  D.treeOf = function (cls) { return D.TALENT_TREE[cls] || D.TALENT_TREE.warrior; };
  D.treeListOf = function (cls) { return D.TREE_LIST[cls] || []; };
  D.levelOf = function (run, id) { return (run.tree && run.tree[id]) || 0; };

  // 某叉「小节点」投入点数（大天赋/交叉不计）
  D.branchSpent = function (run, cls, branchId) {
    var n = 0;
    D.treeOf(cls).branches.forEach(function (b) {
      if (b.id !== branchId) return;
      b.nodes.forEach(function (x) { n += (run.tree && run.tree[x.id]) || 0; });
    });
    return n;
  };

  D.totalSpent = function (run, cls) {
    var n = 0, t = D.treeOf(cls);
    t.branches.forEach(function (b) { b.nodes.forEach(function (x) { n += (run.tree && run.tree[x.id]) || 0; }); n += (run.tree && run.tree[b.big.id]) || 0; });
    t.cross.forEach(function (x) { n += (run.tree && run.tree[x.id]) || 0; });
    return n;
  };

  // 升下一级要花多少 TP
  D.nodeCost = function (node, lv) {
    if (node.kind === 'big') return lv === 0 ? 2 : 1;
    return 1;
  };

  // 返回 null 表示可点，否则返回中文原因
  D.spendError = function (run, node) {
    var lv = D.levelOf(run, node.id);
    if (lv >= node.max) return '已满级';
    if (node.kind === 'big' && D.branchSpent(run, node.cls, node.branch) < 6) return '本叉需先投入 6 点';
    if (node.kind === 'cross') {
      var ok = node.needs.every(function (b) { return D.branchSpent(run, node.cls, b) >= 6; });
      if (!ok) return '相邻两叉各需 6 点';
    }
    if ((run.talentPoints || 0) < D.nodeCost(node, lv)) return '天赋点不足';
    return null;
  };

  D.spendTP = function (run, node) {
    var err = D.spendError(run, node);
    if (err) return err;
    var lv = D.levelOf(run, node.id);
    run.talentPoints -= D.nodeCost(node, lv);
    run.tree[node.id] = lv + 1;
    D.recalc(run);
    return null;
  };

  D.respecTP = function (run) {
    var cls = run.cls, refund = D.totalSpent(run, cls);
    run.tree = {};
    run.talentPoints = (run.talentPoints || 0) + refund;
    D.recalc(run);
    return refund;
  };
})();
