import { test } from 'vitest'
import assert from 'node:assert/strict'
import { SHARED_FORMULAS } from '../../packages/bizsim-pack/src/shared/what-if.ts'
import { computeMetric } from '../../packages/bizsim-pack/src/lib/calc.ts'
import { computeWhatIfMetric } from '../../packages/bizsim-pack/src/client/contract/what-if-calc.ts'
import { RUN_PHASES } from '../../packages/bizsim-pack/src/shared/contracts.ts'
import { RUN_TYPES, type RunState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { nextGate } from '../../packages/bizsim-pack/src/lib/navigation.ts'
import { phaseGates } from '../../packages/bizsim-pack/src/lib/gates/phase-gates.ts'

const BASE_VALUES: Readonly<Record<string, string>> = {
  customers: '10',
  arpu: '20',
  spend: '1000',
  margin: '0.5',
  lifetime_months: '24',
  cash: '1000',
  monthly_burn: '100',
  revenue: '2000',
  headcount: '10',
  capex: '850000',
  daily_units: '240',
  unit_price: '26',
  operating_days: '30',
  gross_margin: '0.64',
  monthly_fixed_cost: '75000',
  target_payback_months: '14',
}

function hostValue(formulaRef: string, args: Readonly<Record<string, string>>): number | null {
  try {
    return computeMetric(formulaRef, args).value
  } catch {
    return null
  }
}

test('host and client calculator owners agree across the shared formula registry corpus', () => {
  const formulas = Object.keys(SHARED_FORMULAS)
  assert.ok(formulas.length >= 9, 'the shared registry is the formula list for this owner pair')

  for (const formulaRef of formulas) {
    const formula = SHARED_FORMULAS[formulaRef]
    assert.ok(formula, `missing formula definition for ${formulaRef}`)
    const base = Object.fromEntries(formula.params.map(param => [param, BASE_VALUES[param] ?? '1']))
    const hostBase = hostValue(formulaRef, base)
    const clientBase = computeWhatIfMetric(formulaRef, base)
    assert.ok(hostBase !== null, `${formulaRef} host must accept its declared base corpus`)
    assert.equal(clientBase?.value, hostBase, `${formulaRef} host/client base values must agree`)

    for (const param of formula.params) {
      const args = { ...base, [param]: '0x10' }
      assert.equal(hostValue(formulaRef, args), null, `${formulaRef}.${param} host must reject hex literals`)
      assert.equal(computeWhatIfMetric(formulaRef, args), null, `${formulaRef}.${param} client must reject hex literals`)
    }
  }

  // A comma-grouped legal value must be accepted by both owners, not only by one parser.
  const comma = { customers: '1,000', arpu: '20' }
  assert.equal(hostValue('calc.revenue.v1', comma), 20000)
  assert.equal(computeWhatIfMetric('calc.revenue.v1', comma)?.value, 20000)

  // Domain-error parity: host throws (hostValue -> null) and client returns null together.
  const domainCases: ReadonlyArray<readonly [string, Readonly<Record<string, string>>]> = [
    ['calc.static_payback_months.v1', { capex: '850000', daily_units: '150', unit_price: '26', operating_days: '30', gross_margin: '0.64', monthly_fixed_cost: '75000' }],
    ['calc.unit_contribution_after_fixed.v1', { daily_units: '240', unit_price: '26', operating_days: '32', gross_margin: '0.64', monthly_fixed_cost: '75000' }],
    ['calc.unit_contribution_after_fixed.v1', { daily_units: '240', unit_price: '26', operating_days: '30', gross_margin: '1.2', monthly_fixed_cost: '75000' }],
    ['calc.target_payback_daily_units.v1', { capex: '850000', monthly_fixed_cost: '75000', target_payback_months: '0', unit_price: '26', operating_days: '30', gross_margin: '0.64' }],
  ]
  for (const [formulaRef, args] of domainCases) {
    assert.equal(hostValue(formulaRef, args), null, `${formulaRef} host must reject invalid domain`)
    assert.equal(computeWhatIfMetric(formulaRef, args), null, `${formulaRef} client must reject invalid domain`)
  }
})

test('nextGate and phaseGates owners use the state schema version for every run type and phase', () => {
  const targets: Readonly<Record<string, string>> = {
    intake: 'framed',
    framed: 'basis',
    basis: 'simulated',
    simulated: 'reviewed',
    candidates: 'validated',
    validated: 'closed',
  }
  const versions: ReadonlyArray<number | undefined> = [undefined, 7, 8, 9, 10, 11, 12, 13]

  for (const runType of RUN_TYPES) {
    for (const phase of RUN_PHASES) {
      const target = targets[phase]
      if (!target) {
        // reviewed (decision facts) and closed (no next gate) are deliberately
        // outside this matrix. Any new advancing phase must enter it.
        assert.ok(phase === 'reviewed' || phase === 'closed', `unmapped advancing phase: ${phase}`)
        continue
      }
      for (const version of versions) {
        const state: RunState = {
          run_id: 'case-owner-pair',
          run_type: runType,
          phase,
          status: 'draft_by_agent',
          iteration: 0,
          bp_sha256: '0'.repeat(64),
          basis_digest: null,
          active_decision: null,
          active_candidate: null,
          session_id: null,
          created_at: '2026-12-20T00:00:00.000Z',
          updated_at: '2026-12-20T00:00:00.000Z',
          revision: 1,
          ...(version === undefined ? {} : { run_schema_version: version }),
        }
        const next = nextGate(state)
        assert.equal(next.target, target, `${runType}/${phase}/v${version ?? 'legacy'} target`)
        assert.deepEqual(
          next.gates,
          phaseGates(runType, target, version ?? 0),
          `${runType}/${phase}/v${version ?? 'legacy'} must use the same versioned phase gate table`,
        )
      }
    }
  }

  // The version filter is observable: unversioned uses v0, v8 omits v9 brief.
  assert.equal(phaseGates('quick_review', 'reviewed', 0).includes('brief'), false)
  assert.equal(phaseGates('quick_review', 'reviewed', 0).includes('authorize'), false)
  assert.equal(phaseGates('quick_review', 'reviewed', 8).includes('brief'), false)
  assert.equal(phaseGates('quick_review', 'reviewed', 12).includes('brief'), true)
})

test('computeWhatIfMetric rejects binary literals and prototype keys', () => {
  assert.equal(computeWhatIfMetric('calc.revenue.v1', { customers: '0b10', arpu: '10' }), null)
  assert.equal(computeWhatIfMetric('toString', {}), null)
})
