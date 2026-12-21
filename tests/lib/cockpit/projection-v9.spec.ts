import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { buildStudioDetail } from '../../../packages/bizsim-pack/src/cockpit/studio.ts'
import {
  registerCockpitRoutes,
  type CockpitRouteRequest,
  type CockpitRouteResponse,
} from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import {
  createRetryBreakerTracker,
  installRetryCircuitBreakerObserver,
  readRetryBreakerSnapshot,
} from '../../../packages/bizsim-pack/src/host/retry-breaker.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { appendDecision, appendFeedback } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { appendPresentReceipt, makePresentReceipt } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { mutateState, readState, type RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

function patchStateJson(runDir: string, mutate: (state: RunState) => void): void {
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as RunState
  mutate(state)
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
}
import { BP, tempDir } from '../../helpers/paths.ts'

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

function invokeRoute(handler: RouteHandler, reqUrl: string): Promise<{ status: number; body: Record<string, unknown> }> {
  return new Promise((resolve) => {
    let status = 0
    const res: CockpitRouteResponse = {
      writeHead(code) { status = code },
      end(raw = '{}') { resolve({ status, body: JSON.parse(raw) as Record<string, unknown> }) },
    }
    void handler({ method: 'GET', url: reqUrl }, res)
  })
}

test('buildProjection emits read-only v9 middle-state fields and StudioSourceItem preserves readiness', () => {
  const ws = tempDir('bsim-proj-v9-')
  const runDir = path.join(ws, 'runs/case-v9')
  initRun({ runDir, bpPath: BP, runType: 'decision_review', question: 'Launch APAC?' })

  // Seed verified source readiness, approved research, candidates + PEV-C, DEC with call_id, and pending feedback.
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'basis/sources.json'),
    JSON.stringify({
      schema: 1,
      sources: [{ source_id: 'SRC-1', kind: 'bp', locator: 'input/bp.md', readiness: 'verified', sensitivity: 'public' }],
    }),
    'utf8',
  )
  appendDecision(runDir, { type: 'frame_run', option: 'confirm', owner: 'human', callId: 'call_v9_h0' })
  const researchApprovalId = appendDecision(runDir, { type: 'research_approve', option: 'approve', owner: 'human' })
  fs.mkdirSync(path.join(runDir, 'research'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'research/plan.json'),
    JSON.stringify({
      schema: 1,
      status: 'approved',
      approved_by: researchApprovalId,
      urls: [{ url: 'https://example.com/a' }, { url: 'https://example.com/b' }],
    }),
    'utf8',
  )
  mutateState(runDir, (s) => { s.phase = 'reviewed' })
  appendDecision(runDir, { type: 'review_route', option: 'candidates', owner: 'human', callId: 'call_v9_r1' })

  for (const cid of ['C1', 'C2']) {
    fs.mkdirSync(path.join(runDir, 'candidates', cid, 'pev/c/iter-1'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'candidates', cid, 'PLAN.md'), `# Plan ${cid}\n`, 'utf8')
    fs.writeFileSync(
      path.join(runDir, 'candidates', cid, 'pev/c/iter-1/VALIDATE.md'),
      'validation_verdict: pass\n',
      'utf8',
    )
  }
  appendDecision(runDir, { type: 'candidate_selection', option: 'select', candidates: 'C1,C2', owner: 'human' })
  appendFeedback(runDir, { source: 'human', disposition: 'pending', route: 'polish', text: 'Clarify margin assumptions' })

  const beforeFiles = fs.readdirSync(runDir).sort()
  const proj = buildProjection(runDir)
  const afterFiles = fs.readdirSync(runDir).sort()
  assert.deepEqual(afterFiles, beforeFiles, 'buildProjection must stay strictly read-only')

  assert.equal(proj.run.status, 'human_review_needed')
  assert.equal(typeof proj.run.revision, 'number')
  assert.ok(typeof proj.observed_at === 'string' && !Number.isNaN(Date.parse(proj.observed_at)))
  assert.equal(proj.simulation.method, 'what-if')
  assert.equal(proj.pack_compat.status, 'matched')

  assert.deepEqual(proj.candidates.comparisonSet, ['C1', 'C2'])
  assert.equal(proj.candidates.items.filter(i => i.inSet).length, 2)
  assert.ok(proj.candidates.items.every(i => !i.id.endsWith('.md')))

  assert.equal(proj.research.status, 'approved')
  assert.equal(proj.research.urlCount, 2)
  assert.equal(proj.research.approved, true)

  assert.equal(proj.decisions[0]?.call_id, 'call_v9_h0')
  assert.equal(proj.feedback_notes.count, 1)
  assert.equal(proj.feedback_notes.entries[0]?.text, 'Clarify margin assumptions')

  const studio = buildStudioDetail(runDir, readState(runDir))
  assert.equal(studio.sources[0]?.readiness, 'verified')

  // Compatible pack drift + blocked + reruns + present receipt are projected cleanly without writing disk.
  fs.mkdirSync(path.join(runDir, 'reruns/iter-1'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# Final\n', 'utf8')
  const presentationSession = 'session-proj-v9'
  appendPresentReceipt(runDir, makePresentReceipt({
    sessionId: presentationSession,
    seq: 1,
    caseDir: runDir,
    file: path.join(runDir, 'deliverables/FINAL.md'),
  }))
  patchStateJson(runDir, (s) => {
    s.status = 'blocked'
    s.session_id = presentationSession
    if (s.agent_pack) s.agent_pack = { ...s.agent_pack, version: '0.6.1' }
  })
  const drifted = buildProjection(runDir)
  assert.equal(drifted.pack_compat.status, 'compatible_drift')
  assert.equal(drifted.pack_compat.recoverable, true)
  assert.deepEqual(drifted.pack_compat.commands, ['bsim accept-pack <run>'])
  assert.equal(drifted.lineage.rerunCount, 1)
  assert.equal(drifted.publish.verified, true)
  assert.ok(drifted.blockers.some(b => b.kind === 'blocked'))

  // closed_unpublished vs accepted_working_view publish states
  patchStateJson(runDir, (s) => { s.phase = 'closed'; s.status = 'closed_unpublished' })
  const closedUnpub = buildProjection(runDir)
  assert.equal(closedUnpub.publish.closedUnpublished, true)
  assert.equal(closedUnpub.publish.published, false)

  patchStateJson(runDir, (s) => { s.phase = 'closed'; s.status = 'accepted_working_view' })
  const acceptedView = buildProjection(runDir)
  assert.equal(acceptedView.publish.acceptedWorkingView, true)
  assert.equal(acceptedView.publish.published, true)

  // Unsupported schema v1 and unpinned legacy cases map to incompatible / legacy cleanly.
  patchStateJson(runDir, (s) => { s.run_schema_version = 1 })
  const incompat = buildProjection(runDir)
  assert.equal(incompat.pack_compat.status, 'incompatible')
  assert.equal(incompat.pack_compat.recoverable, false)
  assert.deepEqual(incompat.pack_compat.commands, [])

  patchStateJson(runDir, (s) => { s.run_schema_version = 9; s.agent_pack = undefined; s.pack_accept = undefined })
  const legacy = buildProjection(runDir)
  assert.equal(legacy.pack_compat.status, 'legacy')
  assert.equal(legacy.pack_compat.recoverable, true)

  // Degraded corrupt research/plan.json & FEEDBACK.md & directory-shaped candidate PLAN.md record read failures without throwing.
  fs.writeFileSync(path.join(runDir, 'research/plan.json'), '{bad', 'utf8')
  fs.rmSync(path.join(runDir, 'candidates/C1/PLAN.md'))
  fs.mkdirSync(path.join(runDir, 'candidates/C1/PLAN.md'))
  const degraded = buildProjection(runDir)
  assert.equal(degraded.research.status, 'absent')
  assert.ok(degraded.blockers.some(b => b.kind === 'unreadable'))
})

test('projectionRoute attaches read-only session retry breaker state when active', async () => {
  const ws = tempDir('bsim-proj-breaker-')
  const runDir = path.join(ws, 'runs/case-brk')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Breaker check?' })

  assert.equal(readRetryBreakerSnapshot(null, null), null)
  const tracker = createRetryBreakerTracker()
  assert.equal(readRetryBreakerSnapshot(tracker, 'sess-brk-1'), null)

  const listeners: Record<string, Array<(...args: unknown[]) => void>> = {}
  const workspace = path.dirname(path.dirname(runDir))
  const agent = { session: { header: { id: 'sess-brk-1', cwd: workspace, agentPreset: 'lead' } } }
  const ctx = {
    on(ev: string, fn: (...args: unknown[]) => void) {
      ;(listeners[ev] ??= []).push(fn)
      return () => {}
    },
    get(name: string) {
      return name === 'workingDirectory' ? { get: () => runDir } : undefined
    },
    logger: () => ({ info() {}, warn() {}, error() {} }),
  }
  installRetryCircuitBreakerObserver(ctx as never, tracker)
  for (let i = 0; i < 3; i += 1) {
    for (const fn of listeners['tools/result'] ?? []) {
      fn({ name: 'write', agent }, { isError: true, error: { message: 'denied', info: { code: 'BIZSIM_HITL_WRITE_DENIED' } } })
    }
  }

  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes(
    {
      connection: { admit: () => ({ peer: {} }) },
      webServer: {
        register: (def: { path: string; handler: RouteHandler }) => {
          routes.set(def.path, def.handler)
          return () => {}
        },
      },
      logger: () => ({ info() {}, warn() {}, error() {} }),
    },
    { retryBreaker: tracker },
  )

  const handler = routes.get('/bizsim/projection')
  assert.ok(handler)
  const { status, body } = await invokeRoute(
    handler,
    `/bizsim/projection?run=${encodeURIComponent(runDir)}&session=sess-brk-1`,
  )
  assert.equal(status, 200)
  const breaker = body.breaker as { active?: boolean; count?: number; threshold?: number } | undefined
  assert.equal(breaker?.active, true)
  assert.equal(breaker?.count, 3)
  assert.equal(breaker?.threshold, 3)

  // Cross-run preview with the same ?session= must not bleed an unrelated run's breaker.
  const otherRun = path.join(ws, 'runs/case-other-run')
  initRun({ runDir: otherRun, bpPath: BP, runType: 'quick_review', question: 'Other?' })
  const crossRun = await invokeRoute(
    handler,
    `/bizsim/projection?run=${encodeURIComponent(otherRun)}&session=sess-brk-1`,
  )
  assert.equal(crossRun.status, 200)
  assert.equal(crossRun.body.breaker, undefined)

  // Advancing state.json invalidates the tracked breaker snapshot automatically.
  mutateState(runDir, (s) => { s.iteration += 1 })
  const afterAdvance = await invokeRoute(
    handler,
    `/bizsim/projection?run=${encodeURIComponent(runDir)}&session=sess-brk-1`,
  )
  assert.equal(afterAdvance.status, 200)
  assert.equal(afterAdvance.body.breaker, undefined)

  // Fault-injection coverage: directory-shaped DECISIONS.md/present.jsonl and file-shaped candidates/ fail closed
  const faultRun = path.join(ws, 'runs/case-faults')
  initRun({ runDir: faultRun, bpPath: BP, runType: 'quick_review', question: 'Fault paths?' })
  fs.mkdirSync(path.join(faultRun, 'research'), { recursive: true })
  fs.writeFileSync(path.join(faultRun, 'research/plan.json'), JSON.stringify({ status: 'approved', urls: ['https://a.example'] }), 'utf8')
  fs.rmSync(path.join(faultRun, 'logs/present.jsonl'), { recursive: true, force: true })
  fs.mkdirSync(path.join(faultRun, 'logs/present.jsonl'), { recursive: true })
  fs.rmSync(path.join(faultRun, 'candidates'), { recursive: true, force: true })
  fs.writeFileSync(path.join(faultRun, 'candidates'), 'not-a-dir', 'utf8')
  fs.rmSync(path.join(faultRun, 'decisions/DECISIONS.md'), { force: true })
  fs.mkdirSync(path.join(faultRun, 'decisions/DECISIONS.md'), { recursive: true })
  const faultProj = buildProjection(faultRun)
  assert.ok(faultProj.errors.some(e => e.includes('candidates')))
  assert.ok(faultProj.errors.some(e => e.includes('decisions/DECISIONS.md')))
  assert.ok(faultProj.errors.some(e => e.includes('logs/present.jsonl')))
})
