import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { buildStudioDetail } from '../../../packages/bizsim-pack/src/cockpit/studio.ts'
import { phaseGates } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { researchApprovalOf } from '../../../packages/bizsim-pack/src/lib/research.ts'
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
import { appendAskReceipt, makeAskReceipt } from '../../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import { appendDecision, appendFeedback } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { appendPresentReceipt, makePresentReceipt } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { mutateState, readState, writeCurrent, type RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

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
  appendAskReceipt(runDir, makeAskReceipt({ sessionId: 'session-v9-test', callId: 'call_v9_h0', source: 'tools_result', answerCount: 1 }))
  appendAskReceipt(runDir, makeAskReceipt({ sessionId: 'session-v9-test', callId: 'call_v9_h0_res', source: 'tools_result', answerCount: 1 }))
  appendAskReceipt(runDir, makeAskReceipt({ sessionId: 'session-v9-test', callId: 'call_v9_r1', source: 'tools_result', answerCount: 1 }))
  appendAskReceipt(runDir, makeAskReceipt({ sessionId: 'session-v9-test', callId: 'call_v9_sel', source: 'tools_result', answerCount: 1 }))
  appendDecision(runDir, { type: 'frame_run', option: 'confirm', owner: 'human', callId: 'call_v9_h0' })
  const researchApprovalId = appendDecision(runDir, { type: 'research_approve', option: 'approve', owner: 'human', callId: 'call_v9_h0_res' })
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
  assert.equal(buildProjection(runDir).pack_compat.status, 'incompatible')

  patchStateJson(runDir, (s) => { delete s.run_schema_version; s.agent_pack = undefined; s.pack_accept = undefined })
  fs.writeFileSync(path.join(runDir, 'RUN_RECORD.md'), '# Run\n', 'utf8')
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

test('buildProjection and buildStudioDetail project manifest readability fail-closed without rawRel links', () => {
  const ws = tempDir('bsim-proj-mat-')

  // 1. Absent manifest -> materials === null, clean errors & readErrors, no readability keys on sources.
  const cleanRun = path.join(ws, 'runs/case-no-manifest')
  initRun({ runDir: cleanRun, bpPath: BP, runType: 'quick_review', question: 'No manifest?' })
  fs.mkdirSync(path.join(cleanRun, 'basis'), { recursive: true })
  fs.writeFileSync(
    path.join(cleanRun, 'basis/sources.json'),
    JSON.stringify({
      schema: 1,
      sources: [{ source_id: 'SRC-1', kind: 'bp', locator: 'input/BP.md', readiness: 'verified', sensitivity: 'public' }],
    }),
    'utf8',
  )
  const cleanProj = buildProjection(cleanRun)
  assert.equal(cleanProj.materials, null)
  assert.deepEqual(cleanProj.readErrors, [])
  const cleanStudio = buildStudioDetail(cleanRun, readState(cleanRun))
  assert.equal(cleanStudio.sources[0]?.readability, undefined)
  assert.equal(cleanStudio.sources[0]?.notices, undefined)

  // 2. Valid manifest with raw_only, image-only PDF pages, clean docx, and bpTruncated.
  const matRun = path.join(ws, 'runs/case-with-manifest')
  initRun({ runDir: matRun, bpPath: BP, runType: 'quick_review', question: 'With manifest?' })
  fs.mkdirSync(path.join(matRun, 'input/materials'), { recursive: true })
  fs.writeFileSync(
    path.join(matRun, 'input/materials/manifest.json'),
    JSON.stringify({
      schema: 1,
      inboxId: 'inbox-01',
      mode: 'directory',
      sourceName: 'bp-pack',
      createdAt: '2026-12-26T00:00:00.000Z',
      summary: { total: 3, converted: 2, rawOnly: 1, scannedPdf: 0, skipped: 0 },
      warnings: [],
      bpTruncated: true,
      omittedFromBp: ['docs/appendix.docx'],
      files: [
        {
          relPath: 'deck.pdf',
          format: 'pdf',
          status: 'converted',
          rawRel: 'raw/01-deck.pdf',
          extractedRel: 'extracted/01-deck.md',
          signals: { imageOnlyPages: [2, 5] },
          notices: ['pdf_image_pages'],
        },
        {
          relPath: 'legacy.xls',
          format: 'xls',
          status: 'raw_only',
          rawOnly: true,
          rawRel: 'raw/02-legacy.xls',
          notices: ['raw_only_spreadsheet'],
        },
        {
          relPath: 'docs/appendix.docx',
          format: 'docx',
          status: 'converted',
          rawRel: 'raw/03-appendix.docx',
          extractedRel: 'extracted/03-appendix.md',
        },
      ],
    }),
    'utf8',
  )
  fs.mkdirSync(path.join(matRun, 'basis'), { recursive: true })
  fs.writeFileSync(
    path.join(matRun, 'basis/sources.json'),
    JSON.stringify({
      schema: 1,
      sources: [
        { source_id: 'SRC-1', kind: 'pdf', locator: 'deck.pdf p.2', readiness: 'partial', sensitivity: 'public' },
        { source_id: 'SRC-2', kind: 'xls', locator: 'legacy.xls', readiness: 'missing', sensitivity: 'public' },
        { source_id: 'SRC-3', kind: 'docx', locator: 'input/materials/extracted/03-appendix.md', readiness: 'partial', sensitivity: 'public' },
      ],
    }),
    'utf8',
  )
  const matProj = buildProjection(matRun)
  assert.ok(matProj.materials, 'valid manifest must populate projection.materials')
  assert.equal(matProj.materials.total, 3)
  assert.equal(matProj.materials.full, 0)
  assert.equal(matProj.materials.partial, 2)
  assert.equal(matProj.materials.rawOnly, 1)
  assert.equal(matProj.materials.bpTruncated, true)
  assert.deepEqual(matProj.materials.omittedFromBp, ['docs/appendix.docx'])
  assert.ok(matProj.materials.files.every(f => !('rawRel' in f)), 'materials receipts must never leak rawRel')
  const appendixRow = matProj.materials.files.find(f => f.relPath === 'docs/appendix.docx')
  assert.equal(appendixRow?.readability, 'partial')
  assert.ok(appendixRow?.notices.includes('bp_assembled_truncated'))
  assert.deepEqual(matProj.readErrors, [])

  const matStudio = buildStudioDetail(matRun, readState(matRun))
  assert.equal(matStudio.sources[0]?.readability, 'partial')
  assert.deepEqual(matStudio.sources[0]?.notices, ['pdf_image_pages'])
  assert.equal(matStudio.sources[1]?.readability, 'unreadable')
  assert.deepEqual(matStudio.sources[1]?.notices, ['raw_only_spreadsheet'])
  assert.equal(matStudio.sources[2]?.readability, 'partial')
  assert.deepEqual(matStudio.sources[2]?.notices, ['bp_assembled_truncated'])

  // 3. Bare bpTruncated: true with no omittedFromBp emits synthetic BP.md partial notice.
  const bareTruncRun = path.join(ws, 'runs/case-bare-trunc')
  initRun({ runDir: bareTruncRun, bpPath: BP, runType: 'quick_review', question: 'Bare trunc?' })
  fs.mkdirSync(path.join(bareTruncRun, 'input/materials'), { recursive: true })
  fs.writeFileSync(
    path.join(bareTruncRun, 'input/materials/manifest.json'),
    JSON.stringify({
      schema: 1,
      inboxId: 'inbox-02',
      mode: 'directory',
      sourceName: 'big-pack',
      createdAt: '2026-12-26T00:00:00.000Z',
      summary: { total: 1, converted: 1, rawOnly: 0, scannedPdf: 0, skipped: 0 },
      warnings: [],
      bpTruncated: true,
      files: [{ relPath: 'plan.md', format: 'md', status: 'converted', extractedRel: 'extracted/01-plan.md' }],
    }),
    'utf8',
  )
  const bareProj = buildProjection(bareTruncRun)
  assert.ok(bareProj.materials?.files.some(f => f.relPath === 'BP.md' && f.readability === 'partial' && f.notices.includes('bp_assembled_truncated')))

  // 4. Malformed subfields fail closed into errors (gate), NOT readErrors.
  const shapeRun = path.join(ws, 'runs/case-bad-shape')
  initRun({ runDir: shapeRun, bpPath: BP, runType: 'quick_review', question: 'Bad shape?' })
  fs.mkdirSync(path.join(shapeRun, 'input/materials'), { recursive: true })
  fs.writeFileSync(
    path.join(shapeRun, 'input/materials/manifest.json'),
    JSON.stringify({ schema: 1, files: [{ relPath: 'a.pdf', signals: { imageOnlyPages: [-1] } }] }),
    'utf8',
  )
  const shapeProj = buildProjection(shapeRun)
  assert.equal(shapeProj.materials, null)
  assert.ok(shapeProj.errors.some(e => e.includes('input/materials/manifest.json') && e.includes('imageOnlyPages')))
  assert.ok(!shapeProj.readErrors.some(e => e.includes('input/materials/manifest.json')))
  const shapeStudio = buildStudioDetail(shapeRun, readState(shapeRun))
  assert.ok(shapeStudio.errors.some(e => e.includes('input/materials/manifest.json')))

  // 5. Corrupt JSON fails closed into readErrors.
  const corruptRun = path.join(ws, 'runs/case-corrupt-manifest')
  initRun({ runDir: corruptRun, bpPath: BP, runType: 'quick_review', question: 'Corrupt?' })
  fs.mkdirSync(path.join(corruptRun, 'input/materials'), { recursive: true })
  fs.writeFileSync(path.join(corruptRun, 'input/materials/manifest.json'), '{not-json', 'utf8')
  const corruptProj = buildProjection(corruptRun)
  assert.equal(corruptProj.materials, null)
  assert.ok(corruptProj.readErrors.some(e => e.includes('input/materials/manifest.json')))

  // 6. Internal and external symlinks fail closed into readErrors (never leak host target).
  const internalSymRun = path.join(ws, 'runs/case-int-sym')
  initRun({ runDir: internalSymRun, bpPath: BP, runType: 'quick_review', question: 'Int sym?' })
  fs.mkdirSync(path.join(internalSymRun, 'input/materials'), { recursive: true })
  fs.writeFileSync(path.join(internalSymRun, 'input/materials/real.json'), JSON.stringify({ schema: 1, files: [] }), 'utf8')
  fs.symlinkSync(path.join(internalSymRun, 'input/materials/real.json'), path.join(internalSymRun, 'input/materials/manifest.json'))
  const intSymProj = buildProjection(internalSymRun)
  assert.equal(intSymProj.materials, null)
  assert.ok(intSymProj.readErrors.some(e => e.includes('input/materials/manifest.json')))

  const extTarget = path.join(ws, 'outside-secret.json')
  fs.writeFileSync(extTarget, JSON.stringify({ schema: 1, files: [] }), 'utf8')
  const extSymRun = path.join(ws, 'runs/case-ext-sym')
  initRun({ runDir: extSymRun, bpPath: BP, runType: 'quick_review', question: 'Ext sym?' })
  fs.mkdirSync(path.join(extSymRun, 'input/materials'), { recursive: true })
  fs.symlinkSync(extTarget, path.join(extSymRun, 'input/materials/manifest.json'))
  const extSymProj = buildProjection(extSymRun)
  assert.equal(extSymProj.materials, null)
  assert.ok(extSymProj.readErrors.some(e => e.includes('input/materials/manifest.json')))
  assert.ok(extSymProj.readErrors.every(e => !e.includes(extTarget)))
})

test('buildProjection populates reliability.validation hooks and findings_by_severity read-only with safe degradation', () => {
  const ws = tempDir('bsim-proj-val-')

  // 1. PEV-A lane with Hook results and zero Findings rows -> exact counts and zeroed severity buckets.
  const runClean = path.join(ws, 'runs/case-val-clean')
  initRun({ runDir: runClean, bpPath: BP, runType: 'decision_review', question: 'Clean validation?' })
  fs.mkdirSync(path.join(runClean, 'pev/a/iter-1'), { recursive: true })
  fs.writeFileSync(
    path.join(runClean, 'pev/a/iter-1/VALIDATE.md'),
    [
      '# VALIDATE',
      '',
      'validation_verdict: pass',
      '',
      '## Hook results',
      '',
      '| hook_id | result | evidence |',
      '|---|---|---|',
      '| H-001 | pass | checked 18.97 months payback against model.json |',
      '| H-002 | pass | checked 272 units/day target threshold in SCENARIOS.md |',
      '',
      '## Findings',
      '',
      '| finding_id | severity | basis_refs | required_action |',
      '|---|---|---|---|',
      '',
    ].join('\n'),
    'utf8',
  )
  const cleanProj = buildProjection(runClean)
  assert.equal(cleanProj.reliability.validation.state, 'pass')
  if ('hooks_passed' in cleanProj.reliability.validation) {
    assert.equal(cleanProj.reliability.validation.hooks_passed, 2)
    assert.equal(cleanProj.reliability.validation.hooks_total, 2)
    assert.deepEqual(cleanProj.reliability.validation.findings_by_severity, { critical: 0, major: 0, minor: 0 })
  } else {
    assert.fail(`expected hooks/findings on reliability.validation: ${JSON.stringify(cleanProj.reliability.validation)}`)
  }

  // 2. Failing candidate PEV-C lane overrides passing PEV-A and reports exact hook pass/total & severity counts.
  const runFail = path.join(ws, 'runs/case-val-fail')
  initRun({ runDir: runFail, bpPath: BP, runType: 'decision_review', question: 'Candidate fail?' })
  fs.mkdirSync(path.join(runFail, 'pev/a/iter-1'), { recursive: true })
  fs.writeFileSync(path.join(runFail, 'pev/a/iter-1/VALIDATE.md'), 'validation_verdict: pass\n', 'utf8')
  fs.mkdirSync(path.join(runFail, 'candidates/C1/pev/c/iter-2'), { recursive: true })
  fs.writeFileSync(
    path.join(runFail, 'candidates/C1/pev/c/iter-2/VALIDATE.md'),
    [
      '# VALIDATE',
      '',
      'validation_verdict: fail',
      '',
      '## Hook Results',
      '',
      '| hook_id | result | evidence |',
      '|---|---|---|',
      '| H-001 | pass | verified unit cost against B-1 |',
      '| H-002 | fail | payback exceeded 14m target in model.json |',
      '| H-003 | pass | verified cash reserve in BASIS.md |',
      '',
      '## Findings',
      '',
      '| finding_id | severity | location | description |',
      '|---|---|---|---|',
      '| F-1 | CRITICAL | model.json | negative cash trough |',
      '| F-2 | major | BASIS.md | stale quote |',
      '| F-3 | minor | FINAL.md | wording |',
      '| F-4 | MINOR | FINAL.md | typo |',
      '',
    ].join('\n'),
    'utf8',
  )
  mutateState(runFail, (s) => { s.phase = 'candidates'; s.active_candidate = 'C1' })
  const failProj = buildProjection(runFail)
  assert.equal(failProj.reliability.validation.state, 'fail')
  if ('hooks_passed' in failProj.reliability.validation) {
    assert.equal(failProj.reliability.validation.hooks_passed, 2)
    assert.equal(failProj.reliability.validation.hooks_total, 3)
    assert.deepEqual(failProj.reliability.validation.findings_by_severity, { critical: 1, major: 1, minor: 2 })
  } else {
    assert.fail(`expected hooks/findings on candidate reliability.validation: ${JSON.stringify(failProj.reliability.validation)}`)
  }

  // 3. Minimal VALIDATE.md without tables safely degrades to null metrics (never crashes or fakes zeros).
  const runMinimal = path.join(ws, 'runs/case-val-min')
  initRun({ runDir: runMinimal, bpPath: BP, runType: 'decision_review', question: 'Minimal?' })
  fs.mkdirSync(path.join(runMinimal, 'pev/a/iter-1'), { recursive: true })
  fs.writeFileSync(path.join(runMinimal, 'pev/a/iter-1/VALIDATE.md'), 'validation_verdict: pass\n', 'utf8')
  const minProj = buildProjection(runMinimal)
  assert.equal(minProj.reliability.validation.state, 'pass')
  if ('hooks_passed' in minProj.reliability.validation) {
    assert.equal(minProj.reliability.validation.hooks_passed, null)
    assert.equal(minProj.reliability.validation.hooks_total, null)
    assert.equal(minProj.reliability.validation.findings_by_severity, null)
  } else {
    assert.fail(`expected null-degraded hooks/findings: ${JSON.stringify(minProj.reliability.validation)}`)
  }

  // 4. quick_review stays { state: 'na' }.
  const runQuick = path.join(ws, 'runs/case-val-quick')
  initRun({ runDir: runQuick, bpPath: BP, runType: 'quick_review', question: 'Quick?' })
  const quickProj = buildProjection(runQuick)
  assert.deepEqual(quickProj.reliability.validation, { state: 'na' })
})

test('projection research approval matches researchApprovalOf across block/superseded/revise, uses versioned gates, redacts G18 symlinks, and ignores corrupt receipts', () => {
  const root = tempDir('bsim-proj-truth-')
  const seedResearch = (label: string) => {
    const runDir = path.join(root, 'runs', `case-${label}`)
    initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Research?' })
    const approveId = appendDecision(runDir, { type: 'research_approve', option: 'approve', owner: 'operator', note: 'plan=P1' })
    const plan = { schema: 1, plan_id: 'P1', gap_basis_refs: ['B-1'], purpose: 'm', urls: [{ url: 'https://example.com/r', purpose: 'b' }], limits: { max_pages: 1 }, output_handling: 'basis/sources.json', status: 'approved', approved_by: approveId }
    fs.mkdirSync(path.join(runDir, 'research'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'research/plan.json'), `${JSON.stringify(plan, null, 2)}\n`)
    return { runDir, plan }
  }
  const approved = seedResearch('approved')
  assert.equal(researchApprovalOf(approved.runDir, approved.plan).approved, true)
  assert.equal(buildProjection(approved.runDir).research.approved, true)
  const blocked = seedResearch('blocked')
  mutateState(blocked.runDir, (s) => { s.status = 'blocked' })
  assert.equal(researchApprovalOf(blocked.runDir, blocked.plan).approved, false)
  assert.equal(buildProjection(blocked.runDir).research.approved, false)
  const sup = seedResearch('superseded')
  mutateState(sup.runDir, (s) => { s.status = 'superseded' })
  assert.equal(researchApprovalOf(sup.runDir, sup.plan).approved, false)
  assert.equal(buildProjection(sup.runDir).research.approved, false)
  const rev = seedResearch('revised')
  appendDecision(rev.runDir, { type: 'research_approve', option: 'revise', owner: 'operator', note: 'narrow' })
  assert.equal(researchApprovalOf(rev.runDir, rev.plan).approved, true)
  assert.equal(buildProjection(rev.runDir).research.approved, true)

  const gatedDir = path.join(root, 'runs', 'case-gates')
  initRun({ runDir: gatedDir, bpPath: BP, runType: 'quick_review', question: 'Gates?' })
  mutateState(gatedDir, (s) => { s.phase = 'reviewed'; s.status = 'human_review_needed' })
  for (const version of [11, 12]) {
    mutateState(gatedDir, (s) => { s.run_schema_version = version })
    writeCurrent(gatedDir)
    assert.deepEqual(buildProjection(gatedDir).process.gates, phaseGates('quick_review', 'reviewed', version))
  }
  patchStateJson(gatedDir, (s) => { s.run_schema_version = 8 })
  const retired = buildProjection(gatedDir)
  assert.equal(retired.pack_compat.status, 'incompatible')
  assert.deepEqual(retired.process.gates, [])

  const spaced = path.join(root, 'My Documents')
  fs.mkdirSync(spaced, { recursive: true })
  const secret = path.join(spaced, 'secret.txt')
  fs.writeFileSync(secret, 'secret\n')
  const g18Dir = path.join(root, 'runs', 'case-g18')
  initRun({ runDir: g18Dir, bpPath: BP, runType: 'quick_review', question: 'q' })
  fs.mkdirSync(path.join(g18Dir, 'candidates/c1'), { recursive: true })
  fs.symlinkSync(secret, path.join(g18Dir, 'candidates/c1/PLAN.md'))
  const proj = buildProjection(g18Dir)
  assert.deepEqual(proj.readErrors, [])
  assert.ok(proj.errors.some(l => /G18/.test(l)))
  assert.ok(!proj.errors.join('\n').includes(secret))
  fs.mkdirSync(path.join(g18Dir, 'basis'), { recursive: true })
  fs.symlinkSync(secret, path.join(g18Dir, 'basis/basis.json'))
  assert.ok(!buildProcessDetail(g18Dir, readState(g18Dir)).errors.join('\n').includes(secret))
  assert.ok(!buildStudioDetail(g18Dir, readState(g18Dir)).errors.join('\n').includes(secret))

  const corruptDir = path.join(root, 'runs', 'case-1043')
  initRun({ runDir: corruptDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  mutateState(corruptDir, (s) => { s.phase = 'closed'; s.status = 'accepted_working_view'; s.session_id = 'session-real' })
  fs.mkdirSync(path.join(corruptDir, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(corruptDir, 'logs/present.jsonl'), 'not json\n{"foo":"bar"}\n\n{"session_id":"other","path":"basis/BASIS.md"}\n')
  const corruptProj = buildProjection(corruptDir)
  assert.equal(corruptProj.publish.receiptCount, 0)
  assert.ok(corruptProj.errors.some(l => l.includes('logs/present.jsonl: ignored 1 corrupt JSONL line(s)')))
})

test('causal what-if v2 projection sets has_deterministic_calc and studio forwards hydrated model.causal without mutating disk', async () => {
  const { isCausalWhatIfStudioPayload } = await import('../../../packages/bizsim-pack/src/shared/methods/what-if-causal.ts')
  const { hasStudioModelData } = await import('../../../packages/bizsim-pack/src/shared/methods/registry.ts')
  const specDir = path.resolve(process.cwd(), 'packages/bizsim-pack/specimens/bp-chain-expansion')
  const beforeModel = fs.readFileSync(path.join(specDir, 'scenarios/model.json'), 'utf8')
  const proj = buildProjection(specDir)
  assert.equal(proj.has_deterministic_calc, true)
  const studio = buildStudioDetail(specDir, readState(specDir))
  assert.deepEqual(studio.errors, [])
  assert.equal(hasStudioModelData(studio), true)
  assert.equal(isCausalWhatIfStudioPayload(studio.model.causal), true)
  assert.deepEqual(studio.conditional_refs, ['B-05', 'B-09'])
  assert.ok(Array.isArray(studio.model.causal?.goal_seeks_config) && studio.model.causal.goal_seeks_config.length === 1)
  assert.ok(Array.isArray(studio.model.causal?.goal_seeks) && studio.model.causal.goal_seeks.length === 1)
  const revNode = studio.model.causal?.nodes.find(n => n.id === 'mature_rev_per_store')
  assert.equal(revNode?.kind === 'input' ? revNode.value : null, 200000)
  assert.equal(revNode?.kind === 'input' ? revNode.status : null, 'conditional')
  assert.equal(fs.readFileSync(path.join(specDir, 'scenarios/model.json'), 'utf8'), beforeModel)
})
