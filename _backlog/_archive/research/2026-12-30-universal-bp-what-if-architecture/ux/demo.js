(function () {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sampleDist(dist, u) {
    if (dist.kind === 'uniform') return dist.low + u * (dist.high - dist.low);
    const span = dist.high - dist.low;
    if (span <= 0) return dist.low;
    const fc = (dist.mode - dist.low) / span;
    return u < fc
      ? dist.low + Math.sqrt(u * span * (dist.mode - dist.low))
      : dist.high - Math.sqrt((1 - u) * span * (dist.high - dist.mode));
  }

  function percentile(sorted, p) {
    if (!sorted.length) return 0;
    const pos = (sorted.length - 1) * p;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }

  function ranksOf(values) {
    const idx = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
    const ranks = new Array(values.length);
    let i = 0;
    while (i < idx.length) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1].v === idx[i].v) j += 1;
      const r = (i + j) / 2 + 1;
      for (let k = i; k <= j; k += 1) ranks[idx[k].i] = r;
      i = j + 1;
    }
    return ranks;
  }

  function spearman(xs, ys) {
    const rx = ranksOf(xs);
    const ry = ranksOf(ys);
    const n = xs.length;
    const m = (n + 1) / 2;
    let num = 0;
    let dx = 0;
    let dy = 0;
    for (let i = 0; i < n; i += 1) {
      const a = rx[i] - m;
      const b = ry[i] - m;
      num += a * b;
      dx += a * a;
      dy += b * b;
    }
    const den = Math.sqrt(dx * dy);
    return den < 1e-12 ? 0 : num / den;
  }

  function evalModel(model, overrides) {
    const ov = overrides || {};
    const H = model.horizon;
    const map = {};
    const series = {};
    for (const n of model.nodes) {
      map[n.id] = n;
      if (n.kind !== 'summary') series[n.id] = new Array(H).fill(0);
    }
    const stepNodes = model.nodes.filter(n => n.kind !== 'summary');
    for (let p = 1; p <= H; p += 1) {
      const idx = p - 1;
      for (const n of stepNodes) {
        if (n.kind === 'input') {
          if (Object.prototype.hasOwnProperty.call(ov, n.id)) {
            const v = ov[n.id];
            series[n.id][idx] = typeof v === 'number' ? v : (v[p] !== undefined ? v[p] : (n.default_value || 0));
          } else if (n.schedule) {
            series[n.id][idx] = n.schedule[p] !== undefined ? n.schedule[p] : (n.default_value || 0);
          } else {
            series[n.id][idx] = n.value;
          }
        } else if (n.kind === 'stock') {
          const init = n.init_input ? series[n.init_input][0] : (n.init_value || 0);
          const prev = p === 1 ? init : series[n.id][idx - 1];
          const next = prev + series[n.delta][idx];
          series[n.id][idx] = n.floor !== null && n.floor !== undefined ? Math.max(n.floor, next) : next;
        } else if (n.kind === 'formula') {
          const a = i => series[n.args[i]][idx];
          if (n.op === 'add') series[n.id][idx] = a(0) + a(1);
          else if (n.op === 'sub') series[n.id][idx] = a(0) - a(1);
          else if (n.op === 'mul') series[n.id][idx] = a(0) * a(1);
          else if (n.op === 'div') series[n.id][idx] = a(0) / a(1);
          else if (n.op === 'if_period_gte') series[n.id][idx] = p >= n.period_threshold ? a(0) : a(1);
          else if (n.op === 'step_tier') {
            const sel = series[n.selector][idx];
            const hit = n.tiers.find(t => t.up_to === null || sel <= t.up_to) || n.tiers[n.tiers.length - 1];
            series[n.id][idx] = series[hit.value][idx];
          } else if (n.op === 'prev') {
            const st = map[n.target];
            const init = st.init_input ? series[st.init_input][0] : (st.init_value || 0);
            series[n.id][idx] = p === 1 ? init : series[st.id][idx - 1];
          } else if (n.op === 'lag') {
            const src = idx - n.lag_periods;
            series[n.id][idx] = src >= 0 ? series[n.target][src] : (n.init_value || 0);
          }
        }
      }
    }
    const summaries = {};
    for (const n of model.nodes) {
      if (n.kind !== 'summary') continue;
      const arr = series[n.target];
      if (n.agg === 'sum') summaries[n.id] = arr.reduce((x, y) => x + y, 0);
      else if (n.agg === 'min') summaries[n.id] = Math.min.apply(null, arr);
      else if (n.agg === 'ending') summaries[n.id] = arr[H - 1];
      else if (n.agg === 'first_period_gte') {
        const hit = arr.findIndex(v => v >= (n.threshold || 0));
        summaries[n.id] = hit >= 0 ? hit + 1 : null;
      } else if (n.agg === 'payback') {
        let cum = 0;
        let everNeg = false;
        let rec = null;
        for (let i = 0; i < H; i += 1) {
          cum += arr[i];
          if (cum < -1e-9) { everNeg = true; rec = null; }
          else if (everNeg && rec === null) rec = i + 1;
        }
        summaries[n.id] = everNeg ? rec : -1;
      }
    }
    return { series, summaries, map };
  }

  function runGoalSeek(model, gs, baseOv) {
    const evalY = x => evalModel(model, Object.assign({}, baseOv, { [gs.input_id]: x })).summaries[gs.summary_id];
    const yLo = evalY(gs.lo);
    const yHi = evalY(gs.hi);
    const loOk = yLo >= gs.target;
    const hiOk = yHi >= gs.target;
    if (loOk && hiOk) return { status: 'already_met', value: gs.lo };
    if (!loOk && !hiOk) return { status: 'impossible', value: null, best: Math.max(yLo, yHi) };
    let good = hiOk ? gs.hi : gs.lo;
    let bad = hiOk ? gs.lo : gs.hi;
    for (let i = 0; i < 40; i += 1) {
      const mid = (good + bad) / 2;
      if (evalY(mid) >= gs.target) good = mid;
      else bad = mid;
    }
    return { status: 'solved', value: good };
  }

  function runSensitivity(model, baseOv) {
    const baseVal = evalModel(model, baseOv).summaries.min_cash;
    const rows = [];
    for (const n of model.nodes) {
      if (n.kind !== 'input' || !n.vital_lever) continue;
      const kLow = evalModel(model, Object.assign({}, baseOv, { [n.id]: n.range.min })).summaries.min_cash;
      const kHigh = evalModel(model, Object.assign({}, baseOv, { [n.id]: n.range.max })).summaries.min_cash;
      rows.push({
        id: n.id,
        label: n.label_zh,
        swing: Math.abs(kHigh - kLow),
        worst: Math.min(kLow, kHigh),
        best: Math.max(kLow, kHigh),
        base: baseVal,
        note: n.red_team_note || '',
      });
    }
    return rows.sort((a, b) => b.swing - a.swing);
  }

  function runChance(model, baseOv, trials) {
    const rng = mulberry32(20261230);
    const distInputs = model.nodes.filter(n => n.kind === 'input' && n.dist);
    const outcomes = [];
    const cols = {};
    for (const inp of distInputs) cols[inp.id] = [];
    const traj = Array.from({ length: model.horizon }, () => []);
    let ok = 0;
    for (let t = 0; t < trials; t += 1) {
      const ov = Object.assign({}, baseOv);
      for (const inp of distInputs) {
        const s = sampleDist(inp.dist, rng());
        ov[inp.id] = s;
        cols[inp.id].push(s);
      }
      const res = evalModel(model, ov);
      const y = res.summaries.min_cash;
      outcomes.push(y);
      if (y >= 0) ok += 1;
      for (let p = 0; p < model.horizon; p += 1) traj[p].push(res.series.ending_cash[p]);
    }
    const sorted = outcomes.slice().sort((a, b) => a - b);
    const contribs = distInputs.map(inp => {
      const r = spearman(cols[inp.id], outcomes);
      return { label: inp.label_zh, sq: r * r, note: inp.red_team_note || '' };
    });
    const tot = contribs.reduce((a, b) => a + b.sq, 0);
    const ranked = contribs.map(c => ({
      label: c.label,
      pct: tot > 1e-12 ? (c.sq / tot) * 100 : 0,
      note: c.note,
    })).sort((a, b) => b.pct - a.pct);
    const p10 = [], p50 = [], p90 = [];
    for (const col of traj) {
      const s = col.slice().sort((a, b) => a - b);
      p10.push(percentile(s, 0.1));
      p50.push(percentile(s, 0.5));
      p90.push(percentile(s, 0.9));
    }
    return {
      okPct: (ok / trials) * 100,
      p10Val: percentile(sorted, 0.1),
      p50Val: percentile(sorted, 0.5),
      p90Val: percentile(sorted, 0.9),
      p10, p50, p90,
      ranked,
    };
  }

  function fmtWan(n) {
    if (n === null || n === undefined || Number.isNaN(n)) return '周期内未达成';
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 10000) return sign + (abs / 10000).toFixed(1) + ' 万';
    return sign + Math.round(abs).toLocaleString('zh-CN') + ' 元';
  }

  function fmtInput(n, v) {
    if (n.fmt === 'pct') return (v * 100).toFixed(1) + '%';
    if (n.fmt === 'wan') return (v / 10000).toFixed(1) + ' 万';
    if (n.fmt === 'cust') return Math.round(v) + ' 家';
    if (n.fmt === 'unit') return Math.round(v).toLocaleString('zh-CN') + ' 件';
    return Math.round(v).toLocaleString('zh-CN') + ' 元';
  }

  const BPS = [
    {
      id: 'chain',
      tabTitle: '连锁跨城扩张（3 店 → 10 店）',
      tabSub: '激进抢点位 vs 先试点稳住再扩',
      title_zh: '新消费连锁跨城扩张（3 店 → 10 店 · 24 个月）',
      subtitle_zh: '同样 450 万家底，4 个月铺满 10 店，还是先试 3 家跑稳再开后 4 家？',
      period_unit: 'month',
      horizon: 24,
      goalSeek: {
        input_id: 'mature_rev_per_store', summary_id: 'min_cash', target: 0, lo: 120000, hi: 350000,
        textOk: v => `要保证 24 个月账上不断流，每家成熟门店每月至少要卖到 <strong>${fmtWan(v)}</strong>（当前是单店暂估，建议先查试点城市实绩）。`,
        textImp: () => '即使把单店营收拉到上限，前期开店节奏也会导致断流，必须分批开店或提前备好过桥资金。',
      },
      stressOverrides: { mature_rev_per_store: 155000, capex_per_store: 800000 },
      extraKpi: { id: 'payback_months', label: '扩店累计净现金回本月', fmt: v => (v === -1 ? '始终为正' : (v === null ? '24 个月内未回本' : '第 ' + v + ' 个月回本')) },
      nodes: [
        { id: 'opening_cash', kind: 'input', label_zh: '期初账上可用资金', basis_ref: 'B-001', status: 'usable', value: 4500000 },
        { id: 'init_stores', kind: 'input', label_zh: '现有成熟门店数', basis_ref: 'B-002', status: 'usable', value: 3 },
        { id: 'open_schedule', kind: 'input', label_zh: '每月新开门店排期', basis_ref: 'B-003', status: 'usable', schedule: { 1: 2, 2: 2, 3: 2, 4: 1 }, default_value: 0 },
        { id: 'capex_per_store', kind: 'input', label_zh: '单店装修与设备投入', basis_ref: 'B-004', status: 'usable', value: 680000, vital_lever: true, fmt: 'wan', range: { min: 520000, max: 880000, step: 20000 }, dist: { kind: 'triangular', low: 560000, mode: 680000, high: 880000 }, red_team_note: '跨城异地装修往往比样板店超支 15%–25%。' },
        { id: 'mature_rev_per_store', kind: 'input', label_zh: '成熟单店月营收', basis_ref: 'B-005', status: 'conditional', value: 200000, vital_lever: true, fmt: 'wan', range: { min: 130000, max: 260000, step: 5000 }, dist: { kind: 'triangular', low: 140000, mode: 195000, high: 250000 }, red_team_note: '当前暂估自本地老店，新城市首年客流常打 75–85 折。' },
        { id: 'gross_margin', kind: 'input', label_zh: '门店综合毛利率', basis_ref: 'B-006', status: 'usable', value: 0.62, vital_lever: true, fmt: 'pct', range: { min: 0.52, max: 0.68, step: 0.01 }, dist: { kind: 'triangular', low: 0.54, mode: 0.62, high: 0.67 }, red_team_note: '异地供应链冷链运费可能吃掉 3–5 个点毛利。' },
        { id: 'store_opex', kind: 'input', label_zh: '单店月固定房租人工', basis_ref: 'B-007', status: 'usable', value: 82000, vital_lever: true, fmt: 'wan', range: { min: 68000, max: 100000, step: 2000 }, dist: { kind: 'triangular', low: 72000, mode: 82000, high: 98000 } },
        { id: 'hq_opex', kind: 'input', label_zh: '总部督导月开销', basis_ref: 'B-008', status: 'usable', value: 90000 },
        { id: 'ramp_factor', kind: 'input', label_zh: '爬坡期门店折算系数', basis_ref: 'B-009', status: 'conditional', value: 0.45, red_team_note: '新店头两个月通常达不到稳态一半销量。' },
        { id: 'total_stores', kind: 'stock', label_zh: '在营总门店数', init_input: 'init_stores', delta: 'open_schedule', floor: 0 },
        { id: 'newly_mature', kind: 'formula', label_zh: '爬坡 2 个月转成熟店数', op: 'lag', target: 'open_schedule', lag_periods: 2, init_value: 0 },
        { id: 'mature_stores', kind: 'stock', label_zh: '已成熟门店数', init_input: 'init_stores', delta: 'newly_mature', floor: 0 },
        { id: 'ramping_stores', kind: 'formula', label_zh: '爬坡期门店数', op: 'sub', args: ['total_stores', 'mature_stores'] },
        { id: 'ramping_equiv', kind: 'formula', label_zh: '爬坡折算有效店数', op: 'mul', args: ['ramping_stores', 'ramp_factor'] },
        { id: 'effective_stores', kind: 'formula', label_zh: '折算总产出店数', op: 'add', args: ['mature_stores', 'ramping_equiv'] },
        { id: 'monthly_rev', kind: 'formula', label_zh: '月总营业额', op: 'mul', args: ['effective_stores', 'mature_rev_per_store'] },
        { id: 'monthly_gp', kind: 'formula', label_zh: '月毛利额', op: 'mul', args: ['monthly_rev', 'gross_margin'] },
        { id: 'total_store_opex', kind: 'formula', label_zh: '全店月房租人工', op: 'mul', args: ['total_stores', 'store_opex'] },
        { id: 'operating_cf', kind: 'formula', label_zh: '扣门店费用后月盈余', op: 'sub', args: ['monthly_gp', 'total_store_opex'] },
        { id: 'operating_net', kind: 'formula', label_zh: '扣总部费用后月经营净额', op: 'sub', args: ['operating_cf', 'hq_opex'] },
        { id: 'store_capex', kind: 'formula', label_zh: '当月新开门店装修投入', op: 'mul', args: ['open_schedule', 'capex_per_store'] },
        { id: 'net_cash_flow', kind: 'formula', label_zh: '当月净现金变动', op: 'sub', args: ['operating_net', 'store_capex'] },
        { id: 'ending_cash', kind: 'stock', label_zh: '月末账上可用现金', init_input: 'opening_cash', delta: 'net_cash_flow', floor: null },
        { id: 'min_cash', kind: 'summary', label_zh: '24 个月最低现金水位', agg: 'min', target: 'ending_cash' },
        { id: 'ending_cash_24m', kind: 'summary', label_zh: '第 24 个月期末现金', agg: 'ending', target: 'ending_cash' },
        { id: 'payback_months', kind: 'summary', label_zh: '扩店累计净现金回本月', agg: 'payback', target: 'net_cash_flow' },
      ],
      scenarios: [
        { id: 'aggressive_10', label_zh: '激进铺开（4个月扩满10店）', overrides: {} },
        { id: 'staged_pilot', label_zh: '先试点再扩（先3店稳住再开4店）', overrides: { open_schedule: { 1: 2, 2: 1, 10: 2, 11: 2 } } },
      ],
    },
    {
      id: 'saas',
      tabTitle: 'AI / B2B SaaS 0→1 立项',
      tabSub: '前 6 月纯研发，PLG vs 大客户路线',
      title_zh: 'AI / B2B SaaS 0→1 新产品立项（24 个月）',
      subtitle_zh: '600 万预算，前 6 个月零收入纯研发，该走自助获客还是高客单大客户路线？',
      period_unit: 'month',
      horizon: 24,
      goalSeek: {
        input_id: 'new_cust_per_mo', summary_id: 'min_cash', target: 0, lo: 1, hi: 60,
        textOk: v => `在当前客单和流失率下，上线后每月至少要新增 <strong>${v.toFixed(1)} 家付费客户</strong>，才能撑满 24 个月不断流。`,
        textImp: () => '即使每月狂增 60 家客户，前期研发烧钱与阶梯团队开销仍会烧穿预算，必须调整客单或融资节奏。',
      },
      stressOverrides: { new_cust_per_mo: 10, churn_rate: 0.08 },
      extraKpi: { id: 'ending_mrr', label: '第 24 个月月经常性收入', fmt: v => fmtWan(v) },
      nodes: [
        { id: 'seed_cash', kind: 'input', label_zh: '立项可用预算资金', basis_ref: 'B-001', status: 'usable', value: 6000000 },
        { id: 'zero_cust', kind: 'input', label_zh: '初始付费客户数', basis_ref: 'B-002', status: 'usable', value: 0 },
        { id: 'new_cust_per_mo', kind: 'input', label_zh: '上线后月新增付费客户', basis_ref: 'B-003', status: 'conditional', value: 16, vital_lever: true, fmt: 'cust', range: { min: 6, max: 28, step: 1 }, dist: { kind: 'triangular', low: 7, mode: 15, high: 26 }, red_team_note: '0→1 新产品尚无自然漏斗，首季获客极易腰斩。' },
        { id: 'churn_rate', kind: 'input', label_zh: '月客户流失率', basis_ref: 'B-004', status: 'conditional', value: 0.05, vital_lever: true, fmt: 'pct', range: { min: 0.015, max: 0.12, step: 0.005 }, dist: { kind: 'triangular', low: 0.02, mode: 0.05, high: 0.11 }, red_team_note: '早期 AI 工具尝鲜流失普遍高于成熟 SaaS。' },
        { id: 'arpu', kind: 'input', label_zh: '单客户月订阅客单价', basis_ref: 'B-005', status: 'conditional', value: 3600, vital_lever: true, fmt: 'num', range: { min: 1800, max: 6000, step: 200 }, dist: { kind: 'triangular', low: 2200, mode: 3600, high: 5400 }, red_team_note: '定价未经过真实付费签约验证，切忌按理想档测算。' },
        { id: 'ai_token_cost', kind: 'input', label_zh: '单客户月算力成本', basis_ref: 'B-006', status: 'usable', value: 620, vital_lever: true, fmt: 'num', range: { min: 300, max: 1200, step: 50 }, dist: { kind: 'triangular', low: 400, mode: 620, high: 1100 } },
        { id: 'opex_tier_small', kind: 'input', label_zh: '精简期月团队费(≤40客)', basis_ref: 'B-007', status: 'usable', value: 360000 },
        { id: 'opex_tier_mid', kind: 'input', label_zh: '增长期月团队费(≤120客)', basis_ref: 'B-008', status: 'usable', value: 520000 },
        { id: 'opex_tier_large', kind: 'input', label_zh: '规模化月团队费(>120客)', basis_ref: 'B-009', status: 'usable', value: 760000 },
        { id: 'zero_new', kind: 'input', label_zh: '研发期新增零值', basis_ref: 'B-010', status: 'usable', value: 0 },
        { id: 'active_customers', kind: 'stock', label_zh: '月末在网付费客户池', init_input: 'zero_cust', delta: 'net_cust_change', floor: 0 },
        { id: 'prev_customers', kind: 'formula', label_zh: '月初在网客户数', op: 'prev', target: 'active_customers' },
        { id: 'churned_customers', kind: 'formula', label_zh: '当月流失客户数', op: 'mul', args: ['prev_customers', 'churn_rate'] },
        { id: 'gross_new_cust', kind: 'formula', label_zh: '当月新增付费客户', op: 'if_period_gte', period_threshold: 7, args: ['new_cust_per_mo', 'zero_new'] },
        { id: 'net_cust_change', kind: 'formula', label_zh: '当月客户净增', op: 'sub', args: ['gross_new_cust', 'churned_customers'] },
        { id: 'mrr', kind: 'formula', label_zh: '月经常性收入(MRR)', op: 'mul', args: ['active_customers', 'arpu'] },
        { id: 'ai_cost_total', kind: 'formula', label_zh: '月算力可变总成本', op: 'mul', args: ['active_customers', 'ai_token_cost'] },
        { id: 'gross_profit', kind: 'formula', label_zh: '月毛利额', op: 'sub', args: ['mrr', 'ai_cost_total'] },
        { id: 'team_fixed_opex', kind: 'formula', label_zh: '阶梯式团队固定开销', op: 'step_tier', selector: 'active_customers', tiers: [{ up_to: 40, value: 'opex_tier_small' }, { up_to: 120, value: 'opex_tier_mid' }, { up_to: null, value: 'opex_tier_large' }], red_team_note: '客服与销售随客户跨台阶跃升，容易吃掉新增毛利。' },
        { id: 'net_cash_flow', kind: 'formula', label_zh: '当月净现金流', op: 'sub', args: ['gross_profit', 'team_fixed_opex'] },
        { id: 'ending_cash', kind: 'stock', label_zh: '月末账上现金', init_input: 'seed_cash', delta: 'net_cash_flow', floor: null },
        { id: 'min_cash', kind: 'summary', label_zh: '24 个月最低现金水位', agg: 'min', target: 'ending_cash' },
        { id: 'ending_mrr', kind: 'summary', label_zh: '第 24 个月 MRR', agg: 'ending', target: 'mrr' },
        { id: 'ending_cash_24m', kind: 'summary', label_zh: '第 24 个月期末现金', agg: 'ending', target: 'ending_cash' },
      ],
      scenarios: [
        { id: 'plg_base', label_zh: 'PLG 自助增长（中客单快拓客）', overrides: {} },
        { id: 'enterprise_pivot', label_zh: '大客户路线（高客单低流失）', overrides: { new_cust_per_mo: 6, arpu: 9200, churn_rate: 0.02, ai_token_cost: 1100 } },
      ],
    },
    {
      id: 'mfg',
      tabTitle: '硬科技制造（自建产线 vs 外包）',
      tabSub: '550 万重资产与良率爬坡、2月账期',
      title_zh: '硬科技制造转型（自建智能产线 vs 先外包试产 · 18 个月）',
      subtitle_zh: '800 万资本金，良率未稳就重投 550 万建线，还是先轻资产代工跑通订单？',
      period_unit: 'month',
      horizon: 18,
      goalSeek: {
        input_id: 'yield_rate', summary_id: 'min_cash', target: 0, lo: 0.5, hi: 1.0,
        textOk: v => `要保证 18 个月不断流，良品率最低必须稳在 <strong>${(v * 100).toFixed(1)}%</strong> 以上。`,
        textImp: () => '<strong>核心警报：就算良品率做到 100%，前期设备投入 + 2 个月回款账期也会让资金在第 5 个月断流！</strong> 必须先外包试产或提前补充过桥资金。',
      },
      stressOverrides: { monthly_demand: 4200, yield_rate: 0.72 },
      extraKpi: { id: 'total_good_units', label: '18 个月累计合格产量', fmt: v => Math.round(v).toLocaleString('zh-CN') + ' 件' },
      nodes: [
        { id: 'opening_cash', kind: 'input', label_zh: '项目可用资本金', basis_ref: 'B-001', status: 'usable', value: 8000000 },
        { id: 'capex_schedule', kind: 'input', label_zh: '分期设备建线投入', basis_ref: 'B-002', status: 'usable', schedule: { 1: 3000000, 2: 2500000 }, default_value: 0 },
        { id: 'monthly_demand', kind: 'input', label_zh: '稳态月订单需求量', basis_ref: 'B-003', status: 'conditional', value: 6200, vital_lever: true, fmt: 'unit', range: { min: 3000, max: 9500, step: 200 }, dist: { kind: 'triangular', low: 3400, mode: 6000, high: 9000 }, red_team_note: '大客户意向订单落地常延误或砍单 25%–40%。' },
        { id: 'zero_demand', kind: 'input', label_zh: '调试停机零产出', basis_ref: 'B-004', status: 'usable', value: 0 },
        { id: 'yield_rate', kind: 'input', label_zh: '产线良品率', basis_ref: 'B-005', status: 'conditional', value: 0.86, vital_lever: true, fmt: 'pct', range: { min: 0.62, max: 0.97, step: 0.01 }, dist: { kind: 'triangular', low: 0.66, mode: 0.85, high: 0.95 }, red_team_note: '新产线前半年极易卡在 70%–82% 爬坡区间。' },
        { id: 'unit_price', kind: 'input', label_zh: '含税出厂结算单价', basis_ref: 'B-006', status: 'usable', value: 340, vital_lever: true, fmt: 'num', range: { min: 280, max: 390, step: 10 }, dist: { kind: 'triangular', low: 295, mode: 340, high: 380 } },
        { id: 'bom_low_vol', kind: 'input', label_zh: '小批量物料单价(≤4000件)', basis_ref: 'B-007', status: 'usable', value: 215 },
        { id: 'bom_mid_vol', kind: 'input', label_zh: '中批量物料单价(≤8000件)', basis_ref: 'B-008', status: 'usable', value: 185 },
        { id: 'bom_hi_vol', kind: 'input', label_zh: '大批量物料单价(>8000件)', basis_ref: 'B-009', status: 'usable', value: 165 },
        { id: 'line_fixed_opex', kind: 'input', label_zh: '厂房折旧与固定人工', basis_ref: 'B-010', status: 'usable', value: 260000, vital_lever: true, fmt: 'wan', range: { min: 180000, max: 340000, step: 10000 }, dist: { kind: 'triangular', low: 210000, mode: 260000, high: 330000 } },
        { id: 'active_input_units', kind: 'formula', label_zh: '调试后月投产原料件数', op: 'if_period_gte', period_threshold: 4, args: ['monthly_demand', 'zero_demand'] },
        { id: 'good_units', kind: 'formula', label_zh: '当月合格交付件数', op: 'mul', args: ['active_input_units', 'yield_rate'] },
        { id: 'billed_rev', kind: 'formula', label_zh: '当月开票应收营收', op: 'mul', args: ['good_units', 'unit_price'] },
        { id: 'collected_rev', kind: 'formula', label_zh: '2个月账期实际回款', op: 'lag', target: 'billed_rev', lag_periods: 2, init_value: 0, red_team_note: '现金滞后 2 个月是制造重投入最大的隐形杀手。' },
        { id: 'unit_bom_cost', kind: 'formula', label_zh: '阶梯物料单位成本', op: 'step_tier', selector: 'active_input_units', tiers: [{ up_to: 4000, value: 'bom_low_vol' }, { up_to: 8000, value: 'bom_mid_vol' }, { up_to: null, value: 'bom_hi_vol' }] },
        { id: 'bom_total', kind: 'formula', label_zh: '当月原料投产支出', op: 'mul', args: ['active_input_units', 'unit_bom_cost'] },
        { id: 'gross_cash_margin', kind: 'formula', label_zh: '当月回款扣原料差额', op: 'sub', args: ['collected_rev', 'bom_total'] },
        { id: 'op_net', kind: 'formula', label_zh: '当月经营净现金', op: 'sub', args: ['gross_cash_margin', 'line_fixed_opex'] },
        { id: 'net_cash_flow', kind: 'formula', label_zh: '当月总净现金变动', op: 'sub', args: ['op_net', 'capex_schedule'] },
        { id: 'ending_cash', kind: 'stock', label_zh: '月末账上现金', init_input: 'opening_cash', delta: 'net_cash_flow', floor: null },
        { id: 'min_cash', kind: 'summary', label_zh: '18 个月最低现金水位', agg: 'min', target: 'ending_cash' },
        { id: 'total_good_units', kind: 'summary', label_zh: '18 个月累计合格产量', agg: 'sum', target: 'good_units' },
        { id: 'ending_cash_18m', kind: 'summary', label_zh: '第 18 个月期末现金', agg: 'ending', target: 'ending_cash' },
      ],
      scenarios: [
        { id: 'self_build', label_zh: '一步自建产线（重投入）', overrides: {} },
        { id: 'outsource_first', label_zh: '先外包试产（保现金验证订单）', overrides: { capex_schedule: { 1: 0, 2: 0 }, bom_mid_vol: 225, bom_low_vol: 245, line_fixed_opex: 110000, yield_rate: 0.92 } },
      ],
    },
  ];

  let bpIdx = 0;
  let scenIdx = 0;
  let userOv = {};
  let stressOn = false;
  let openRowId = null;

  function currentModel() { return BPS[bpIdx]; }
  function currentOverrides() {
    const m = currentModel();
    return Object.assign({}, m.scenarios[scenIdx].overrides, userOv);
  }

  function exprText(n, map) {
    const lbl = id => (map[id] ? map[id].label_zh : id);
    if (n.kind === 'input') return n.schedule ? '按月排期输入' : '直接输入（来源 ' + n.basis_ref + '）';
    if (n.kind === 'stock') return '上月结余 + ' + lbl(n.delta);
    if (n.kind === 'summary') {
      if (n.agg === 'min') return '全周期里「' + lbl(n.target) + '」最低的那一个月';
      if (n.agg === 'ending') return '最后一个月「' + lbl(n.target) + '」';
      if (n.agg === 'sum') return '全周期「' + lbl(n.target) + '」累加';
      return '累计净现金流首次回到 0 以上的月份';
    }
    const a = n.args || [];
    if (n.op === 'add') return lbl(a[0]) + ' + ' + lbl(a[1]);
    if (n.op === 'sub') return lbl(a[0]) + ' − ' + lbl(a[1]);
    if (n.op === 'mul') return lbl(a[0]) + ' × ' + lbl(a[1]);
    if (n.op === 'if_period_gte') return '第 ' + n.period_threshold + ' 个月起按「' + lbl(a[0]) + '」，此前为 0';
    if (n.op === 'step_tier') return '随「' + lbl(n.selector) + '」规模分档：' + n.tiers.map(t => (t.up_to === null ? '更大规模' : '≤' + t.up_to) + '取' + lbl(t.value)).join(' / ');
    if (n.op === 'prev') return '上个月的「' + lbl(n.target) + '」';
    if (n.op === 'lag') return '延后 ' + n.lag_periods + ' 个月的「' + lbl(n.target) + '」';
    return '';
  }

  function renderFanSvg(chance) {
    const svg = document.getElementById('fan-svg');
    const H = chance.p50.length;
    const w = 560, h = 220, pl = 56, pr = 14, pt = 14, pb = 26;
    const all = [0].concat(chance.p10, chance.p50, chance.p90);
    const minV = Math.min.apply(null, all);
    const maxV = Math.max.apply(null, all);
    const span = Math.max(1, maxV - minV);
    const xF = i => pl + (i / (H - 1)) * (w - pl - pr);
    const yF = v => pt + ((maxV - v) / span) * (h - pt - pb);
    const bandTop = chance.p90.map((v, i) => `${i === 0 ? 'M' : 'L'}${xF(i).toFixed(1)},${yF(v).toFixed(1)}`).join(' ');
    const bandBot = chance.p10.slice().reverse().map((v, i) => `L${xF(H - 1 - i).toFixed(1)},${yF(v).toFixed(1)}`).join(' ');
    const midLine = chance.p50.map((v, i) => `${i === 0 ? 'M' : 'L'}${xF(i).toFixed(1)},${yF(v).toFixed(1)}`).join(' ');
    const y0 = yF(0);
    svg.innerHTML =
      `<path d="${bandTop} ${bandBot} Z" fill="var(--accent)" opacity="0.18"></path>` +
      `<line x1="${pl}" x2="${w - pr}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" stroke="var(--danger)" stroke-width="1.5" stroke-dasharray="5 4"></line>` +
      `<path d="${midLine}" fill="none" stroke="var(--accent)" stroke-width="2.5"></path>` +
      `<text x="${pl - 6}" y="${pt + 10}" text-anchor="end" font-size="10.5" fill="var(--muted)">${fmtWan(maxV)}</text>` +
      `<text x="${pl - 6}" y="${y0.toFixed(1)}" dy="3" text-anchor="end" font-size="10.5" fill="var(--danger)">0</text>` +
      `<text x="${pl - 6}" y="${h - pb}" text-anchor="end" font-size="10.5" fill="var(--muted)">${fmtWan(minV)}</text>` +
      `<text x="${pl}" y="${h - 8}" font-size="10.5" fill="var(--muted)">第 1 月</text>` +
      `<text x="${w - pr}" y="${h - 8}" text-anchor="end" font-size="10.5" fill="var(--muted)">第 ${H} 月</text>`;
  }

  function render() {
    const m = currentModel();
    const ov = currentOverrides();
    const res = evalModel(m, ov);

    document.getElementById('bp-tabs').innerHTML = BPS.map((b, i) =>
      `<button type="button" class="bp-tab ${i === bpIdx ? 'is-active' : ''}" data-bp="${i}"><strong>${b.tabTitle}</strong><span>${b.tabSub}</span></button>`
    ).join('');
    document.querySelectorAll('[data-bp]').forEach(el => {
      el.addEventListener('click', () => { bpIdx = Number(el.getAttribute('data-bp')); scenIdx = 0; userOv = {}; stressOn = false; openRowId = null; render(); });
    });

    document.getElementById('bp-title').textContent = m.title_zh;
    document.getElementById('bp-subtitle').textContent = m.subtitle_zh;
    document.getElementById('scenario-pills').innerHTML = m.scenarios.map((s, i) =>
      `<button type="button" class="scen-btn ${i === scenIdx ? 'is-active' : ''}" data-sc="${i}">${s.label_zh}</button>`
    ).join('');
    document.querySelectorAll('[data-sc]').forEach(el => {
      el.addEventListener('click', () => { scenIdx = Number(el.getAttribute('data-sc')); userOv = {}; stressOn = false; render(); });
    });

    const stressBtn = document.getElementById('btn-stress');
    stressBtn.classList.toggle('is-on', stressOn);
    stressBtn.textContent = stressOn ? '⚡ 已施加压力情景' : '⚡ 最坏情况试一下';

    const usable = m.nodes.filter(n => n.kind === 'input' && n.status === 'usable').length;
    const cond = m.nodes.filter(n => n.kind === 'input' && n.status === 'conditional').length;
    document.getElementById('evidence-strip').innerHTML =
      `<span class="tag tag-ok">✓ 已核实前提 ${usable} 项</span>` +
      `<span class="tag tag-warn">⚠ 待验证暂估 ${cond} 项</span>` +
      `<span class="tag tag-accent">同一套因果引擎 · 零切换行业工具</span>`;

    const minCash = res.summaries.min_cash;
    const endKey = m.nodes.find(n => n.kind === 'summary' && n.agg === 'ending' && n.target === 'ending_cash').id;
    const endCash = res.summaries[endKey];
    const extraVal = res.summaries[m.extraKpi.id];
    const safe = minCash >= 0;

    const vb = document.getElementById('verdict-banner');
    vb.className = 'verdict ' + (safe ? 'is-ok' : 'is-danger');
    vb.innerHTML = safe
      ? `<div><strong>按当前假设，全程不断流（最低还剩 ${fmtWan(minCash)}）</strong><span>别急着高兴：切到「② 拿不准时，有多大把握活下来？」看看参数一起波动会不会翻车。</span></div><span class="tag tag-ok">资金链暂安</span>`
      : `<div><strong>⚠ 危险：按当前假设会断流，最低跌穿至 ${fmtWan(minCash)}</strong><span>请先试左侧另一个战略方案，或点「③ 透明账本」看清到底是哪一步把钱吞掉的。</span></div><span class="tag tag-danger">需补资金或改路径</span>`;

    document.getElementById('kpi-grid').innerHTML =
      `<div class="kpi ${safe ? 'tone-ok' : 'tone-danger'}"><div class="k-label">${m.horizon} 个月最低现金水位</div><div class="k-val">${fmtWan(minCash)}</div><div class="k-sub">${safe ? '未跌破 0 元红线' : '至少需提前准备该缺口资金'}</div></div>` +
      `<div class="kpi"><div class="k-label">第 ${m.horizon} 个月期末现金</div><div class="k-val">${fmtWan(endCash)}</div><div class="k-sub">含全部投入与爬坡延迟</div></div>` +
      `<div class="kpi"><div class="k-label">${m.extraKpi.label}</div><div class="k-val" style="font-size:18px">${m.extraKpi.fmt(extraVal)}</div><div class="k-sub">程序确定性逐月累加算出</div></div>`;

    const levers = m.nodes.filter(n => n.kind === 'input' && n.vital_lever);
    document.getElementById('sliders-box').innerHTML = levers.map(n => {
      const cur = Object.prototype.hasOwnProperty.call(ov, n.id) ? ov[n.id] : n.value;
      return `<div class="slider-item">
        <div class="slider-head"><span>${n.label_zh} ${n.status === 'conditional' ? '<span class="tag tag-warn">暂估</span>' : ''}</span><strong>${fmtInput(n, cur)}</strong></div>
        <div class="slider-ctrl">
          <input type="range" data-lv="${n.id}" min="${n.range.min}" max="${n.range.max}" step="${n.range.step}" value="${cur}" />
          <input type="number" data-lvn="${n.id}" min="${n.range.min}" max="${n.range.max}" step="${n.range.step}" value="${cur}" />
        </div>
      </div>`;
    }).join('');
    levers.forEach(n => {
      const rEl = document.querySelector(`[data-lv="${n.id}"]`);
      const nEl = document.querySelector(`[data-lvn="${n.id}"]`);
      const onChange = val => {
        const num = Number(val);
        if (!Number.isFinite(num)) return;
        userOv[n.id] = Math.min(n.range.max, Math.max(n.range.min, num));
        stressOn = false;
        render();
      };
      rEl.addEventListener('input', e => onChange(e.target.value));
      nEl.addEventListener('change', e => onChange(e.target.value));
    });

    const sens = runSensitivity(m, ov);
    const maxSwing = Math.max(1, sens[0].swing);
    document.getElementById('sensitivity-box').innerHTML = sens.map((s, idx) =>
      `<div class="bar-row">
        <div class="bar-head"><span>${idx === 0 ? '🔥 ' : ''}${s.label}</span><strong>波动影响 ${fmtWan(s.swing)}</strong></div>
        <div class="bar-track"><div class="bar-fill ${idx === 0 ? 'is-top' : ''}" style="width:${Math.max(4, (s.swing / maxSwing) * 100).toFixed(1)}%"></div></div>
      </div>`
    ).join('');

    const gsRes = runGoalSeek(m, m.goalSeek, ov);
    const rb = document.getElementById('redline-box');
    if (gsRes.status === 'solved') {
      rb.className = 'redline-box';
      rb.innerHTML = '<strong>保底红线（不用猜，直接反算）：</strong> ' + m.goalSeek.textOk(gsRes.value);
    } else if (gsRes.status === 'already_met') {
      rb.className = 'redline-box is-safe';
      rb.innerHTML = '<strong>保底红线：</strong>当前方案下即使该项处于下限也仍能保持不断流，具备安全缓冲。';
    } else {
      rb.className = 'redline-box is-impossible';
      rb.innerHTML = '<strong>⚠ 红线警报：</strong> ' + m.goalSeek.textImp();
    }

    const chance = runChance(m, ov, 1000);
    const chEl = document.getElementById('chance-headline');
    chEl.className = 'verdict ' + (chance.okPct >= 60 ? 'is-ok' : 'is-danger');
    chEl.innerHTML = `<div><strong>同时波动时，不断流把握为 ${chance.okPct.toFixed(1)}%</strong><span>最背 10% 情况最低跌至 <strong>${fmtWan(chance.p10Val)}</strong> · 正常中间值 <strong>${fmtWan(chance.p50Val)}</strong> · 最顺 <strong>${fmtWan(chance.p90Val)}</strong></span></div><span class="tag ${chance.okPct >= 60 ? 'tag-ok' : 'tag-danger'}">${chance.okPct >= 60 ? '相对稳健' : '翻车风险偏高'}</span>`;
    renderFanSvg(chance);
    document.getElementById('variance-box').innerHTML = chance.ranked.map((r, i) =>
      `<div class="bar-row">
        <div class="bar-head"><span>${i === 0 ? '🎯 优先验证：' : ''}${r.label}</span><strong>${r.pct.toFixed(1)}% 风险来源</strong></div>
        <div class="bar-track"><div class="bar-fill ${i === 0 ? 'is-top' : ''}" style="width:${Math.max(4, r.pct).toFixed(1)}%"></div></div>
      </div>`
    ).join('');

    const lastIdx = m.horizon - 1;
    document.getElementById('ledger-box').innerHTML = m.nodes.map(n => {
      const val = n.kind === 'summary' ? res.summaries[n.id] : res.series[n.id][lastIdx];
      const disp = n.kind === 'summary' && n.agg === 'payback'
        ? (val === -1 ? '始终为正' : (val === null ? '未回本' : '第 ' + val + ' 月'))
        : (Math.abs(val) >= 10000 ? fmtWan(val) : (typeof val === 'number' ? val.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : '—'));
      const badge = n.kind === 'input'
        ? (n.status === 'conditional' ? '<span class="tag tag-warn">暂估假设</span>' : '<span class="tag tag-ok">已核实</span>')
        : '<span class="tag">程序算出</span>';
      const isOpen = openRowId === n.id;
      return `<div class="formula-row" data-row="${n.id}">
        <div class="formula-row-top"><span><strong>${n.label_zh}</strong> ${badge}</span><span style="font-variant-numeric:tabular-nums"><strong>${disp}</strong></span></div>
        ${isOpen ? `<div class="formula-detail">算式说明：${exprText(n, res.map)}${n.red_team_note ? `<br><span style="color:var(--danger)">红队挑刺：${n.red_team_note}</span>` : ''}</div>` : ''}
      </div>`;
    }).join('');
    document.querySelectorAll('[data-row]').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-row');
        openRowId = openRowId === id ? null : id;
        render();
      });
    });
  }

  document.getElementById('btn-stress').addEventListener('click', () => {
    const m = currentModel();
    if (stressOn) { userOv = {}; stressOn = false; }
    else { userOv = Object.assign({}, m.stressOverrides); stressOn = true; }
    render();
  });
  document.getElementById('btn-reset').addEventListener('click', () => { userOv = {}; stressOn = false; render(); });
  document.getElementById('btn-theme').addEventListener('click', e => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'light' : 'dark');
    e.currentTarget.textContent = dark ? '☾ 深色模式' : '☀ 浅色模式';
  });
  document.querySelectorAll('[data-panel]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-panel');
      document.querySelectorAll('[data-panel]').forEach(b => b.classList.toggle('is-active', b === btn));
      ['sliders', 'chance', 'ledger'].forEach(p => {
        document.getElementById('panel-' + p).classList.toggle('hidden', p !== target);
      });
    });
  });

  render();
})();
