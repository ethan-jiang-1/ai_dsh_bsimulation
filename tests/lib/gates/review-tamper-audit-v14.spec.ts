import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { appendAskReceipt, makeAskReceipt } from '../../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { appendPresentReceipt, makePresentReceipt } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import {
  VALIDATE_PAYLOAD_HINT,
  VALIDATE_REDIRECT_RE,
  VERDICT_PAYLOAD_HINT,
  VERDICT_REDIRECT_RE,
  auditSessionMutatingCalls,
  isValidateTarget,
  isVerdictTarget,
  matchedWriteTargets,
} from '../../../packages/bizsim-pack/src/lib/tamper-audit.ts'
import { freshRun, writeFinal, writePevLane } from '../../helpers/run.ts'

const origHome = process.env.DSH_HOME
const tempHomes: string[] = []

function makeHome(): string {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-tamper-home-'))
  tempHomes.push(home)
  process.env.DSH_HOME = home
  return home
}

function writeLog(home: string, id: string, events: Array<Record<string, unknown>>): void {
  const dir = path.join(home, 'sessions', 'grp', id)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(ev => JSON.stringify(ev)).join('\n')}\n`, 'utf8')
}

function leadBaseEvents(sessionId: string, wsDir: string, runDir: string, childIds: string[], extra: Array<Record<string, unknown>> = []) {
  return [
    { type: 'session', version: 4, id: sessionId, cwd: wsDir, agentPreset: 'lead', origin: 'user' },
    { type: 'workspace-root/change', seq: 1, data: { cwd: runDir } },
    {
      type: 'request/header',
      data: {
        header: {
          tools: [
            { name: 'ask_user_question' },
            { name: 'present' },
            { name: 'analyst' },
            { name: 'critic' },
            { name: 'panelist' },
            { name: 'validator' },
          ],
        },
      },
    },
    ...childIds.map((childId, idx) => ({
      type: 'subagent/catalog',
      data: { version: 0, childId, childCreatedAt: idx + 1, mode: 'one-shot', label: childId },
    })),
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'Reviewed.' }] } } },
    ...extra,
    { type: 'turn/end' },
  ]
}

function childEvents(
  childId: string,
  parentId: string,
  wsDir: string,
  runDir: string,
  preset: string,
  extra: Array<Record<string, unknown>> = [],
) {
  return [
    { type: 'session', version: 4, id: childId, cwd: wsDir, parentSession: parentId, origin: 'subagent', delegationDepth: 1, agentPreset: preset },
    { type: 'workspace-root/change', seq: 1, data: { cwd: runDir } },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: `${preset} done` }] } } },
    ...extra,
    { type: 'turn/end' },
  ]
}

function seedPanelVerdicts(runDir: string): void {
  const dir = path.join(runDir, 'panel/verdicts')
  fs.mkdirSync(dir, { recursive: true })
  for (const name of ['cfo.json', 'ops.json', 'board.json']) {
    fs.writeFileSync(path.join(dir, name), JSON.stringify({ lens: name.replace('.json', ''), verdict: 'conditional' }), 'utf8')
  }
}

afterEach(() => {
  if (origHome === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = origHome
  while (tempHomes.length > 0) fs.rmSync(tempHomes.pop()!, { recursive: true, force: true })
})

test('shared tamper-audit preserves cp VALIDATE.md read exemption and detects verdict writes', () => {
  const home = makeHome()
  const sid = 'session-tamper-audit-0001'
  writeLog(home, sid, [
    { type: 'session', version: 4, id: sid },
    { type: 'tool/call', data: { name: 'bash', input: { command: 'cp pev/a/iter-1/VALIDATE.md /tmp/copy.md' } } },
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/cfo.json', content: '{}' } } },
    { type: 'tool/call', data: { name: 'bash', input: { command: 'echo "{}" > panel/verdicts/ops.json' } } },
    { type: 'tool/call', data: { name: 'bash', input: { workdir: '/case/panel/verdicts', command: 'echo "{}" > board.json' } } },
    {
      type: 'tool/call',
      data: { name: 'bash', input: { workdir: '/case', command: 'cd panel/verdicts && for f in loop1.json loop2.json; do echo "{}" > "$f"; done' } },
    },
    {
      type: 'tool/call',
      data: { name: 'bash', input: { command: 'for f in pref1.json; do echo "{}" > "panel/verdicts/$f"; done' } },
    },
    {
      type: 'tool/call',
      data: { name: 'bash', input: { workdir: '/case/panel/verdicts', command: 'for f in nosp.json; do cat /tmp/x>"$f"; done' } },
    },
  ])
  const valAudit = auditSessionMutatingCalls(sid, {
    payloadHintRe: VALIDATE_PAYLOAD_HINT,
    isCandidateTarget: isValidateTarget,
    redirectRe: VALIDATE_REDIRECT_RE,
  })
  assert.equal(matchedWriteTargets(valAudit.calls, isValidateTarget).targets.length, 0)

  const verdAudit = auditSessionMutatingCalls(sid, {
    payloadHintRe: VERDICT_PAYLOAD_HINT,
    isCandidateTarget: isVerdictTarget,
    redirectRe: VERDICT_REDIRECT_RE,
  })
  assert.deepEqual(
    matchedWriteTargets(verdAudit.calls, isVerdictTarget).targets.sort(),
    [
      '/case/panel/verdicts/board.json',
      '/case/panel/verdicts/loop1.json',
      '/case/panel/verdicts/loop2.json',
      '/case/panel/verdicts/nosp.json',
      '/panel/verdicts/ops.json',
      '/panel/verdicts/pref1.json',
      'panel/verdicts/cfo.json',
    ],
  )
})

test('v14 checkPev rejects fluff/short evidence and reports 3-state validator_provenance', () => {
  const runDir = freshRun({ type: 'stress_test' })
  const wsDir = path.dirname(path.dirname(runDir))
  mutateState(runDir, (s) => { s.phase = 'simulated'; s.basis_digest = 'a'.repeat(64) })
  writePevLane(runDir, 'pev/a', 1, 'pass')
  const valFile = path.join(runDir, 'pev/a/iter-1/VALIDATE.md')
  const anchored = fs.readFileSync(valFile, 'utf8')

  // Unset DSH_HOME -> unverified_no_home
  delete process.env.DSH_HOME
  const noHome = runGate(runDir, 'pev')
  assert.equal(noHome.ok, true, noHome.errors.join('; '))
  assert.equal(noHome.validator_provenance, 'unverified_no_home')

  // Fluff / short / anchorless evidence MUST fail on v14
  for (const badEvidence of ['已检查通过', 'ok', 'checked carefully without anchor']) {
    fs.writeFileSync(valFile, anchored.replace('basis/basis.json B-001 verified via bsim check', badEvidence), 'utf8')
    const badRes = runGate(runDir, 'pev')
    assert.equal(badRes.ok, false, `expected fluff/anchorless "${badEvidence}" to fail v14 checkPev`)
  }
  // CJK and % numeric anchors must be accepted on v14
  for (const goodEvidence of ['毛利率约 40% 已复核', '静态回本 18.97月 符合']) {
    fs.writeFileSync(valFile, anchored.replace('basis/basis.json B-001 verified via bsim check', goodEvidence), 'utf8')
    const okCjk = runGate(runDir, 'pev')
    assert.equal(okCjk.ok, true, `expected "${goodEvidence}" to pass v14 checkPev: ${okCjk.errors.join('; ')}`)
  }
  // Restored anchored evidence passes with DSH_HOME set and no linked session -> unverified_no_session
  fs.writeFileSync(valFile, anchored, 'utf8')
  const home = makeHome()
  const noSession = runGate(runDir, 'pev')
  assert.equal(noSession.ok, true, noSession.errors.join('; '))
  assert.equal(noSession.validator_provenance, 'unverified_no_session')

  // Verified Lead + validator child log -> session_verified
  const sid = 'session-pev-prov-0001'
  const valId = '77d549fe-2627-47ed-8c0f-bac0a694d251'
  mutateState(runDir, (s) => { s.session_id = sid })
  writeLog(home, sid, leadBaseEvents(sid, wsDir, runDir, [valId]))
  writeLog(home, valId, childEvents(valId, sid, wsDir, runDir, 'validator'))
  const verified = runGate(runDir, 'pev')
  assert.equal(verified.ok, true, verified.errors.join('; '))
  assert.equal(verified.validator_provenance, 'session_verified')
})

test('v14 checkTrace enforces independent panelists, no Lead/single-seat ghostwriting, and human receipts', () => {
  const runDir = freshRun({ type: 'stress_test' })
  const wsDir = path.dirname(path.dirname(runDir))
  const home = makeHome()
  const sid = 'session-trace-v14-0001'
  const ids = {
    analyst: '11111111-1111-4111-8111-111111111111',
    critic: '22222222-2222-4222-8222-222222222222',
    validator: '33333333-3333-4333-8333-333333333333',
    p1: '44444444-4444-4444-8444-444444444444',
    p2: '55555555-5555-4555-8555-555555555555',
    p3: '66666666-6666-4666-8666-666666666666',
  }
  mutateState(runDir, (s) => { s.session_id = sid; s.phase = 'reviewed'; s.basis_digest = 'b'.repeat(64) })
  writePevLane(runDir, 'pev/a', 1, 'pass')
  seedPanelVerdicts(runDir)
  appendAskReceipt(runDir, makeAskReceipt({ sessionId: sid, callId: 'call-trace-h0', source: 'tools_result', answerCount: 1 }))
  appendDecision(runDir, { type: 'review_route', option: 'finalize', owner: 'human', callId: 'call-trace-h0' })

  const allChildren = Object.values(ids)
  writeLog(home, sid, leadBaseEvents(sid, wsDir, runDir, allChildren))
  writeLog(home, ids.analyst, childEvents(ids.analyst, sid, wsDir, runDir, 'analyst'))
  writeLog(home, ids.critic, childEvents(ids.critic, sid, wsDir, runDir, 'critic'))
  writeLog(home, ids.validator, childEvents(ids.validator, sid, wsDir, runDir, 'validator'))
  writeLog(home, ids.p1, childEvents(ids.p1, sid, wsDir, runDir, 'panelist', [
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/cfo.json', content: '{}' } } },
  ]))
  writeLog(home, ids.p2, childEvents(ids.p2, sid, wsDir, runDir, 'panelist', [
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/ops.json', content: '{}' } } },
  ]))
  writeLog(home, ids.p3, childEvents(ids.p3, sid, wsDir, runDir, 'panelist', [
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/board.json', content: '{}' } } },
  ]))

  const ok = runGate(runDir, 'trace')
  assert.equal(ok.ok, true, ok.errors.join('; '))

  // Single panelist ghostwriting 2 verdict files MUST fail
  writeLog(home, ids.p1, childEvents(ids.p1, sid, wsDir, runDir, 'panelist', [
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/cfo.json', content: '{}' } } },
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/ops.json', content: '{}' } } },
  ]))
  const ghost = runGate(runDir, 'trace')
  assert.equal(ghost.ok, false)
  assert.match(ghost.errors.join('; '), /multiple verdict files/i)

  // Restore p1; Lead writing a verdict MUST fail
  writeLog(home, ids.p1, childEvents(ids.p1, sid, wsDir, runDir, 'panelist', [
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/cfo.json', content: '{}' } } },
  ]))
  writeLog(home, sid, leadBaseEvents(sid, wsDir, runDir, allChildren, [
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/board.json', content: '{}' } } },
  ]))
  const leadTamper = runGate(runDir, 'trace')
  assert.equal(leadTamper.ok, false)
  assert.match(leadTamper.errors.join('; '), /Lead session directly modified panel verdict/i)

  // Hole 3a: Restore Lead; analyst writing all 3 verdict files while panelists write nothing MUST fail
  writeLog(home, sid, leadBaseEvents(sid, wsDir, runDir, allChildren))
  writeLog(home, ids.analyst, childEvents(ids.analyst, sid, wsDir, runDir, 'analyst', [
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/cfo.json', content: '{}' } } },
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/ops.json', content: '{}' } } },
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/board.json', content: '{}' } } },
  ]))
  writeLog(home, ids.p1, childEvents(ids.p1, sid, wsDir, runDir, 'panelist'))
  writeLog(home, ids.p2, childEvents(ids.p2, sid, wsDir, runDir, 'panelist'))
  writeLog(home, ids.p3, childEvents(ids.p3, sid, wsDir, runDir, 'panelist'))
  const analystGhost = runGate(runDir, 'trace')
  assert.equal(analystGhost.ok, false, 'analyst ghostwriting verdicts must fail v14 checkTrace')
  assert.match(analystGhost.errors.join('; '), /non-panelist child.*analyst.*verdict/i)
  assert.match(analystGhost.errors.join('; '), /no writing completed panelist/i)

  // Hole 3b: Restore analyst; p1 writes cfo, p2 writes ops, p3 idle, board.json unattributed MUST fail
  writeLog(home, ids.analyst, childEvents(ids.analyst, sid, wsDir, runDir, 'analyst'))
  writeLog(home, ids.p1, childEvents(ids.p1, sid, wsDir, runDir, 'panelist', [
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/cfo.json', content: '{}' } } },
  ]))
  writeLog(home, ids.p2, childEvents(ids.p2, sid, wsDir, runDir, 'panelist', [
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/ops.json', content: '{}' } } },
  ]))
  const unattributed = runGate(runDir, 'trace')
  assert.equal(unattributed.ok, false, 'unattributed board.json must fail v14 checkTrace')
  assert.match(unattributed.errors.join('; '), /board\.json.*no writing completed panelist/i)

  // Restore p3 writing board.json so panel returns clean before checking human proof reconciliation.
  writeLog(home, ids.p3, childEvents(ids.p3, sid, wsDir, runDir, 'panelist', [
    { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/board.json', content: '{}' } } },
  ]))
  assert.equal(runGate(runDir, 'trace').ok, true)

  // Human proof reconciliation: duplicate call_id across two confirmed owner=user rows MUST fail
  const ledgerPath = path.join(runDir, 'decisions/DECISIONS.md')
  const baseLedger = fs.readFileSync(ledgerPath, 'utf8')
  fs.writeFileSync(
    ledgerPath,
    `${baseLedger}| DEC-002 | frame_run | intake | confirm | none | user | confirmed | proof=ask_receipt; call_id=call-trace-h0 |\n`,
    'utf8',
  )
  const dupCall = runGate(runDir, 'trace')
  assert.equal(dupCall.ok, false)
  assert.match(dupCall.errors.join('; '), /call-trace-h0.*already consumed/i)

  // Human proof reconciliation: user_turn missing turn_seq, citing opening turn, or duplicate turn_seq MUST fail.
  // Place Opening BP (seq: 2) before the first assistant/message (seq: 3) so seq 2 is truly an opening turn.
  writeLog(home, sid, [
    { type: 'session', version: 4, id: sid, cwd: wsDir, agentPreset: 'lead', origin: 'user' },
    { type: 'workspace-root/change', seq: 1, data: { cwd: runDir } },
    {
      type: 'request/header',
      data: {
        header: {
          tools: ['ask_user_question', 'present', 'analyst', 'critic', 'panelist', 'validator'].map(name => ({ name })),
        },
      },
    },
    ...allChildren.map((childId, idx) => ({
      type: 'subagent/catalog',
      data: { version: 0, childId, childCreatedAt: idx + 1, mode: 'one-shot', label: childId },
    })),
    { type: 'user/message', seq: 2, time: '2026-12-26T00:00:01.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Opening BP' }] } },
    { type: 'assistant/message', seq: 3, time: '2026-12-26T00:00:02.000Z', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'Confirm?' }] } } },
    { type: 'user/message', seq: 4, time: '2026-12-26T00:00:03.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Yes' }] } },
    { type: 'turn/end' },
  ])
  const headerOnly = baseLedger.split('\n').filter(line => !line.startsWith('| DEC-')).join('\n')
  fs.writeFileSync(
    ledgerPath,
    `${headerOnly}| DEC-001 | review_route | reviewed | finalize | none | user | confirmed | proof=user_turn |\n`,
    'utf8',
  )
  assert.match(runGate(runDir, 'trace').errors.join('; '), /turn_seq/i)

  fs.writeFileSync(
    ledgerPath,
    `${headerOnly}| DEC-001 | review_route | reviewed | finalize | none | user | confirmed | proof=user_turn; turn_seq=2 |\n`,
    'utf8',
  )
  assert.match(runGate(runDir, 'trace').errors.join('; '), /turn_seq=2/i)

  fs.writeFileSync(
    ledgerPath,
    `${headerOnly}| DEC-001 | frame_run | intake | confirm | none | user | confirmed | proof=user_turn; turn_seq=4 |\n`
      + '| DEC-002 | review_route | reviewed | finalize | none | user | confirmed | proof=user_turn; turn_seq=4 |\n',
    'utf8',
  )
  assert.match(runGate(runDir, 'trace').errors.join('; '), /turn_seq=4.*already consumed/i)
})

test('v14 publish enforces session_verified when log is readable while preserving R-021 offline receipt-only publish', () => {
  const runDir = freshRun({ type: 'stress_test' })
  const wsDir = path.dirname(path.dirname(runDir))
  const sid = 'session-pub-v14-0001'
  mutateState(runDir, (s) => { s.session_id = sid; s.basis_digest = 'c'.repeat(64) })
  writeFinal(runDir)
  mutateState(runDir, (s) => { s.phase = 'closed'; s.status = 'closed_unpublished' })
  writePevLane(runDir, 'pev/a', 1, 'pass')
  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  appendPresentReceipt(runDir, makePresentReceipt({ sessionId: sid, seq: 10, callId: 'call-pub-1', caseDir: runDir, file: finalPath }))

  // Readable log WITHOUT validator child -> MUST FAIL publish
  const home = makeHome()
  writeLog(home, sid, leadBaseEvents(sid, wsDir, runDir, [], [
    {
      type: 'deliverables/presented',
      seq: 10,
      time: '2026-12-26T01:00:00.000Z',
      data: { callId: 'call-pub-1', files: [{ path: finalPath }] },
    },
  ]))
  assert.throws(() => publishRun(runDir), /validator provenance/i)

  // Unset DSH_HOME (offline portable R-021) -> MUST SUCCEED via receipt-only!
  delete process.env.DSH_HOME
  const offline = publishRun(runDir)
  assert.equal(offline.status, 'accepted_working_view')
})

test('RunProjection exposes truthful has_deterministic_calc', () => {
  const runDir = freshRun({ type: 'stress_test' })
  assert.equal(buildProjection(runDir).has_deterministic_calc, false)

  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), JSON.stringify({
    schema_version: 1,
    derived: [{ metric_id: 'M1', output: 42 }],
    scenarios: [{ id: 'base', outputs: { M1: 42 } }],
  }), 'utf8')
  assert.equal(buildProjection(runDir).has_deterministic_calc, true)

  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), JSON.stringify({
    schema_version: 1,
    derived_not_applicable_reason: 'Pure qualitative regulatory judgment',
    derived: [{ metric_id: 'M1', output: 42 }],
  }), 'utf8')
  assert.equal(buildProjection(runDir).has_deterministic_calc, false)

  // Causal what-if v2 computed.summaries must mark has_deterministic_calc = true
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), JSON.stringify({
    schema: 'bizsim-causal-what-if/2',
    title_zh: 'Demo',
    period_unit: 'month',
    horizon: 3,
    nodes: [{ id: 'cash', kind: 'input', label_zh: 'Cash', basis_ref: 'B-01', unit: 'CNY', value: 100 }],
    scenarios: [{ id: 'base', label_zh: 'Base', overrides: {} }],
    computed: { summaries: { min_cash: 100 }, payback_meta: {}, scenarios: [], conditional_refs: [] },
  }), 'utf8')
  assert.equal(buildProjection(runDir).has_deterministic_calc, true)
})

function seedTraceRunWithChildren(runType: 'stress_test' | 'quick_review', schemaVersion: number) {
  const runDir = freshRun({ type: runType })
  const wsDir = path.dirname(path.dirname(runDir))
  const home = makeHome()
  const sid = `session-work-${runType.replaceAll('_', '-')}-v${schemaVersion}`
  const ids = runType === 'quick_review'
    ? {
      analyst: 'aaaaaaaa-1111-4111-8111-111111111111',
      critic: 'bbbbbbbb-2222-4222-8222-222222222222',
    }
    : {
      analyst: '11111111-1111-4111-8111-111111111111',
      critic: '22222222-2222-4222-8222-222222222222',
      validator: '33333333-3333-4333-8333-333333333333',
      p1: '44444444-4444-4444-8444-444444444444',
      p2: '55555555-5555-4555-8555-555555555555',
      p3: '66666666-6666-4666-8666-666666666666',
    }
  mutateState(runDir, (s) => {
    s.session_id = sid
    s.run_schema_version = schemaVersion
    s.phase = runType === 'quick_review' ? 'simulated' : 'reviewed'
    s.basis_digest = 'd'.repeat(64)
  })
  const runRecordPath = path.join(runDir, 'RUN_RECORD.md')
  if (fs.existsSync(runRecordPath)) {
    const rec = fs.readFileSync(runRecordPath, 'utf8')
    fs.writeFileSync(runRecordPath, rec.replace(/run_schema_version:\s*\d+/, `run_schema_version: ${schemaVersion}`), 'utf8')
  }
  const allChildren = Object.values(ids)
  writeLog(home, sid, leadBaseEvents(sid, wsDir, runDir, allChildren))
  writeLog(home, ids.analyst, childEvents(ids.analyst, sid, wsDir, runDir, 'analyst'))
  writeLog(home, ids.critic, childEvents(ids.critic, sid, wsDir, runDir, 'critic'))
  if ('validator' in ids && ids.validator && ids.p1 && ids.p2 && ids.p3) {
    writePevLane(runDir, 'pev/a', 1, 'pass')
    seedPanelVerdicts(runDir)
    writeLog(home, ids.validator, childEvents(ids.validator, sid, wsDir, runDir, 'validator'))
    writeLog(home, ids.p1, childEvents(ids.p1, sid, wsDir, runDir, 'panelist', [
      { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/cfo.json', content: '{}' } } },
    ]))
    writeLog(home, ids.p2, childEvents(ids.p2, sid, wsDir, runDir, 'panelist', [
      { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/ops.json', content: '{}' } } },
    ]))
    writeLog(home, ids.p3, childEvents(ids.p3, sid, wsDir, runDir, 'panelist', [
      { type: 'tool/call', data: { name: 'write_file', input: { path: 'panel/verdicts/board.json', content: '{}' } } },
    ]))
  }
  return runDir
}

test('v14 checkTrace validates present non-template work/*.md while keeping absent work, templates, v13, and quick_review safe', () => {
  const validFinance = [
    '# Finance analysis',
    '',
    '## Conclusion',
    '',
    'Unit economics remain cash-positive under base assumptions.',
    '',
    '## Evidence',
    '',
    '- B-001 supports 42% gross margin.',
    '',
    '## Sensitivity and triggers',
    '',
    '- CAC increase above 20% breaches payback.',
    '',
    '## Gaps / to validate',
    '',
    '- Retention cohort past month 12.',
  ].join('\n')

  const validRedTeam = [
    '# Red team',
    '',
    '## Failure modes',
    '',
    '| mode | trigger | early_signal | impact | mitigation | kill_criterion |',
    '|---|---|---|---|---|---|',
    '| CAC spike | paid mix > 60% | weekly CPL +25% | payback > 24m | cap spend | stop scaling |',
    '',
    '## Attacked assumptions',
    '',
    '| basis_ref | why it may fail | what would falsify it |',
    '|---|---|---|',
    '| B-001 | single-source quote | audited Q3 cohort sheet |',
  ].join('\n')

  const runDir = seedTraceRunWithChildren('stress_test', 14)
  // Absent non-template work files (only init *.template.md files) pass on v14.
  assert.equal(runGate(runDir, 'trace').ok, true, 'templates-only work/ must pass v14 checkTrace')

  // Removing work/ entirely also passes on v14.
  const workDir = path.join(runDir, 'work')
  const savedTemplates = fs.existsSync(workDir)
    ? fs.readdirSync(workDir).map(name => [name, fs.readFileSync(path.join(workDir, name), 'utf8')] as const)
    : []
  fs.rmSync(workDir, { recursive: true, force: true })
  assert.equal(runGate(runDir, 'trace').ok, true, 'omitted work/ must pass v14 checkTrace')

  fs.mkdirSync(workDir, { recursive: true })
  for (const [name, content] of savedTemplates) {
    fs.writeFileSync(path.join(workDir, name), content, 'utf8')
  }

  // Well-formed work/finance.md and work/red-team.md pass.
  const financePath = path.join(workDir, 'finance.md')
  const redTeamPath = path.join(workDir, 'red-team.md')
  fs.writeFileSync(financePath, validFinance, 'utf8')
  fs.writeFileSync(redTeamPath, validRedTeam, 'utf8')
  assert.equal(runGate(runDir, 'trace').ok, true)

  // Empty work/finance.md fails RED on v14.
  fs.writeFileSync(financePath, '   \n', 'utf8')
  const emptyRes = runGate(runDir, 'trace')
  assert.equal(emptyRes.ok, false)
  assert.match(emptyRes.errors.join('; '), /work\/finance\.md is empty/)

  // Placeholder-only / missing B-* work/finance.md fails RED on v14.
  fs.writeFileSync(financePath, '# Finance\n\n## Conclusion\n\nTBD\n\n## Evidence\n\n- B-* refs:\n', 'utf8')
  const placeholderRes = runGate(runDir, 'trace')
  assert.equal(placeholderRes.ok, false)
  assert.match(placeholderRes.errors.join('; '), /placeholder-only/)
  assert.match(placeholderRes.errors.join('; '), /does not cite any B-\*/)

  // Copied blank red-team.template.md (header-only table) fails RED on v14.
  fs.writeFileSync(financePath, validFinance, 'utf8')
  fs.writeFileSync(
    redTeamPath,
    '# Red team\n\n## Failure modes\n\n| mode | trigger |\n|---|---|\n\n## Attacked assumptions\n\n| basis_ref | why |\n|---|---|\n',
    'utf8',
  )
  const templateCopyRes = runGate(runDir, 'trace')
  assert.equal(templateCopyRes.ok, false)
  assert.match(templateCopyRes.errors.join('; '), /work\/red-team\.md section "failure modes" is empty or placeholder-only/)

  // Header-only empty table under a descendant heading (### Summary inside ## Conclusion) fails RED on v14.
  fs.writeFileSync(redTeamPath, validRedTeam, 'utf8')
  fs.writeFileSync(
    financePath,
    [
      '# Finance analysis',
      '',
      '## Conclusion',
      '',
      '### Summary',
      '',
      '| metric | value |',
      '|---|---|',
      '',
      '## Evidence',
      '',
      '- B-001 supports 42% gross margin.',
    ].join('\n'),
    'utf8',
  )
  const nestedEmptyTableRes = runGate(runDir, 'trace')
  assert.equal(nestedEmptyTableRes.ok, false)
  assert.match(nestedEmptyTableRes.errors.join('; '), /work\/finance\.md section "conclusion" is empty or placeholder-only/)
  fs.writeFileSync(financePath, validFinance, 'utf8')

  // Non-regular entry (directory) at work/bad.md fails closed on v14.
  fs.writeFileSync(redTeamPath, validRedTeam, 'utf8')
  const badDir = path.join(workDir, 'bad.md')
  fs.mkdirSync(badDir, { recursive: true })
  const badDirRes = runGate(runDir, 'trace')
  assert.equal(badDirRes.ok, false)
  assert.match(badDirRes.errors.join('; '), /work\/bad\.md is a directory/)
  fs.rmSync(badDir, { recursive: true, force: true })

  // v13 is exempt even when work/finance.md is empty.
  const v13Run = seedTraceRunWithChildren('stress_test', 13)
  fs.mkdirSync(path.join(v13Run, 'work'), { recursive: true })
  fs.writeFileSync(path.join(v13Run, 'work/finance.md'), '', 'utf8')
  assert.equal(runGate(v13Run, 'trace').ok, true, 'v13 must remain exempt from v14 work/ presence check')

  // quick_review v14 is exempt (safe).
  const quickRun = seedTraceRunWithChildren('quick_review', 14)
  fs.mkdirSync(path.join(quickRun, 'work'), { recursive: true })
  fs.writeFileSync(path.join(quickRun, 'work/finance.md'), '', 'utf8')
  assert.equal(runGate(quickRun, 'trace').ok, true, 'quick_review must remain exempt from full-review work/ presence check')
})
