import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { calc } from '../../../packages/bizsim-pack/scripts/bsim/commands/calc.ts'
import { installBizSimTypedTools, type HostToolDefinitionLike } from '../../../packages/bizsim-pack/src/host/typed-tools.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { writePanelBrief } from '../../../packages/bizsim-pack/src/lib/panel-render.ts'
import { mutateState, readState, writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import {
  evaluateFunnelCohortModel,
  FUNNEL_COHORT_METHOD_ID,
  FUNNEL_COHORT_SCHEMA,
  type FunnelCohortInput,
} from '../../../packages/bizsim-pack/src/shared/methods/funnel-cohort.ts'
import { BP, tempDir } from '../../helpers/paths.ts'

function writeFunnelBasis(runDir: string, options: { readonly includeMissingRepeat?: boolean } = {}): void {
  const items: Array<Record<string, unknown>> = [
    { basis_id: 'B-01', role: 'bp_number', value: '189', unit: 'CNY/order', time_scope: 'per order', source_ref: 'SRC-1', value_kind: 'fact', materiality: 'decision_critical', use_mode: 'base', status: 'usable', route_or_revisit: '' },
    { basis_id: 'B-02', role: 'bp_number', value: '0.42', unit: 'ratio', time_scope: 'first order', source_ref: 'SRC-1', value_kind: 'fact', materiality: 'decision_critical', use_mode: 'base', status: 'usable', route_or_revisit: '' },
    { basis_id: 'B-03', role: 'assumption', value: '82', unit: 'CNY/order', time_scope: 'monthly', source_ref: 'SRC-1', value_kind: 'estimate', materiality: 'decision_critical', use_mode: 'scenario', status: 'conditional', route_or_revisit: '' },
  ]
  if (options.includeMissingRepeat) {
    items.push({
      basis_id: 'B-04',
      role: 'assumption',
      value: 'unknown',
      unit: 'orders/buyer',
      time_scope: '6-month cohort',
      source_ref: 'SRC-1',
      value_kind: 'estimate',
      materiality: 'decision_critical',
      use_mode: 'blocked',
      status: 'missing',
      route_or_revisit: 'human_now: verify against reverse_breakeven threshold',
    })
  }
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), `${JSON.stringify({ items }, null, 2)}\n`, 'utf8')
  const rows = items.map(i => `| ${String(i.basis_id)} | ${String(i.role)} | ${String(i.value)} | ${String(i.unit)} | ${String(i.time_scope)} | ${String(i.source_ref)} | ${String(i.value_kind)} | ${String(i.materiality)} | ${String(i.use_mode)} | ${String(i.status)} | ${String(i.route_or_revisit)} |  |`).join('\n')
  fs.writeFileSync(
    path.join(runDir, 'basis/BASIS.md'),
    `# Basis\n\n## Readiness Summary\n\nReady for funnel-cohort test.\n\n## Basis Items\n\n| basis_id | role | value | unit | time_scope | source_ref | value_kind | materiality | use_mode | status | route_or_revisit | frame_ref |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n${rows}\n`,
    'utf8',
  )
}

function makeFunnelInput(overrides: Partial<FunnelCohortInput> = {}): FunnelCohortInput {
  return {
    schema: FUNNEL_COHORT_SCHEMA,
    currency: 'CNY',
    horizon_months: 6,
    mode: 'cohort_forward',
    strategies: [
      {
        id: 'base',
        label: 'Douyin apparel baseline',
        basis_refs: ['B-01', 'B-02', 'B-03'],
        channels: [
          {
            id: 'douyin',
            monthly_spend: [100000, 100000, 100000, 100000, 100000, 100000],
            gross_cac: 82,
            aov: 189,
            gross_margin: 0.62,
            platform_fee_rate: 0.05,
            fulfillment_per_order: 8,
            return_rate: 0.42,
            return_loss_per_return: 12,
            return_cogs_recovery_rate: 0.9,
          },
          {
            id: 'xhs',
            monthly_spend: [40000, 40000, 40000, 40000, 40000, 40000],
            cpc: 2.5,
            click_to_order_cvr: 0.025,
            aov: 320,
            gross_margin: 0.68,
            platform_fee_rate: 0.04,
            fulfillment_per_order: 10,
            return_rate: 0.2,
            return_loss_per_return: 14,
            return_cogs_recovery_rate: 1.0,
          },
        ],
        retention_rates: [1, 0.14, 0.08, 0.06, 0.05, 0.04],
        repeat_orders_per_active: 1.0,
        repeat_aov: 189,
        repeat_gross_margin: 0.62,
        repeat_platform_fee_rate: 0.03,
        repeat_fulfillment_per_order: 8,
        repeat_return_rate: 0.25,
        repeat_return_loss_per_return: 12,
        repeat_return_cogs_recovery_rate: 0.95,
      },
      {
        id: 'stress',
        label: 'High return stress',
        basis_refs: ['B-01', 'B-02'],
        channels: [
          {
            id: 'douyin',
            monthly_spend: [100000, 100000, 100000, 100000, 100000, 100000],
            gross_cac: 95,
            aov: 189,
            gross_margin: 0.62,
            platform_fee_rate: 0.05,
            fulfillment_per_order: 8,
            return_rate: 0.5,
            return_loss_per_return: 12,
            return_cogs_recovery_rate: 0.85,
          },
        ],
        retention_rates: [1, 0.1, 0.05, 0.04, 0.03, 0.02],
        repeat_orders_per_active: 1.0,
        repeat_aov: 189,
        repeat_gross_margin: 0.62,
        repeat_platform_fee_rate: 0.03,
        repeat_fulfillment_per_order: 8,
        repeat_return_rate: 0.3,
        repeat_return_loss_per_return: 12,
        repeat_return_cogs_recovery_rate: 0.9,
      },
    ],
    ...overrides,
  }
}

test('funnel-cohort enforces multi-channel non-Simpson conservation, dual-axis payback, and exact reverse breakeven', () => {
  const evaluated = evaluateFunnelCohortModel(makeFunnelInput())
  const base = evaluated.strategies.find(s => s.id === 'base')
  assert.ok(base)
  // Multi-channel distinct AOVs -> blended order return rate != blended GMV return rate (no Simpson collapse)
  assert.notEqual(base.summary.blended_order_return_rate, base.summary.blended_gmv_return_rate)
  assert.equal(base.calendar.length, 6)
  assert.equal(base.unit_cohort.length, 6)

  // Calendar net cash sum conservation
  const sumCalendarNet = base.calendar.reduce((acc, row) => acc + row.marketing_net_cash, 0)
  assert.ok(Math.abs(sumCalendarNet - base.summary.cumulative_marketing_cash) <= 0.05)

  // Payback invariants: non-recovered must keep cac_payback_month === null
  const stress = evaluated.strategies.find(s => s.id === 'stress')
  assert.ok(stress)
  assert.equal(stress.summary.payback_kind, 'unrecovered')
  assert.equal(stress.summary.cac_payback_month, null)
  assert.ok((stress.summary.breakeven_repeat_orders_per_buyer ?? 0) > 0)

  // Unachievable negative repeat margin returns null for breakeven_repeat_orders_per_buyer
  const negRepeat = makeFunnelInput({
    strategies: [{
      ...makeFunnelInput().strategies[0]!,
      repeat_gross_margin: 0.05,
      repeat_platform_fee_rate: 0.1,
      repeat_fulfillment_per_order: 20,
    }],
  })
  const negEval = evaluateFunnelCohortModel(negRepeat)
  assert.equal(negEval.strategies[0]?.summary.breakeven_repeat_orders_per_buyer, null)
})

test('funnel-cohort CLI calc, scenario gate, conditional_refs, panel brief, and reverse_breakeven solved_for_basis_ref', () => {
  const runDir = path.join(tempDir('bsim-fc-'), 'ws', 'runs', 'case-fc')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', simulationMethod: FUNNEL_COHORT_METHOD_ID })
  writeFunnelBasis(runDir, { includeMissingRepeat: true })
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  const input = makeFunnelInput({
    mode: 'reverse_breakeven',
    solved_for_basis_ref: 'B-04',
  })
  fs.writeFileSync(path.join(runDir, 'scenarios/funnel-cohort.json'), `${JSON.stringify(input, null, 2)}\n`, 'utf8')
  fs.writeFileSync(
    path.join(runDir, 'scenarios/SCENARIOS.md'),
    '# Scenarios\n\n## Scenario Matrix\n\n| scenario | outputs | trigger | human_owner |\n|---|---|---|---|\n| base | pending | baseline launch | founder |\n| stress | pending | return rate >= 50% | ops |\n',
    'utf8',
  )
  mutateState(runDir, (d) => { d.phase = 'simulated'; d.basis_digest = basisDigest(runDir) })
  writeCurrent(runDir, readState(runDir))

  assert.equal(calc.run({ positional: ['calc', runDir], flags: { project: true } }), 0)
  const gatePass = runGate(runDir, 'scenario')
  assert.equal(gatePass.ok, true, gatePass.errors.join('; '))
  const saved = JSON.parse(fs.readFileSync(path.join(runDir, 'scenarios/funnel-cohort.json'), 'utf8')) as {
    strategies: Array<{ id: string; computed?: { conditional_refs?: string[]; summary?: Record<string, unknown> } }>
  }
  assert.deepEqual(saved.strategies[0]?.computed?.conditional_refs, ['B-03'])

  // Panel brief summarizes funnel-cohort cleanly without hardcoding
  const briefRes = writePanelBrief(runDir)
  assert.equal(briefRes.ok, true)

  // Tampering a computed summary value fails scenario gate closed
  if (saved.strategies[0]?.computed?.summary) {
    saved.strategies[0].computed.summary.true_net_cac = 1.23
  }
  fs.writeFileSync(path.join(runDir, 'scenarios/funnel-cohort.json'), `${JSON.stringify(saved, null, 2)}\n`, 'utf8')
  const gateTampered = runGate(runDir, 'scenario')
  assert.equal(gateTampered.ok, false)
  assert.match(gateTampered.errors.join('; '), /true_net_cac/)

  // Passing missing B-04 inside numeric basis_refs fails closed
  const badInput = makeFunnelInput({
    mode: 'reverse_breakeven',
    solved_for_basis_ref: 'B-04',
    strategies: [{ ...makeFunnelInput().strategies[0]!, basis_refs: ['B-01', 'B-04'] }],
  })
  fs.writeFileSync(path.join(runDir, 'scenarios/funnel-cohort.json'), `${JSON.stringify(badInput, null, 2)}\n`, 'utf8')
  assert.throws(() => calc.run({ positional: ['calc', runDir], flags: {} }), /B-04/)
})

test('funnel-cohort P0/P1 hardening: bizsim_calc handles null payback, channel_cells/unit_cohort tamper caught, non-numeric basis rejected', async () => {
  const runDir = path.join(tempDir('bsim-fc-host-'), 'ws', 'runs', 'case-fc-host')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', simulationMethod: FUNNEL_COHORT_METHOD_ID })
  writeFunnelBasis(runDir)
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/funnel-cohort.json'), `${JSON.stringify(makeFunnelInput(), null, 2)}\n`, 'utf8')
  fs.writeFileSync(
    path.join(runDir, 'scenarios/SCENARIOS.md'),
    '# Scenarios\n\n## Scenario Matrix\n\n| scenario | outputs | trigger | human_owner |\n|---|---|---|---|\n| base | pending | baseline launch | founder |\n| stress | pending | return rate >= 50% | ops |\n',
    'utf8',
  )
  mutateState(runDir, (d) => { d.phase = 'simulated'; d.basis_digest = basisDigest(runDir) })
  writeCurrent(runDir, readState(runDir))

  // P0-1: real host typed tool `bizsim_calc` must NOT crash when `stress.cac_payback_month` is null
  const holder: { reg: { get: (name: string) => HostToolDefinitionLike | undefined } | null } = { reg: null }
  const toolsSvc = {
    register: () => () => {},
    include: (reg: { get: (name: string) => HostToolDefinitionLike | undefined }) => {
      holder.reg = reg
      return () => {}
    },
    guard: () => () => {},
  }
  installBizSimTypedTools({
    get: name => (
      name === 'tools'
        ? toolsSvc
        : name === 'workingDirectory'
          ? { get: () => runDir }
          : undefined
    ),
  })
  const calcTool = holder.reg?.get('bizsim_calc')
  const checkTool = holder.reg?.get('bizsim_check')
  assert.ok(calcTool && checkTool)
  const wsDir = path.dirname(path.dirname(runDir))
  const fakeExec = { agent: { preset: { id: 'lead' }, session: { id: 'sess-fc', header: { cwd: wsDir } } } }
  const calcOut = (await calcTool.execute({ write: true }, fakeExec)) as {
    outputs: Array<{ metric_id: string; value: number | null }>
  }
  const stressPayback = calcOut.outputs.find(o => o.metric_id === 'stress.cac_payback_month')
  assert.ok(stressPayback)
  assert.equal(stressPayback.value, null)

  // P1-2: deleting computed.channel_cells or tampering unit_cohort fails scenario gate closed
  const doc = JSON.parse(fs.readFileSync(path.join(runDir, 'scenarios/funnel-cohort.json'), 'utf8')) as {
    strategies: Array<{ computed?: Record<string, unknown> }>
  }
  const savedChannelCells = doc.strategies[0]?.computed?.channel_cells
  delete doc.strategies[0]!.computed!.channel_cells
  fs.writeFileSync(path.join(runDir, 'scenarios/funnel-cohort.json'), `${JSON.stringify(doc, null, 2)}\n`, 'utf8')
  const missingCellsRes = (await checkTool.execute({ gate: 'scenario' }, fakeExec)) as {
    ok: boolean
    errors: string[]
    hints?: Array<{ file: string }>
  }
  assert.equal(missingCellsRes.ok, false)
  assert.match(missingCellsRes.errors.join('; '), /channel_cells/)
  // P1-6: bizsim_check emits funnel-cohort-specific hint!
  assert.ok(missingCellsRes.hints?.some(h => h.file === 'scenarios/funnel-cohort.json'))

  // Restore channel_cells and tamper unit_cohort
  doc.strategies[0]!.computed!.channel_cells = savedChannelCells
  const unitCohort = doc.strategies[0]!.computed!.unit_cohort as Array<{ cumulative_net_profit: number }>
  unitCohort[0]!.cumulative_net_profit += 5000
  fs.writeFileSync(path.join(runDir, 'scenarios/funnel-cohort.json'), `${JSON.stringify(doc, null, 2)}\n`, 'utf8')
  const badCohort = runGate(runDir, 'scenario')
  assert.equal(badCohort.ok, false)
  assert.match(badCohort.errors.join('; '), /unit_cohort/)

  // P1-5: referencing a non-numeric usable Basis item fails closed
  const basisDoc = JSON.parse(fs.readFileSync(path.join(runDir, 'basis/basis.json'), 'utf8')) as {
    items: Array<Record<string, unknown>>
  }
  basisDoc.items.push({
    basis_id: 'B-99',
    role: 'bp_number',
    value: 'about 200',
    unit: 'USD',
    time_scope: 'monthly',
    source_ref: 'SRC-1',
    value_kind: 'fact',
    materiality: 'important',
    use_mode: 'base',
    status: 'usable',
    route_or_revisit: '',
  })
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), `${JSON.stringify(basisDoc, null, 2)}\n`, 'utf8')
  const nonNumInput = makeFunnelInput({
    strategies: [{ ...makeFunnelInput().strategies[0]!, basis_refs: ['B-01', 'B-99'] }],
  })
  fs.writeFileSync(path.join(runDir, 'scenarios/funnel-cohort.json'), `${JSON.stringify(nonNumInput, null, 2)}\n`, 'utf8')
  assert.throws(() => calc.run({ positional: ['calc', runDir], flags: {} }), /non-numeric.*B-99/)
})
