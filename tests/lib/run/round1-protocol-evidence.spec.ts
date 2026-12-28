import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { researchApprovalOf } from '../../../packages/bizsim-pack/src/lib/research.ts'
import { webEgressDecision } from '../../../packages/bizsim-pack/src/hitl/egress.ts'
import { readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { writeBrief } from '../../../packages/bizsim-pack/src/lib/brief-render.ts'
import { adoptionGuardsRejection } from '../../../packages/bizsim-pack/src/lib/brief-core.ts'
import { deriveCompass } from '../../../packages/bizsim-pack/src/lib/navigation.ts'
import { checkStructure } from '../../../packages/bizsim-pack/src/lib/gates/structure.ts'
import { checkReview } from '../../../packages/bizsim-pack/src/lib/gates/review.ts'
import { checkBrief } from '../../../packages/bizsim-pack/src/lib/gates/brief.ts'
import { checkFinal } from '../../../packages/bizsim-pack/src/lib/gates/final.ts'
import { checkSources } from '../../../packages/bizsim-pack/src/lib/gates/sources.ts'
import { writeRunSettings, readRunSettingsResult } from '../../../packages/bizsim-pack/src/lib/run-settings.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { appendPresentReceipt } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { rerun } from '../../../packages/bizsim-pack/scripts/bsim/commands/rerun.ts'
import { research } from '../../../packages/bizsim-pack/scripts/bsim/commands/research.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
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
import { producerShapeErrors, readSessionEvents, sessionHeader, toolCallEvent, writeSessionEvents } from '../../helpers/session-events.ts'

const tempDirs: string[] = []
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-r1e-${prefix}-`))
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

function seedReadyCase(runDir: string, runType = 'quick_review', phase = 'reviewed'): void {
  initRun({ runDir, bpPath: BP, runType, question: 'Should we launch?' })
  writeFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  setState(runDir, { phase: 'basis', status: 'draft_by_agent', basis_digest: digest })
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  setState(runDir, { phase, status: 'human_review_needed', basis_digest: digest })
}

test('publish rejects a pre-rerun receipt and a seq-less receipt-only publication', () => {
  const root = tempDir('839')
  const home = path.join(root, 'home')
  const bucket = path.join(home, 'sessions', 'ws', 'session-1')
  fs.mkdirSync(bucket, { recursive: true })
  const sessionLog = path.join(bucket, 'session.v4.jsonl')
  fs.writeFileSync(
    sessionLog,
    [
      JSON.stringify({ type: 'session', id: 'session-1', cwd: path.join(root, 'ws') }),
      JSON.stringify({ type: 'deliverables/presented', seq: 10, data: { files: ['deliverables/FINAL.md'] } }),
    ].join('\n') + '\n',
  )
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const r = path.join(root, 'ws', 'runs', 'case-pub')
    seedReadyCase(r, 'quick_review', 'reviewed')
    setState(r, { session_id: 'session-1' })
    writeFinal(r)
    appendPresentReceipt(r, {
      schema: 1,
      session_id: 'session-1',
      path: 'deliverables/FINAL.md',
      seq: 10,
      call_id: null,
      turn: null,
      presented_at: new Date().toISOString(),
      pack: null,
    })
    rerun.run({ positional: ['rerun', r], flags: { reason: 'revise' } })
    fs.mkdirSync(path.join(r, 'deliverables'), { recursive: true })
    fs.writeFileSync(path.join(r, 'deliverables/FINAL.md'), 'COMPLETELY DIFFERENT UNPRESENTED V2\n')
    setState(r, { phase: 'closed', status: 'closed_unpublished' })
    assert.throws(() => publishRun(r), /present evidence predates the latest rerun/)
    fs.appendFileSync(sessionLog, `${JSON.stringify({ type: 'deliverables/presented', seq: 11, data: { files: ['deliverables/FINAL.md'] } })}\n`)
    assert.equal(publishRun(r).status, 'accepted_working_view')
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  }

  delete process.env.DSH_HOME
  try {
    const r2 = path.join(root, 'ws', 'runs', 'case-nullseq')
    initRun({ runDir: r2, bpPath: BP, runType: 'quick_review', question: 'q' })
    setState(r2, { phase: 'closed', status: 'closed_unpublished', session_id: 'session-1' })
    fs.mkdirSync(path.join(r2, 'deliverables'), { recursive: true })
    fs.writeFileSync(path.join(r2, 'deliverables/FINAL.md'), 'corrupt\n')
    fs.mkdirSync(path.join(r2, 'logs'), { recursive: true })
    fs.writeFileSync(
      path.join(r2, 'logs/present.jsonl'),
      JSON.stringify({ schema: 1, session_id: 'session-1', path: 'deliverables/FINAL.md' }) + '\n',
    )
    assert.throws(() => publishRun(r2), /has no seq/)

    const outside = path.join(root, 'outside-logs')
    fs.mkdirSync(outside, { recursive: true })
    fs.writeFileSync(path.join(outside, 'present.jsonl'), 'keep\n')
    const r3 = path.join(root, 'ws', 'runs', 'case-symlink')
    seedReadyCase(r3, 'quick_review', 'reviewed')
    fs.rmSync(path.join(r3, 'logs'), { recursive: true, force: true })
    fs.symlinkSync(outside, path.join(r3, 'logs'))
    const revision = readState(r3).revision
    assert.throws(() => rerun.run({ positional: ['rerun', r3], flags: { reason: 'revise' } }), /symlink/)
    assert.equal(fs.readFileSync(path.join(outside, 'present.jsonl'), 'utf8'), 'keep\n')
    assert.equal(readState(r3).revision, revision)

    process.env.DSH_HOME = home
    const r4 = path.join(root, 'ws', 'runs', 'case-relink')
    seedReadyCase(r4, 'quick_review', 'reviewed')
    setState(r4, { session_id: 'session-1' })
    writeFinal(r4)
    rerun.run({ positional: ['rerun', r4], flags: { reason: 'revise' } })
    writeFinal(r4)
    const secondSession = path.join(home, 'sessions', 'ws', 'session-2')
    fs.mkdirSync(secondSession, { recursive: true })
    fs.writeFileSync(
      path.join(secondSession, 'session.v4.jsonl'),
      `${JSON.stringify({ type: 'deliverables/presented', seq: 1, data: { files: ['deliverables/FINAL.md'] } })}\n`,
    )
    setState(r4, { session_id: 'session-2', phase: 'closed', status: 'closed_unpublished' })
    // A relink after a rerun still needs a presentation newer than the rerun;
    // a real v4 event carries its time (BUG-877).
    const relinkMarker = JSON.parse(
      fs.readFileSync(path.join(r4, 'logs/present.invalidated.json'), 'utf8'),
    ) as { invalidated_at: string }
    fs.appendFileSync(
      path.join(secondSession, 'session.v4.jsonl'),
      `${JSON.stringify({
        type: 'deliverables/presented',
        seq: 11,
        time: Date.parse(relinkMarker.invalidated_at) + 1000,
        data: { files: ['deliverables/FINAL.md'] },
      })}\n`,
    )
    assert.equal(publishRun(r4).status, 'accepted_working_view')

    const r5 = path.join(root, 'ws', 'runs', 'case-badz-rerun')
    seedReadyCase(r5, 'quick_review', 'reviewed')
    setState(r5, { session_id: 'session-badz' })
    const badz = path.join(home, 'sessions', 'ws', 'session-badz')
    fs.mkdirSync(badz, { recursive: true })
    fs.writeFileSync(path.join(badz, 'session.v4.jsonl.zstd'), Buffer.from([0x28, 0xb5, 0x2f, 0xfd]))
    assert.doesNotThrow(() => rerun.run({ positional: ['rerun', r5], flags: { reason: 'revise' } }))
    assert.equal(readState(r5).phase, 'basis')

    const r6 = path.join(root, 'ws', 'runs', 'case-malformed-marker')
    seedReadyCase(r6, 'quick_review', 'reviewed')
    setState(r6, { session_id: 'session-1' })
    writeFinal(r6)
    rerun.run({ positional: ['rerun', r6], flags: { reason: 'revise' } })
    writeFinal(r6)
    setState(r6, { phase: 'closed', status: 'closed_unpublished' })
    fs.writeFileSync(path.join(r6, 'logs/present.invalidated.json'), '{not json')
    assert.throws(() => publishRun(r6), /invalidation marker is unreadable/)
  } finally {
    if (previousHome !== undefined) process.env.DSH_HOME = previousHome
  }
})

test('research approval follows later revocation and block state', () => {
  const root = tempDir('840')
  const r = path.join(root, 'case-res', 'runs', 'case-res')
  const url = 'https://example.com/report'
  initRun({ runDir: r, bpPath: BP, runType: 'quick_review', question: 'q' })
  writeFrame(r, { evidence: 'public_research' })
  writeBasis(r)
  setState(r, { phase: 'basis', status: 'draft_by_agent' })
  const approveId = appendDecision(r, { type: 'research_approve', option: 'approve', owner: 'operator', note: 'plan=P1' })
  const plan = {
    schema: 1,
    plan_id: 'P1',
    gap_basis_refs: ['B-1'],
    purpose: 'market size',
    urls: [{ url, purpose: 'benchmark' }],
    limits: { max_pages: 1 },
    output_handling: 'summarize in basis/sources.json',
    status: 'approved',
    approved_by: approveId,
  }
  fs.mkdirSync(path.join(r, 'research'), { recursive: true })
  fs.writeFileSync(path.join(r, 'research/plan.json'), `${JSON.stringify(plan, null, 2)}\n`)
  assert.equal(researchApprovalOf(r, plan).approved, true)
  assert.equal(webEgressDecision(r, 'web_fetch', { url }), null)

  appendDecision(r, { type: 'research_approve', option: 'reject', note: 'revoked', owner: 'operator' })
  assert.equal(researchApprovalOf(r, plan).approved, false)
  assert.ok(webEgressDecision(r, 'web_fetch', { url }))

  appendDecision(r, { type: 'block_disposition', option: 'block', note: 'halt', owner: 'operator' })
  assert.equal(researchApprovalOf(r, plan).approved, false)
  assert.ok(webEgressDecision(r, 'web_fetch', { url }))
})

test('conditional_go critical guards block brief writing, brief gate, and final gate after H2', () => {
  const root = tempDir('841')
  const r = path.join(root, 'case-cg', 'runs', 'case-cg')
  seedReadyCase(r, 'quick_review', 'reviewed')
  appendDecision(r, { type: 'review_route', option: 'finalize', owner: 'operator' })
  writeFinal(r)
  const decFile = path.join(r, 'assessment/DECISION.json')
  const dj = JSON.parse(fs.readFileSync(decFile, 'utf8')) as Record<string, unknown>
  dj.call = { ...(dj.call as Record<string, unknown>), recommendation: 'go' }
  fs.writeFileSync(decFile, JSON.stringify(dj, null, 2))
  assert.equal(writeBrief(r).ok, true)
  appendDecision(r, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  dj.call = { ...(dj.call as Record<string, unknown>), recommendation: 'conditional_go' }
  dj.instrument = {
    ...(dj.instrument as Record<string, unknown>),
    validation: {
      ...((dj.instrument as Record<string, unknown>)?.validation as Record<string, unknown>),
      conditions: [{ id: 'G-1', severity: 'critical', status: 'pending', text: 'Need signed LOI' }],
    },
  }
  fs.writeFileSync(decFile, JSON.stringify(dj, null, 2))
  assert.equal(writeBrief(r).ok, false)
  const finalFile = path.join(r, 'deliverables/FINAL.md')
  fs.writeFileSync(
    finalFile,
    fs.readFileSync(finalFile, 'utf8').replace('## Human decision record\n', '## Human decision record\n\n- H2 decision: DEC-002\n'),
  )
  assert.equal(adoptionGuardsRejection(r, readState(r)) === null, false)
  assert.match(checkBrief(r).errors.join('; '), /critical guard unsatisfied/)
  assert.match(checkFinal(r).errors.join('; '), /critical guard unsatisfied/)
  dj.instrument = {
    ...(dj.instrument as Record<string, unknown>),
    validation: { conditions: { malformed: true } },
  }
  fs.writeFileSync(decFile, JSON.stringify(dj, null, 2))
  assert.doesNotThrow(() => checkBrief(r))
  assert.equal(checkBrief(r).ok, false)
  assert.doesNotThrow(() => writeBrief(r))
  assert.equal(writeBrief(r).ok, false)
})

test('question-shaped control text and review_route keep CURRENT.md aligned; quick_review refuses candidates', () => {
  const root = tempDir('842')
  const questionRun = path.join(root, 'question', 'runs', 'case-a')
  initRun({ runDir: questionRun, bpPath: BP, runType: 'quick_review', language: 'en', question: '- phase: Should we enter Phase 2 now?' })
  appendDecision(questionRun, { type: 'frame_run', option: 'confirm', owner: 'operator' })
  assert.equal(checkStructure(questionRun).ok, true, JSON.stringify(checkStructure(questionRun).errors))

  const compassRun = path.join(root, 'compass', 'runs', 'case-b')
  seedReadyCase(compassRun, 'quick_review', 'reviewed')
  appendDecision(compassRun, { type: 'review_route', option: 'finalize', owner: 'operator' })
  const current = fs.readFileSync(path.join(compassRun, 'CURRENT.md'), 'utf8')
  const derived = deriveCompass(compassRun)
  assert.equal(current, derived)
  assert.ok(derived.includes('`deliver`'))

  const quickRun = path.join(root, 'quick', 'runs', 'case-c')
  seedReadyCase(quickRun, 'quick_review', 'reviewed')
  appendDecision(quickRun, { type: 'review_route', option: 'candidates', owner: 'operator' })
  const reviewResult = checkReview(quickRun)
  assert.equal(reviewResult.ok, false)
  assert.match(reviewResult.errors.join('; '), /decision_review/)
})

test('sources and digest tolerate escaped URL pipes and reordered source columns; settings partial updates and retry caps hold', async () => {
  const root = tempDir('843')
  const runA = path.join(root, 'pipe', 'runs', 'case-pipe')
  initRun({ runDir: runA, bpPath: BP, runType: 'quick_review', question: 'q' })
  writeFrame(runA, { evidence: 'public_research' })
  writeBasis(runA)
  setState(runA, { phase: 'basis', status: 'draft_by_agent' })
  const pipeUrl = 'https://example.com/api?fields=a|b'
  const planFile = path.join(root, 'pipe', 'plan.json')
  fs.writeFileSync(planFile, JSON.stringify({
    schema: 1,
    plan_id: 'P1',
    gap_basis_refs: ['B-1'],
    purpose: 'api',
    urls: [{ url: pipeUrl, purpose: 'data' }],
    limits: { max_pages: 1 },
    output_handling: 'summarize in basis/sources.json',
    status: 'draft',
  }))
  await research.run({ positional: ['research', 'plan', runA], flags: { file: planFile } })
  await research.run({ positional: ['research', 'approve', runA], flags: { plan: 'P1', owner: 'operator' } })
  await research.run({
    positional: ['research', 'record', runA],
    flags: { url: pipeUrl, sha256: 'b'.repeat(64), 'retrieved-at': '2026-12-01T00:00:00Z', license: 'public', freshness: 'current', quality: 'high', note: 'ok' },
  })
  assert.equal(checkSources(runA).ok, true)

  const runB = path.join(root, 'reorder', 'runs', 'case-reorder')
  initRun({ runDir: runB, bpPath: BP, runType: 'quick_review', question: 'q' })
  writeFrame(runB, { evidence: 'public_research' })
  writeBasis(runB)
  setState(runB, { phase: 'basis', status: 'draft_by_agent' })
  const basisPath = path.join(runB, 'basis/BASIS.md')
  fs.writeFileSync(basisPath, fs.readFileSync(basisPath, 'utf8').replace(
    '| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |',
    '| kind | source_id | locator | owner | sha256 | readiness | sensitivity | note |',
  ).replace(/\| (SRC-\d+) \| ([^|]+) \|/g, '| $2 | $1 |'))
  const reorderPlan = path.join(root, 'reorder', 'plan.json')
  fs.writeFileSync(reorderPlan, JSON.stringify({
    schema: 1,
    plan_id: 'P1',
    gap_basis_refs: ['B-1'],
    purpose: 'data',
    urls: [{ url: 'https://example.com/d', purpose: 'd' }],
    limits: { max_pages: 1 },
    output_handling: 'summarize in basis/sources.json',
    status: 'draft',
  }))
  await research.run({ positional: ['research', 'plan', runB], flags: { file: reorderPlan } })
  await research.run({ positional: ['research', 'approve', runB], flags: { plan: 'P1', owner: 'operator' } })
  await research.run({
    positional: ['research', 'record', runB],
    flags: { url: 'https://example.com/d', sha256: 'c'.repeat(64), 'retrieved-at': '2026-12-01T00:00:00Z', license: 'public', freshness: 'current', quality: 'high', note: 'ok' },
  })
  const frozenDigest = basisDigest(runB)
  setState(runB, { phase: 'reviewed', status: 'human_review_needed', basis_digest: frozenDigest })
  const srcDoc = JSON.parse(fs.readFileSync(path.join(runB, 'basis/sources.json'), 'utf8')) as { sources: Array<{ source_id: string }> }
  const newId = srcDoc.sources.find(source => source.source_id !== 'SRC-1')?.source_id
  assert.ok(newId)
  await research.run({ positional: ['research', 'accept', runB], flags: { source: newId, reviewer: 'DEC-001' } })
  assert.equal(basisDigest(runB), frozenDigest)

  const ws = path.join(root, 'settings-ws')
  fs.mkdirSync(ws, { recursive: true })
  writeRunSettings(ws, { pace: 'custom', pace_text: 'Keep tight', locale: 'en' })
  const afterEmpty = writeRunSettings(ws, { pace_text: '' })
  assert.equal(afterEmpty.pace, 'custom')
  const afterNullLocale = writeRunSettings(ws, { locale: null })
  assert.equal(afterNullLocale.locale, 'en')
  assert.equal(readRunSettingsResult(ws).ok, true)

  const retry = path.join(root, 'retry', 'runs', 'case-retry')
  seedReadyCase(retry, 'decision_review', 'reviewed')
  appendDecision(retry, { type: 'review_route', option: 'candidates', owner: 'operator' })
  const c1 = path.join(retry, 'candidates/C1')
  fs.mkdirSync(path.join(c1, 'pev/c/iter-1'), { recursive: true })
  fs.writeFileSync(path.join(c1, 'PLAN.md'), '# PLAN\n')
  appendDecision(retry, { type: 'candidate_selection', option: 'select', candidates: 'C1', owner: 'operator' })
  const planDig = createHash('sha256').update(fs.readFileSync(path.join(c1, 'PLAN.md'))).digest('hex')
  for (const n of [1, 2, 3]) {
    const dir = path.join(c1, `pev/c/iter-${n}`)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'VALIDATE.md'), `# VALIDATE\n\n- validation_verdict: fail\n- plan_digest: ${planDig}\n`)
  }
  setState(retry, { phase: 'candidates', status: 'draft_by_agent' })
  assert.throws(() => appendDecision(retry, { type: 'candidate_selection', option: 'select', candidates: 'C1', owner: 'operator' }), /retry cap exhausted/)
  assert.throws(() => appendDecision(retry, { type: 'candidate_selection', option: 'select', candidate: 'C1', owner: 'operator' }), /retry cap exhausted/)
})

test('PEV gate attributes DSH v4 string-argument writes and bash workdir to the Lead', () => {
  const root = tempDir('844')
  const home = path.join(root, 'home')
  const makePevCase = (slug: string, leadToolCall: Record<string, unknown>): string => {
    const runDir = path.join(root, 'ws', 'runs', slug)
    initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
    writeFrame(runDir)
    writeBasis(runDir)
    const digest = basisDigest(runDir)
    setState(runDir, { phase: 'basis', status: 'draft_by_agent', basis_digest: digest })
    writeScenarios(runDir)
    writeAssessment(runDir)
    writePanel(runDir)
    writePevLane(runDir, 'pev/a', 1, 'pass')
    const leadId = `session-lead-${slug}`
    const valId = `session-val-${slug}`
    const leadDir = path.join(home, 'sessions/ws', leadId)
    const valDir = path.join(home, 'sessions/ws', valId)
    fs.mkdirSync(leadDir, { recursive: true })
    fs.mkdirSync(valDir, { recursive: true })
    const leadLog = path.join(leadDir, 'session.v4.jsonl')
    writeSessionEvents(leadLog, [
      sessionHeader({ id: leadId, cwd: runDir, agentPreset: 'lead' }),
      { type: 'subagent/catalog', data: { childId: valId, label: 'validator', agentPreset: 'validator' } },
      leadToolCall,
    ])
    writeSessionEvents(path.join(valDir, 'session.v4.jsonl'), [
      sessionHeader({ id: valId, cwd: runDir, agentPreset: 'validator', origin: 'subagent', parentSession: leadId }),
      toolCallEvent({ callId: 'v1', name: 'write', args: { file_path: 'pev/a/iter-1/VALIDATE.md', content: 'pass' } }),
    ])
    // The gate reads the JSONL back from disk; the round-trip must keep the producer's string arguments.
    assert.deepEqual(producerShapeErrors(readSessionEvents(leadLog)), [])
    const valFile = path.join(runDir, 'pev/a/iter-1/VALIDATE.md')
    fs.writeFileSync(valFile, fs.readFileSync(valFile, 'utf8').replace(/- session_id: .*/, `- session_id: ${valId}`))
    setState(runDir, { phase: 'reviewed', status: 'human_review_needed', session_id: leadId, basis_digest: basisDigest(runDir) })
    return runDir
  }
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const writeRun = makePevCase('case-write', toolCallEvent({
      callId: 'c1',
      name: 'write',
      args: { file_path: 'pev/a/iter-1/VALIDATE.md', content: 'validation_verdict: pass' },
    }))
    const bashRun = makePevCase('case-bash', toolCallEvent({
      callId: 'c2',
      name: 'bash',
      step: 2,
      args: { command: 'printf forged > VALIDATE.md', workdir: 'pev/a/iter-1' },
    }))
    assert.equal(runGate(writeRun, 'pev').ok, false)
    assert.equal(runGate(bashRun, 'pev').ok, false)
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  }
})

// BUG-998 regression
test('publishRun refuses a seq: null receipt even when the session log is unreadable', () => {
  const root = tempDir('bug998')
  const home = path.join(root, 'home')
  const sessionId = 'session-bug998'
  const bucket = path.join(home, 'sessions', 'ws', sessionId)
  fs.mkdirSync(bucket, { recursive: true })
  const logFile = path.join(bucket, 'session.v4.jsonl')
  fs.writeFileSync(logFile, `${JSON.stringify(sessionHeader({ id: sessionId, cwd: path.join(root, 'ws') }))}\n`)
  fs.chmodSync(logFile, 0o000)
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const runDir = path.join(root, 'ws', 'runs', 'case-998')
    initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
    setState(runDir, { phase: 'closed', status: 'closed_unpublished', session_id: sessionId })
    fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n')
    fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
    fs.writeFileSync(
      path.join(runDir, 'logs/present.jsonl'),
      `${JSON.stringify({ schema: 1, session_id: sessionId, path: 'deliverables/FINAL.md', seq: null })}\n`,
    )
    assert.throws(() => publishRun(runDir), /has no seq|reconciled/i)
  } finally {
    fs.chmodSync(logFile, 0o600)
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  }
})

// BUG-999 regression
test('publishRun refuses blocked and superseded runs across v11-v14 and rejects retired v7-v10', () => {
  const root = tempDir('bug999')
  for (const schema of [11, 12, 13, 14]) {
    for (const badStatus of ['blocked', 'superseded', 'draft_by_agent']) {
      const runDir = path.join(root, 'ws', 'runs', `case-999-${schema}-${badStatus}`)
      initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
      setState(runDir, { run_schema_version: schema, phase: 'closed', status: badStatus })
      fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
      fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n')
      assert.throws(() => publishRun(runDir), /blocked|superseded|closed_unpublished/i, `v${schema} ${badStatus}`)
    }
  }
  const retiredDir = path.join(root, 'ws', 'runs', 'case-999-v7-retired')
  initRun({ runDir: retiredDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  setState(retiredDir, { run_schema_version: 7, phase: 'closed', status: 'blocked' })
  assert.throws(() => publishRun(retiredDir), /v11\.\.v14/)
})

// BUG-1001 regression
test('checkReview matches reviewRouteProblem for candidates on stress_test', () => {
  const root = tempDir('bug1001')
  const runDir = path.join(root, 'ws', 'runs', 'case-1001')
  seedReadyCase(runDir, 'stress_test', 'reviewed')
  fs.writeFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-001 | review_route | reviewed | candidates | none | human | confirmed | forced |',
      '',
    ].join('\n'),
  )
  const review = checkReview(runDir)
  assert.equal(review.ok, false)
  assert.match(review.errors.join('; '), /decision_review|candidates/i)
})

// BUG-1004 regression
test('basisDigest ignores sources.json key order and refuses malformed Sources tables', () => {
  const root = tempDir('bug1004')
  const runA = path.join(root, 'case-a')
  const runB = path.join(root, 'case-b')
  for (const dir of [runA, runB]) {
    initRun({ runDir: dir, bpPath: BP, runType: 'quick_review', question: 'q' })
    writeBasis(dir)
  }
  fs.copyFileSync(path.join(runA, 'basis/BASIS.md'), path.join(runB, 'basis/BASIS.md'))
  fs.copyFileSync(path.join(runA, 'basis/basis.json'), path.join(runB, 'basis/basis.json'))
  const srcA = JSON.parse(fs.readFileSync(path.join(runA, 'basis/sources.json'), 'utf8')) as { schema: unknown; sources: Record<string, unknown>[] }
  const reordered = {
    schema: srcA.schema,
    sources: srcA.sources.map(item => Object.fromEntries(Object.keys(item).reverse().map(k => [k, item[k]]))),
  }
  fs.writeFileSync(path.join(runB, 'basis/sources.json'), `${JSON.stringify(reordered, null, 2)}\n`)
  assert.equal(basisDigest(runA), basisDigest(runB), 'sources.json key order must not change basisDigest')

  fs.writeFileSync(path.join(runB, 'basis/BASIS.md'), '# Basis\n\n```\nunclosed fence\n')
  assert.throws(() => basisDigest(runB), /fence|grammar|G4/i)
})
