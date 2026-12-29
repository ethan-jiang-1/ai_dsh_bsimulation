import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import {
  PHASES,
  RUN_TYPES,
  TRANSITIONS,
  isTransitionAllowed,
  mutateState,
  readState,
  withGuardedCaseLock,
  writeCurrent,
  type RunPhase,
  type RunState,
  type RunStatus,
  type RunType,
} from '../../../packages/bizsim-pack/src/lib/state.ts'
import { deriveCompass, nextGate } from '../../../packages/bizsim-pack/src/lib/navigation.ts'
import { phaseGates } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { checkStructure } from '../../../packages/bizsim-pack/src/lib/gates/structure.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { basisDigest, planDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { researchApprovalOf } from '../../../packages/bizsim-pack/src/lib/research.ts'
import { webEgressDecision } from '../../../packages/bizsim-pack/src/hitl/egress.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { appendPresentReceipt } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { packIdentity } from '../../../packages/bizsim-pack/src/lib/pack-id.ts'
import { attachSession } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { decisionRows } from '../../../packages/bizsim-pack/src/lib/decisions.ts'
import { writeBrief } from '../../../packages/bizsim-pack/src/lib/brief-render.ts'
import { checkBrief } from '../../../packages/bizsim-pack/src/lib/gates/brief.ts'
import { checkFinal } from '../../../packages/bizsim-pack/src/lib/gates/final.ts'
import { rerun } from '../../../packages/bizsim-pack/scripts/bsim/commands/rerun.ts'
import {
  decisionReviewedViaCli,
  runCliInProcess,
  writeAssessment,
  writeBasis,
  writeCandidate,
  writeFinal,
  writeFrame,
  writePanel,
  writePevLane,
  writeScenarios,
} from '../../helpers/run.ts'
import { BP, ROOT } from '../../helpers/paths.ts'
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
  writeFrame(runDir, { evidence: 'public_research' })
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
function phasePaths(): RunPhase[][] {
  const paths: RunPhase[][] = []
  const walk = (trail: RunPhase[]): void => {
    const last = trail[trail.length - 1]
    if (!last || last === 'closed') {
      if (last === 'closed') paths.push(trail)
      return
    }
    for (const next of TRANSITIONS[last]) {
      if (trail.includes(next)) continue
      walk([...trail, next])
    }
  }
  walk(['intake'])
  return paths
}

function modelState(phase: RunPhase, runType: RunType, schemaVersion: number, status: RunStatus): RunState {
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
    const runType = RUN_TYPES[Math.floor(random() * RUN_TYPES.length)] ?? 'quick_review'
    const schemaVersion = random() < 0.25 ? 8 : 12
    const terminal: RunStatus = random() < 0.25 ? 'blocked' : random() < 0.2 ? 'superseded' : 'draft_by_agent'
    coveredRunTypes.add(runType)
    coveredSchemaVersions.add(schemaVersion)
    coveredTerminals.add(terminal)

    for (const phase of path) {
      const state = modelState(phase, runType, schemaVersion, terminal === 'draft_by_agent' ? 'draft_by_agent' : terminal)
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
  writeFrame(runDir, { evidence: 'public_research' })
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

  const approveOne = appendDecision(runDir, { type: 'research_approve', option: 'approve', owner: 'operator', note: 'plan=P1' })
  plan.approved_by = approveOne
  writePlan()
  assert.equal(researchApprovalOf(runDir, plan).approved, true)
  assert.equal(webEgressDecision(runDir, 'web_fetch', { url }), null)
  assertDerivedViewsAgree(runDir)

  appendDecision(runDir, { type: 'research_approve', option: 'reject', note: 'revoked', owner: 'operator' })
  assert.equal(researchApprovalOf(runDir, plan).approved, false)
  assert.ok(webEgressDecision(runDir, 'web_fetch', { url }))
  assertDerivedViewsAgree(runDir)

  const approveTwo = appendDecision(runDir, { type: 'research_approve', option: 'approve', owner: 'operator', note: 'plan=P1 again' })
  plan.approved_by = approveTwo
  writePlan()
  assert.equal(researchApprovalOf(runDir, plan).approved, true)
  assert.equal(webEgressDecision(runDir, 'web_fetch', { url }), null)
  assertDerivedViewsAgree(runDir)

  appendDecision(runDir, { type: 'block_disposition', option: 'block', note: 'halt', owner: 'operator' })
  assert.equal(readState(runDir).status, 'blocked')
  assert.equal(researchApprovalOf(runDir, plan).approved, false)
  assert.ok(webEgressDecision(runDir, 'web_fetch', { url }))
  assertDerivedViewsAgree(runDir)
})

test('a takeover after rerun cannot reuse a pre-rerun presentation', () => {
  const root = tempDir('relink')
  const home = path.join(root, 'home')
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const ws = path.join(root, 'ws')
    const runDir = path.join(ws, 'runs', 'case-relink')
    seedReviewedCase(runDir)
    writeFinal(runDir)

    const writeLog = (id: string, events: Array<Record<string, unknown>>): string => {
      const file = path.join(home, 'sessions', 'ws', id, 'session.v4.jsonl')
      writeSessionEvents(file, [
        sessionHeader({ id, cwd: ws }),
        { type: 'workspace-root/change', seq: 2, data: { cwd: runDir } },
        ...events,
      ])
      return file
    }
    // session-b presented FINAL in iteration 0 (seq 10). session-a is the
    // session linked when the rerun happens, and its log reaches seq 50.
    const sessionB = writeLog('session-b', [
      { type: 'deliverables/presented', seq: 10, data: { files: ['deliverables/FINAL.md'] } },
    ])
    writeLog('session-a', [
      { type: 'assistant/message', seq: 50, data: { content: [{ type: 'text', text: 'working' }] } },
    ])

    attachSession(runDir, 'session-b')
    attachSession(runDir, 'session-a', { takeover: true })
    assert.equal(readState(runDir).session_id, 'session-a')
    rerun.run({ positional: ['rerun', runDir], flags: { reason: 'revise' } })

    // The new iteration's FINAL is different and has never been presented.
    fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), 'NEW ITERATION FINAL NEVER PRESENTED\n')
    setState(runDir, { phase: 'closed', status: 'closed_unpublished' })
    writeCurrent(runDir)

    // Control: the watermark refuses the old evidence while session-a is linked.
    assert.throws(() => publishRun(runDir), /present evidence predates the latest rerun/)

    // A takeover to session-b (whose only presented event predates the rerun)
    // must not make that old presentation current again.
    attachSession(runDir, 'session-b', { takeover: true })
    assert.equal(readState(runDir).session_id, 'session-b')
    assert.throws(
      () => publishRun(runDir),
      /present evidence predates the latest rerun/,
      'a takeover after a rerun must not drop the watermark',
    )

    // A legitimate fresh present in the new session (a real v4 event carries
    // its time) is accepted again.
    const marker = JSON.parse(fs.readFileSync(path.join(runDir, 'logs/present.invalidated.json'), 'utf8')) as {
      invalidated_at: string
    }
    const freshTime = Date.parse(marker.invalidated_at) + 1000
    fs.appendFileSync(
      sessionB,
      `${JSON.stringify({ type: 'deliverables/presented', seq: 11, time: freshTime, data: { files: ['deliverables/FINAL.md'] } })}\n`,
    )
    assert.equal(publishRun(runDir).status, 'accepted_working_view')
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  }
})

test('a null rerun watermark still refuses evidence that predates invalidated_at', () => {
  const root = tempDir('rerun-null')
  const home = path.join(root, 'home')
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const ws = path.join(root, 'ws')
    const runDir = path.join(ws, 'runs', 'case-null-watermark')
    seedReviewedCase(runDir)
    setState(runDir, { session_id: 'session-null' })
    writeFinal(runDir)
    writeCurrent(runDir)
    const sessionFile = path.join(home, 'sessions', 'ws', 'session-null', 'session.v4.jsonl')
    writeSessionEvents(sessionFile, [
      sessionHeader({ id: 'session-null', cwd: ws }),
      { type: 'deliverables/presented', seq: 10, data: { files: ['deliverables/FINAL.md'] } },
    ])

    // The rerun cannot read the linked session log, so its marker has no seq
    // watermark: max_seq:null. It must still refuse the pre-rerun presentation
    // once the home is readable again.
    process.env.DSH_HOME = path.join(root, 'empty-home')
    rerun.run({ positional: ['rerun', runDir], flags: { reason: 'revise' } })
    const marker = JSON.parse(fs.readFileSync(path.join(runDir, 'logs/present.invalidated.json'), 'utf8')) as {
      invalidated_at: string
      max_seq: number | null
    }
    assert.equal(marker.max_seq, null)

    process.env.DSH_HOME = home
    fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), 'NEW ITERATION FINAL NEVER PRESENTED\n')
    setState(runDir, { phase: 'closed', status: 'closed_unpublished' })
    writeCurrent(runDir)
    assert.throws(
      () => publishRun(runDir),
      /present evidence predates the latest rerun/,
      'a null watermark must not accept a presentation from before invalidated_at',
    )

    // Boundary: a presentation that really postdates the rerun still publishes.
    const freshTime = Date.parse(marker.invalidated_at) + 1000
    fs.appendFileSync(
      sessionFile,
      `${JSON.stringify({ type: 'deliverables/presented', seq: 11, time: freshTime, data: { files: ['deliverables/FINAL.md'] } })}\n`,
    )
    assert.equal(publishRun(runDir).status, 'accepted_working_view')
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  }
})

/** A PEV-C lane for a candidate, with the plan digest the pev gate expects. */
function writeCandidateLane(runDir: string, candidate: string): void {
  const state = readState(runDir)
  const lane = path.join(runDir, 'candidates', candidate, 'pev/c', 'iter-1')
  fs.mkdirSync(lane, { recursive: true })
  const headers = [
    `- source_iteration: ${state.iteration}`,
    `- plan_digest: ${planDigest(runDir, candidate)}`,
    '- validated_by: validator',
    '- source_set: PLAN.md',
  ].join('\n')
  const plan = `# PLAN\n\n${headers}\n\n## Hooks\n\n| hook_id | check | required evidence | pass condition |\n|---|---|---|---|\n| H-001 | artifact exists | the artifact | non-empty |\n`
  const validate = `# VALIDATE\n\n${headers}\n\nvalidation_verdict: pass\n\n## Hook results\n\n| hook_id | result | evidence |\n|---|---|---|\n| H-001 | pass | basis/basis.json B-001 verified via bsim check |\n\n## Findings\n\n| finding_id | severity | basis_refs | required_action |\n|---|---|---|---|\n`
  const disposition = '# DISPOSITION\n\n## Disposition\n\n| finding_id | disposition | reason | landing |\n|---|---|---|---|\n\n## Next\n\n- advance\n'
  fs.writeFileSync(path.join(lane, 'PLAN.md'), plan, 'utf8')
  fs.writeFileSync(path.join(lane, 'EXECUTE.md'), '# EXECUTE\n', 'utf8')
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), validate, 'utf8')
  fs.writeFileSync(path.join(lane, 'DISPOSITION.md'), disposition, 'utf8')
}

test('a reviewed H2 does not validate a later candidate comparison set', async () => {
  const runDir = decisionReviewedViaCli()
  writeCandidate(runDir, 'C1')
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator'])).status, 0)
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])).status, 0)

  // The writer must not let a later route switch supersede an H2 that is in force.
  const switched = await runCliInProcess(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator'])
  assert.equal(switched.status, 2, 'review_route candidates must not supersede a reviewed H2')
  assert.match(switched.stderr, /H2|candidate_disposition|comparison set/i)

  // A ledger that already carries the switch (hand-edited or written before the
  // guard) must not let the reviewed H2 validate the later comparison set: the
  // gates re-derive the route and comparison set from the ledger.
  assert.equal(
    (await runCliInProcess(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidate', 'C1', '--owner', 'operator'])).status,
    0,
  )
  const nextId = `DEC-${String(Math.max(...decisionRows(runDir).map(row => Number(row.id.slice(4)))) + 1).padStart(3, '0')}`
  fs.appendFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    `| ${nextId} | review_route | reviewed | candidates | none | user | confirmed | |\n`,
  )
  assert.equal((await runCliInProcess(['advance', runDir, '--to', 'candidates'])).status, 0)
  writeCandidateLane(runDir, 'C1')
  const validated = await runCliInProcess(['advance', runDir, '--to', 'validated'])
  assert.equal(validated.status, 0, validated.stderr)

  writeFinal(runDir)
  writeBrief(runDir)
  const brief = checkBrief(runDir)
  const final = checkFinal(runDir)
  assert.equal(brief.ok, false, 'checkBrief must not accept a reviewed H2 for a later comparison set')
  assert.equal(final.ok, false, 'checkFinal must not accept a reviewed H2 for a later comparison set')
  assert.match(final.errors.join('; '), /candidate_disposition|H2/)

  const closed = await runCliInProcess(['advance', runDir, '--to', 'closed'])
  assert.equal(closed.status, 2, 'the run must not close on the reviewed H2')
  assert.equal(readState(runDir).phase, 'validated')
})

type FaultAction =
  | 'present_fresh'
  | 'rerun_normal'
  | 'rerun_unreadable_home'
  | 'corrupt_invalidation_marker'
  | 'pack_mismatch_refusal'
  | 'attempt_publish'
  | 'research_approve'
  | 'research_reject'
  | 'research_block'

interface FcArb<T> {
  readonly _type?: T
}

interface FcPbtApi {
  assert: (prop: unknown, params?: { seed?: number; numRuns?: number }) => void
  property: <T>(arb: FcArb<T>, fn: (v: T) => void) => unknown
  array: <T>(arb: FcArb<T>, opts?: { minLength?: number; maxLength?: number }) => FcArb<T[]>
  constantFrom: <T>(...vs: T[]) => FcArb<T>
}

const fc = createRequire(path.join(ROOT, 'vendor/dsh/package.json'))('fast-check') as FcPbtApi

test('fault-injected fast-check state-sequence PBT preserves derived views, refusal atomicity, and fail-closed publish', () => {
  const actionsArb = fc.constantFrom<FaultAction>(
    'present_fresh',
    'rerun_normal',
    'rerun_unreadable_home',
    'corrupt_invalidation_marker',
    'pack_mismatch_refusal',
    'attempt_publish',
    'research_approve',
    'research_reject',
    'research_block',
  )

  const cachedPack = packIdentity()
  const templateRoot = tempDir('fc-pbt-tmpl-')
  const templateRun = path.join(templateRoot, 'case-pbt')
  seedReviewedCase(templateRun)
  setState(templateRun, { session_id: 'session-pbt', agent_pack: cachedPack })
  writeFinal(templateRun)
  writeCurrent(templateRun)
  appendPresentReceipt(templateRun, {
    schema: 1,
    session_id: 'session-pbt',
    path: 'deliverables/FINAL.md',
    seq: 1,
    call_id: null,
    turn: null,
    presented_at: new Date().toISOString(),
    pack: null,
  })
  const url = 'https://example.test/pbt'
  const basePlan: Record<string, unknown> = {
    schema: 1,
    plan_id: 'PBT-P1',
    gap_basis_refs: ['B-1'],
    purpose: 'pbt check',
    urls: [{ url, purpose: 'benchmark' }],
    limits: { max_pages: 1 },
    output_handling: 'summarize in basis/sources.json',
    status: 'approved',
    approved_by: null,
  }
  fs.mkdirSync(path.join(templateRun, 'research'), { recursive: true })
  fs.writeFileSync(path.join(templateRun, 'research/plan.json'), `${JSON.stringify(basePlan, null, 2)}\n`, 'utf8')

  fc.assert(
    fc.property(fc.array(actionsArb, { minLength: 4, maxLength: 10 }), (actions: FaultAction[]) => {
      const root = tempDir('fc-pbt-')
      const home = path.join(root, 'home')
      const missingHome = path.join(root, 'missing-home')
      const ws = path.join(root, 'ws')
      const runDir = path.join(ws, 'runs', 'case-pbt')
      const previousHome = process.env.DSH_HOME
      process.env.DSH_HOME = home
      try {
        fs.mkdirSync(path.dirname(runDir), { recursive: true })
        fs.cpSync(templateRun, runDir, { recursive: true })
        const sessionFile = path.join(home, 'sessions', 'ws', 'session-pbt', 'session.v4.jsonl')
        writeSessionEvents(sessionFile, [
          sessionHeader({ id: 'session-pbt', cwd: ws }),
          { type: 'deliverables/presented', seq: 1, time: Date.now(), data: { files: ['deliverables/FINAL.md'] } },
        ])
        const planFile = path.join(runDir, 'research/plan.json')
        const plan: Record<string, unknown> = { ...basePlan }
        const writePlan = (): void => {
          fs.writeFileSync(planFile, `${JSON.stringify(plan, null, 2)}\n`, 'utf8')
        }

        let nextSeq = 2
        let lastReceiptSeq: number | null = 1
        let staleSinceRerun = false
        let markerCorrupt = false
        let researchApproved = false
        let blocked = false

        const closeToUnpublished = (): void => {
          setState(runDir, { phase: 'closed', status: blocked ? 'blocked' : 'closed_unpublished' })
          writeCurrent(runDir)
        }

        for (const action of actions) {
          if (action === 'present_fresh') {
            const markerFile = path.join(runDir, 'logs/present.invalidated.json')
            let timeMs = Date.now()
            if (fs.existsSync(markerFile) && !markerCorrupt) {
              const marker = JSON.parse(fs.readFileSync(markerFile, 'utf8')) as { invalidated_at?: string }
              const parsed = typeof marker.invalidated_at === 'string' ? Date.parse(marker.invalidated_at) : Number.NaN
              if (Number.isFinite(parsed)) timeMs = Math.max(timeMs, parsed + 1000)
            }
            const seq = nextSeq
            nextSeq += 1
            fs.appendFileSync(
              sessionFile,
              `${JSON.stringify({ type: 'deliverables/presented', seq, time: timeMs, data: { files: ['deliverables/FINAL.md'] } })}\n`,
            )
            appendPresentReceipt(runDir, {
              schema: 1,
              session_id: 'session-pbt',
              path: 'deliverables/FINAL.md',
              seq,
              call_id: null,
              turn: null,
              presented_at: new Date(timeMs).toISOString(),
              pack: null,
            })
            lastReceiptSeq = seq
            if (!markerCorrupt) staleSinceRerun = false
          } else if (action === 'rerun_normal' || action === 'rerun_unreadable_home') {
            if (blocked) {
              const before = fileHashes(runDir)
              assert.throws(
                () => rerun.run({ positional: ['rerun', runDir], flags: { reason: `pbt-${action}` } }),
                /cannot rerun a blocked run|rerun is allowed at/,
              )
              assert.deepEqual(fileHashes(runDir), before, 'refused rerun on blocked case must leave files unchanged')
            } else {
              const prev: string | undefined = process.env.DSH_HOME
              if (action === 'rerun_unreadable_home') process.env.DSH_HOME = missingHome
              try {
                setState(runDir, { phase: 'reviewed', status: 'human_review_needed' })
                writeCurrent(runDir)
                rerun.run({ positional: ['rerun', runDir], flags: { reason: `pbt-${action}` } })
                if (action === 'rerun_unreadable_home') {
                  const marker = JSON.parse(fs.readFileSync(path.join(runDir, 'logs/present.invalidated.json'), 'utf8')) as {
                    max_seq: number | null
                  }
                  assert.equal(
                    marker.max_seq,
                    lastReceiptSeq,
                    'unreadable DSH_HOME during rerun must preserve receipt seq or emit null/since_rerun watermark',
                  )
                }
              } finally {
                if (prev === undefined) delete process.env.DSH_HOME
                else process.env.DSH_HOME = prev
              }
              lastReceiptSeq = null
              staleSinceRerun = true
              markerCorrupt = false
              fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
              fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), `FINAL-${nextSeq}\n`, 'utf8')
              closeToUnpublished()
            }
          } else if (action === 'corrupt_invalidation_marker') {
            fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
            const bad = nextSeq % 2 === 0
              ? '{corrupt-marker'
              : JSON.stringify({ invalidated_at: '2026-12-21T00:00:00.000Z', session_id: 'session-pbt', max_seq: -1 })
            fs.writeFileSync(path.join(runDir, 'logs/present.invalidated.json'), `${bad}\n`, 'utf8')
            markerCorrupt = true
            staleSinceRerun = true
          } else if (action === 'pack_mismatch_refusal') {
            const originalPack = readState(runDir).agent_pack
            setState(runDir, { agent_pack: { ...cachedPack, digest: 'f'.repeat(64), behaviorDigest: 'f'.repeat(64) } })
            const before = fileHashes(runDir)
            assert.throws(() => { mutateState(runDir, (draft) => { draft.iteration += 1 }) }, /agent pack mismatch/)
            assert.throws(() => { withGuardedCaseLock(runDir, () => true) }, /agent pack mismatch/)
            assert.deepEqual(fileHashes(runDir), before, 'pack mismatch refusal must leave all files byte-identical')
            setState(runDir, { agent_pack: originalPack })
          } else if (action === 'attempt_publish') {
            closeToUnpublished()
            if (staleSinceRerun || markerCorrupt || blocked) {
              const before = fileHashes(runDir)
              const beforeRev = readState(runDir).revision
              assert.throws(() => publishRun(runDir))
              const after = fileHashes(runDir)
              delete before['logs/checks.md']
              delete after['logs/checks.md']
              assert.deepEqual(after, before, 'refused publishRun must leave state and artifacts unchanged')
              assert.equal(readState(runDir).revision, beforeRev)
            } else {
              assert.equal(publishRun(runDir).status, 'accepted_working_view')
            }
          } else if (action === 'research_approve') {
            if (!blocked) {
              setState(runDir, { phase: 'basis', status: 'draft_by_agent' })
              writeCurrent(runDir)
              const decId = appendDecision(runDir, { type: 'research_approve', option: 'approve', owner: 'operator', note: 'plan=PBT-P1' })
              plan.approved_by = decId
              writePlan()
              researchApproved = true
            }
            assert.equal(researchApprovalOf(runDir, plan).approved, researchApproved && !blocked)
            if (researchApproved && !blocked) assert.equal(webEgressDecision(runDir, 'web_fetch', { url }), null)
            else assert.ok(webEgressDecision(runDir, 'web_fetch', { url }))
          } else if (action === 'research_reject') {
            if (blocked) {
              const before = fileHashes(runDir)
              assert.throws(() => appendDecision(runDir, { type: 'research_approve', option: 'reject', note: 'pbt revoke', owner: 'operator' }))
              assert.deepEqual(fileHashes(runDir), before, 'refused research_reject on blocked case must leave files unchanged')
            } else {
              setState(runDir, { phase: 'basis', status: 'draft_by_agent' })
              writeCurrent(runDir)
              appendDecision(runDir, { type: 'research_approve', option: 'reject', note: 'pbt revoke', owner: 'operator' })
              researchApproved = false
            }
            assert.equal(researchApprovalOf(runDir, plan).approved, false)
            assert.ok(webEgressDecision(runDir, 'web_fetch', { url }))
          } else {
            if (readState(runDir).phase === 'closed' || blocked) {
              const before = fileHashes(runDir)
              assert.throws(
                () => appendDecision(runDir, { type: 'block_disposition', option: 'block', note: 'pbt halt', owner: 'operator' }),
                /closed run|terminal|already blocked/i,
              )
              assert.deepEqual(fileHashes(runDir), before, 'refused block_disposition on terminal/blocked case must leave files unchanged')
            } else {
              appendDecision(runDir, { type: 'block_disposition', option: 'block', note: 'pbt halt', owner: 'operator' })
              blocked = true
              assert.equal(readState(runDir).status, 'blocked')
              assert.equal(researchApprovalOf(runDir, plan).approved, false)
              assert.ok(webEgressDecision(runDir, 'web_fetch', { url }))
            }
          }

          assertDerivedViewsAgree(runDir)
        }
      } finally {
        if (previousHome === undefined) delete process.env.DSH_HOME
        else process.env.DSH_HOME = previousHome
      }
    }),
    { seed: 20261221, numRuns: 20 },
  )
}, 60_000)

// BUG-997 regression
test('publishRun refuses a foreign-watermark receipt referencing a pre-rerun event', () => {
  const root = tempDir('bug997')
  const home = path.join(root, 'home')
  const sessionId = 'session-bug997-1'
  const bucket = path.join(home, 'sessions', 'ws', sessionId)
  fs.mkdirSync(bucket, { recursive: true })
  const sessionLog = path.join(bucket, 'session.v4.jsonl')
  const preTime = new Date(Date.now() - 60_000).toISOString()
  const postTime = new Date(Date.now() + 60_000).toISOString()
  writeSessionEvents(sessionLog, [
    sessionHeader({ id: sessionId, cwd: path.join(root, 'ws') }),
    { type: 'deliverables/presented', seq: 10, time: preTime, data: { files: ['deliverables/FINAL.md'] } },
    { type: 'deliverables/presented', seq: 11, time: postTime, data: { files: ['deliverables/FINAL.md'] } },
  ])
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const runDir = path.join(root, 'ws', 'runs', 'case-997')
    seedReviewedCase(runDir)
    setState(runDir, { session_id: sessionId })
    writeFinal(runDir)
    rerun.run({ positional: ['rerun', runDir], flags: { reason: 'revise' } })
    fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL v2\n')
    setState(runDir, { phase: 'closed', status: 'closed_unpublished' })
    appendPresentReceipt(runDir, {
      schema: 1,
      session_id: sessionId,
      path: 'deliverables/FINAL.md',
      seq: 10,
      call_id: null,
      turn: null,
      presented_at: postTime,
      pack: null,
    })
    assert.throws(() => publishRun(runDir), /predates the latest rerun|invalidated|present evidence/i)
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  }

  // Same-session since_rerun watermark must also check found.event.time, not only receipt.presented_at.
  const root2 = tempDir('bug997-since-rerun')
  const home2 = path.join(root2, 'home')
  const sid2 = 'session-bug997-2'
  const bucket2 = path.join(home2, 'sessions', 'ws', sid2)
  const prevHome2 = process.env.DSH_HOME
  process.env.DSH_HOME = home2
  try {
    const runDir2 = path.join(root2, 'ws', 'runs', 'case-997b')
    seedReviewedCase(runDir2)
    setState(runDir2, { session_id: sid2 })
    writeFinal(runDir2)
    // Run rerun while session log is absent so it records a since_rerun watermark.
    rerun.run({ positional: ['rerun', runDir2], flags: { reason: 'revise' } })
    fs.mkdirSync(bucket2, { recursive: true })
    const log2 = path.join(bucket2, 'session.v4.jsonl')
    writeSessionEvents(log2, [
      sessionHeader({ id: sid2, cwd: path.join(root2, 'ws') }),
      { type: 'deliverables/presented', seq: 10, time: new Date(Date.now() - 60_000).toISOString(), data: { files: ['deliverables/FINAL.md'] } },
    ])
    fs.mkdirSync(path.join(runDir2, 'deliverables'), { recursive: true })
    fs.writeFileSync(path.join(runDir2, 'deliverables/FINAL.md'), '# FINAL v2\n')
    setState(runDir2, { phase: 'closed', status: 'closed_unpublished' })
    appendPresentReceipt(runDir2, {
      schema: 1,
      session_id: sid2,
      path: 'deliverables/FINAL.md',
      seq: 10,
      call_id: null,
      turn: null,
      presented_at: new Date(Date.now() + 60_000).toISOString(),
      pack: null,
    })
    assert.throws(() => publishRun(runDir2), /predates the latest rerun|invalidated|present evidence/i)
  } finally {
    if (prevHome2 === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome2
  }
})

test('validateState rejects impossible cross-field phase/status and intake/candidate combinations', () => {
  const root = tempDir('cross-field')
  const runDir = path.join(root, 'ws', 'runs', 'case-cross')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Q?' })

  // Non-closed phases cannot hold closed-only terminal statuses
  setState(runDir, { phase: 'intake', status: 'closed_unpublished' })
  assert.throws(() => readState(runDir), /status "closed_unpublished" requires phase "closed"/)

  setState(runDir, { phase: 'simulated', status: 'accepted_working_view' })
  assert.throws(() => readState(runDir), /status "accepted_working_view" requires phase "closed"/)

  // Intake / framed phases cannot carry an active_candidate
  setState(runDir, { phase: 'intake', status: 'draft_by_agent', active_candidate: 'cand-1' })
  assert.throws(() => readState(runDir), /phase "intake" cannot carry active_candidate/)

  setState(runDir, { phase: 'framed', status: 'draft_by_agent', active_candidate: 'cand-1' })
  assert.throws(() => readState(runDir), /phase "framed" cannot carry active_candidate/)
})

test('validateState rejects a string comparison_round while accepting integers including 0', () => {
  const runDir = decisionReviewedViaCli('decision_review')
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  state.comparison_round = '3'
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
  assert.throws(() => readState(runDir), /comparison_round/)
  state.comparison_round = 3
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
  assert.equal(readState(runDir).comparison_round, 3)
  state.comparison_round = 0
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
  assert.equal(readState(runDir).comparison_round, 0)
})
