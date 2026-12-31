import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'vitest'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { validateBrief } from '../../../packages/bizsim-pack/src/lib/brief-core.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { runCaseCalculation } from '../../../packages/bizsim-pack/src/lib/methods/run-calc.ts'
import { getNodeSimulationMethod } from '../../../packages/bizsim-pack/src/lib/methods/registry.ts'
import { projectScenarioTables } from '../../../packages/bizsim-pack/src/lib/scenario-render.ts'
import { buildStudioDetail } from '../../../packages/bizsim-pack/src/cockpit/studio.ts'
import { isRegisteredFormulaId } from '../../../packages/bizsim-pack/src/shared/methods/registry.ts'
import {
  CAUSAL_WHAT_IF_FORMULA_IDS,
  CAUSAL_WHAT_IF_SCHEMA,
  auditCausalBlueprintOmissions,
  compileCausalModel,
  evaluateCausalCompiled,
  evaluateCausalWhatIfDocument,
  findCausalBlueprint,
  isCausalWhatIfDocument,
  isCausalWhatIfStudioPayload,
  projectCausalFormulaTableMarkdown,
  runCausalGoalSeek,
  runCausalMonteCarlo,
  runCausalTornado,
  type CausalNode,
  type CausalWhatIfDocument,
} from '../../../packages/bizsim-pack/src/shared/methods/what-if-causal.ts'
import { mutateState, readState, writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { freshRun, writeAssessment, writeBasis, writeScenarios } from '../../helpers/run.ts'

const BP1_CHAIN: CausalWhatIfDocument = {
  schema: CAUSAL_WHAT_IF_SCHEMA,
  blueprint: 'growth-ramp-cashflow',
  title_zh: '新消费连锁跨城扩张（3 店 → 10 店）',
  period_unit: 'month',
  horizon: 24,
  nodes: [
    { id: 'opening_cash', kind: 'input', label_zh: '期初账上可用资金', basis_ref: 'B-01', unit: 'CNY', status: 'usable', value: 4_500_000 },
    { id: 'init_stores', kind: 'input', label_zh: '现有成熟门店数', basis_ref: 'B-02', unit: 'store', status: 'usable', value: 3 },
    {
      id: 'open_schedule', kind: 'input', label_zh: '每月新开门店排期', basis_ref: 'B-03', unit: 'store/month',
      status: 'usable', schedule: { 1: 2, 2: 2, 3: 2, 4: 1 }, default_value: 0,
    },
    {
      id: 'capex_per_store', kind: 'input', label_zh: '单店装修与设备投入', basis_ref: 'B-04', unit: 'CNY/store',
      status: 'usable', value: 680_000, vital_lever: true, range: { min: 520_000, max: 880_000, step: 20_000 },
      dist: { kind: 'triangular', low: 560_000, mode: 680_000, high: 880_000 },
    },
    {
      id: 'mature_rev_per_store', kind: 'input', label_zh: '成熟单店月营收', basis_ref: 'B-05', unit: 'CNY/(store*month)',
      status: 'conditional', value: 200_000, vital_lever: true, range: { min: 130_000, max: 260_000, step: 5_000 },
      dist: { kind: 'triangular', low: 140_000, mode: 195_000, high: 250_000 },
    },
    {
      id: 'gross_margin', kind: 'input', label_zh: '门店综合毛利率', basis_ref: 'B-06', unit: 'ratio',
      status: 'usable', value: 0.62, vital_lever: true, range: { min: 0.52, max: 0.68, step: 0.01 },
      dist: { kind: 'triangular', low: 0.54, mode: 0.62, high: 0.67 },
    },
    {
      id: 'store_opex', kind: 'input', label_zh: '单店月固定房租人工', basis_ref: 'B-07', unit: 'CNY/(store*month)',
      status: 'usable', value: 82_000, vital_lever: true, range: { min: 68_000, max: 100_000, step: 2_000 },
      dist: { kind: 'triangular', low: 72_000, mode: 82_000, high: 98_000 },
    },
    { id: 'hq_opex', kind: 'input', label_zh: '总部督导月开销', basis_ref: 'B-08', unit: 'CNY/month', status: 'usable', value: 90_000 },
    { id: 'ramp_factor', kind: 'input', label_zh: '爬坡期门店折算系数', basis_ref: 'B-09', unit: 'ratio', status: 'conditional', value: 0.45 },
    { id: 'total_stores', kind: 'stock', label_zh: '在营总门店数', unit: 'store', init_input: 'init_stores', delta: 'open_schedule', floor: 0 },
    {
      id: 'newly_mature', kind: 'formula', label_zh: '爬坡2个月转成熟店数', unit: 'store/month',
      op: 'lag', target: 'open_schedule', lag_periods: 2, init_value: 0,
    },
    { id: 'mature_stores', kind: 'stock', label_zh: '已成熟门店数', unit: 'store', init_input: 'init_stores', delta: 'newly_mature', floor: 0 },
    { id: 'ramping_stores', kind: 'formula', label_zh: '爬坡期门店数', unit: 'store', op: 'sub', args: ['total_stores', 'mature_stores'] },
    { id: 'ramping_equiv', kind: 'formula', label_zh: '爬坡折算有效店数', unit: 'store', op: 'mul', args: ['ramping_stores', 'ramp_factor'] },
    { id: 'effective_stores', kind: 'formula', label_zh: '折算总产出店数', unit: 'store', op: 'add', args: ['mature_stores', 'ramping_equiv'] },
    { id: 'monthly_rev', kind: 'formula', label_zh: '月总营业额', unit: 'CNY/month', op: 'mul', args: ['effective_stores', 'mature_rev_per_store'] },
    { id: 'monthly_gp', kind: 'formula', label_zh: '月毛利额', unit: 'CNY/month', op: 'mul', args: ['monthly_rev', 'gross_margin'] },
    { id: 'total_store_opex', kind: 'formula', label_zh: '全店月房租人工', unit: 'CNY/month', op: 'mul', args: ['total_stores', 'store_opex'] },
    { id: 'operating_cf', kind: 'formula', label_zh: '月经营现金流', unit: 'CNY/month', op: 'sub', args: ['monthly_gp', 'total_store_opex'] },
    { id: 'operating_net', kind: 'formula', label_zh: '扣总部后月经营净额', unit: 'CNY/month', op: 'sub', args: ['operating_cf', 'hq_opex'] },
    { id: 'store_capex', kind: 'formula', label_zh: '当月开店建店投入', unit: 'CNY/month', op: 'mul', args: ['open_schedule', 'capex_per_store'] },
    { id: 'net_cash_flow', kind: 'formula', label_zh: '当月净现金变动', unit: 'CNY/month', op: 'sub', args: ['operating_net', 'store_capex'] },
    { id: 'ending_cash', kind: 'stock', label_zh: '月末可用现金余额', unit: 'CNY', init_input: 'opening_cash', delta: 'net_cash_flow', floor: null },
    { id: 'min_cash', kind: 'summary', label_zh: '24个月最低现金水位', unit: 'CNY', agg: 'min', target: 'ending_cash', is_headline: true },
    { id: 'ending_cash_24m', kind: 'summary', label_zh: '第24个月期末现金', unit: 'CNY', agg: 'ending', target: 'ending_cash', is_headline: true },
    { id: 'payback_months', kind: 'summary', label_zh: '扩店累计净流回本月', unit: 'months', agg: 'payback', target: 'net_cash_flow', is_headline: true },
  ],
  scenarios: [
    { id: 'aggressive_10', label_zh: '激进铺开', overrides: {} },
    { id: 'staged_pilot', label_zh: '先试点再扩', overrides: { open_schedule: { 1: 2, 2: 1, 10: 2, 11: 2 } } },
  ],
  tornado: { summary_id: 'min_cash', perturbation_pct: 0.2 },
  goal_seeks: [{ input_id: 'mature_rev_per_store', summary_id: 'min_cash', comparator: 'gte', target_value: 0, lo: 100_000, hi: 350_000 }],
  monte_carlo: {
    seed: 20261230, trials: 2000, headline_id: 'min_cash', success_comparator: 'gte',
    success_threshold: 0, trajectory_node_id: 'ending_cash',
  },
}

const BP2_SAAS: CausalWhatIfDocument = {
  schema: CAUSAL_WHAT_IF_SCHEMA,
  blueprint: 'subscription-cohort',
  title_zh: 'AI / B2B SaaS 0→1 新产品立项',
  period_unit: 'month',
  horizon: 24,
  nodes: [
    { id: 'seed_cash', kind: 'input', label_zh: '立项可用预算资金', basis_ref: 'B-01', unit: 'CNY', status: 'usable', value: 6_000_000 },
    { id: 'zero_cust', kind: 'input', label_zh: '初始付费客户数', basis_ref: 'B-02', unit: 'customer', status: 'usable', value: 0 },
    {
      id: 'new_cust_per_mo', kind: 'input', label_zh: '上线后月新增付费客户', basis_ref: 'B-03', unit: 'customer/month',
      status: 'conditional', value: 16, vital_lever: true, range: { min: 6, max: 28, step: 1 },
      dist: { kind: 'triangular', low: 7, mode: 15, high: 26 },
    },
    {
      id: 'churn_rate', kind: 'input', label_zh: '月客户流失率', basis_ref: 'B-04', unit: 'ratio/month',
      status: 'conditional', value: 0.05, vital_lever: true, range: { min: 0.015, max: 0.12, step: 0.005 },
      dist: { kind: 'triangular', low: 0.02, mode: 0.05, high: 0.11 },
    },
    {
      id: 'arpu', kind: 'input', label_zh: '单客户月订阅客单价', basis_ref: 'B-05', unit: 'CNY/(customer*month)',
      status: 'conditional', value: 3_600, vital_lever: true, range: { min: 1_800, max: 6_000, step: 200 },
      dist: { kind: 'triangular', low: 2_200, mode: 3_600, high: 5_400 },
    },
    {
      id: 'ai_token_cost', kind: 'input', label_zh: '单客户月算力成本', basis_ref: 'B-06', unit: 'CNY/(customer*month)',
      status: 'usable', value: 620, vital_lever: true, range: { min: 300, max: 1_200, step: 50 },
      dist: { kind: 'triangular', low: 400, mode: 620, high: 1_100 },
    },
    { id: 'opex_tier_small', kind: 'input', label_zh: '精简期团队费', basis_ref: 'B-07', unit: 'CNY/month', status: 'usable', value: 360_000 },
    { id: 'opex_tier_mid', kind: 'input', label_zh: '增长期团队费', basis_ref: 'B-08', unit: 'CNY/month', status: 'usable', value: 520_000 },
    { id: 'opex_tier_large', kind: 'input', label_zh: '规模化团队费', basis_ref: 'B-09', unit: 'CNY/month', status: 'usable', value: 760_000 },
    { id: 'zero_new', kind: 'input', label_zh: '研发期零新增', basis_ref: 'B-10', unit: 'customer/month', status: 'usable', value: 0 },
    { id: 'active_customers', kind: 'stock', label_zh: '月末在网客户池', unit: 'customer', init_input: 'zero_cust', delta: 'net_cust_change', floor: 0 },
    { id: 'prev_customers', kind: 'formula', label_zh: '月初在网客户数', unit: 'customer', op: 'prev', target: 'active_customers' },
    { id: 'churned_customers', kind: 'formula', label_zh: '当月流失客户数', unit: 'customer/month', op: 'mul', args: ['prev_customers', 'churn_rate'] },
    {
      id: 'gross_new_cust', kind: 'formula', label_zh: '当月新增付费客户', unit: 'customer/month',
      op: 'if_period_gte', period_threshold: 7, args: ['new_cust_per_mo', 'zero_new'],
    },
    { id: 'net_cust_change', kind: 'formula', label_zh: '当月客户净增', unit: 'customer/month', op: 'sub', args: ['gross_new_cust', 'churned_customers'] },
    { id: 'mrr', kind: 'formula', label_zh: '月经常性收入(MRR)', unit: 'CNY/month', op: 'mul', args: ['active_customers', 'arpu'] },
    { id: 'ai_cost_total', kind: 'formula', label_zh: '月算力可变总成本', unit: 'CNY/month', op: 'mul', args: ['active_customers', 'ai_token_cost'] },
    { id: 'gross_profit', kind: 'formula', label_zh: '月毛利额', unit: 'CNY/month', op: 'sub', args: ['mrr', 'ai_cost_total'] },
    {
      id: 'team_fixed_opex', kind: 'formula', label_zh: '阶梯式团队固定开销', unit: 'CNY/month', op: 'step_tier', selector: 'active_customers',
      tiers: [{ up_to: 40, value: 'opex_tier_small' }, { up_to: 120, value: 'opex_tier_mid' }, { up_to: null, value: 'opex_tier_large' }],
    },
    { id: 'net_cash_flow', kind: 'formula', label_zh: '当月净现金流', unit: 'CNY/month', op: 'sub', args: ['gross_profit', 'team_fixed_opex'] },
    { id: 'ending_cash', kind: 'stock', label_zh: '月末账上现金', unit: 'CNY', init_input: 'seed_cash', delta: 'net_cash_flow', floor: null },
    { id: 'min_cash', kind: 'summary', label_zh: '24个月最低现金水位', unit: 'CNY', agg: 'min', target: 'ending_cash', is_headline: true },
    { id: 'ending_mrr', kind: 'summary', label_zh: '第24个月MRR', unit: 'CNY/month', agg: 'ending', target: 'mrr', is_headline: true },
    {
      id: 'cash_breakeven_mo', kind: 'summary', label_zh: '单月转正期', unit: 'months',
      agg: 'first_period_gte', target: 'net_cash_flow', threshold: 0, is_headline: true,
    },
  ],
  scenarios: [
    { id: 'plg_base', label_zh: 'PLG 自助增长', overrides: {} },
    {
      id: 'enterprise_pivot', label_zh: '大客户路线',
      overrides: { new_cust_per_mo: 6, arpu: 9_200, churn_rate: 0.02, ai_token_cost: 1_100 },
    },
  ],
  monte_carlo: { seed: 20261230, trials: 2000, headline_id: 'min_cash', success_comparator: 'gte', success_threshold: 0 },
}

const BP3_MFG: CausalWhatIfDocument = {
  schema: CAUSAL_WHAT_IF_SCHEMA,
  blueprint: 'rd-milestone-runway',
  title_zh: '硬科技制造转型（自建智能产线 vs 外包试产）',
  period_unit: 'month',
  horizon: 18,
  nodes: [
    { id: 'opening_cash', kind: 'input', label_zh: '项目可用资本金', basis_ref: 'B-01', unit: 'CNY', status: 'usable', value: 8_000_000 },
    {
      id: 'capex_schedule', kind: 'input', label_zh: '分期设备建线投入', basis_ref: 'B-02', unit: 'CNY/month',
      status: 'usable', schedule: { 1: 3_000_000, 2: 2_500_000 }, default_value: 0,
    },
    {
      id: 'monthly_demand', kind: 'input', label_zh: '稳态月订单需求量', basis_ref: 'B-03', unit: 'unit/month',
      status: 'conditional', value: 6_200, vital_lever: true, range: { min: 3_000, max: 9_500, step: 200 },
      dist: { kind: 'triangular', low: 3_400, mode: 6_000, high: 9_000 },
    },
    { id: 'zero_demand', kind: 'input', label_zh: '调试停机零产出', basis_ref: 'B-04', unit: 'unit/month', status: 'usable', value: 0 },
    {
      id: 'yield_rate', kind: 'input', label_zh: '产线良品率', basis_ref: 'B-05', unit: 'ratio',
      status: 'conditional', value: 0.86, vital_lever: true, range: { min: 0.62, max: 0.97, step: 0.01 },
      dist: { kind: 'triangular', low: 0.66, mode: 0.85, high: 0.95 },
    },
    {
      id: 'unit_price', kind: 'input', label_zh: '含税出厂结算单价', basis_ref: 'B-06', unit: 'CNY/unit',
      status: 'usable', value: 340, vital_lever: true, range: { min: 280, max: 390, step: 10 },
      dist: { kind: 'triangular', low: 295, mode: 340, high: 380 },
    },
    { id: 'bom_low_vol', kind: 'input', label_zh: '小批量物料单价', basis_ref: 'B-07', unit: 'CNY/unit', status: 'usable', value: 215 },
    { id: 'bom_mid_vol', kind: 'input', label_zh: '中批量物料单价', basis_ref: 'B-08', unit: 'CNY/unit', status: 'usable', value: 185 },
    { id: 'bom_hi_vol', kind: 'input', label_zh: '大批量物料单价', basis_ref: 'B-09', unit: 'CNY/unit', status: 'usable', value: 165 },
    {
      id: 'line_fixed_opex', kind: 'input', label_zh: '厂房折旧与固定人工', basis_ref: 'B-10', unit: 'CNY/month',
      status: 'usable', value: 260_000, vital_lever: true, range: { min: 180_000, max: 340_000, step: 10_000 },
      dist: { kind: 'triangular', low: 210_000, mode: 260_000, high: 330_000 },
    },
    {
      id: 'active_input_units', kind: 'formula', label_zh: '当月投产原料件数', unit: 'unit/month',
      op: 'if_period_gte', period_threshold: 4, args: ['monthly_demand', 'zero_demand'],
    },
    { id: 'good_units', kind: 'formula', label_zh: '当月合格交付件数', unit: 'unit/month', op: 'mul', args: ['active_input_units', 'yield_rate'] },
    { id: 'billed_rev', kind: 'formula', label_zh: '当月开票应收营收', unit: 'CNY/month', op: 'mul', args: ['good_units', 'unit_price'] },
    { id: 'collected_rev', kind: 'formula', label_zh: '2个月账期实际回款', unit: 'CNY/month', op: 'lag', target: 'billed_rev', lag_periods: 2, init_value: 0 },
    {
      id: 'unit_bom_cost', kind: 'formula', label_zh: '阶梯物料单位成本', unit: 'CNY/unit', op: 'step_tier', selector: 'active_input_units',
      tiers: [{ up_to: 4000, value: 'bom_low_vol' }, { up_to: 8000, value: 'bom_mid_vol' }, { up_to: null, value: 'bom_hi_vol' }],
    },
    { id: 'bom_total', kind: 'formula', label_zh: '当月原料投产支出', unit: 'CNY/month', op: 'mul', args: ['active_input_units', 'unit_bom_cost'] },
    { id: 'gross_cash_margin', kind: 'formula', label_zh: '回款扣原料差额', unit: 'CNY/month', op: 'sub', args: ['collected_rev', 'bom_total'] },
    { id: 'op_net', kind: 'formula', label_zh: '当月经营净现金', unit: 'CNY/month', op: 'sub', args: ['gross_cash_margin', 'line_fixed_opex'] },
    { id: 'net_cash_flow', kind: 'formula', label_zh: '当月总净现金变动', unit: 'CNY/month', op: 'sub', args: ['op_net', 'capex_schedule'] },
    { id: 'ending_cash', kind: 'stock', label_zh: '月末账上现金', unit: 'CNY', init_input: 'opening_cash', delta: 'net_cash_flow', floor: null },
    { id: 'min_cash', kind: 'summary', label_zh: '18个月最低现金水位', unit: 'CNY', agg: 'min', target: 'ending_cash', is_headline: true },
    { id: 'ending_cash_18m', kind: 'summary', label_zh: '第18个月期末现金', unit: 'CNY', agg: 'ending', target: 'ending_cash', is_headline: true },
  ],
  scenarios: [
    { id: 'self_build', label_zh: '一步自建产线', overrides: {} },
    {
      id: 'outsource_first', label_zh: '先外包试产',
      overrides: { capex_schedule: { 1: 0, 2: 0 }, bom_mid_vol: 225, bom_low_vol: 245, line_fixed_opex: 110_000, yield_rate: 0.92 },
    },
  ],
  goal_seeks: [{ input_id: 'yield_rate', summary_id: 'min_cash', comparator: 'gte', target_value: 0, lo: 0.5, hi: 1 }],
  monte_carlo: { seed: 20261230, trials: 2000, headline_id: 'min_cash', success_comparator: 'gte', success_threshold: 0 },
}

function makeSimpleDoc(nodes: readonly CausalNode[]): CausalWhatIfDocument {
  return {
    schema: CAUSAL_WHAT_IF_SCHEMA,
    title_zh: 'Fault test',
    period_unit: 'month',
    horizon: 3,
    nodes,
    scenarios: [{ id: 'base', label_zh: '基准', overrides: {} }],
  }
}

test('three cross-industry exploratory BPs run deterministically on the exact same unified causal engine', () => {
  for (const id of CAUSAL_WHAT_IF_FORMULA_IDS) assert.equal(isRegisteredFormulaId(id), true)

  const bp1 = evaluateCausalWhatIfDocument(BP1_CHAIN)
  assert.equal(bp1.computed.summaries.min_cash, -204600)
  assert.equal(bp1.computed.summaries.ending_cash_24m, 6327200)
  assert.equal(bp1.computed.summaries.payback_months, 19)
  assert.equal(bp1.computed.scenarios[1]?.outputs.min_cash, 913600)
  assert.equal(bp1.computed.goal_seeks?.[0]?.solved_value, 213836.478)
  assert.equal(bp1.computed.monte_carlo?.success_rate, 0.167)
  assert.equal(bp1.computed.tornado?.[0]?.input_id, 'mature_rev_per_store')
  assert.ok((bp1.computed.tornado?.[0]?.swing ?? 0) > (bp1.computed.tornado?.[1]?.swing ?? Infinity))
  assert.deepEqual(bp1.computed.conditional_refs, ['B-05', 'B-09'])
  const bp1StagedMc = runCausalMonteCarlo(bp1.compiled, {
    seed: 20261230, trials: 2000, headline_id: 'min_cash', success_comparator: 'gte',
    success_threshold: 0, base_overrides: BP1_CHAIN.scenarios[1]?.overrides,
  })
  assert.equal(bp1StagedMc.success_rate, 0.5795)

  const bp2 = evaluateCausalWhatIfDocument(BP2_SAAS)
  assert.equal(Math.round(bp2.computed.summaries.min_cash ?? 0), -1116712)
  assert.equal(bp2.computed.summaries.cash_breakeven_mo, null)
  assert.equal(Math.round(bp2.computed.scenarios[1]?.outputs.min_cash ?? 0), 2243082)
  assert.equal(bp2.computed.monte_carlo?.success_rate, 0.2395)

  const bp3 = evaluateCausalWhatIfDocument(BP3_MFG)
  assert.equal(bp3.computed.summaries.min_cash, -1094000)
  assert.equal(bp3.computed.scenarios[1]?.outputs.min_cash, 4660000)
  assert.equal(bp3.computed.goal_seeks?.[0]?.status, 'unachievable_in_bounds')
  assert.equal(bp3.computed.monte_carlo?.success_rate, 0)
  // Outsource scenario pins yield_rate (0.92) & line_fixed_opex (110k); MC must NOT clobber them!
  const bp3OutMc = runCausalMonteCarlo(bp3.compiled, {
    seed: 20261230, trials: 2000, headline_id: 'min_cash', success_comparator: 'gte',
    success_threshold: 0, base_overrides: BP3_MFG.scenarios[1]?.overrides,
  })
  assert.equal(bp3OutMc.variance_contributions.some(v => v.input_id === 'yield_rate'), false)
  assert.equal(bp3OutMc.variance_contributions.some(v => v.input_id === 'line_fixed_opex'), false)
  assert.ok(bp3OutMc.success_rate >= 0.99)

  const ledger = projectCausalFormulaTableMarkdown(bp1.compiled, bp1.baseEval)
  assert.match(ledger, /\| 节点 \| 人话算式 \| 单位 \| 基准输出 \| 依据来源 \| 暂估标记 \|/)
  assert.match(ledger, /\| 成熟单店月营收 \| 输入\(B-05\) \| CNY\/\(store\*month\) \| 200000 \| B-05 \| B-05 \|/)
  assert.equal(isCausalWhatIfDocument(BP1_CHAIN), true)
  assert.equal(
    isCausalWhatIfStudioPayload({
      schema: CAUSAL_WHAT_IF_SCHEMA,
      title_zh: BP1_CHAIN.title_zh,
      period_unit: BP1_CHAIN.period_unit,
      horizon: BP1_CHAIN.horizon,
      nodes: BP1_CHAIN.nodes,
      scenarios: BP1_CHAIN.scenarios,
      summaries: bp1.computed.summaries,
      series: bp1.baseEval.series,
    }),
    true,
  )
  assert.equal(
    isCausalWhatIfStudioPayload({ schema: CAUSAL_WHAT_IF_SCHEMA, nodes: BP1_CHAIN.nodes, summaries: bp1.computed.summaries }),
    false,
  )
  assert.equal(isCausalWhatIfStudioPayload({ schema: 'what-if/1', nodes: [], summaries: {} }), false)
})

test('all ten adversarial fault injections and reviewer hardening guards fail closed', () => {
  // F1: within-period cycle
  assert.throws(() => compileCausalModel(makeSimpleDoc([
    { id: 'a', kind: 'formula', label_zh: 'A', unit: 'CNY', op: 'add', args: ['b', 'b'] },
    { id: 'b', kind: 'formula', label_zh: 'B', unit: 'CNY', op: 'add', args: ['a', 'a'] },
  ])), /\[cycle\]/)

  // F2: mixed currencies
  assert.throws(() => compileCausalModel(makeSimpleDoc([
    { id: 'cny', kind: 'input', label_zh: 'CNY', basis_ref: 'B-01', unit: 'CNY', value: 1 },
    { id: 'usd', kind: 'input', label_zh: 'USD', basis_ref: 'B-02', unit: 'USD', value: 1 },
    { id: 's', kind: 'formula', label_zh: 'S', unit: 'CNY', op: 'add', args: ['cny', 'usd'] },
  ])), /\[dim\].*expected "CNY", got "USD"/)

  // F3: scaled/ambiguous unit refused (R-033)
  assert.throws(() => compileCausalModel(makeSimpleDoc([
    { id: 'a', kind: 'input', label_zh: 'A', basis_ref: 'B-01', unit: '万元', value: 10 },
  ])), /\[dim\].*R-033/)

  // F4: rate + stock refused
  assert.throws(() => compileCausalModel(makeSimpleDoc([
    { id: 'r', kind: 'input', label_zh: 'Rate', basis_ref: 'B-01', unit: 'CNY/month', value: 10 },
    { id: 'k', kind: 'input', label_zh: 'Stock', basis_ref: 'B-02', unit: 'CNY', value: 10 },
    { id: 's', kind: 'formula', label_zh: 'S', unit: 'CNY/month', op: 'add', args: ['r', 'k'] },
  ])), /\[dim\].*expected "CNY\/month", got "CNY"/)

  // F5: heterogeneous entities refused
  assert.throws(() => compileCausalModel(makeSimpleDoc([
    { id: 'c', kind: 'input', label_zh: 'Cust', basis_ref: 'B-01', unit: 'customer', value: 10 },
    { id: 'st', kind: 'input', label_zh: 'Store', basis_ref: 'B-02', unit: 'store', value: 2 },
    { id: 's', kind: 'formula', label_zh: 'S', unit: 'customer', op: 'add', args: ['c', 'st'] },
  ])), /\[dim\].*expected "customer", got "store"/)

  // F6 + F6b: missing refused in forward calc (even with overrides!), allowed in Goal-Seek
  const missingSaas: CausalWhatIfDocument = {
    ...BP2_SAAS,
    nodes: BP2_SAAS.nodes.map(n => (n.id === 'new_cust_per_mo' ? { ...n, status: 'missing' as const } : n)),
  }
  const missingCompiled = compileCausalModel(missingSaas)
  assert.throws(() => evaluateCausalCompiled(missingCompiled), /\[basis\].*missing/)
  assert.throws(() => evaluateCausalCompiled(missingCompiled, { new_cust_per_mo: 10 }), /\[basis\].*missing/)
  const solvedMissing = runCausalGoalSeek(missingCompiled, {
    input_id: 'new_cust_per_mo', summary_id: 'min_cash', comparator: 'gte', target_value: 0, lo: 1, hi: 60,
  })
  assert.equal(solvedMissing.status, 'solved')
  assert.equal(solvedMissing.solved_value, 21.1171)

  // F7: vital_lever > 12 (V-1 guard)
  const manyLevers: CausalNode[] = Array.from({ length: 13 }, (_, idx) => ({
    id: `l${String(idx)}`, kind: 'input', label_zh: `L${String(idx)}`, basis_ref: `B-${String(idx + 1)}`,
    unit: 'CNY', value: 1, vital_lever: true,
  }))
  assert.throws(() => compileCausalModel(makeSimpleDoc(manyLevers)), /vital_lever count 13 exceeds cap 12/)

  // F8: fixed-seed MC bit-identical reproducibility
  const bp1Compiled = compileCausalModel(BP1_CHAIN)
  const mcSpec = { seed: 20261230, trials: 500, headline_id: 'min_cash', success_comparator: 'gte' as const, success_threshold: 0 }
  assert.deepEqual(runCausalMonteCarlo(bp1Compiled, mcSpec), runCausalMonteCarlo(bp1Compiled, mcSpec))

  // F9: unachievable Goal-Seek reports honestly (and never emits +-Infinity)
  const impossible = runCausalGoalSeek(bp1Compiled, {
    input_id: 'mature_rev_per_store', summary_id: 'min_cash', comparator: 'gte', target_value: 100_000_000, lo: 100_000, hi: 300_000,
  })
  assert.equal(impossible.status, 'unachievable_in_bounds')
  assert.equal(impossible.solved_value, null)

  // F10: blueprint omission audit catches omitted churn
  const bp = findCausalBlueprint('subscription-cohort')
  assert.ok(bp)
  const noChurn: CausalWhatIfDocument = { ...BP2_SAAS, nodes: BP2_SAAS.nodes.filter(n => n.id !== 'churn_rate' && n.id !== 'churned_customers') }
  const audit = auditCausalBlueprintOmissions(noChurn, bp.checklist)
  assert.equal(audit.ok, false)
  assert.ok(audit.missing.some(m => m.key === 'churn'))

  // Review hardening: prev() period-1 ordering when stock.init_input appears after prev node
  const prevLateDoc = makeSimpleDoc([
    { id: 'prev_bal', kind: 'formula', label_zh: 'Prev', unit: 'CNY', op: 'prev', target: 'bal' },
    { id: 'bal', kind: 'stock', label_zh: 'Bal', unit: 'CNY', init_input: 'opening', delta: 'zero_flow', floor: null },
    { id: 'opening', kind: 'input', label_zh: 'Open', basis_ref: 'B-01', unit: 'CNY', value: 500 },
    { id: 'zero_flow', kind: 'input', label_zh: 'Zero', basis_ref: 'B-02', unit: 'CNY/month', value: 0 },
  ])
  const prevRes = evaluateCausalCompiled(compileCausalModel(prevLateDoc))
  assert.equal(prevRes.series.prev_bal?.[0], 500)

  // Review hardening: invalid triangular/uniform dist, lo >= hi Goal-Seek, div by zero, step_tier order
  assert.throws(() => compileCausalModel(makeSimpleDoc([
    { id: 'x', kind: 'input', label_zh: 'X', basis_ref: 'B-01', unit: 'CNY', value: 5, dist: { kind: 'triangular', low: 10, mode: 5, high: 20 } },
  ])), /triangular dist/)
  assert.throws(() => compileCausalModel(makeSimpleDoc([
    { id: 'x', kind: 'input', label_zh: 'X', basis_ref: 'B-01', unit: 'CNY', value: 5, dist: { kind: 'uniform', low: 20, high: 10 } },
  ])), /low <= high/)
  assert.throws(() => runCausalGoalSeek(bp1Compiled, {
    input_id: 'mature_rev_per_store', summary_id: 'min_cash', comparator: 'gte', target_value: 0, lo: 300_000, hi: 100_000,
  }), /lo < hi/)
  assert.throws(() => runCausalGoalSeek(bp1Compiled, {
    input_id: 'mature_rev_per_store', summary_id: 'bad_summary', comparator: 'gte', target_value: 0, lo: 100_000, hi: 300_000,
  }), /unknown summary/)
  const divZero = compileCausalModel(makeSimpleDoc([
    { id: 'a', kind: 'input', label_zh: 'A', basis_ref: 'B-01', unit: 'CNY', value: 10 },
    { id: 'z', kind: 'input', label_zh: 'Z', basis_ref: 'B-02', unit: 'ratio', value: 0 },
    { id: 'q', kind: 'formula', label_zh: 'Q', unit: 'CNY', op: 'div', args: ['a', 'z'] },
  ]))
  assert.throws(() => evaluateCausalCompiled(divZero), /division by zero/)
  assert.throws(() => compileCausalModel(makeSimpleDoc([
    { id: 'sel', kind: 'input', label_zh: 'S', basis_ref: 'B-01', unit: 'ratio', value: 1 },
    { id: 'v', kind: 'input', label_zh: 'V', basis_ref: 'B-02', unit: 'CNY', value: 1 },
    { id: 't', kind: 'formula', label_zh: 'T', unit: 'CNY', op: 'step_tier', selector: 'sel', tiers: [{ up_to: null, value: 'v' }, { up_to: 10, value: 'v' }] },
  ])), /null catch-all must be last/)

  // Review hardening: hydrateInputNodeFromBasis rejects unknown status & unit mismatch
  assert.throws(() => evaluateCausalWhatIfDocument(makeSimpleDoc([
    { id: 'x', kind: 'input', label_zh: 'X', basis_ref: 'B-01', unit: 'CNY', value: 10 },
  ]), { byId: new Map([['B-01', { status: 'draft', value: 10, unit: 'CNY' }]]) }), /invalid\/ineligible status/)
  assert.throws(() => evaluateCausalWhatIfDocument(makeSimpleDoc([
    { id: 'x', kind: 'input', label_zh: 'X', basis_ref: 'B-01', unit: 'CNY', value: 10 },
  ]), { byId: new Map([['B-01', { status: 'usable', value: 10, unit: 'USD' }]]) }), /unit parity/)

  // Review hardening: diamond DAG lineage closure stays fast in O(V*E)
  const diamondNodes: CausalNode[] = [{ id: 'n0', kind: 'input', label_zh: 'Root', basis_ref: 'B-01', unit: 'CNY', status: 'conditional', value: 1 }]
  let prev = 'n0'
  for (let i = 0; i < 19; i += 1) {
    const l = `l${String(i)}`
    const r = `r${String(i)}`
    const m = `m${String(i)}`
    diamondNodes.push({ id: l, kind: 'formula', label_zh: l, unit: 'CNY', op: 'add', args: [prev, prev] })
    diamondNodes.push({ id: r, kind: 'formula', label_zh: r, unit: 'CNY', op: 'add', args: [prev, prev] })
    diamondNodes.push({ id: m, kind: 'formula', label_zh: m, unit: 'CNY', op: 'min', args: [l, r] })
    prev = m
  }
  const diamondCompiled = compileCausalModel(makeSimpleDoc(diamondNodes))
  assert.deepEqual(diamondCompiled.nodeCondRefs.get(prev), ['B-01'])

  const tornado = runCausalTornado(bp1Compiled, 'min_cash')
  assert.equal(tornado.length, 4)
  assert.equal(tornado[0]?.input_id, 'mature_rev_per_store')
  assert.equal(tornado[0]?.summary_unit, 'CNY', 'tornado swing must carry the KPI summary unit')
  assert.equal(tornado[0]?.unit, 'CNY/(store*month)', 'the lever input unit stays available separately')
})

test('Node/CLI seams execute causal v2, project Chinese formulas, guard method_version, and keep brief cross-check strict', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const basisItems = [
    { basis_id: 'B-01', role: 'assumption', value: 4_500_000, unit: 'CNY', materiality: 'high', status: 'usable', source_ref: 'S-01' },
    { basis_id: 'B-02', role: 'assumption', value: 3, unit: 'store', materiality: 'high', status: 'usable', source_ref: 'S-01' },
    { basis_id: 'B-03', role: 'assumption', value: 1, unit: 'store/month', materiality: 'high', status: 'usable', source_ref: 'S-01' },
    { basis_id: 'B-04', role: 'assumption', value: 680_000, unit: 'CNY/store', materiality: 'high', status: 'usable', source_ref: 'S-01' },
    { basis_id: 'B-05', role: 'assumption', value: 200_000, unit: 'CNY/(store*month)', materiality: 'high', status: 'conditional', source_ref: 'S-01' },
    { basis_id: 'B-06', role: 'assumption', value: 0.62, unit: 'ratio', materiality: 'high', status: 'usable', source_ref: 'S-01' },
    { basis_id: 'B-07', role: 'assumption', value: 82_000, unit: 'CNY/(store*month)', materiality: 'high', status: 'usable', source_ref: 'S-01' },
    { basis_id: 'B-08', role: 'assumption', value: 90_000, unit: 'CNY/month', materiality: 'high', status: 'usable', source_ref: 'S-01' },
    { basis_id: 'B-09', role: 'assumption', value: 0.45, unit: 'ratio', materiality: 'high', status: 'conditional', source_ref: 'S-01' },
  ]
  const basisPath = path.join(runDir, 'basis/basis.json')
  fs.writeFileSync(basisPath, JSON.stringify({ items: basisItems }, null, 2), 'utf8')
  fs.writeFileSync(
    path.join(runDir, 'basis/BASIS.md'),
    '# Basis\n\nreadiness: ready\n\n## Basis Items\n\n| basis_id | value | unit | status |\n|---|---|---|---|\n',
    'utf8',
  )
  const modelPath = path.join(runDir, 'scenarios/model.json')
  const bp1Case: CausalWhatIfDocument = {
    ...BP1_CHAIN,
    scenarios: [
      { id: 'base', label_zh: '激进铺开（基准）', overrides: {} },
      { id: 'staged_pilot', label_zh: '先试点再扩', overrides: { open_schedule: { 1: 2, 2: 1, 10: 2, 11: 2 } } },
    ],
  }
  fs.writeFileSync(modelPath, JSON.stringify(bp1Case, null, 2), 'utf8')
  const scPath = path.join(runDir, 'scenarios/SCENARIOS.md')
  fs.writeFileSync(
    scPath,
    [
      '# Scenarios',
      '',
      '## Derived Metrics',
      '',
      '| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |',
      '|---|---|---|---|---|---|---|',
      '',
      '## Scenario Matrix',
      '',
      '| scenario | outputs | trigger | human_owner |',
      '|---|---|---|---|',
      '| base | pending | go | founder |',
      '| staged_pilot | pending | pilot | founder |',
      '',
    ].join('\n'),
    'utf8',
  )
  mutateState(runDir, (draft) => {
    draft.phase = 'simulated'
    draft.basis_digest = basisDigest(runDir)
  })
  writeCurrent(runDir, readState(runDir))

  const calcRes = runCaseCalculation(runDir, { write: true })
  assert.equal(calcRes.method, 'what-if')
  assert.deepEqual(calcRes.outputs.map(o => o.metric_id), ['min_cash', 'ending_cash_24m', 'payback_months'])
  assert.deepEqual(calcRes.conditional_refs, ['B-05', 'B-09'])
  assert.equal(calcRes.outputs[0]?.formula_ref, 'calc.causal_eval.v2')

  const proj = projectScenarioTables(runDir)
  assert.equal(proj.ok, true)
  const scMd = fs.readFileSync(scPath, 'utf8')
  assert.match(scMd, /## Formula Ledger/)
  assert.match(scMd, /成熟单店月营收/)

  const gate = runGate(runDir, 'scenario')
  assert.equal(gate.ok, true, gate.errors.join('; '))

  const method = getNodeSimulationMethod('what-if')
  assert.equal(method.hasComputedOutputs(runDir), true)
  assert.ok(method.referencedBasisIds(runDir).has('B-05'))
  assert.equal(method.extractIterationMetrics(runDir, null).get('min_cash')?.value, -204600)
  assert.match(method.summarizeForPanel(runDir)?.text ?? '', /base \(/)
  assert.match(method.renderSummaryTable(runDir) ?? '', /staged_pilot/)
  assert.match(method.explain('calc.causal_mc.v2') ?? '', /Monte Carlo/)

  const studio = buildStudioDetail(runDir, readState(runDir))
  assert.equal(studio.errors.length, 0)
  assert.deepEqual(studio.model.derived.map(d => d.metric_id), ['min_cash', 'ending_cash_24m', 'payback_months'])
  assert.deepEqual(studio.conditional_refs, ['B-05', 'B-09'])

  const ledger = method.loadBriefScenarioLedger(runDir)
  assert.equal(ledger.ok, true)
  if (ledger.ok) {
    assert.ok(ledger.ledger.computedFormulas.has('calc.causal_eval.v2'))
    assert.ok(ledger.ledger.computedFormulas.has('calc.causal_mc.v2'))
    const resolved = ledger.ledger.resolveExpected({
      metric_id: 'min_cash',
      formula_ref: 'calc.causal_eval.v2',
      scenario_id: 'staged_pilot',
      effect_kind: 'level',
    })
    assert.equal(resolved.ok, true)
    if (resolved.ok) assert.equal(resolved.value, 913600)
    const mcResolved = ledger.ledger.resolveExpected({
      metric_id: 'success_rate',
      formula_ref: 'calc.causal_mc.v2',
      effect_kind: 'level',
    })
    assert.equal(mcResolved.ok, true)
    if (mcResolved.ok) assert.equal(mcResolved.value, 0.167)
    const badScenario = ledger.ledger.resolveExpected({
      metric_id: 'min_cash',
      formula_ref: 'calc.causal_eval.v2',
      scenario_id: 'nonexistent',
      effect_kind: 'level',
    })
    assert.equal(badScenario.ok, false)
  }

  // Unregistered formula_ref still fails closed with explicit formula_ref message
  const badBrief = validateBrief({
    schema: 'decision-brief/1',
    call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'x', trigger: 't', owner: 'o', clock: 'c', reversibility: 'two_way' },
    crux: [{ id: 'C-1', claim: 'x', why: 'w', status: 'open', formula_ref: 'calc.hallucinated.v99' }],
    change: [],
    gaps: [],
    against: { dissent: [], red_team: [] },
  }, { runType: 'quick_review', schemaVersion: 14 })
  assert.ok(badBrief.errors.some(err => /formula_ref.*registered/i.test(err)), badBrief.errors.join('; '))

  // Tampered computed.summaries and computed.monte_carlo fail closed
  const rawModel = JSON.parse(fs.readFileSync(modelPath, 'utf8')) as CausalWhatIfDocument
  const badSummary = {
    ...rawModel,
    computed: rawModel.computed
      ? { ...rawModel.computed, summaries: { ...rawModel.computed.summaries, min_cash: 999 } }
      : undefined,
  }
  fs.writeFileSync(modelPath, JSON.stringify(badSummary, null, 2), 'utf8')
  assert.match(runGate(runDir, 'scenario').errors.join('; '), /computed\.summaries/)

  const badMc = {
    ...rawModel,
    computed: rawModel.computed?.monte_carlo
      ? { ...rawModel.computed, monte_carlo: { ...rawModel.computed.monte_carlo, success_rate: 0.99 } }
      : undefined,
  }
  fs.writeFileSync(modelPath, JSON.stringify(badMc, null, 2), 'utf8')
  assert.match(runGate(runDir, 'scenario').errors.join('; '), /computed\.monte_carlo/)

  // Tampered ## Formula Ledger fails closed
  fs.writeFileSync(modelPath, JSON.stringify(rawModel, null, 2), 'utf8')
  fs.writeFileSync(scPath, scMd.replace('成熟单店月营收', '被篡改字段'), 'utf8')
  assert.match(runGate(runDir, 'scenario').errors.join('; '), /Formula Ledger/)
  fs.writeFileSync(scPath, scMd, 'utf8')

  // Duplicate basis_id rejected fail-closed
  fs.writeFileSync(basisPath, JSON.stringify({ items: [...basisItems, basisItems[0]] }, null, 2), 'utf8')
  assert.match(runGate(runDir, 'scenario').errors.join('; '), /duplicate basis_id/)
  fs.writeFileSync(basisPath, JSON.stringify({ items: basisItems }, null, 2), 'utf8')

  // Both checkScenario AND bsim calc fail closed when method_version: 1 carries a v2 doc
  mutateState(runDir, (draft) => {
    draft.simulation = { method: 'what-if', method_version: 1 }
  })
  assert.match(runGate(runDir, 'scenario').errors.join('; '), /method_version 1/)
  assert.throws(() => runCaseCalculation(runDir, { write: false }), /method_version 1/)

  // Legacy v1 what-if regression stays green on method_version: 1
  const v1Run = freshRun({ type: 'quick_review' })
  mutateState(v1Run, (draft) => {
    draft.simulation = { method: 'what-if', method_version: 1 }
  })
  writeBasis(v1Run)
  writeScenarios(v1Run)
  writeAssessment(v1Run)
  mutateState(v1Run, (draft) => {
    draft.phase = 'simulated'
    draft.basis_digest = basisDigest(v1Run)
  })
  writeCurrent(v1Run, readState(v1Run))
  assert.equal(runGate(v1Run, 'scenario').ok, true)
})
