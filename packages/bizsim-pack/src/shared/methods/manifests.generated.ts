/**
 * Auto-generated isomorphic simulation method manifests derived from
 * `packages/bizsim-pack/src/methods-specs/<id>/ENGINE.md` frontmatter.
 * Do not hand-edit; run `pnpm manifests:gen`. Zero `node:*` imports; zero SOP prose.
 */
import type { SimulationMethodManifest } from './types.ts'

export type { SimulationMethodManifest }

/** All registered simulation method manifests keyed by method ID. */
export const SIMULATION_METHOD_MANIFESTS: Readonly<Record<string, SimulationMethodManifest>> = {
  'funnel-cohort': {
    id: 'funnel-cohort',
    version: 1,
    skill_name: 'sim-funnel-cohort',
    status: 'core',
    title_zh: '投流获客与复购留存',
    title_en: 'Ad Funnel & Cohort Repurchase',
    boss_question_zh: '投流扣完退货到底赚不赚钱？靠复购第几个月能回本？',
    boss_question_en: 'After returns and platform fees, is paid acquisition truly profitable and when do cohorts pay back?',
    artifact_file: 'scenarios/funnel-cohort.json',
    schema_tag: 'bizsim-funnel-cohort/1',
    specimen_id: 'douyin-apparel-funnel',
    use_when: [
      '涉及抖音、小红书、美团或搜索等付费投流获客，且存在高退货率或平台扣点',
      '核心争论是“首单亏损靠后续复购或私域留存回本”是否成立，需要辨别虚胖 GMV 与真利润',
    ],
    avoid_when: [
      '仅做静态单店保本测算、无按月留存衰减（改用 what-if）',
      '核心瓶颈是扩店 CapEx、房租人工或 3–60 期企业总现金断流（改用 multi-period-cashflow）',
      '核心瓶颈是起订量 MOQ、采购提前期与压货清仓（改用 inventory-working-capital）',
      '核心瓶颈是单期促销折扣、多渠道抽佣阶梯与老客分流（改用 pricing-channel-mix）',
    ],
    required_anchors: [
      '客单价 AOV (货币/单)',
      '标称毛利率 gross_margin 或单位成本 unit_cogs',
      '首单退货率 return_rate (0..1) 与单次退货逆向损耗',
      '投流月预算及获客口径 (CPC+CVR 或毛 CAC 二选一)',
      '分月留存率序列 retention_rates[] (首项为 1) 与复购客单',
    ],
    key_formulas: [
      'fc.blended_mer.v1',
      'fc.breakeven_repeat_orders_per_buyer.v1',
      'fc.cac_payback_month.v1',
      'fc.cumulative_marketing_cash.v1',
      'fc.first_order_net_profit.v1',
      'fc.first_order_net_roas.v1',
      'fc.ltv_cac_ratio.v1',
      'fc.peak_marketing_cash_dip.v1',
      'fc.true_net_cac.v1',
    ],
  },
  'inventory-working-capital': {
    id: 'inventory-working-capital',
    version: 1,
    skill_name: 'sim-inventory-working-capital',
    status: 'core',
    title_zh: '备货周转与压款',
    title_en: 'Inventory Turnover & Working Capital',
    boss_question_zh: '旺季备货加上 MOQ、预付和交期，最多压死多少资金？滞销清仓后到底赚不赚？',
    boss_question_en: 'With MOQ, prepayments, lead times, and clearance risk, what is peak working capital tied and horizon GMROI?',
    artifact_file: 'scenarios/inventory-wc.json',
    schema_tag: 'bizsim-inventory-wc/1',
    specimen_id: 'seasonal-goods-inventory',
    use_when: [
      '贸易、批零、电商备货或小厂生产，存在起订量 MOQ、采购提前期与供应商预付/账期',
      '核心担心“账面盈利但钱全压在库存和预付款里”或旺季滞销清仓蚀穿全年利润',
    ],
    avoid_when: [
      '仅做单期静态单店保本测算（改用 what-if）',
      '核心关注多店 CapEx 与企业级固定开支总现金链（改用 multi-period-cashflow）',
      '核心关注投流获客成本、高退货率与分月复购留存（改用 funnel-cohort）',
      '核心关注单期团购满减抽佣与老客分流侵蚀（改用 pricing-channel-mix）',
    ],
    required_anchors: [
      '期初库存批次 opening_lots (数量、单位成本、期初账龄)',
      '采购起订量 moq_units、装箱倍数与交期 lead_time_periods',
      '预付比例 prepay_ratio、供应商账期 ap_credit_periods 与下游应收 ar_days (天)',
      '分期需求量、正价售价、下单量与清仓计划 (3..52 周或月)',
      '滞销账龄阈值 slow_moving_age_threshold_periods',
    ],
    key_formulas: [
      'inv.ccc_days.v1',
      'inv.dio_days.v1',
      'inv.ending_slow_moving_value.v1',
      'inv.horizon_gmroi.v1',
      'inv.net_merchandise_profit.v1',
      'inv.peak_capital_funding_need.v1',
      'inv.peak_working_capital_tied.v1',
      'inv.stockout_lost_margin.v1',
    ],
  },
  'multi-period-cashflow': {
    id: 'multi-period-cashflow',
    version: 1,
    skill_name: 'sim-multi-period-cashflow',
    status: 'core',
    title_zh: '多期现金流与资金谷底',
    title_en: 'Multi-Period Cashflow & TCO Trajectory',
    boss_question_zh: '扩店或爬坡未来 3–60 期现金最低跌到哪？会不会中途断流？总投入 TCO 是多少？',
    boss_question_en: 'Across 3–60 periods of ramp and CapEx, where is the cash trough, peak funding need, and TCO?',
    artifact_file: 'scenarios/timeseries.json',
    schema_tag: 'bizsim-timeseries/1',
    specimen_id: 'chain-expansion-cashflow',
    use_when: [
      '涉及 3–60 个月或季度的营收爬坡、分期 CapEx 拓店节奏与固定开支演进',
      '存在应收/应付账期滞后（AR/AP），核心担心“账面盈利但中途现金断流”或对比多策略 TCO',
    ],
    avoid_when: [
      '仅做单期静态单店保本测算（改用 what-if）',
      '核心拆解广告 CPC/CVR、退货损耗与月度老客队列复购（改用 funnel-cohort）',
      '核心拆解采购起订量 MOQ、交期与 FIFO 存货滞销清仓（改用 inventory-working-capital）',
      '核心拆解单期团购促销折扣、平台保底抽佣与老客分流（改用 pricing-channel-mix）',
    ],
    required_anchors: [
      '期初可用现金 opening_cash_basis_ref (货币)',
      '安全现金底线 safety_buffer_basis_ref (可选，货币)',
      '分期营收与毛利率或 COGS (3..60 期)',
      '分期固定支出与资本开支 CapEx (货币/期)',
      '应收账期 ar_days 与应付账期 ap_days (天)',
    ],
    key_formulas: [
      'cf.cash_trough_period.v1',
      'cf.cumulative_net_cash.v1',
      'cf.ending_cash.v1',
      'cf.min_cash.v1',
      'cf.payback_period.v1',
      'cf.peak_funding_need.v1',
      'cf.tco_total.v1',
    ],
  },
  'pricing-channel-mix': {
    id: 'pricing-channel-mix',
    version: 1,
    skill_name: 'sim-pricing-channel-mix',
    status: 'core',
    title_zh: '定价促销与渠道抽佣',
    title_en: 'Pricing, Promotions & Channel Mix',
    boss_question_zh: '上团购抽佣加满减还被洗走老客，销量得涨多少才保平不倒贴？',
    boss_question_en: 'After discounts, channel commissions, and cannibalization, how much incremental lift is needed to break even?',
    artifact_file: 'scenarios/pricing-mix.json',
    schema_tag: 'bizsim-pricing-mix/1',
    specimen_id: 'meituan-promo-mix',
    use_when: [
      '餐饮、美业或零售门店评估美团、抖音团购、满减券与多渠道多 SKU 抽佣阶梯',
      '核心担心“正价老客被低毛利团购洗走（分流侵蚀）”或保底抽佣导致卖得越多亏得越多',
    ],
    avoid_when: [
      '仅做单品稳态保本且无渠道分流或抽佣差异（改用 what-if）',
      '核心关注多期扩店 CapEx 与现金流谷底（改用 multi-period-cashflow）',
      '核心关注广告投流转化与跨月队列复购回本（改用 funnel-cohort）',
      '核心关注备货 MOQ、采购交期与压货清仓（改用 inventory-working-capital）',
    ],
    required_anchors: [
      '各 SKU × 渠道基准销量 base_units 与吊牌价 list_price',
      '折扣比例 discount_ratio、商家券与平台补贴口径',
      '渠道抽佣比例 commission_ratio、保底抽佣 min_commission_per_order 与计佣基数 (pocket|list)',
      '支付通道费率、履约成本与单位进货成本 unit_cogs',
      '有向老客分流迁移边 migrations[] (来源格 -> 去向格迁移量)',
    ],
    key_formulas: [
      'pm.blended_net_margin.v1',
      'pm.breakeven_volume_lift_ratio.v1',
      'pm.cannibalization_drag.v1',
      'pm.channel_fee_ratio.v1',
      'pm.contribution_delta_vs_base.v1',
      'pm.discount_leakage.v1',
      'pm.negative_margin_cell_count.v1',
      'pm.total_net_contribution.v1',
    ],
  },
  'what-if': {
    id: 'what-if',
    version: 2,
    skill_name: 'sim-what-if',
    status: 'core',
    title_zh: '统一因果 What-If 推演引擎',
    title_en: 'Unified Causal What-If Engine',
    boss_question_zh: '这个探索型计划最靠哪几个前提支撑？最坏情况会不会中途断流？保底底线在哪里？',
    boss_question_en: 'Which assumptions make or break this exploratory plan, where is the cash trough, and what threshold keeps it viable?',
    artifact_file: 'scenarios/model.json',
    schema_tag: 'bizsim-causal-what-if/2',
    specimen_id: 'cafe-payback',
    use_when: [
      '探索型 Business Plan（新消费扩张、AI/B2B SaaS 0→1、硬科技研发/产线转型、新渠道/新模式）统一因果推演',
      '同时支持单期（T=1）与 1..60 期动态存量-流量递推、敏感性排行、未知假设反向保底求解与固定种子不确定性区间',
      '兼容历史 what-if/1 静态单点单元经济公式（calc.*.v1）',
    ],
    avoid_when: [
      '需要多阶段投资/放弃/转向实物期权树（留待 T-039 decision-tree 触发）',
      '需要多方竞争对手动态博弈均衡推演（留待 T-040 wargame 触发）',
    ],
    required_anchors: [
      '可用资金/预算起点与固定支出 (ISO 币种 / 币种每期)',
      '关键驱动变量及其低/中/高不确定区间（WWHTBT 最致命 ≤3 个前提）',
      '时间粒度与推演跨度 (week / month / quarter / year, 1..60 期)',
      '跨期滞后或爬坡参数（如回款账期、爬坡月数、流失率 ratio/month）',
      '待反算的未知保底项（允许 missing 状态走 Goal-Seek，禁入正向计算）',
    ],
    key_formulas: [
      'calc.breakeven_daily_units.v1',
      'calc.cac.v1',
      'calc.causal_eval.v2',
      'calc.causal_goalseek.v2',
      'calc.causal_mc.v2',
      'calc.causal_tornado.v2',
      'calc.human_efficiency.v1',
      'calc.ltv.v1',
      'calc.revenue.v1',
      'calc.runway.v1',
      'calc.static_payback_months.v1',
      'calc.target_payback_daily_units.v1',
      'calc.unit_contribution_after_fixed.v1',
    ],
  },
}

/** Return one generated simulation method manifest by ID, or throw fail-closed when unknown. */
export function getSimulationMethodManifest(id: string): SimulationMethodManifest {
  if (!Object.hasOwn(SIMULATION_METHOD_MANIFESTS, id)) {
    throw new Error(`unknown simulation method manifest: ${id}`)
  }
  const found = SIMULATION_METHOD_MANIFESTS[id]
  if (!found) throw new Error(`unknown simulation method manifest: ${id}`)
  return found
}

/** Return all generated simulation method manifests sorted deterministically by ID. */
export function listSimulationMethodManifests(): readonly SimulationMethodManifest[] {
  return Object.keys(SIMULATION_METHOD_MANIFESTS)
    .sort((a, b) => a.localeCompare(b))
    .map(id => getSimulationMethodManifest(id))
}
