/* BizSim UX v10 Multi-Engine Interactive Prototype (Hardened Math, Offline, Zero External Deps) */
(function () {
  'use strict';

  /* ---------- 1. Shared Theme & X-Ray Controls ---------- */
  const THEME_KEY = 'bizsim.proto.theme';
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { window.localStorage.setItem(THEME_KEY, theme); } catch (_) { /* ignore */ }
    const btn = document.getElementById('btn-theme');
    if (btn) btn.textContent = theme === 'dark' ? '☀ 浅色' : '☾ 深色';
  }
  function initNavChrome() {
    let saved = 'light';
    try { saved = window.localStorage.getItem(THEME_KEY) || 'light'; } catch (_) { /* ignore */ }
    applyTheme(saved);
    const themeBtn = document.getElementById('btn-theme');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        const cur = document.documentElement.getAttribute('data-theme') || 'light';
        applyTheme(cur === 'dark' ? 'light' : 'dark');
      });
    }
    const xrayBtn = document.getElementById('btn-xray');
    if (xrayBtn) {
      xrayBtn.addEventListener('click', function () {
        const next = !document.body.classList.contains('xray-on');
        document.body.classList.toggle('xray-on', next);
        xrayBtn.classList.toggle('is-active', next);
        xrayBtn.textContent = next ? '🔍 槽位透视：开' : '🔍 DSH 槽位透视';
      });
    }
  }

  /* ---------- 2. Canonical 5-Engine Registry Data ---------- */
  const ENGINES = {
    'what-if': {
      id: 'what-if',
      badge: '已有 #1',
      title: '单店经营与保本测算',
      en: 'What-If Deterministic Model',
      bossQuestion: '正常开起来，每天卖多少杯才保本？14 个月能回本吗？',
      specimenId: 'cafe-payback',
      specimenTitle: '社区咖啡店单店 14 个月回本线',
      artifactFile: 'scenarios/model.json',
      schemaTag: 'what-if/1',
      pills: ['保本最低日销量', '目标回本日销量', '静态回本月数'],
      formulas: ['calc.unit_contribution_after_fixed.v1', 'calc.breakeven_daily_units.v1', 'calc.static_payback_months.v1', 'calc.target_payback_daily_units.v1'],
      useWhen: ['单店/单项目稳态经营算账', '核心关心保本销量、静态回本、人效与现金跑道'],
      avoidWhen: ['3–60 期爬坡、拓店或账期断流（改用 multi-period-cashflow）', '抖音/电商投流退货与复购（改用 funnel-cohort）'],
      anchors: {
        required: ['单杯售价 (CNY/cup)', '毛利率 (0..1)', '月固定成本 (CNY/month)', '开店总投入 CapEx (CNY)'],
        derivable: ['单杯原材料成本 → 反推毛利率', '月营业天数（默认 30 天）'],
        optional: ['目标回本月数（如 14 个月）']
      },
      frontmatter: `---
id: what-if
version: 1
skill_name: sim-engines
title_zh: 单店经营与保本测算
boss_question_zh: 每天卖多少单不亏？多久能回本？
artifact_file: scenarios/model.json
schema_tag: what-if/1
specimen_id: cafe-payback
use_when:
  - 稳态单期单位经济模型、保本线、静态回本、现金跑道
avoid_when:
  - 多期爬坡/拓店资金谷底（改用 multi-period-cashflow）
  - 投流高退货复购（改用 funnel-cohort）
required_anchors: [price, gross_margin, fixed_cost_monthly, capex]
key_formulas:
  - calc.breakeven_daily_units.v1
  - calc.static_payback_months.v1
  - calc.unit_contribution_after_fixed.v1
---`,
      procedure: `1. 核对单价、毛利率、月固定成本、一次性投入的统一 ISO 币种（如 CNY）与基准量级。
2. 写 scenarios/model.json（含 base 与 upside/downside overrides 及 drivers 滑块范围）。
3. 调 bizsim_calc({ write: true }) 锁定衍生结果，再过 scenario / structure 门禁。`,
      stressLabel: '⚡ 一键挑衅：工作日少卖 30% + 房租涨 20%',
      defaults: { cups: 135, price: 24, margin: 68, fixed: 42000, capex: 320000 },
      stress: { cups: 95, price: 24, margin: 65, fixed: 50400, capex: 320000 }
    },
    'multi-period-cashflow': {
      id: 'multi-period-cashflow',
      badge: '已有 #2',
      title: '多期现金流与资金谷底',
      en: 'Multi-Period Cashflow & TCO',
      bossQuestion: '3 店扩 10 店：账面赚钱，会不会第 5 个月资金链断流？最多要垫多少钱？',
      specimenId: 'chain-expansion-cashflow',
      specimenTitle: '连锁门店 3 店扩 10 店 · 12 个月资金断流预警',
      artifactFile: 'scenarios/timeseries.json',
      schemaTag: 'bizsim-timeseries/1',
      pills: ['最低现金谷底', '峰值垫资缺口', '真实回本期'],
      formulas: ['cf.min_cash.v1', 'cf.cash_trough_period.v1', 'cf.peak_funding_need.v1', 'cf.payback_period.v1', 'cf.tco_total.v1'],
      useWhen: ['3–60 个月/季度爬坡、分期扩店 CapEx、应收应付账期滞后', '需要辨别“账面盈利但中途断流”与多方案总投入 TCO'],
      avoidWhen: ['单期稳态保本（改用 what-if）', '拆解单渠道投流退货与留存（改用 funnel-cohort）'],
      anchors: {
        required: ['期初可用现金 (CNY)', '各期营收与爬坡节奏 (CNY/month)', '毛利率或 COGS', '各期固定开支与分期 CapEx'],
        derivable: ['客户结账账期天数 ar_days (days)', '供应商账期天数 ap_days (days)'],
        optional: ['现金安全垫红线 safety_buffer（如 15 万保命钱）']
      },
      frontmatter: `---
id: multi-period-cashflow
version: 1
skill_name: sim-engines
title_zh: 多期现金流与资金谷底
boss_question_zh: 账面赚钱会不会中途断流？最多要准备多少过冬钱？
artifact_file: scenarios/timeseries.json
schema_tag: bizsim-timeseries/1
specimen_id: chain-expansion-cashflow
use_when:
  - 3-60 期爬坡曲线、分期 CapEx、应收应付账期滞后、多策略 TCO
avoid_when:
  - 单期静态保本（改用 what-if）
  - 需拆解 SKU MOQ 与滞销清仓（改用 inventory-working-capital）
required_anchors: [opening_cash, period_revenue, gross_margin_or_cogs, fixed_opex, capex]
key_formulas:
  - cf.min_cash.v1
  - cf.cash_trough_period.v1
  - cf.peak_funding_need.v1
  - cf.payback_period.v1
---`,
      procedure: `1. 冻结期初现金 B-* 与安全垫 B-*，统一月/季口径与 ISO 币种（ar_days 独立作时长标量 days）。
2. 写 scenarios/timeseries.json (bizsim-timeseries/1)，含 base 与扩店对比策略。
3. 跑 bizsim_calc({ write: true }) 验证每期 ending_cash[t] == ending_cash[t-1] + net_cash_flow[t] 守恒。`,
      stressLabel: '⚡ 一键挑衅：应收账期拖长 30 天 + 营收少 15%',
      defaults: { openCash: 600000, revScale: 100, arDays: 15, capexScale: 100, safety: 150000 },
      stress: { openCash: 600000, revScale: 85, arDays: 45, capexScale: 115, safety: 150000 }
    },
    'funnel-cohort': {
      id: 'funnel-cohort',
      badge: '强烈建议 #3',
      title: '投流获客与复购留存',
      en: 'Ad Funnel & Cohort Repurchase',
      bossQuestion: '抖音/小红书投流表面 ROAS 2.43，扣完 42% 退货首单直亏 -¥3.6万，每客需复购几单才回本？',
      specimenId: 'douyin-apparel-funnel',
      specimenTitle: '抖音女装投流：42% 退货率如何把「表面 ROAS 2.43」变成首单真亏损',
      artifactFile: 'scenarios/funnel-cohort.json',
      schemaTag: 'bizsim-funnel-cohort/1',
      pills: ['退货后真实净 CAC', '首单净 ROAS / 净利', '倒推保本复购单数'],
      formulas: [
        'fc.true_net_cac.v1',
        'fc.first_order_net_roas.v1',
        'fc.first_order_net_profit.v1',
        'fc.cac_payback_month.v1',
        'fc.ltv_cac_ratio.v1',
        'fc.breakeven_repeat_orders_per_buyer.v1'
      ],
      useWhen: ['抖音/小红书/美团/直通车付费投流获客，叠加高退货率与平台扣点', '争论“首单亏钱靠老客复购/私域留存回本”是否成立'],
      avoidWhen: ['无投流留存曲线的单店保本（改用 what-if）', '核心瓶颈是工厂 MOQ 备货与压款（改用 inventory-working-capital）'],
      anchors: {
        required: ['客单价 AOV (CNY/order)', '标称毛利率或进货成本', '退货率 (0..0.95)', '投流花费与获客口径 (毛 CAC 或 CPC+CVR)'],
        derivable: ['“花 1,000 元进多少单” → 反推毛 CAC', '“不知复购多少” → 切 mode: reverse_breakeven 倒推保本复购单数'],
        optional: ['平台扣点率 (5%)', '单单退货运费险损耗 (12 CNY/return)', '退货货损恢复率 (默认 1.0)']
      },
      frontmatter: `---
id: funnel-cohort
version: 1
skill_name: sim-engines
title_zh: 投流获客与复购留存
boss_question_zh: 扣完退货真实净 CAC 多少？靠复购第几个月回本？
artifact_file: scenarios/funnel-cohort.json
schema_tag: bizsim-funnel-cohort/1
specimen_id: douyin-apparel-funnel
use_when:
  - 付费投流获客 + 高退货率 + 平台扣点 + 月度老客复购留存
avoid_when:
  - 门店扩店总现金链（改用 multi-period-cashflow）
  - 工厂 MOQ 备货与清仓压款（改用 inventory-working-capital）
required_anchors: [aov, gross_margin_or_cogs, return_rate, gross_cac_or_cpc_cvr]
key_formulas:
  - fc.true_net_cac.v1
  - fc.first_order_net_roas.v1
  - fc.first_order_net_profit.v1
  - fc.cac_payback_month.v1
  - fc.breakeven_repeat_orders_per_buyer.v1
---`,
      procedure: `1. 核对 AOV、毛利率/进价、退货率、投流口径；缺失复购时切 mode: "reverse_breakeven"（不把 missing B-* 传入数值输入）。
2. 写 scenarios/funnel-cohort.json (bizsim-funnel-cohort/1)，确保 retention_rates 长度 H 且 retention_rates[0]===1。
3. 跑 bizsim_calc({ write: true }) 验证单格 (m,c) 与组合和之比守恒（防多渠道辛普森悖论）及双轴回本一致。`,
      stressLabel: '⚡ 一键挑衅：退货率涨到 52% + 投流贵 20%',
      defaults: { aov: 199, grossCac: 82, returnRate: 42, margin: 58, repeatOrders: 0.25 },
      stress: { aov: 199, grossCac: 98, returnRate: 52, margin: 58, repeatOrders: 0.15 }
    },
    'inventory-working-capital': {
      id: 'inventory-working-capital',
      badge: '强烈建议 #4',
      title: '备货周转与压款',
      en: 'Inventory & Working Capital',
      bossQuestion: '旺季备货 MOQ + 30% 预付 + 少卖三成清仓，最多压死多少流动资金？周期 GMROI 划不划算？',
      specimenId: 'seasonal-goods-inventory',
      specimenTitle: '冬季爆品备货：MOQ + 30% 预付 + 滞销清仓与精确压款测试',
      artifactFile: 'scenarios/inventory-wc.json',
      schemaTag: 'bizsim-inventory-wc/1',
      pills: ['带符号峰值压款', '周期 GMROI（不虚夸年化）', 'FIFO 尾货与清仓亏'],
      formulas: ['inv.peak_working_capital_tied.v1', 'inv.peak_capital_funding_need.v1', 'inv.horizon_gmroi.v1', 'inv.dio_days.v1', 'inv.ccc_days.v1'],
      useWhen: ['电商/贸易/工厂/供应链备货，涉及起订量 MOQ、交期提前、预付款与滞销清仓', '老板痛点是“账面赚钱但钱全压在仓库货里”'],
      avoidWhen: ['无实物库存的服务/软件（改用 multi-period-cashflow）', '纯投流转化与复购（改用 funnel-cohort）'],
      anchors: {
        required: ['采购单价 (CNY/unit)', '正价售价 (CNY/unit)', '起订量 MOQ 与计划备货量', '预付比例与交货周期'],
        derivable: ['“拿货先打几成定金、到货几天结尾款” → prepay / tail_lag', '“过季打几折清尾货” → clearance_discount'],
        optional: ['期初批次 opening_lots[]', '资金红线 working_capital_limit']
      },
      frontmatter: `---
id: inventory-working-capital
version: 1
skill_name: sim-engines
title_zh: 备货周转与压款
boss_question_zh: 旺季备货+预付+滞销清仓，最多压死多少流动资金？
artifact_file: scenarios/inventory-wc.json
schema_tag: bizsim-inventory-wc/1
specimen_id: seasonal-goods-inventory
use_when:
  - MOQ 起订量、采购提前期、预付/尾款账期、FIFO 滞销清仓与 Horizon GMROI
avoid_when:
  - 纯投放漏斗与留存（改用 funnel-cohort）
  - 企业级多店 CapEx 资金链（改用 multi-period-cashflow）
required_anchors: [unit_cost, unit_price, moq_units, lead_time_periods, prepayment_ratio]
key_formulas:
  - inv.peak_working_capital_tied.v1
  - inv.horizon_gmroi.v1
  - inv.ccc_days.v1
  - inv.ending_slow_moving_value.v1
---`,
      procedure: `1. 核对进价、售价、MOQ、交期（week/month）、预付比例、尾款账期、ar_days 与资金红线。
2. 写 scenarios/inventory-wc.json (bizsim-inventory-wc/1)，覆盖集中备货 vs 分批补货策略。
3. 跑 bizsim_calc({ write: true }) 验证逐期实物+FIFO 价值守恒、精确 MOQ 守卫与供应商付款递推守恒。`,
      stressLabel: '⚡ 一键挑衅：旺季少卖 35% + 预付提到 50%',
      defaults: { orderQty: 6000, demandRate: 92, prepayPct: 30, unitCost: 68, clearDisc: 55, wcLimit: 420000 },
      stress: { orderQty: 6000, demandRate: 60, prepayPct: 50, unitCost: 68, clearDisc: 65, wcLimit: 420000 }
    },
    'pricing-channel-mix': {
      id: 'pricing-channel-mix',
      badge: '强烈建议 #5',
      title: '定价促销与渠道抽佣',
      en: 'Pricing, Promo & Channel Mix',
      bossQuestion: '上美团 75 折团购 + 18% 抽佣 + 45% 老客分流，新客销量必须暴涨 +78.6% 才保平！',
      specimenId: 'meituan-promo-mix',
      specimenTitle: '餐饮上美团 75 折团购：抽佣 + 老客分流，新客销量必须暴涨 +78.6% 才保平',
      artifactFile: 'scenarios/pricing-mix.json',
      schemaTag: 'bizsim-pricing-mix/1',
      pills: ['精确保本增量涨幅', '有向老客分流侵蚀', '单单净到手瀑布'],
      formulas: ['pm.breakeven_volume_lift_ratio.v1', 'pm.cannibalization_drag.v1', 'pm.blended_net_margin.v1', 'pm.channel_fee_ratio.v1', 'pm.negative_margin_cell_count.v1'],
      useWhen: ['上美团/抖音团购/外卖抽佣（含保底抽佣）、满减折扣、多 SKU 组合', '核心争论“降价/上券会不会把正价老客洗掉导致越卖越亏”'],
      avoidWhen: ['多月资金链断流预测（改用 multi-period-cashflow）', '采购备货 MOQ 压款（改用 inventory-working-capital）'],
      anchors: {
        required: ['正价售价与单份食材/物料成本', '渠道抽佣（含保底抽佣）与打包费', '促销折扣比例（*_ratio）', '原月均基准销量'],
        derivable: ['“老客里估计几成会顺手团券” → 有向迁移边 migrations[]', '“不知能拉多少新客” → 直接切倒推保本增量模式'],
        optional: ['平台补贴 platform_subsidy_per_unit（不冲减商家到手价）']
      },
      frontmatter: `---
id: pricing-channel-mix
version: 1
skill_name: sim-engines
title_zh: 定价促销与渠道抽佣
boss_question_zh: 降价上团购+平台抽佣+老客分流，新客销量得涨多少才保平？
artifact_file: scenarios/pricing-mix.json
schema_tag: bizsim-pricing-mix/1
specimen_id: meituan-promo-mix
use_when:
  - 渠道抽佣/保底抽佣、团购满减、多 SKU 组合与有向老客分流
avoid_when:
  - 多期现金轨迹（改用 multi-period-cashflow）
  - 备货 MOQ 与压款（改用 inventory-working-capital）
required_anchors: [list_price, unit_cogs, commission_rate, promo_discount_rate, base_units]
key_formulas:
  - pm.breakeven_volume_lift_ratio.v1
  - pm.cannibalization_drag.v1
  - pm.blended_net_margin.v1
  - pm.negative_margin_cell_count.v1
---`,
      procedure: `1. 核对标价、食材成本、抽佣（含保底抽佣）与基准销量，所有比例统一小数 *_ratio。
2. 写 scenarios/pricing-mix.json (bizsim-pricing-mix/1)，用有向边 migrations[] 表达老客迁移。
3. 跑 bizsim_calc({ write: true }) 验证瀑布守恒与统一闭式保本增量 Shortfall/(m_inc*Q_base)。`,
      stressLabel: '⚡ 一键挑衅：55% 老客改买团购 + 抽佣涨到 22%',
      defaults: { listPrice: 88, cogs: 30, promoDisc: 25, commRate: 18, cannibPct: 45, newLiftPct: 35, minCommFloor: 4.5 },
      stress: { listPrice: 88, cogs: 30, promoDisc: 30, commRate: 22, cannibPct: 55, newLiftPct: 25, minCommFloor: 4.5 }
    }
  };

  /* ---------- 3. Hardened Deterministic Math Kernels (Zero Audit Discrepancies) ---------- */
  function ceilExact(v) {
    if (!Number.isFinite(v)) return Infinity;
    return Math.ceil(v - 1e-9);
  }

  function fmtWan(n) {
    if (n === null || n === undefined || !Number.isFinite(n)) return '—';
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 10000) return sign + '¥' + (abs / 10000).toFixed(1) + '万';
    return sign + '¥' + Math.round(abs).toLocaleString('zh-CN');
  }

  function evalWhatIf(p) {
    const unitContrib = p.price * (p.margin / 100);
    const monthlyGross = p.cups * 30 * unitContrib;
    const netMonthly = monthlyGross - p.fixed;
    const breakevenCups = unitContrib > 0 ? ceilExact(p.fixed / (30 * unitContrib)) : Infinity;
    const paybackMonths = netMonthly > 0 ? p.capex / netMonthly : null;
    const targetCups = unitContrib > 0 ? ceilExact((p.fixed + p.capex / 14) / (30 * unitContrib)) : Infinity;
    return { unitContrib, monthlyGross, netMonthly, breakevenCups, paybackMonths, targetCups };
  }

  function evalCashflow(p) {
    // Matches multi-period-cashflow.ts: prevAr = 0 at t=0, dip-and-stay-recovered payback semantics
    const baseRevs = [18, 22, 28, 35, 44, 52, 58, 63, 66, 68, 70, 72].map(v => v * 10000 * (p.revScale / 100));
    const baseCapex = [18, 16, 15, 14, 6, 2, 0, 0, 0, 0, 0, 0].map(v => v * 10000 * (p.capexScale / 100));
    const fixedOpex = [13, 15, 18, 21, 24, 26, 27, 27, 27, 27, 27, 27].map(v => v * 10000);
    const gm = 0.54;
    let cash = p.openCash;
    let prevAr = 0;
    let minCash = Number.POSITIVE_INFINITY;
    let troughMonth = 1;
    let cumProfit = 0;
    let cumNcf = 0;
    let dipped = false;
    let paybackMonth = null;
    const series = [];
    for (let i = 0; i < 12; i++) {
      const rev = baseRevs[i];
      const ebitda = rev * gm - fixedOpex[i];
      cumProfit += ebitda;
      const ar = rev * (p.arDays / 30);
      const wcDelta = ar - prevAr;
      prevAr = ar;
      const ncf = ebitda - wcDelta - baseCapex[i];
      cumNcf += ncf;
      cash += ncf;
      if (cash < minCash) { minCash = cash; troughMonth = i + 1; }
      if (cumNcf < 0) { dipped = true; paybackMonth = null; }
      else if (dipped && paybackMonth === null) { paybackMonth = i + 1; }
      series.push({ t: i + 1, cash, ebitda, ncf });
    }
    const paybackKind = !dipped ? 'positive_from_start' : (paybackMonth !== null ? 'recovered' : 'unrecovered');
    const peakFunding = Math.max(0, p.safety - minCash);
    const profitButStrained = cumProfit > 0 && minCash < p.safety;
    return { series, minCash, troughMonth, peakFunding, endingCash: cash, cumProfit, paybackMonth, paybackKind, profitButStrained };
  }

  function evalFunnel(p) {
    // Hardened: exact gross/net repeat return loss, zero hidden 1.6 constant, zero negative loss floor,
    // unified paybackKind ('positive_from_start' | 'recovered' | 'unrecovered'), unbounded breakeven repeat orders/buyer
    const spend = 100000;
    const grossOrders = spend / Math.max(1, p.grossCac);
    const r = Math.min(0.95, Math.max(0, p.returnRate / 100));
    const netOrders = grossOrders * (1 - r);
    const returnedOrders = grossOrders * r;
    const trueNetCac = spend / netOrders;
    const grossGmv = grossOrders * p.aov;
    const netGmv = netOrders * p.aov;
    const grossRoas = grossGmv / spend;
    const netRoas = netGmv / spend;
    const platformFee = netGmv * 0.05;
    const cogs = netGmv * (1 - p.margin / 100);
    const returnLoss = returnedOrders * 12;
    const fulfill = netOrders * 6;
    const cmFirst = netGmv - cogs - platformFee - fulfill - returnLoss;
    const firstOrderNet = cmFirst - spend;
    const cmPerNetBuyerFirst = cmFirst / netOrders;

    // Exact per-NET-repeat-order CM (private domain return rate = r * 0.55, fee = 2%)
    const rRep = Math.min(0.95, r * 0.55);
    const retPerNetRepeat = rRep / (1 - rRep);
    const cmPerNetRepeatOrder = p.aov * (p.margin / 100 - 0.02) - 6 - retPerNetRepeat * 12;

    // Unit-cohort cumulative contribution per net buyer over ages 1..6 (exact dip-and-stay recovery)
    const repeatOrders = Math.max(0, Number(p.repeatOrders) || 0);
    const ageWeights = [0.32, 0.24, 0.17, 0.12, 0.09, 0.06];
    let cumPerBuyer = cmPerNetBuyerFirst;
    const firstOrderCovers = cumPerBuyer >= trueNetCac;
    let paybackMonth = null;
    for (let m = 1; m <= 6; m++) {
      cumPerBuyer += repeatOrders * ageWeights[m - 1] * cmPerNetRepeatOrder;
      if (!firstOrderCovers) {
        if (cumPerBuyer < trueNetCac) paybackMonth = null;
        else if (paybackMonth === null) paybackMonth = m;
      }
    }
    const paybackKind = firstOrderCovers ? 'positive_from_start' : (paybackMonth !== null ? 'recovered' : 'unrecovered');
    const ltv6 = cumPerBuyer;
    const ltvCac = ltv6 / trueNetCac;

    // Reverse breakeven: net repeat orders per net buyer needed over 6 months (unbounded >= 0, or null if repeat margin <= 0)
    let neededRepeatOrders = 0;
    if (!firstOrderCovers) {
      neededRepeatOrders = cmPerNetRepeatOrder > 0 ? (trueNetCac - cmPerNetBuyerFirst) / cmPerNetRepeatOrder : null;
    }
    return {
      spend, grossGmv, netGmv, returnVal: grossGmv - netGmv, cogs, platformFee, returnLoss: returnLoss + fulfill,
      cmFirst, firstOrderNet, cmPerNetBuyerFirst, cmPerNetRepeatOrder,
      grossRoas, netRoas, trueNetCac, ltv6, ltvCac, paybackMonth, paybackKind, neededRepeatOrders
    };
  }

  function evalInventory(p) {
    // Hardened: lagged AR, signed NWC (never clamped to 0), midpoint avg inventory, Horizon GMROI (no fake 2x annualization)
    const price = 148;
    const qty = p.orderQty;
    const orderVal = qty * p.unitCost;
    const prepay = orderVal * (p.prepayPct / 100);
    const tail = orderVal - prepay;
    const arDays = 15; // D=30 -> q=0, f=0.5 (reconciles with lagged AR formula)
    const baseDemand = [0, 1500, 2100, 1600, 600, 200].map(d => Math.round(d * (p.demandRate / 100)));
    let stock = 0;
    let inTransitPrepay = 0;
    let ap = 0;
    let peakWc = Number.NEGATIVE_INFINITY;
    let peakPeriod = 1;
    let totalGrossMargin = 0;
    let totalClearLoss = 0;
    let sumMidInvVal = 0;
    const revs = [];
    const series = [];
    for (let m = 1; m <= 6; m++) {
      if (m === 1) inTransitPrepay = prepay;
      if (m === 2) { stock += qty; inTransitPrepay = 0; ap = tail; }
      if (m === 3) { ap = 0; }
      const postReceiptVal = stock * p.unitCost;
      const sold = Math.min(stock, baseDemand[m - 1]);
      stock -= sold;
      let cleared = 0;
      if (m === 6 && stock > 0) { cleared = stock; stock = 0; }
      const normalRev = sold * price;
      const clearPrice = price * (1 - p.clearDisc / 100);
      const clearRev = cleared * clearPrice;
      const totalRev = normalRev + clearRev;
      revs.push(totalRev);
      const gm = (normalRev - sold * p.unitCost) + (clearRev - cleared * p.unitCost);
      totalGrossMargin += gm;
      if (cleared > 0) totalClearLoss += cleared * Math.max(0, p.unitCost - clearPrice);
      const invVal = stock * p.unitCost;
      sumMidInvVal += (postReceiptVal + invVal) / 2;
      // Multi-period lagged AR (q=floor(arDays/30), f=(arDays%30)/30)
      const q = Math.floor(arDays / 30);
      const f = (arDays % 30) / 30;
      let ar = 0;
      for (let k = 0; k < q; k++) ar += revs[m - 1 - k] || 0;
      ar += f * (revs[m - 1 - q] || 0);
      const wc = invVal + inTransitPrepay + ar - ap; // signed NWC!
      if (wc > peakWc) { peakWc = wc; peakPeriod = m; }
      series.push({ t: m, invVal, prepay: inTransitPrepay, ar, ap, wc, stock });
    }
    const avgInvVal = sumMidInvVal / 6;
    const horizonGmroi = avgInvVal > 0 ? totalGrossMargin / avgInvVal : null;
    const leftoverUnits = Math.max(0, qty - baseDemand.reduce((a, b) => a + b, 0));
    const peakFundingNeed = Math.max(0, peakWc);
    const overLimit = peakWc > p.wcLimit;
    return { series, peakWc, peakFundingNeed, peakPeriod, horizonGmroi, totalGrossMargin, totalClearLoss, leftoverUnits, overLimit };
  }

  function evalPricing(p) {
    // Hardened: unifying closed-form Shortfall / (m_inc * Q_base), real min commission floor, exact discriminated status
    const baseUnits = 1500;
    const packFee = 3;
    const floor = p.minCommFloor !== undefined ? p.minCommFloor : 4.5;
    const baseUnitCm = p.listPrice - p.cogs;
    const baseTotalCm = baseUnits * baseUnitCm;

    const migrated = Math.round(baseUnits * (p.cannibPct / 100));
    const fullPriceUnits = baseUnits - migrated;
    const newPromoUnits = Math.round(baseUnits * (p.newLiftPct / 100));
    const promoUnits = migrated + newPromoUnits;

    const promoPocket = p.listPrice * (1 - p.promoDisc / 100);
    const promoComm = Math.max(promoPocket * (p.commRate / 100), floor);
    const promoUnitCm = promoPocket - promoComm - packFee - p.cogs;

    const cmPreLift = fullPriceUnits * baseUnitCm + migrated * promoUnitCm;
    const shortfall = baseTotalCm - cmPreLift;
    const totalCm = cmPreLift + newPromoUnits * promoUnitCm;
    const cmDelta = totalCm - baseTotalCm;
    const cannibDrag = migrated * (baseUnitCm - promoUnitCm);
    const totalPocketRev = fullPriceUnits * p.listPrice + promoUnits * promoPocket;
    const blendedMargin = totalPocketRev > 0 ? (totalCm / totalPocketRev) * 100 : null;

    let breakevenStatus = 'achievable';
    let breakevenLiftPct = null;
    if (shortfall <= 0) {
      breakevenStatus = 'already_accretive';
      breakevenLiftPct = 0;
    } else if (promoUnitCm <= 0) {
      breakevenStatus = 'unachievable_negative_margin';
      breakevenLiftPct = null;
    } else {
      breakevenLiftPct = (shortfall / (promoUnitCm * baseUnits)) * 100;
    }
    return {
      baseUnitCm, baseTotalCm, promoPocket, promoComm, packFee, promoUnitCm,
      migrated, fullPriceUnits, promoUnits, totalCm, cmDelta, cannibDrag,
      blendedMargin, breakevenStatus, breakevenLiftPct
    };
  }

  /* ---------- 4. Zero-Dep Inline SVG Chart Builders ---------- */
  function svgWaterfall(items) {
    const w = 520, h = 195, padL = 14, padR = 14, padT = 24, padB = 34;
    const vals = items.map(i => Math.abs(i.val));
    const maxV = Math.max(1, ...vals);
    const minVal = Math.min(0, ...items.map(i => i.val));
    const span = maxV - minVal || 1;
    const plotH = h - padT - padB;
    const zeroY = padT + (maxV / span) * plotH;
    const colW = (w - padL - padR) / items.length;
    let running = 0;
    let bars = `<line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${w - padR}" y2="${zeroY.toFixed(1)}" stroke="var(--border-strong)" stroke-dasharray="3 3" />`;
    items.forEach((it, idx) => {
      const x = padL + idx * colW + colW * 0.16;
      const bw = colW * 0.68;
      let y1, y2, fill;
      if (it.kind === 'total') {
        y1 = zeroY - (Math.max(0, it.val) / span) * plotH;
        y2 = zeroY - (Math.min(0, it.val) / span) * plotH;
        fill = it.val >= 0 ? 'var(--ok)' : 'var(--danger)';
      } else {
        const start = running;
        const end = running + it.val;
        running = end;
        y1 = zeroY - (Math.max(start, end) / span) * plotH;
        y2 = zeroY - (Math.min(start, end) / span) * plotH;
        fill = it.val >= 0 ? 'var(--accent)' : 'var(--warn)';
        if (it.kind === 'neg-danger') fill = 'var(--danger)';
      }
      const bh = Math.max(3, y2 - y1);
      const valText = (it.val >= 0 && it.kind !== 'total' ? '+' : '') + (Math.abs(it.val) >= 1000 ? fmtWan(it.val) : '¥' + it.val.toFixed(1));
      bars += `<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${fill}" opacity="0.9" />`;
      bars += `<text x="${(x + bw / 2).toFixed(1)}" y="${Math.max(13, y1 - 5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--ink)">${valText}</text>`;
      bars += `<text x="${(x + bw / 2).toFixed(1)}" y="${h - 11}" text-anchor="middle" font-size="10.5" fill="var(--ink-2)">${it.label}</text>`;
    });
    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img">${bars}</svg>`;
  }

  function svgLineWithThreshold(points, threshold, thresholdLabel, unitFmt) {
    const w = 520, h = 195, padL = 52, padR = 16, padT = 22, padB = 30;
    const ys = points.map(p => p.y).concat([threshold, 0]);
    const maxY = Math.max(...ys) * 1.12 || 1;
    const minY = Math.min(...ys, 0) * 1.12;
    const span = maxY - minY || 1;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    const toX = i => padL + (i / Math.max(1, points.length - 1)) * plotW;
    const toY = v => padT + ((maxY - v) / span) * plotH;
    const thY = toY(threshold);
    const zY = toY(0);
    let pathD = '';
    points.forEach((pt, i) => { pathD += (i === 0 ? 'M' : 'L') + `${toX(i).toFixed(1)},${toY(pt.y).toFixed(1)} `; });
    let dots = '';
    points.forEach((pt, i) => {
      const cx = toX(i), cy = toY(pt.y);
      const col = pt.y < threshold ? 'var(--danger)' : 'var(--accent)';
      dots += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4" fill="${col}" stroke="var(--surface)" stroke-width="1.5" />`;
      if (i % Math.max(1, Math.floor(points.length / 6)) === 0 || i === points.length - 1) {
        dots += `<text x="${cx.toFixed(1)}" y="${h - 9}" text-anchor="middle" font-size="10.5" fill="var(--ink-3)">${pt.x}</text>`;
      }
    });
    const dangerBand = `<rect x="${padL}" y="${thY.toFixed(1)}" width="${plotW}" height="${Math.max(0, padT + plotH - thY).toFixed(1)}" fill="var(--danger)" opacity="0.08" />`;
    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img">
      ${dangerBand}
      <line x1="${padL}" y1="${zY.toFixed(1)}" x2="${w - padR}" y2="${zY.toFixed(1)}" stroke="var(--border-strong)" />
      <line x1="${padL}" y1="${thY.toFixed(1)}" x2="${w - padR}" y2="${thY.toFixed(1)}" stroke="var(--danger)" stroke-dasharray="5 4" stroke-width="1.5" />
      <text x="${w - padR}" y="${(thY - 5).toFixed(1)}" text-anchor="end" font-size="10.5" font-weight="700" fill="var(--danger)">${thresholdLabel}: ${unitFmt(threshold)}</text>
      <text x="${padL - 6}" y="${(padT + 8).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--ink-3)">${unitFmt(maxY)}</text>
      <text x="${padL - 6}" y="${(zY + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--ink-3)">0</text>
      <path d="${pathD}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linejoin="round" />
      ${dots}
    </svg>`;
  }

  function svgStackedWc(series, limit) {
    const w = 520, h = 195, padL = 52, padR = 16, padT = 22, padB = 30;
    const vals = series.map(s => s.wc).concat([limit, 0]);
    const maxY = Math.max(...vals, 10000) * 1.12;
    const minY = Math.min(...vals, 0) * 1.12;
    const span = maxY - minY || 1;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    const colW = plotW / series.length;
    const toY = v => padT + ((maxY - v) / span) * plotH;
    const zeroY = toY(0);
    const limY = toY(limit);
    let bars = `<line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${w - padR}" y2="${zeroY.toFixed(1)}" stroke="var(--border-strong)" />`;
    series.forEach((s, i) => {
      const x = padL + i * colW + colW * 0.2;
      const bw = colW * 0.6;
      const yTop = toY(Math.max(0, s.wc));
      const yBot = toY(Math.min(0, s.wc));
      const barH = Math.max(2, yBot - yTop);
      const col = s.wc > limit ? 'var(--danger)' : s.wc < 0 ? 'var(--ok)' : 'var(--accent)';
      bars += `<rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${bw.toFixed(1)}" height="${barH.toFixed(1)}" rx="4" fill="${col}" opacity="0.88" />`;
      bars += `<text x="${(x + bw / 2).toFixed(1)}" y="${Math.max(13, yTop - 5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--ink)">${fmtWan(s.wc)}</text>`;
      bars += `<text x="${(x + bw / 2).toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="10.5" fill="var(--ink-2)">M${s.t}</text>`;
    });
    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img">
      <line x1="${padL}" y1="${limY.toFixed(1)}" x2="${w - padR}" y2="${limY.toFixed(1)}" stroke="var(--danger)" stroke-dasharray="5 4" stroke-width="1.6" />
      <text x="${w - padR}" y="${(limY - 5).toFixed(1)}" text-anchor="end" font-size="10.5" font-weight="700" fill="var(--danger)">可用流动资金红线 ${fmtWan(limit)}</text>
      ${bars}
    </svg>`;
  }

  function svgWhatIfBar(r, cups) {
    const w = 520, h = 155, padL = 20, padR = 20;
    const maxC = Math.max(cups, r.breakevenCups, r.targetCups, 180) * 1.15;
    const toX = v => padL + (Math.min(v, maxC) / maxC) * (w - padL - padR);
    const curX = toX(cups), beX = toX(r.breakevenCups), tgX = toX(r.targetCups);
    const ok = cups >= r.targetCups;
    const mid = cups >= r.breakevenCups && !ok;
    const barCol = ok ? 'var(--ok)' : mid ? 'var(--warn)' : 'var(--danger)';
    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img">
      <rect x="${padL}" y="58" width="${w - padL - padR}" height="28" rx="8" fill="var(--surface-3)" />
      <rect x="${padL}" y="58" width="${Math.max(6, curX - padL).toFixed(1)}" height="28" rx="8" fill="${barCol}" opacity="0.9" />
      <line x1="${beX.toFixed(1)}" y1="40" x2="${beX.toFixed(1)}" y2="105" stroke="var(--danger)" stroke-width="2" stroke-dasharray="4 3" />
      <text x="${beX.toFixed(1)}" y="33" text-anchor="middle" font-size="11" font-weight="700" fill="var(--danger)">保本线 ${r.breakevenCups}杯/天</text>
      <line x1="${tgX.toFixed(1)}" y1="40" x2="${tgX.toFixed(1)}" y2="105" stroke="var(--ok)" stroke-width="2" stroke-dasharray="4 3" />
      <text x="${tgX.toFixed(1)}" y="122" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ok)">14个月回本线 ${r.targetCups}杯/天</text>
      <circle cx="${curX.toFixed(1)}" cy="72" r="7" fill="var(--ink)" stroke="#fff" stroke-width="2" />
      <text x="${curX.toFixed(1)}" y="142" text-anchor="middle" font-size="11.5" font-weight="800" fill="var(--ink)">当前测算：${cups} 杯/天</text>
    </svg>`;
  }

  /* ---------- 5. Interactive 5-Engine Sandbox Mount ---------- */
  function mountSandbox(containerId, opts) {
    const root = document.getElementById(containerId);
    if (!root) return null;
    let activeId = (opts && opts.initialEngine) || 'funnel-cohort';
    const state = {};
    Object.keys(ENGINES).forEach(k => { state[k] = Object.assign({}, ENGINES[k].defaults); });

    const SLIDER_SPECS = {
      'what-if': [
        { k: 'cups', label: '日均销量', min: 50, max: 240, step: 5, unit: '杯/天', ref: 'B-001', cond: false },
        { k: 'price', label: '单杯售价', min: 14, max: 42, step: 1, unit: '元', ref: 'B-002', cond: false },
        { k: 'margin', label: '毛利率', min: 45, max: 82, step: 1, unit: '%', ref: 'B-003', cond: true },
        { k: 'fixed', label: '月固定开支（房租+人工）', min: 25000, max: 75000, step: 1000, unit: '元/月', ref: 'B-004', cond: false }
      ],
      'multi-period-cashflow': [
        { k: 'revScale', label: '营收爬坡达成率', min: 65, max: 130, step: 5, unit: '%', ref: 'B-011', cond: true },
        { k: 'arDays', label: '应收账期（客户拖款天数）', min: 0, max: 90, step: 5, unit: '天', ref: 'B-014', cond: false },
        { k: 'capexScale', label: '装修/拓店 CapEx 倍率', min: 80, max: 140, step: 5, unit: '%', ref: 'B-012', cond: false },
        { k: 'safety', label: '保命现金安全垫红线', min: 50000, max: 350000, step: 25000, unit: '元', ref: 'FC-01', cond: false }
      ],
      'funnel-cohort': [
        { k: 'returnRate', label: '退货率（电商核心黑洞）', min: 10, max: 70, step: 1, unit: '%', ref: 'B-003', cond: false },
        { k: 'grossCac', label: '单单获客投放成本（毛 CAC）', min: 35, max: 140, step: 2, unit: '元', ref: 'B-004', cond: false },
        { k: 'repeatOrders', label: '6 个月人均净复购单数', min: 0, max: 1.8, step: 0.05, unit: '单/净客', ref: 'B-006', cond: true },
        { k: 'margin', label: '商品标称毛利率', min: 35, max: 78, step: 1, unit: '%', ref: 'B-002', cond: false }
      ],
      'inventory-working-capital': [
        { k: 'demandRate', label: '旺季真实销量达成率', min: 40, max: 120, step: 5, unit: '%', ref: 'B-021', cond: true },
        { k: 'prepayPct', label: '工厂预付款比例', min: 10, max: 70, step: 5, unit: '%', ref: 'B-023', cond: false },
        { k: 'clearDisc', label: '尾货清仓打折力度', min: 25, max: 75, step: 5, unit: '%折让', ref: 'B-025', cond: true },
        { k: 'wcLimit', label: '老板最多能拿出的流动资金', min: 200000, max: 650000, step: 20000, unit: '元', ref: 'FC-02', cond: false }
      ],
      'pricing-channel-mix': [
        { k: 'promoDisc', label: '团购折扣力度（75折=25%）', min: 5, max: 45, step: 1, unit: '%降价', ref: 'B-031', cond: false },
        { k: 'commRate', label: '美团/抖音抽佣（保底 ¥4.5）', min: 5, max: 30, step: 1, unit: '%', ref: 'B-032', cond: false },
        { k: 'cannibPct', label: '正价老客被洗去团购比例', min: 0, max: 80, step: 5, unit: '%', ref: 'B-034', cond: true },
        { k: 'newLiftPct', label: '活动实际带来新客增量', min: 0, max: 120, step: 5, unit: '%', ref: 'B-035', cond: true }
      ]
    };

    function render() {
      const eng = ENGINES[activeId];
      const p = state[activeId];
      let kpis = [], chartHtml = '', bannerHtml = '';

      if (activeId === 'what-if') {
        const r = evalWhatIf(p);
        const okPayback = r.paybackMonths !== null && r.paybackMonths <= 14;
        kpis = [
          { label: '保本最低日销量', val: r.breakevenCups + ' 杯/天', sub: p.cups >= r.breakevenCups ? '当前覆盖固定成本' : '低于保本线，开一天亏一天', tone: p.cups >= r.breakevenCups ? 'ok' : 'danger' },
          { label: '静态回本周期', val: r.paybackMonths ? r.paybackMonths.toFixed(1) + ' 个月' : '无法回本', sub: '目标 14 个月回本线需 ' + r.targetCups + ' 杯/天', tone: okPayback ? 'ok' : r.paybackMonths ? 'warn' : 'danger' },
          { label: '扣固定成本月净利', val: fmtWan(r.netMonthly), sub: '单杯毛利 ¥' + r.unitContrib.toFixed(1), tone: r.netMonthly > 0 ? 'ok' : 'danger' }
        ];
        chartHtml = svgWhatIfBar(r, p.cups);
        bannerHtml = okPayback
          ? `<div class="callout callout-ok"><strong>结论安全：</strong>按日销 ${p.cups} 杯测算，${r.paybackMonths.toFixed(1)} 个月回本，满足 14 个月目标。</div>`
          : `<div class="callout callout-danger"><strong>回本红警：</strong>${r.paybackMonths ? `当前需 ${r.paybackMonths.toFixed(1)} 个月回本（超 14 个月红线），日销量必须守住 ${r.targetCups} 杯以上。` : `月净利为负（${fmtWan(r.netMonthly)}），开店即持续失血，不可直接投建！`}</div>`;
      } else if (activeId === 'multi-period-cashflow') {
        const r = evalCashflow(p);
        kpis = [
          { label: '12 个月最低现金谷底', val: fmtWan(r.minCash), sub: `出现在第 ${r.troughMonth} 个月`, tone: r.minCash < 0 ? 'danger' : r.minCash < p.safety ? 'warn' : 'ok' },
          { label: '距安全垫峰值缺口', val: fmtWan(r.peakFunding), sub: `安全垫红线 ${fmtWan(p.safety)}`, tone: r.peakFunding > 0 ? 'danger' : 'ok' },
          { label: '12 期累计经营利润 EBITDA', val: fmtWan(r.cumProfit), sub: r.paybackKind === 'recovered' ? `第 ${r.paybackMonth} 期回到期初现金` : r.paybackKind === 'positive_from_start' ? '期初即净流入' : '12 期尚未回正', tone: r.cumProfit > 0 ? 'ok' : 'danger' }
        ];
        chartHtml = svgLineWithThreshold(r.series.map(s => ({ x: 'M' + s.t, y: s.cash })), p.safety, '安全垫红线', fmtWan);
        bannerHtml = r.profitButStrained
          ? `<div class="callout callout-danger"><strong>典型陷阱 · 账面盈利但资金断链！</strong>12 个月经营利润合计赚 ${fmtWan(r.cumProfit)}，但因前 4 个月集中拓店 CapEx 与 ${p.arDays} 天账期，第 ${r.troughMonth} 个月现金跌至 ${fmtWan(r.minCash)}，需额外备足 ${fmtWan(r.peakFunding)} 过冬资金！</div>`
          : `<div class="callout callout-ok"><strong>资金链安全：</strong>12 个月最低现金 ${fmtWan(r.minCash)} 始终守在安全垫（${fmtWan(p.safety)}）之上。</div>`;
      } else if (activeId === 'funnel-cohort') {
        const r = evalFunnel(p);
        const pbText = r.paybackKind === 'positive_from_start' ? '首单即回本' : r.paybackKind === 'recovered' ? `第 ${r.paybackMonth} 个月回本` : '6 个月未回本';
        const needText = r.neededRepeatOrders === 0 ? '首单已覆盖' : r.neededRepeatOrders === null ? '复购负毛利无法回本' : `倒推保本需人均复购 ${r.neededRepeatOrders.toFixed(2)} 单`;
        kpis = [
          { label: '退货后真实净 CAC', val: '¥' + r.trueNetCac.toFixed(0), sub: `表面毛 CAC ¥${p.grossCac}，${p.returnRate}% 退货使其翻 ${(1 / (1 - p.returnRate / 100)).toFixed(2)} 倍`, tone: r.paybackKind === 'unrecovered' ? 'danger' : 'warn' },
          { label: '表面 ROAS → 首单净 ROAS', val: `${r.grossRoas.toFixed(2)} → ${r.netRoas.toFixed(2)}`, sub: `投 10 万首单真净利 ${fmtWan(r.firstOrderNet)}`, tone: r.firstOrderNet >= 0 ? 'ok' : 'danger' },
          { label: '6 个月单位队列回本', val: pbText, sub: `LTV/CAC = ${r.ltvCac.toFixed(2)} · ${needText}`, tone: r.paybackKind !== 'unrecovered' ? 'ok' : 'danger' }
        ];
        chartHtml = svgWaterfall([
          { label: '表面GMV', val: r.grossGmv, kind: 'pos' },
          { label: '退货扣减', val: -r.returnVal, kind: 'neg-danger' },
          { label: '货本COGS', val: -r.cogs, kind: 'neg' },
          { label: '扣点+退损', val: -(r.platformFee + r.returnLoss), kind: 'neg' },
          { label: '投流花费', val: -r.spend, kind: 'neg-danger' },
          { label: '首单真净利', val: r.firstOrderNet, kind: 'total' }
        ]);
        bannerHtml = r.paybackKind === 'unrecovered'
          ? `<div class="callout callout-danger"><strong>虚胖 GMV 警报：</strong>虽然表面 ROAS 有 ${r.grossRoas.toFixed(2)}，但 ${p.returnRate}% 退货率导致每投 10 万首单即实亏 ${fmtWan(Math.abs(r.firstOrderNet))}，按人均复购 ${p.repeatOrders.toFixed(2)} 单 6 个月仍未回本（${needText}）。</div>`
          : `<div class="callout callout-ok"><strong>单位队列跑通：</strong>每净客 6 个月累计贡献 ¥${r.ltv6.toFixed(0)} 覆盖真实净 CAC（¥${r.trueNetCac.toFixed(0)}），${pbText}。</div>`;
      } else if (activeId === 'inventory-working-capital') {
        const r = evalInventory(p);
        kpis = [
          { label: '带符号峰值压款资金', val: fmtWan(r.peakWc), sub: `出现在第 ${r.peakPeriod} 月（红线 ${fmtWan(p.wcLimit)}）`, tone: r.overLimit ? 'danger' : 'ok' },
          { label: '周期 GMROI（6 个月）', val: r.horizonGmroi !== null ? r.horizonGmroi.toFixed(2) + 'x' : '—', sub: `6 个月商品净毛利 ${fmtWan(r.totalGrossMargin)}（不虚夸年化）`, tone: r.horizonGmroi >= 1.5 ? 'ok' : r.horizonGmroi >= 0.8 ? 'warn' : 'danger' },
          { label: '尾货积压与清仓亏', val: r.leftoverUnits + ' 件', sub: `清仓直亏 ${fmtWan(r.totalClearLoss)}`, tone: r.leftoverUnits > 800 ? 'danger' : r.leftoverUnits > 0 ? 'warn' : 'ok' }
        ];
        chartHtml = svgStackedWc(r.series, p.wcLimit);
        bannerHtml = r.overLimit
          ? `<div class="callout callout-danger"><strong>压货爆仓红警：</strong>备货 ${p.orderQty} 件 + ${p.prepayPct}% 预付，在第 ${r.peakPeriod} 月压死 ${fmtWan(r.peakWc)} 流动资金，超出资金红线 ${fmtWan(r.peakWc - p.wcLimit)}；若销量仅达 ${p.demandRate}%，季末还将积压 ${r.leftoverUnits} 件尾货！</div>`
          : `<div class="callout callout-ok"><strong>资金周转可控：</strong>峰值压款 ${fmtWan(r.peakWc)} 在流动资金红线内，6 个月周期 GMROI 达 ${r.horizonGmroi ? r.horizonGmroi.toFixed(2) + 'x' : '—'}。</div>`;
      } else {
        const r = evalPricing(p);
        const negUnit = r.breakevenStatus === 'unachievable_negative_margin';
        const acc = r.breakevenStatus === 'already_accretive';
        kpis = [
          { label: '精确保本新客销量涨幅', val: negUnit ? '越卖越亏（无法保本）' : acc ? '无需涨量（已增厚）' : '+' + r.breakevenLiftPct.toFixed(1) + '%', sub: `当前设定拉新涨幅 +${p.newLiftPct}%（不随猜数漂移）`, tone: negUnit || (!acc && p.newLiftPct < r.breakevenLiftPct) ? 'danger' : 'ok' },
          { label: '有向老客分流侵蚀额', val: fmtWan(r.cannibDrag), sub: `${r.migrated} 单正价老客转买团购券`, tone: r.cannibDrag > 15000 ? 'warn' : 'ok' },
          { label: '活动后月净贡献变化', val: (r.cmDelta >= 0 ? '+' : '') + fmtWan(r.cmDelta), sub: `团购单均净利 ¥${r.promoUnitCm.toFixed(1)}（正价 ¥${r.baseUnitCm.toFixed(0)}）`, tone: r.cmDelta >= 0 ? 'ok' : 'danger' }
        ];
        chartHtml = svgWaterfall([
          { label: '正价标价', val: p.listPrice, kind: 'pos' },
          { label: '团购降价', val: -(p.listPrice - r.promoPocket), kind: 'neg' },
          { label: '平台抽佣', val: -r.promoComm, kind: 'neg-danger' },
          { label: '打包+食材', val: -(p.cogs + r.packFee), kind: 'neg' },
          { label: '单单真净利', val: r.promoUnitCm, kind: 'total' }
        ]);
        bannerHtml = negUnit
          ? `<div class="callout callout-danger"><strong>倒贴红警！</strong>折后到手 ¥${r.promoPocket.toFixed(1)}，扣掉 ¥${r.promoComm.toFixed(1)} 抽佣和 ¥${p.cogs + r.packFee} 食材打包，<strong>每卖一单倒贴 ¥${Math.abs(r.promoUnitCm).toFixed(1)}</strong>，绝对不可上线！</div>`
          : r.cmDelta < 0
            ? `<div class="callout callout-warn"><strong>白忙活提醒：</strong>因 ${p.cannibPct}% 老客被洗到团购，新客销量必须暴涨 <strong>+${r.breakevenLiftPct.toFixed(1)}%</strong> 才保平；按你预计的 +${p.newLiftPct}% 反而少赚 ${fmtWan(Math.abs(r.cmDelta))}。</div>`
            : `<div class="callout callout-ok"><strong>促销划算：</strong>拉新增量（+${p.newLiftPct}%）跑赢了保本线（+${r.breakevenLiftPct.toFixed(1)}%），月净贡献净增 ${fmtWan(r.cmDelta)}。</div>`;
      }

      const pillsHtml = Object.keys(ENGINES).map(id => {
        const e = ENGINES[id];
        return `<button type="button" class="pill-btn ${id === activeId ? 'is-active' : ''}" data-pick-engine="${id}">${e.title} <span class="small" style="opacity:.72">${e.badge}</span></button>`;
      }).join('');

      const slidersHtml = SLIDER_SPECS[activeId].map(s => {
        const cur = p[s.k];
        return `<div class="slider-row">
          <div class="slider-head">
            <label>${s.label} <span class="b-chip ${s.cond ? 'is-cond' : 'is-ok'}" title="${s.cond ? '暂估假设（conditional），落地前须验证' : '老板/账本已确认依据'}">${s.ref}${s.cond ? ' 暂估' : ''}</span></label>
            <span class="slider-val-group">
              <input class="num-input" type="number" data-num="${s.k}" min="${s.min}" max="${s.max}" step="${s.step}" value="${cur}" />
              <span class="small muted">${s.unit}</span>
            </span>
          </div>
          <input class="range-input" type="range" data-range="${s.k}" min="${s.min}" max="${s.max}" step="${s.step}" value="${cur}" />
          <div class="slider-hint"><span>${s.min} ${s.unit}</span><span>基准 ${eng.defaults[s.k]}</span><span>${s.max} ${s.unit}</span></div>
        </div>`;
      }).join('');

      root.innerHTML = `
        <div class="pill-bar">${pillsHtml}</div>
        <div class="card mt-12" data-dsh-slot="SlotFactory bizsim.studio.lab.host -> bizsim.studio.lab [key=${eng.id}, scope=root]">
          <div class="flex-between">
            <div>
              <div class="flex-row">
                <span class="tag tag-accent mono">${eng.id}</span>
                <span class="tag tag-teal">程序实时验算 &lt;16ms</span>
                <span class="tag">只读内存试算 · 不改原账本 (R-037)</span>
              </div>
              <h3 class="mt-8" style="font-size:17px">${eng.specimenTitle}</h3>
              <p class="small muted mb-0">${eng.bossQuestion}</p>
            </div>
            <div class="flex-row">
              <button type="button" class="btn btn-danger btn-sm" data-act="stress">${eng.stressLabel}</button>
              <button type="button" class="btn btn-sm" data-act="reset">重置基准</button>
            </div>
          </div>

          <div class="kpi-grid mt-12">
            ${kpis.map(k => `<div class="kpi-box tone-${k.tone}">
              <div class="kpi-label"><span>${k.label}</span></div>
              <div class="kpi-val">${k.val}</div>
              <div class="kpi-sub">${k.sub}</div>
            </div>`).join('')}
          </div>

          <div class="mt-12">${bannerHtml}</div>

          <div class="chart-box mt-12">
            <div class="chart-title">
              <span>可视化账本结构（零外部图表库 · 原生 SVG + --dsw-* Token）</span>
              <span class="mono small muted">${eng.artifactFile}</span>
            </div>
            ${chartHtml}
          </div>

          <div class="slider-list mt-12">${slidersHtml}</div>

          ${opts && opts.showDraftButton ? `
            <div class="flex-between mt-16" style="padding-top:12px;border-top:1px solid var(--border)">
              <span class="small muted">拖完滑块不会静默改写 state.json；确认要用这组压力参数，点右侧按钮带回对话触发正式重跑（Iteration N+1）。</span>
              <button type="button" class="btn btn-primary btn-sm" data-act="draft">带这组参数回对话让 Lead 正式复算 ↗</button>
            </div>
            <div id="${containerId}-draft-out" class="mt-12"></div>
          ` : ''}
        </div>
      `;

      root.querySelectorAll('[data-pick-engine]').forEach(btn => {
        btn.addEventListener('click', () => { activeId = btn.getAttribute('data-pick-engine'); render(); });
      });
      root.querySelector('[data-act="stress"]').addEventListener('click', () => {
        state[activeId] = Object.assign({}, ENGINES[activeId].stress);
        render();
      });
      root.querySelector('[data-act="reset"]').addEventListener('click', () => {
        state[activeId] = Object.assign({}, ENGINES[activeId].defaults);
        render();
      });
      root.querySelectorAll('[data-range],[data-num]').forEach(inp => {
        inp.addEventListener('input', () => {
          const key = inp.getAttribute('data-range') || inp.getAttribute('data-num');
          const v = Number(inp.value);
          if (Number.isFinite(v)) { state[activeId][key] = v; render(); }
        });
      });
      const draftBtn = root.querySelector('[data-act="draft"]');
      if (draftBtn) {
        draftBtn.addEventListener('click', () => {
          const out = document.getElementById(containerId + '-draft-out');
          const summary = SLIDER_SPECS[activeId].map(s => `${s.label}(${s.ref})=${state[activeId][s.k]}${s.unit}`).join('，');
          out.innerHTML = `<div class="callout callout-accent">
            <strong>已填入原生对话框草稿（未自动发送，由你确认发出）：</strong><br />
            <span class="mono" style="font-size:12px">「请基于引擎 ${activeId}，按我刚拉出的压力参数重跑一轮正式推演：${summary}，更新情景矩阵和红队止损线。」</span>
          </div>`;
        });
      }
    }

    render();
    return { setEngine: id => { if (ENGINES[id]) { activeId = id; render(); } } };
  }

  window.BizSimProto = { initNavChrome, ENGINES, mountSandbox, evalWhatIf, evalCashflow, evalFunnel, evalInventory, evalPricing, fmtWan };
  document.addEventListener('DOMContentLoaded', initNavChrome);
})();
