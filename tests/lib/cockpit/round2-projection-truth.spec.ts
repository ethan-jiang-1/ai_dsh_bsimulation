import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.ts'
import { buildStudioDetail } from '../../../packages/bizsim-pack/src/cockpit/studio.ts'
import { phaseGates } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { appendPresentReceipt, makePresentReceipt } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { researchApprovalOf } from '../../../packages/bizsim-pack/src/lib/research.ts'
import { mutateState, readState, writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { deriveCaseSituation } from '../../../packages/bizsim-pack/src/client/contract/situation.ts'
import { BP, tempDir } from '../../helpers/paths.ts'

function approvedResearchRun(root: string, label: string): { runDir: string; plan: Record<string, unknown> } {
  const runDir = path.join(root, 'runs', `case-${label}`)
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Research approval?' })
  const approveId = appendDecision(runDir, { type: 'research_approve', option: 'approve', owner: 'operator', note: 'plan=P1' })
  const plan = {
    schema: 1,
    plan_id: 'P1',
    gap_basis_refs: ['B-1'],
    purpose: 'market size',
    urls: [{ url: 'https://example.com/report', purpose: 'benchmark' }],
    limits: { max_pages: 1 },
    output_handling: 'summarize in basis/sources.json',
    status: 'approved',
    approved_by: approveId,
  }
  fs.mkdirSync(path.join(runDir, 'research'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'research/plan.json'), `${JSON.stringify(plan, null, 2)}\n`, 'utf8')
  return { runDir, plan }
}

test('projection research approval equals researchApprovalOf after block, superseded, and revise', () => {
  const root = tempDir('bsim-round2-research-')

  const approved = approvedResearchRun(root, 'approved')
  assert.equal(researchApprovalOf(approved.runDir, approved.plan).approved, true)
  assert.equal(buildProjection(approved.runDir).research.approved, true)

  const blocked = approvedResearchRun(root, 'blocked')
  mutateState(blocked.runDir, (state) => { state.status = 'blocked' })
  assert.equal(researchApprovalOf(blocked.runDir, blocked.plan).approved, false)
  assert.equal(buildProjection(blocked.runDir).research.approved, false)

  const superseded = approvedResearchRun(root, 'superseded')
  mutateState(superseded.runDir, (state) => { state.status = 'superseded' })
  assert.equal(researchApprovalOf(superseded.runDir, superseded.plan).approved, false)
  assert.equal(buildProjection(superseded.runDir).research.approved, false)

  const revised = approvedResearchRun(root, 'revised')
  appendDecision(revised.runDir, { type: 'research_approve', option: 'revise', owner: 'operator', note: 'narrow the scope' })
  assert.equal(researchApprovalOf(revised.runDir, revised.plan).approved, true)
  assert.equal(buildProjection(revised.runDir).research.approved, true)
})

function closedRun(root: string, label: string): { runDir: string; sessionId: string } {
  const runDir = path.join(root, 'runs', `case-${label}`)
  const sessionId = 'session-projection-0001'
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Publish truth?' })
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), '# Assessment\n', 'utf8')
  mutateState(runDir, (state) => {
    state.phase = 'closed'
    state.status = 'closed_unpublished'
    state.session_id = sessionId
  })
  return { runDir, sessionId }
}

function presentReceipt(runDir: string, sessionId: string, file: string, seq: number) {
  return makePresentReceipt({ sessionId, seq, caseDir: runDir, file: path.join(runDir, file) })
}

test('publish.verified requires a FINAL.md receipt for the current session', () => {
  const root = tempDir('bsim-round2-publish-')
  const { runDir, sessionId } = closedRun(root, 'publish')

  // A present receipt for another artifact is not publish evidence.
  appendPresentReceipt(runDir, presentReceipt(runDir, sessionId, 'assessment/ASSESSMENT.md', 1))
  const otherArtifact = buildProjection(runDir)
  assert.equal(otherArtifact.publish.receiptCount, 1)
  assert.equal(otherArtifact.publish.finalExists, true)
  assert.equal(otherArtifact.publish.verified, false)
  assert.equal(otherArtifact.publish.closedUnpublished, true)
  // The client's publish label is derived from `verified`; the lifecycle stage
  // must not claim published either.
  assert.notEqual(deriveCaseSituation({ projection: { run: otherArtifact.run, publish: otherArtifact.publish } }).stage, 'published')
  assert.throws(() => publishRun(runDir), /cannot publish/)

  // A FINAL.md receipt for another session is not this session's evidence either.
  appendPresentReceipt(runDir, presentReceipt(runDir, 'session-other-0001', 'deliverables/FINAL.md', 2))
  assert.equal(buildProjection(runDir).publish.verified, false)

  // A FINAL.md receipt for the linked session is the evidence publishRun accepts.
  appendPresentReceipt(runDir, presentReceipt(runDir, sessionId, 'deliverables/FINAL.md', 3))
  const verified = buildProjection(runDir)
  assert.equal(verified.publish.verified, true)
  assert.equal(verified.publish.finalExists, true)
  assert.equal(verified.publish.receiptCount, 3)
  assert.equal(publishRun(runDir).status, 'accepted_working_view')
  const published = buildProjection(runDir)
  assert.equal(published.publish.published, true)
  assert.equal(published.publish.verified, true)
})

test('unversioned legacy and v11-v12 projection.process.gates use the versioned phase-gate table', () => {
  const root = tempDir('bsim-round2-gates-')
  const runDir = path.join(root, 'runs', 'case-v8-gates')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Versioned gates?' })
  mutateState(runDir, (state) => {
    state.phase = 'reviewed'
    state.status = 'human_review_needed'
  })
  for (const version of [11, 12]) {
    mutateState(runDir, (state) => { state.run_schema_version = version })
    writeCurrent(runDir)
    assert.deepEqual(buildProjection(runDir).process.gates, phaseGates('quick_review', 'reviewed', version))
  }
  const statePath = path.join(runDir, 'state.json')
  const raw = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, unknown>
  raw.run_schema_version = 8
  fs.writeFileSync(statePath, `${JSON.stringify(raw, null, 2)}\n`, 'utf8')
  const retired = buildProjection(runDir)
  assert.equal(retired.pack_compat.status, 'incompatible')
  assert.deepEqual(retired.process.gates, [])
})

// BUG-1037 regression
test('G18 escaping symlinks stay out of readErrors and redact external targets', () => {
  const root = tempDir('bsim-bug1037-')
  const spacedDir = path.join(root, 'My Documents')
  fs.mkdirSync(spacedDir, { recursive: true })
  const secret = path.join(spacedDir, 'secret.txt')
  fs.writeFileSync(secret, 'secret\n')
  const runDir = path.join(root, 'runs', 'case-g18')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  fs.mkdirSync(path.join(runDir, 'candidates/c1'), { recursive: true })
  fs.symlinkSync(secret, path.join(runDir, 'candidates/c1/PLAN.md'))

  const proj = buildProjection(runDir)
  assert.deepEqual(proj.readErrors, [], 'G18 GrammarError must stay out of readErrors')
  assert.ok(proj.errors.some(line => /G18/.test(line)))
  assert.ok(!proj.errors.join('\n').includes(secret), 'projection must redact external symlink target')

  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.symlinkSync(secret, path.join(runDir, 'basis/basis.json'))
  const proc = buildProcessDetail(runDir, readState(runDir))
  assert.ok(!proc.errors.join('\n').includes(secret), 'process must redact external symlink target')
  const studio = buildStudioDetail(runDir, readState(runDir))
  assert.ok(!studio.errors.join('\n').includes(secret), 'studio must redact external symlink target')
})

// BUG-1041 regression: closed+blocked must not report published;
// accepted_working_view is the terminal published status pinned at line 107.
test('accepted_working_view and closed blocked runs are not reported as published', () => {
  const root = tempDir('bsim-bug1041-')
  const runDir = path.join(root, 'runs', 'case-1041')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  mutateState(runDir, (state) => { state.phase = 'closed'; state.status = 'blocked' })
  const blocked = buildProjection(runDir)
  assert.equal(blocked.publish.published, false, 'status=blocked must not report published: true')
  assert.notEqual(deriveCaseSituation({ projection: { run: blocked.run, publish: blocked.publish } }).stage, 'published')

  mutateState(runDir, (state) => { state.phase = 'closed'; state.status = 'closed_unpublished' })
  const unpub = buildProjection(runDir)
  assert.equal(unpub.publish.published, false, 'status=closed_unpublished must not report published: true')
  assert.notEqual(deriveCaseSituation({ projection: { run: unpub.run, publish: unpub.publish } }).stage, 'published')
})

// BUG-1043 regression
test('present.jsonl receiptCount ignores corrupt and non-FINAL lines', () => {
  const root = tempDir('bsim-bug1043-')
  const runDir = path.join(root, 'runs', 'case-1043')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  mutateState(runDir, (state) => { state.phase = 'closed'; state.status = 'accepted_working_view'; state.session_id = 'session-real' })
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'logs/present.jsonl'),
    'not json\n{"foo":"bar"}\n\n{"session_id":"other","path":"basis/BASIS.md"}\n',
  )
  const projection = buildProjection(runDir)
  assert.equal(projection.publish.receiptCount, 0)
  assert.ok(
    projection.errors.some(line => line.includes('logs/present.jsonl: ignored 1 corrupt JSONL line(s)')),
    `expected corrupt JSONL line to be reported in projection.errors: ${JSON.stringify(projection.errors)}`,
  )
})
