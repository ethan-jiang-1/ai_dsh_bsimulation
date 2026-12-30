/**
 * Auto-generated isomorphic simulation method manifests derived from
 * `packages/bizsim-pack/src/methods-specs/<id>/ENGINE.md` frontmatter.
 * Do not hand-edit; run `pnpm manifests:gen`. Zero `node:*` imports; zero SOP prose.
 */
import type { SimulationMethodManifest } from './types.ts'

export type { SimulationMethodManifest }

/** All registered simulation method manifests keyed by method ID. */
export const SIMULATION_METHOD_MANIFESTS: Readonly<Record<string, SimulationMethodManifest>> = {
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
    specimen_id: 'bp-chain-expansion',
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
