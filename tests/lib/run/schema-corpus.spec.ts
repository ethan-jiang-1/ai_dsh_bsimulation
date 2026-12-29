import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import {
  SUPPORTED_SCHEMA_MIN,
  describeSupportedSchemaRange,
  effectiveStateSchemaVersion,
  isSupportedSchemaVersion,
  mutateState,
  newState,
  readState,
  recordSchemaVersionOf,
} from '../../../packages/bizsim-pack/src/lib/state.ts'
import { acceptPackForRun } from '../../../packages/bizsim-pack/src/lib/pack-accept.ts'
import { migrateCase } from '../../../packages/bizsim-pack/scripts/bsim/commands/migrate.ts'
import { checkAgentPack } from '../../../packages/bizsim-pack/src/lib/gates/agent-pack.ts'
import { phaseGates, runGate, runGates } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { nextGate } from '../../../packages/bizsim-pack/src/lib/navigation.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { checkBasis } from '../../../packages/bizsim-pack/src/lib/gates/basis.ts'
import { checkWhatIfScenario } from '../../../packages/bizsim-pack/src/lib/methods/what-if.ts'
import { checkCashflowScenario } from '../../../packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts'
import { renderDecisionPack } from '../../../packages/bizsim-pack/src/lib/pack.ts'
import { checkBrief } from '../../../packages/bizsim-pack/src/lib/gates/brief.ts'
import { checkFinal } from '../../../packages/bizsim-pack/src/lib/gates/final.ts'
import { checkPanel } from '../../../packages/bizsim-pack/src/lib/gates/panel.ts'
import { checkSources } from '../../../packages/bizsim-pack/src/lib/gates/sources.ts'
import { checkScenario } from '../../../packages/bizsim-pack/src/lib/gates/scenario.ts'
import { briefDigest, renderBriefText, writeBrief } from '../../../packages/bizsim-pack/src/lib/brief.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CORPUS = path.resolve(HERE, '../../fixtures/schema-corpus')

function copyFixture(name: string): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-corpus-${name}-`))
  const dest = path.join(tmp, name)
  fs.cpSync(path.join(CORPUS, name), dest, { recursive: true })
  return dest
}

test('v11 corpus preserves v2 insertion-order basisDigest while v14 defaults to v3 key-sorted basisDigest', () => {
  const v11Dir = path.join(CORPUS, 'v11')
  const v11State = readState(v11Dir)
  assert.equal(v11State.basis_digest_version, 2)
  assert.equal(basisDigest(v11Dir), v11State.basis_digest)

  // Key reordering changes v2 digest (insertion order preserved).
  const v11Copy = copyFixture('v11')
  try {
    const srcPath = path.join(v11Copy, 'basis/sources.json')
    const parsed = JSON.parse(fs.readFileSync(srcPath, 'utf8')) as { schema: unknown; sources: Record<string, unknown>[] }
    const reordered = {
      schema: parsed.schema,
      sources: parsed.sources.map(item => Object.fromEntries(Object.keys(item).reverse().map(k => [k, item[k]]))),
    }
    fs.writeFileSync(srcPath, `${JSON.stringify(reordered, null, 2)}\n`, 'utf8')
    assert.notEqual(basisDigest(v11Copy), v11State.basis_digest)
  } finally {
    fs.rmSync(path.dirname(v11Copy), { recursive: true, force: true })
  }

  // New runs default to basis_digest_version: 3 and v14 ignores sources.json key order.
  const fresh = newState({ runId: 'fresh-v3', runType: 'quick_review', bpSha256: 'a'.repeat(64) })
  assert.equal(fresh.basis_digest_version, 3)

  const v14Dir = path.join(CORPUS, 'v14')
  const v14State = readState(v14Dir)
  assert.equal(v14State.basis_digest_version, 3)
  assert.equal(basisDigest(v14Dir), v14State.basis_digest)

  const v14Copy = copyFixture('v14')
  try {
    const srcPath = path.join(v14Copy, 'basis/sources.json')
    const parsed = JSON.parse(fs.readFileSync(srcPath, 'utf8')) as { schema: unknown; sources: Record<string, unknown>[] }
    const reordered = {
      schema: parsed.schema,
      sources: parsed.sources.map(item => Object.fromEntries(Object.keys(item).reverse().map(k => [k, item[k]]))),
    }
    fs.writeFileSync(srcPath, `${JSON.stringify(reordered, null, 2)}\n`, 'utf8')
    assert.equal(basisDigest(v14Copy), v14State.basis_digest)
  } finally {
    fs.rmSync(path.dirname(v14Copy), { recursive: true, force: true })
  }
})

test('v15-future corpus parses envelope cleanly, fails closed in gates, and projects incompatible without corrupt-state errors', async () => {
  const v15Dir = path.join(CORPUS, 'v15-future')
  const state = readState(v15Dir)
  assert.equal(state.run_schema_version, 15)
  assert.equal(state.run_id, 'corpus-v15-future')

  const pack = checkAgentPack(v15Dir)
  assert.equal(pack.ok, false)
  assert.match(pack.errors.join('; '), /outside this pack's supported range/)

  for (const gate of ['panel', 'structure', 'all'] as const) {
    const res = runGate(v15Dir, gate)
    assert.equal(res.ok, false, `runGate(${gate}) must fail closed on v15-future`)
    assert.match(res.errors.join('; '), /outside this pack's supported range/)
  }

  const agg = runGates(v15Dir, ['all'])
  assert.equal(agg.ok, false)
  assert.match(agg.errors.join('; '), /outside this pack's supported range/)

  const proj = buildProjection(v15Dir)
  assert.equal(proj.pack_compat.status, 'incompatible')
  assert.equal(proj.pack_compat.recoverable, false)
  assert.equal(proj.schema_compat, 'future')
  assert.equal(proj.legacy, false)
  assert.equal(proj.final.exists, true)
  assert.equal(proj.brief, null)
  assert.match(proj.errors.join('; '), /outside this pack's supported range/)
  assert.equal(proj.errors.some(e => /invalid phase|basis_digest_version|simulation/i.test(e)), false)

  const { buildStudioDetail } = await import('../../../packages/bizsim-pack/src/cockpit/studio.ts')
  const studio = buildStudioDetail(v15Dir, state)
  assert.equal(studio.schema, 'bizsim-studio/1')
  assert.deepEqual(studio.basis.items, [])
  assert.match(studio.errors.join('; '), /outside this pack's supported range/)
})

test('v6-retired corpus preserves envelope, reports incompatible in pack/projection, and keeps FINAL readable', () => {
  const v6Dir = path.join(CORPUS, 'v6-retired')
  const state = readState(v6Dir)
  assert.equal(state.run_schema_version, 6)

  const pack = checkAgentPack(v6Dir)
  assert.equal(pack.ok, false)
  assert.match(pack.errors.join('; '), /outside this pack's supported range/)

  const proj = buildProjection(v6Dir)
  assert.equal(proj.pack_compat.status, 'incompatible')
  assert.equal(proj.pack_compat.recoverable, false)
  assert.equal(proj.schema_compat, 'retired')
  assert.equal(proj.legacy, true)
  assert.equal(proj.final.exists, true)
  assert.match(proj.errors.join('; '), /outside this pack's supported range/)
})

test('unversioned corpus resolves v0 gates instead of defaulting undefined to v14', () => {
  const unversionedDir = path.join(CORPUS, 'unversioned')
  const state = readState(unversionedDir)
  assert.equal(state.run_schema_version, undefined)

  const next = nextGate(state)
  assert.equal(next.target, 'reviewed')
  assert.deepEqual(next.gates, phaseGates('quick_review', 'reviewed', 0))
  assert.equal(next.gates.includes('brief'), false)
  assert.equal(next.gates.includes('authorize'), false)

  const intakeNext = nextGate({ ...state, phase: 'intake' })
  assert.deepEqual(intakeNext.gates, [])
})

test('state missing run_schema_version falls back to RUN_RECORD.md version across basis, methods, and pack', () => {
  const v11Copy = copyFixture('v11')
  try {
    const stateFile = path.join(v11Copy, 'state.json')
    const raw = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
    delete raw.run_schema_version
    fs.writeFileSync(stateFile, `${JSON.stringify(raw, null, 2)}\n`, 'utf8')

    const partial = readState(v11Copy)
    assert.equal(recordSchemaVersionOf(v11Copy), 11)
    assert.equal(effectiveStateSchemaVersion(v11Copy, partial), 11)

    // Basis v11 does not require v13 columns (value/unit/time_scope), while effective version is 11.
    const basisRes = checkBasis(v11Copy)
    assert.equal(basisRes.ok, true, basisRes.errors.join('; '))

    // Pack export must NOT treat record-backed v11 as schema < 9 legacy.
    const exported = renderDecisionPack(v11Copy)
    assert.equal(exported.markdown.includes('legacy'), false)

    // What-if and cashflow helpers accept record-backed state without crashing.
    const whatIfRes = checkWhatIfScenario(v11Copy, partial)
    assert.equal(Array.isArray(whatIfRes.errors), true)
    const cashflowRes = checkCashflowScenario(v11Copy, partial)
    assert.equal(Array.isArray(cashflowRes.errors), true)

    // Projection must use effective version 11 (not 0 or 14) for schema, process.gates, and legacy flag.
    const proj = buildProjection(v11Copy)
    assert.equal(proj.run.schema, 11)
    assert.equal(proj.legacy, false)
    assert.deepEqual(proj.process.gates, phaseGates(partial.run_type, partial.phase, 11))

    // Raising RUN_RECORD.md to v13 without changing state.json enforces v13 Basis columns.
    const recPath = path.join(v11Copy, 'RUN_RECORD.md')
    fs.writeFileSync(recPath, fs.readFileSync(recPath, 'utf8').replace('| run_schema_version | 11 |', '| run_schema_version | 13 |'), 'utf8')
    const basisV13 = checkBasis(v11Copy)
    assert.equal(basisV13.ok, false)
    assert.match(basisV13.errors.join('; '), /value column|unit column|time_scope column/)
  } finally {
    fs.rmSync(path.dirname(v11Copy), { recursive: true, force: true })
  }
})

function seedV14ReviewedWithOpenCriticalGuard(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-corpus-v14-guard-'))
  const runDir = path.join(tmp, 'ws', 'runs', 'case-guard')
  const bpPath = path.join(CORPUS, 'v14', 'input', 'BP.md')
  initRun({ runDir, bpPath, runType: 'quick_review', language: 'zh', question: 'Should pilot launch?' })
  const bpSha = readState(runDir).bp_sha256
  const sourcesJson = `${JSON.stringify({
    schema: 1,
    sources: [{
      source_id: 'SRC-1',
      kind: 'bp',
      locator: 'input/BP.md',
      owner: 'lead',
      sha256: bpSha,
      readiness: 'evidence_ready',
      sensitivity: 'internal',
    }],
  }, null, 2)}\n`
  const basisJson = `${JSON.stringify({
    schema: 1,
    items: [{
      basis_id: 'B-01',
      role: 'bp_number',
      source_ref: 'SRC-1',
      value_kind: 'number',
      value: '100',
      unit: 'CNY',
      time_scope: 'monthly',
      materiality: 'decision_critical',
      use_mode: 'base',
      status: 'usable',
      confidence: 'high',
      route_or_revisit: 'verify invoice',
      frame_ref: '',
    }],
  }, null, 2)}\n`
  const basisMd = [
    '# Basis', '',
    '## Readiness Summary', '',
    '| class | refs | summary | route |',
    '|---|---|---|---|',
    '| decision_critical | B-01 | ok | verify invoice |', '',
    '## Basis Items', '',
    '| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | route_or_revisit | frame_ref |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    '| B-01 | bp_number | SRC-1 | number | 100 | CNY | monthly | decision_critical | base | usable | high | verify invoice |  |', '',
    '## Sources', '',
    '| source_id | kind | locator | owner | sha256 | readiness | sensitivity |',
    '|---|---|---|---|---|---|---|',
    `| SRC-1 | bp | input/BP.md | lead | ${bpSha} | evidence_ready | internal |`, '',
    '## Coverage', '',
    '| item | requirement | state | route |',
    '|---|---|---|---|',
    '| Monthly fee | required | available | none |', '',
  ].join('\n')
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'basis/BASIS.md'), basisMd, 'utf8')
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), basisJson, 'utf8')
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), sourcesJson, 'utf8')
  const digest = basisDigest(runDir)
  mutateState(runDir, (s) => { s.phase = 'basis'; s.status = 'draft_by_agent' })
  appendDecision(runDir, { type: 'basis_authorize', option: 'approve', digest, owner: 'operator' })
  mutateState(runDir, (s) => { s.phase = 'reviewed'; s.status = 'human_review_needed'; s.iteration = 1; s.basis_digest = digest })
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), `${JSON.stringify({ schema_version: 1, derived: [], scenarios: [] }, null, 2)}\n`, 'utf8')
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'assessment/DECISIONS.md'), '# Register\n\n| D-ID | claim | evidence_refs | basis_refs | confidence | owner | status |\n|---|---|---|---|---|---|---|\n| D-001 | Base fee holds | SRC-1 | B-01 | medium | analyst | accepted |\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), '# Assessment\n\n## Decision brief\n\n<!-- bizsim:brief:start -->\n<!-- bizsim:brief:end -->\n', 'utf8')
  const brief = {
    schema: 'decision-brief/1',
    call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'Needs pilot verification', owner: 'sponsor', clock: '30d', reversibility: 'two_way' },
    criteria: { used: ['margin > 0'], opposite_branch: 'stop if churn rises' },
    crux: [{ id: 'C-1', claim: 'Margin stays positive', why: 'Drives payback', status: 'verified', refs: ['B-01'] }],
    change: [{ variable: 'Monthly fee', current: 100, threshold: 85, effect: 15, effect_kind: 'delta', unit: 'CNY', period: 'month', source: 'B-01', not_computed: true, reason: 'manual check' }],
    against: { dissent: [{ lens: 'finance', claim: 'Pilot pending', resolved_by: 'pilot' }], red_team: [{ failure_mode: 'Churn', kill_criterion: 'Retention < 25%' }] },
    gaps: [{ gap: 'Pilot renewal missing', impact: 'Delays payback', owner: 'ops', route: 'pilot', route_kind: 'evidence', due: '2027-01-15', critical: false }],
    instrument: {
      inputs: 'Synthetic BP',
      analysis: 'Static check',
      not_done: 'No live pilot',
      panel: { nature: 'quick_review', confidence: 3, scale: '1-5' },
      validation: { assessment: 'open finding', candidate: 'none', conditions: [{ id: 'G-1', severity: 'critical', status: 'pending', text: 'Need pilot proof' }] },
    },
    ask: {
      question: 'How to proceed?',
      options: [
        { label: 'Adopt', consequence: 'Start pilot', protocol_option: 'adopt' },
        { label: 'Revise', consequence: 'Collect data first', protocol_option: 'revise' },
      ],
      recommended: 'Revise',
    },
    provenance: { as_of: '2026-12-28T00:00:00.000Z', decisions_recorded: ['DEC-001'], source_iteration: 1, source_basis_digest: digest },
  }
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
  return runDir
}

function writeMinimalFinal(runDir: string, outcome: string, h2Id: string): void {
  fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), [
    '# Final',
    `- outcome_kind: ${outcome}`, '',
    '## Decision brief', '',
    '<!-- bizsim:brief:start -->',
    '<!-- bizsim:brief:end -->', '',
    '## Decision question', '', 'Should pilot launch?', '',
    '## BP basis and fragile assumptions', '', 'B-01 holds.', '',
    '## Scenario table', '', 'Base fee 100 CNY.', '',
    '## Key judgments', '', 'D-001 accepted.', '',
    '## Expert panel', '', 'Not run for quick_review.', '',
    '## Red team', '', 'Churn risk tracked.', '',
    '## Risks and triggers', '', 'Stop if retention < 25%.', '',
    '## 90-day actions', '', 'Collect pilot renewal.', '',
    '## Evidence map', '',
    '| claim | basis | judgment | decision | evidence |',
    '|---|---|---|---|---|',
    `| Base fee holds | B-01 | D-001 | ${h2Id} | input/BP.md |`, '',
    '## Human decision record', '', `- H2: ${h2Id}`, '',
    '## Open gaps', '', 'Pilot renewal pending.', '',
  ].join('\n'), 'utf8')
}

test('v11 corpus passes checkBrief, checkSources, and buildProjection cleanly without disk edits', () => {
  const v11Dir = path.join(CORPUS, 'v11')
  const briefRes = checkBrief(v11Dir)
  assert.equal(briefRes.ok, true, `v11 checkBrief failed: ${briefRes.errors.join('; ')}`)

  const sourcesRes = checkSources(v11Dir)
  assert.equal(sourcesRes.ok, true, `v11 checkSources failed: ${sourcesRes.errors.join('; ')}`)

  const proj = buildProjection(v11Dir)
  assert.notEqual(proj.readiness.state, 'not_ready')
  assert.equal(
    proj.errors.some(e => /formula_ref|critical guard unsatisfied|basis_digest/i.test(e)),
    false,
    `unexpected v11 projection errors: ${proj.errors.join('; ')}`,
  )
})

test('v14 conditional_go open critical guard allows pre-H2 and revise/reject while blocking adopt and post-adopt tamper', () => {
  const runDir = seedV14ReviewedWithOpenCriticalGuard()
  try {
    // Pre-H2: writeBrief and checkBrief succeed (no deferred-CRITICAL deadlock).
    const preWrite = writeBrief(runDir)
    assert.equal(preWrite.ok, true, preWrite.ok ? '' : preWrite.errors.join('; '))
    const preCheck = checkBrief(runDir)
    assert.equal(preCheck.ok, true, preCheck.errors.join('; '))

    // revise/reject H2 route: writeBrief, checkBrief, and checkFinal all pass.
    appendDecision(runDir, { type: 'review_route', option: 'finalize', owner: 'operator' })
    assert.throws(
      () => appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' }),
      /critical guard unsatisfied/,
    )
    const reviseId = appendDecision(runDir, { type: 'candidate_disposition', option: 'revise', owner: 'operator' })
    writeMinimalFinal(runDir, 'revised', reviseId)
    assert.equal(writeBrief(runDir).ok, true)
    assert.equal(checkBrief(runDir).ok, true)
    const revisedFinal = checkFinal(runDir)
    assert.equal(revisedFinal.ok, true, revisedFinal.errors.join('; '))

    // checkFinal rejects non-v1 brief.schema even with a recomputed matching brief_digest.
    const decPath = path.join(runDir, 'assessment/DECISION.json')
    const parsed = JSON.parse(fs.readFileSync(decPath, 'utf8')) as Record<string, unknown>
    const v2Brief = { ...parsed, schema: 'decision-brief/2' }
    const v2Digest = briefDigest(runDir, v2Brief)
    fs.writeFileSync(decPath, `${JSON.stringify({ ...v2Brief, brief_digest: v2Digest }, null, 2)}\n`, 'utf8')
    const finalPath = path.join(runDir, 'deliverables/FINAL.md')
    const finalText = fs.readFileSync(finalPath, 'utf8')
    const replaced = finalText.replace(
      /<!-- bizsim:brief:start -->[\s\S]*?<!-- bizsim:brief:end -->/,
      renderBriefText(v2Brief, v2Digest).trim(),
    )
    fs.writeFileSync(finalPath, replaced, 'utf8')
    const badSchemaFinal = checkFinal(runDir)
    assert.equal(badSchemaFinal.ok, false)
    assert.match(badSchemaFinal.errors.join('; '), /schema/)
  } finally {
    fs.rmSync(path.dirname(path.dirname(path.dirname(runDir))), { recursive: true, force: true })
  }

  // Post-adopt tamper: switch recommendation back to conditional_go with open critical guard after adopt.
  const adoptDir = seedV14ReviewedWithOpenCriticalGuard()
  try {
    const decPath = path.join(adoptDir, 'assessment/DECISION.json')
    const parsed = JSON.parse(fs.readFileSync(decPath, 'utf8')) as Record<string, unknown>
    parsed.call = { ...(parsed.call as Record<string, unknown>), recommendation: 'go' }
    fs.writeFileSync(decPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8')
    appendDecision(adoptDir, { type: 'review_route', option: 'finalize', owner: 'operator' })
    const adoptId = appendDecision(adoptDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
    writeMinimalFinal(adoptDir, 'adopted', adoptId)
    assert.equal(writeBrief(adoptDir).ok, true)

    parsed.call = { ...(parsed.call as Record<string, unknown>), recommendation: 'conditional_go' }
    fs.writeFileSync(decPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8')
    assert.equal(writeBrief(adoptDir).ok, false)
    assert.match(checkBrief(adoptDir).errors.join('; '), /critical guard unsatisfied/)
    assert.match(checkFinal(adoptDir).errors.join('; '), /critical guard unsatisfied/)
  } finally {
    fs.rmSync(path.dirname(path.dirname(path.dirname(adoptDir))), { recursive: true, force: true })
  }
})

test('v14 rejects revisit:T+7 while v11 allows it, and v12 skips scenarios[].conditional_refs check', () => {
  const v14Copy = copyFixture('v14')
  try {
    const basisPath = path.join(v14Copy, 'basis/BASIS.md')
    fs.writeFileSync(basisPath, fs.readFileSync(basisPath, 'utf8').replace('revisit:2027-01-15', 'revisit:T+7'), 'utf8')
    const res = checkSources(v14Copy)
    assert.equal(res.ok, false)
    assert.match(res.errors.join('; '), /revisit:/)
  } finally {
    fs.rmSync(path.dirname(v14Copy), { recursive: true, force: true })
  }

  const v12Dir = seedV14ReviewedWithOpenCriticalGuard()
  try {
    mutateState(v12Dir, (s) => { s.run_schema_version = 12 })
    const recPath = path.join(v12Dir, 'RUN_RECORD.md')
    fs.writeFileSync(recPath, fs.readFileSync(recPath, 'utf8').replace('| run_schema_version | 14 |', '| run_schema_version | 12 |'), 'utf8')
    const basisJsonPath = path.join(v12Dir, 'basis/basis.json')
    const basisObj = JSON.parse(fs.readFileSync(basisJsonPath, 'utf8')) as { schema: number; items: Record<string, unknown>[] }
    basisObj.items[0]!.unit = 'EUR'
    basisObj.items.push({
      basis_id: 'B-02',
      role: 'assumption',
      source_ref: 'SRC-1',
      value_kind: 'number',
      value: '20',
      unit: 'customers',
      time_scope: 'monthly',
      materiality: 'scenario_material',
      use_mode: 'scenario',
      status: 'conditional',
      confidence: 'low',
      route_or_revisit: 'pilot',
      frame_ref: '',
    })
    fs.writeFileSync(basisJsonPath, `${JSON.stringify(basisObj, null, 2)}\n`, 'utf8')
    fs.writeFileSync(path.join(v12Dir, 'scenarios/model.json'), `${JSON.stringify({
      schema_version: 1,
      derived: [{
        metric_id: 'M-1',
        formula_ref: 'calc.revenue.v1',
        inputs: { customers: 'B-02', arpu: 'B-01' },
        output: 2000,
        unit: 'EUR',
      }],
      scenarios: [{
        id: 'base',
        overrides: {},
        outputs: { 'M-1': 2000 },
        deltas: { 'M-1': 0 },
      }],
    }, null, 2)}\n`, 'utf8')
    fs.writeFileSync(path.join(v12Dir, 'scenarios/SCENARIOS.md'), [
      '# Scenarios', '',
      '## Driver Tree', '',
      '| driver_id | formula | input_basis_refs |',
      '|---|---|---|',
      '| DR-1 | customers * arpu | B-01, B-02 |', '',
      '## Derived Metrics', '',
      '| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |',
      '|---|---|---|---|---|---|---|',
      '| M-1 | customers * arpu | calc.revenue.v1 | B-01, B-02 | 2000 | EUR | monthly |', '',
      '## Scenario Matrix', '',
      '| scenario | purpose | trigger | human_owner | outputs | no_alternative_reason |',
      '|---|---|---|---|---|---|',
      '| base | baseline | launch | sponsor | M-1=2000 | single pilot tier |', '',
    ].join('\n'), 'utf8')
    const v12Res = checkScenario(v12Dir)
    assert.equal(v12Res.ok, true, `v12 should skip conditional_refs: ${v12Res.errors.join('; ')}`)
  } finally {
    fs.rmSync(path.dirname(path.dirname(path.dirname(v12Dir))), { recursive: true, force: true })
  }
})

test('checkPanel fails closed on corrupt state.json instead of swallowing the throw', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-corpus-panel-corrupt-'))
  try {
    fs.writeFileSync(path.join(tmp, 'state.json'), '{broken json', 'utf8')
    fs.mkdirSync(path.join(tmp, 'panel/verdicts'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'panel/RUBRIC.md'), '# Rubric\n\n## Scale\n\n1-5\n\n## Axes\n\n- fit\n', 'utf8')
    fs.writeFileSync(path.join(tmp, 'panel/brief.md'), '# Brief\n\n- Run: case-x\n- Basis: B-01\n- Scenarios: base\n', 'utf8')
    fs.writeFileSync(path.join(tmp, 'panel/PANEL.md'), '# Panel\n\n## Consensus\nAll support.\n\n## Dissent\nnone\n\n## Conditions\nnone\n\n## Unanswered\nnone\n', 'utf8')
    for (const lens of ['finance', 'ops', 'market']) {
      fs.writeFileSync(path.join(tmp, `panel/verdicts/${lens}.json`), JSON.stringify({
        lens, verdict: 'support', confidence: 4, top_strengths: ['ok'], top_risks: ['r'], must_answer: ['q'], kill_criteria: [], basis_refs: ['B-01'],
      }), 'utf8')
    }
    const res = checkPanel(tmp)
    assert.equal(res.ok, false)
    assert.match(res.errors.join('; '), /state:/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('T-028: SUPPORTED_SCHEMA_MIN is 11; retired v7..v10 fail closed while v11..v14 stay supported', () => {
  assert.equal(SUPPORTED_SCHEMA_MIN, 11)
  assert.equal(describeSupportedSchemaRange(), 'v11..v14')
  for (const retired of [6, 7, 8, 9, 10]) assert.equal(isSupportedSchemaVersion(retired), false)
  for (const active of [11, 12, 13, 14]) assert.equal(isSupportedSchemaVersion(active), true)

  const v7Copy = copyFixture('v7')
  const migTarget = path.join(path.dirname(v7Copy), 'ws', 'runs', 'case-migrated-v7')
  try {
    const pack = checkAgentPack(v7Copy)
    assert.equal(pack.ok, false)
    assert.match(pack.errors.join('; '), /v11\.\.v14/)
    assert.throws(() => mutateState(v7Copy, (s) => { s.iteration += 1 }), /v11\.\.v14/)
    assert.throws(() => acceptPackForRun(v7Copy), /v11\.\.v14/)
    assert.throws(() => migrateCase.run({ positional: ['migrate-case', v7Copy, migTarget], flags: {} }), /v11\.\.v14/)
    const proj = buildProjection(v7Copy)
    assert.equal(proj.pack_compat.status, 'incompatible')
    assert.equal(proj.pack_compat.recoverable, false)
  } finally {
    fs.rmSync(path.dirname(v7Copy), { recursive: true, force: true })
  }

  for (const retired of [7, 8, 9, 10]) {
    const dir = seedV14ReviewedWithOpenCriticalGuard()
    const mig = path.join(path.dirname(dir), `case-mig-v${retired}`)
    try {
      mutateState(dir, (s) => { s.run_schema_version = retired })
      assert.equal(checkAgentPack(dir).ok, false)
      assert.match(checkAgentPack(dir).errors.join('; '), /v11\.\.v14/)
      assert.throws(() => mutateState(dir, (s) => { s.iteration += 1 }), /v11\.\.v14/)
      assert.throws(() => acceptPackForRun(dir), /v11\.\.v14/)
      assert.throws(() => migrateCase.run({ positional: ['migrate-case', dir, mig], flags: {} }), /v11\.\.v14/)
      assert.equal(buildProjection(dir).pack_compat.status, 'incompatible')
    } finally {
      fs.rmSync(path.dirname(path.dirname(path.dirname(dir))), { recursive: true, force: true })
    }
  }
})
