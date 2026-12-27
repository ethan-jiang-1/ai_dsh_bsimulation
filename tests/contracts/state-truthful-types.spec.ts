import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as shared from '../../packages/bizsim-pack/src/shared/contracts.ts'
import type {
  CashflowPeriodInput,
  CashflowStrategySummary,
} from '../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts'
import type { CliCommand } from '../../packages/bizsim-pack/scripts/bsim/args.ts'
import type { RunGateResult } from '../../packages/bizsim-pack/src/lib/check.ts'
import type {
  EnterSessionResult,
  ResolveRunResult,
} from '../../packages/bizsim-pack/src/host/workspace.ts'
import type { WorkspaceCasesRow } from '../../packages/bizsim-pack/src/shared/contracts.ts'
import * as valueLib from '../../packages/bizsim-pack/src/lib/value.ts'
import { getHostService } from '../../packages/bizsim-pack/src/host/host-services.ts'
import { readAskInvalidation } from '../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import { adoptionGuardsOpen } from '../../packages/bizsim-pack/src/lib/brief-core.ts'
import { buildProjection } from '../../packages/bizsim-pack/src/cockpit/projection.ts'
import { freshRun, writeBasis } from '../helpers/run.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

// Compile-time shape assertions: these are checked by `pnpm typecheck`, not at runtime.
const workspaceRow: WorkspaceCasesRow = { path: '/w', isWorkspace: true, runs: [] }
const legacyRunRow: WorkspaceCasesRow = { path: '/w/case-old', isWorkspace: false, runs: [], legacyRun: true }
const runSetRow: WorkspaceCasesRow = {
  path: '/w/runs',
  isWorkspace: false,
  runs: [],
  runSet: true,
  workspace: '/w',
}
const errorRow: WorkspaceCasesRow = { path: null, isWorkspace: false, runs: [], error: 'bad path' }
const marginPeriod: CashflowPeriodInput = { t: 1, revenue: 100, gross_margin: 0.4, fixed_opex: 10 }
const cogsPeriod: CashflowPeriodInput = { t: 1, revenue: 100, cogs: 60, fixed_opex: 10 }
const recoveredSummary: CashflowStrategySummary = {
  min_cash: 1,
  cash_trough_period: 1,
  peak_funding_need: 0,
  payback_kind: 'recovered',
  payback_period: 2,
  cumulative_net_cash: 3,
  ending_cash: 4,
  tco_total: 5,
}
const unrecoveredSummary: CashflowStrategySummary = {
  min_cash: 1,
  cash_trough_period: 1,
  peak_funding_need: 0,
  payback_kind: 'unrecovered',
  payback_period: null,
  cumulative_net_cash: 3,
  ending_cash: 4,
  tco_total: 5,
}
const resolvedRun: ResolveRunResult = { run: '/w/runs/case-a', source: 'owner' }
const refusedRun: ResolveRunResult = { error: 'no run', runs: [] }
const enteredRun: EnterSessionResult = { run: '/w/runs/case-a', retired: [] }
const resetSession: EnterSessionResult = { run: null, reset: '/w' }
const refusedEnter: EnterSessionResult = { error: 'no run', code: 'no-run' }
const cliLeaf: CliCommand = {
  usage: 'bsim leaf',
  run: () => 0,
}
const cliGroup: CliCommand = {
  usage: 'bsim group <sub>',
  subcommands: { sub: cliLeaf },
}
const cliGroupWithRun: CliCommand = {
  usage: 'bsim group <sub>',
  subcommands: { sub: cliLeaf },
  run: () => 0,
}
const leafResult: RunGateResult = { gate: 'structure', ok: true, errors: [], legacy: true }
const aggregateResult: RunGateResult = { gate: 'all', ok: true, errors: [], parts: [], legacy: [] }

// @ts-expect-error -- a resolved run is either a binding or a refusal, never both
const mixedResolve: ResolveRunResult = { run: '/w/runs/case-a', error: 'no run', runs: [] }
// @ts-expect-error -- recovered payback always carries a numeric period
const recoveredWithoutPeriod: CashflowStrategySummary = { ...recoveredSummary, payback_period: null }
// @ts-expect-error -- a group without a handler must declare subcommands
const emptyCliCommand: CliCommand = { usage: 'bsim empty' }
// @ts-expect-error -- a published state is an accepted working view
const publishedWithoutAccepted: shared.ProjectionPublishState = {
  published: true,
  verified: false,
  finalExists: false,
  receiptCount: 0,
  closedUnpublished: false,
}

void [
  workspaceRow,
  legacyRunRow,
  runSetRow,
  errorRow,
  marginPeriod,
  cogsPeriod,
  recoveredSummary,
  unrecoveredSummary,
  resolvedRun,
  refusedRun,
  enteredRun,
  resetSession,
  refusedEnter,
  cliLeaf,
  cliGroup,
  cliGroupWithRun,
  leafResult,
  aggregateResult,
  mixedResolve,
  recoveredWithoutPeriod,
  emptyCliCommand,
  publishedWithoutAccepted,
]

test('assertNever has one implementation shared by contracts and value', () => {
  assert.equal(valueLib.assertNever, shared.assertNever, 'value must re-export the shared assertNever')
  assert.throws(
    () => (shared.assertNever as (value: string, context?: string) => never)('unexpected', 'ReadResult.status'),
    /unexpected ReadResult\.status: "unexpected"/,
  )
})

test('every BIZSIM_WEB_* code is owned by BIZSIM_ERROR_CODES and none is hardcoded in egress', () => {
  const codes = new Set<string>(Object.values(shared.BIZSIM_ERROR_CODES))
  for (const code of [
    'BIZSIM_WEB_LEDGER_UNREADABLE',
    'BIZSIM_WEB_SENSITIVE_SOURCE',
    'BIZSIM_WEB_STATE_UNREADABLE',
    'BIZSIM_WEB_V2_LEDGER_UNREADABLE',
    'BIZSIM_WEB_V2_LEDGER_INVALID',
    'BIZSIM_WEB_SEARCH_DENIED',
    'BIZSIM_WEB_PHASE_FROZEN',
    'BIZSIM_WEB_PLAN_ABSENT',
    'BIZSIM_WEB_PLAN_UNREADABLE',
    'BIZSIM_WEB_PLAN_UNAPPROVED',
    'BIZSIM_WEB_URL_MISSING',
    'BIZSIM_WEB_PLAN_URLS_INVALID',
    'BIZSIM_WEB_PLAN_ENTRY_INVALID',
    'BIZSIM_WEB_URL_NOT_APPROVED',
  ]) {
    assert.ok(codes.has(code), `${code} must be in BIZSIM_ERROR_CODES`)
  }
  const source = fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/src/hitl/egress.ts'), 'utf8')
  assert.doesNotMatch(source, /['"]BIZSIM_WEB_[A-Z0-9_]+['"]/, 'egress must name web codes through BIZSIM_ERROR_CODES')
})

test('getHostService validates the ctx record once and degrades to null', () => {
  const agents = { get: () => 'agent' }
  assert.equal(getHostService({ get: name => (name === 'agents' ? agents : null) }, 'agents'), agents)
  assert.equal(getHostService({ get: name => (name === 'agents' ? 42 : null) }, 'agents'), null)
  assert.equal(getHostService({ get: () => null }, 'workingDirectory'), null)
  assert.equal(getHostService({ get: () => { throw new Error('unavailable') } }, 'agents'), null)
  assert.equal(getHostService(null, 'sessionQuery'), null)
})

test('ArtifactSink keeps content errors out of readErrors', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const basisFile = path.join(runDir, 'basis/basis.json')
  const basis = JSON.parse(fs.readFileSync(basisFile, 'utf8')) as { items: unknown }
  basis.items = 'not-an-array'
  fs.writeFileSync(basisFile, JSON.stringify(basis))

  const projection = buildProjection(runDir)
  assert.ok(projection.errors.some(line => line.includes('basis/basis.json: items must be an array')))
  assert.ok(
    !projection.readErrors.some(line => line.includes('basis/basis.json: items must be an array')),
    'a content-shape complaint belongs to gateErrors, not readErrors',
  )
})

test('readAskInvalidation fails closed to the discriminated never variant', () => {
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-ask-invalidation-'))
  try {
    fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'logs/asks.invalidated.json'), '{not-json')
    assert.deepEqual(readAskInvalidation(runDir), { kind: 'never' })
  } finally {
    fs.rmSync(runDir, { recursive: true, force: true })
  }
})

test('adoptionGuardsOpen accepts unvalidated JSON objects honestly and fails closed on malformed guards', () => {
  const unvalidated: Readonly<Record<string, unknown>> = {
    call: { recommendation: 'conditional_go' },
    instrument: {
      validation: {
        conditions: [
          { id: 'CG-1', severity: 'critical', status: 'open', text: 'Need proof' },
          { id: 'CG-2', severity: 'critical', status: 'satisfied', text: 'Done' },
        ],
      },
    },
  }
  const open = adoptionGuardsOpen(unvalidated)
  assert.equal(open.length, 1)
  assert.equal(open[0]?.id, 'CG-1')

  assert.throws(
    () => adoptionGuardsOpen({ call: { recommendation: 'conditional_go' }, instrument: { validation: { conditions: 'bad' } } }),
    /must be an array/,
  )
  assert.throws(
    () => adoptionGuardsOpen({ call: { recommendation: 'conditional_go' }, instrument: { validation: { conditions: [null] } } }),
    /must contain objects/,
  )
})
