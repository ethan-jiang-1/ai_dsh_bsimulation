import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import {
  PHASES,
  RUN_TYPES,
  TRANSITIONS,
  deriveCurrent,
  isTransitionAllowed,
  readState,
  writeCurrent,
} from '../../../packages/bizsim-pack/src/lib/state.ts'
import { deriveCompass, nextGate } from '../../../packages/bizsim-pack/src/lib/navigation.ts'
import { phaseGates } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { checkStructure } from '../../../packages/bizsim-pack/src/lib/gates/structure.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { researchApprovalOf } from '../../../packages/bizsim-pack/src/lib/research.ts'
import { webEgressDecision } from '../../../packages/bizsim-pack/src/hitl/egress.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { appendPresentReceipt } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { rerun } from '../../../packages/bizsim-pack/scripts/bsim/commands/rerun.ts'
import {
  writeAssessment,
  writeBasis,
  writeFinal,
  writeFrame,
  writePanel,
  writePevLane,
  writeScenarios,
} from '../../helpers/run.ts'
import { BP } from '../../helpers/paths.ts'
import { fileHashes } from '../../helpers/hash.ts'
import { sessionHeader, writeSessionEvents } from '../../helpers/session-events.ts'

const tempDirs: string[] = []
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-seq-${prefix}-`))
  tempDirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

function setState(runDir: string, patch: Record<string, unknown>): void {
  const file = path.join(runDir, 'state.json')
  const current = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  fs.writeFileSync(file, `${JSON.stringify({ ...current, ...patch }, null, 2)}\n`)
}

/** Seed a reviewed quick_review run without going through the CLI. */
function seedReviewedCase(runDir: string): void {
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Should we launch?' })
  writeFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  setState(runDir, { phase: 'basis', status: 'draft_by_agent', basis_digest: digest })
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  setState(runDir, { phase: 'reviewed', status: 'human_review_needed', basis_digest: digest })
  writeCurrent(runDir)
}

/**
 * The sequence invariant: after every step the derived views must equal a
 * fresh derivation from the authored state, and the gate list must be the one
 * the phase-gate table derives (no remembered/stale projection).
 */
function assertDerivedViewsAgree(runDir: string): void {
  const state = readState(runDir)
  const current = fs.readFileSync(path.join(runDir, 'CURRENT.md'), 'utf8')
  assert.equal(current, deriveCompass(runDir, state), 'CURRENT.md must equal a fresh deriveCompass(state)')
  const gate = nextGate(state)
  if (gate.target !== null) {
    assert.deepEqual(gate.gates, phaseGates(state.run_type, gate.target, state.run_schema_version))
  }
  const projection = buildProjection(runDir)
  assert.equal(projection.run.phase, state.phase)
  assert.equal(projection.run.status, state.status)
  assert.equal(projection.run.revision, state.revision)
  assert.deepEqual(projection.process.gates, phaseGates(state.run_type, state.phase, state.run_schema_version))
  const structure = checkStructure(runDir)
  const staleGate = structure.errors.filter(error =>
    /Gate line is not derived from state\.json|CURRENT\.md is missing the Gate line/.test(error))
  assert.deepEqual(staleGate, [], `the structure gate must re-derive CURRENT.md from authored state: ${staleGate.join('; ')}`)
}

/** Deterministic PRNG so a failing seed is replayable. */
function seededRandom(seed: number): () => number {
  let value = seed >>> 0
  return () => {
    value = (value + 0x6d2b79f5) >>> 0
    let t = value
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** All simple paths from intake to closed, enumerated from the real transition table. */
function phasePaths(): string[][] {
  const paths: string[][] = []
  const walk = (trail: string[]): void => {
    const last = trail[trail.length - 1] ?? ''
    if (last === 'closed') {
      paths.push(trail)
      return
    }
    for (const next of TRANSITIONS[last] ?? []) {
      if (trail.includes(next)) continue
      walk([...trail, next])
    }
  }
  walk(['intake'])
  return paths
}

function modelState(phase: string, runType: string, schemaVersion: number, status: string) {
  return {
    run_id: 'sequence-model',
    run_type: runType,
    run_schema_version: schemaVersion,
    phase,
    status,
    iteration: 0,
    revision: 1,
    active_decision: null,
    active_candidate: null,
    session_id: null,
    bp_sha256: 'a'.repeat(64),
    basis_digest: null,
    created_at: '2026-12-21T00:00:00.000Z',
    updated_at: '2026-12-21T00:00:00.000Z',
  }
}

test('seeded phase-graph walks enumerate RUN_TYPES and keep gate derivations consistent', () => {
  const paths = phasePaths()
  assert.ok(paths.length >= 2)
  for (const path of paths) {
    for (let index = 1; index < path.length; index += 1) {
      assert.equal(isTransitionAllowed(path[index - 1] ?? '', path[index] ?? ''), true)
    }
    assert.ok(PHASES.includes(path[0] as (typeof PHASES)[number]))
    assert.equal(path[path.length - 1], 'closed')
  }

  const seeds = Array.from({ length: 12 }, (_, index) => index + 1)
  const coveredRunTypes = new Set<string>()
  const coveredSchemaVersions = new Set<number>()
  const coveredTerminals = new Set<string>()
  for (const seed of seeds) {
    const random = seededRandom(seed)
    const path = paths[Math.floor(random() * paths.length)] ?? []
    const runType = RUN_TYPES[Math.floor(random() * RUN_TYPES.length)] ?? RUN_TYPES[0]
    const schemaVersion = random() < 0.25 ? 8 : 12
    const terminal = random() < 0.25 ? 'blocked' : random() < 0.2 ? 'superseded' : 'draft_by_agent'
    coveredRunTypes.add(runType)
    coveredSchemaVersions.add(schemaVersion)
    coveredTerminals.add(terminal)

    for (const phase of path) {
      const state = modelState(phase, runType, schemaVersion, terminal === 'draft_by_agent' ? 'draft_by_agent' : terminal)
      assert.match(deriveCurrent(state), new RegExp(`^- phase: ${phase}$`, 'm'))
      const gate = nextGate(state)
      if (gate.target !== null) assert.deepEqual(gate.gates, phaseGates(runType, gate.target, schemaVersion))
      if (terminal !== 'draft_by_agent') assert.deepEqual(gate.gates, [])
    }
  }
  assert.deepEqual([...coveredRunTypes].sort(), [...RUN_TYPES].sort(), 'the seeds must cover every RUN_TYPE')
  assert.deepEqual([...coveredSchemaVersions].sort((a, b) => a - b), [8, 12], 'the seeds must cover legacy v8 and current v12')
  assert.deepEqual([...coveredTerminals].sort(), ['blocked', 'draft_by_agent', 'superseded'], 'the seeds must cover the terminal branches')
})

test('sequence: rerun → present → publish keeps derived views in agreement and invalidates the old receipt', () => {
  const root = tempDir('rerun')
  const home = path.join(root, 'home')
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const runDir = path.join(root, 'ws', 'runs', 'case-seq')
    seedReviewedCase(runDir)
    setState(runDir, { session_id: 'session-seq' })
    writeFinal(runDir)
    writeCurrent(runDir)
    const sessionFile = path.join(home, 'sessions', 'ws', 'session-seq', 'session.v4.jsonl')
    writeSessionEvents(sessionFile, [
      sessionHeader({ id: 'session-seq', cwd: path.join(root, 'ws') }),
      { type: 'deliverables/presented', seq: 10, data: { files: ['deliverables/FINAL.md'] } },
    ])
    appendPresentReceipt(runDir, {
      schema: 1,
      session_id: 'session-seq',
      path: 'deliverables/FINAL.md',
      seq: 10,
      call_id: null,
      turn: null,
      presented_at: new Date().toISOString(),
      pack: null,
    })
    assertDerivedViewsAgree(runDir)

    // Step 1 — rerun: the old receipt must stop being accepted.
    rerun.run({ positional: ['rerun', runDir], flags: { reason: 'revise' } })
    assert.equal(readState(runDir).phase, 'basis')
    assertDerivedViewsAgree(runDir)
    fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), 'COMPLETELY DIFFERENT UNPRESENTED V2\n')
    setState(runDir, { phase: 'closed', status: 'closed_unpublished' })
    writeCurrent(runDir)
    const beforeRefusal = fileHashes(runDir)
    const beforeRevision = readState(runDir).revision
    assert.throws(() => publishRun(runDir), /present evidence predates the latest rerun/)
    const afterRefusal = fileHashes(runDir)
    // A failed gate appends its audit row to logs/checks.md by design; the
    // refused command must leave state and every other artifact untouched.
    delete beforeRefusal['logs/checks.md']
    delete afterRefusal['logs/checks.md']
    assert.deepEqual(afterRefusal, beforeRefusal, 'a refused publish must leave state and artifacts unchanged')
    assert.equal(readState(runDir).revision, beforeRevision)
    assertDerivedViewsAgree(runDir)

    // Step 2 — present: a new session event after the rerun makes the receipt current again.
    fs.appendFileSync(
      sessionFile,
      `${JSON.stringify({ type: 'deliverables/presented', seq: 11, data: { files: ['deliverables/FINAL.md'] } })}\n`,
    )
    appendPresentReceipt(runDir, {
      schema: 1,
      session_id: 'session-seq',
      path: 'deliverables/FINAL.md',
      seq: 11,
      call_id: null,
      turn: null,
      presented_at: new Date().toISOString(),
      pack: null,
    })
    assertDerivedViewsAgree(runDir)

    // Step 3 — publish: the sequence ends with a fresh accepted working view.
    assert.equal(publishRun(runDir).status, 'accepted_working_view')
    assertDerivedViewsAgree(runDir)
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  }
})

test('sequence: research approve → reject → approve → block invalidates approval at each turn', () => {
  const root = tempDir('research')
  const runDir = path.join(root, 'ws', 'runs', 'case-res')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  writeFrame(runDir)
  writeBasis(runDir)
  setState(runDir, { phase: 'basis', status: 'draft_by_agent' })
  writeCurrent(runDir)
  const url = 'https://example.com/report'
  const planFile = path.join(runDir, 'research/plan.json')
  const plan: Record<string, unknown> = {
    schema: 1,
    plan_id: 'P1',
    gap_basis_refs: ['B-1'],
    purpose: 'market size',
    urls: [{ url, purpose: 'benchmark' }],
    limits: { max_pages: 1 },
    output_handling: 'summarize in basis/sources.json',
    status: 'approved',
    approved_by: null,
  }
  fs.mkdirSync(path.dirname(planFile), { recursive: true })
  const writePlan = (): void => {
    fs.writeFileSync(planFile, `${JSON.stringify(plan, null, 2)}\n`)
  }

  const approveOne = appendDecision(runDir, { type: 'research_approve', option: 'approve', owner: 'human', note: 'plan=P1' })
  plan.approved_by = approveOne
  writePlan()
  assert.equal(researchApprovalOf(runDir, plan).approved, true)
  assert.equal(webEgressDecision(runDir, 'web_fetch', { url }), null)
  assertDerivedViewsAgree(runDir)

  appendDecision(runDir, { type: 'research_approve', option: 'reject', note: 'revoked' })
  assert.equal(researchApprovalOf(runDir, plan).approved, false)
  assert.ok(webEgressDecision(runDir, 'web_fetch', { url }))
  assertDerivedViewsAgree(runDir)

  const approveTwo = appendDecision(runDir, { type: 'research_approve', option: 'approve', owner: 'human', note: 'plan=P1 again' })
  plan.approved_by = approveTwo
  writePlan()
  assert.equal(researchApprovalOf(runDir, plan).approved, true)
  assert.equal(webEgressDecision(runDir, 'web_fetch', { url }), null)
  assertDerivedViewsAgree(runDir)

  appendDecision(runDir, { type: 'block_disposition', option: 'block', note: 'halt' })
  assert.equal(readState(runDir).status, 'blocked')
  assert.equal(researchApprovalOf(runDir, plan).approved, false)
  assert.ok(webEgressDecision(runDir, 'web_fetch', { url }))
  assertDerivedViewsAgree(runDir)
})
