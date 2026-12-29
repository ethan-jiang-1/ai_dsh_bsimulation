import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { childSessionCandidates, describeSessionLookup, findSessionDir, findSessionEvent, forEachSessionEvent, hasSessionLog, listChildSubagents, readEvents, readSessionHeader, readSessionTailText, readSessionText, resolveSessionLog, sessionTimeline, sessionsRoot, summarizeSessionLog } from '../../../packages/bizsim-pack/src/lib/session-log.ts'
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { checkTrace } from '../../../packages/bizsim-pack/src/lib/gates/trace.ts'
import { checkPev } from '../../../packages/bizsim-pack/src/lib/gates/pev.ts'
import { diagnoseRun } from '../../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { portableCaseText } from '../../../packages/bizsim-pack/src/lib/paths.ts'
import { attachSession, findWorkspaceSessions, freezeTraceSummary, readTraceSummary, traceFacts, traceRun } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { freshRun, withHome, writePevLane } from '../../helpers/run.ts'
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { ROOT } from '../../helpers/paths.ts'
import { producerShapeErrors, readSessionEvents, sessionHeader, toolCallEvent } from '../../helpers/session-events.ts'

const events = [
  { type: 'session', agentPreset: 'lead' },
  { type: 'system/message', data: { message: { content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
  { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
  { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'OK' }] } } },
  { type: 'turn/end' },
]
const body = `${events.map(event => JSON.stringify(event)).join('\n')}\n`

function tempFile(name: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-'))
  return path.join(dir, name)
}

test('reads a multi-frame zstd session log', () => {
  const file = tempFile('session.v4.jsonl.zstd')
  const first = zlib.zstdCompressSync(Buffer.from(body.slice(0, 40)))
  const second = zlib.zstdCompressSync(Buffer.from(body.slice(40)))
  fs.writeFileSync(file, Buffer.concat([first, second]))

  assert.equal(readSessionText(file), body)
  assert.equal(readEvents(file).length, events.length)

  const summary = summarizeSessionLog(file)
  assert.equal(summary.agentPreset, 'lead')
  assert.equal(summary.turnEnded, true)
  assert.match(summary.systemText, /BizSim|推演主编/)
  assert.equal(summary.assistantText.trim(), 'OK')
})

test('summarizes DSH 0.3.0 workspace-root/change as the working directory', () => {
  const file = tempFile('session.v4.jsonl')
  const lines = [
    { type: 'session', id: 'session-ws-root-0001', agentPreset: 'lead', cwd: '/tmp/project' },
    { type: 'workspace-root/change', data: { cwd: '/tmp/project/runs/case-a' } },
    { type: 'turn/end' },
  ]
  fs.writeFileSync(file, `${lines.map(line => JSON.stringify(line)).join('\n')}\n`)
  const summary = summarizeSessionLog(file)
  assert.equal(summary.workingDirectory, '/tmp/project/runs/case-a')
  const header = readSessionHeader(file, { includeWorkingDirectory: true })
  assert.equal(typeof header === 'object' && header !== null ? header.workingDirectory : null, '/tmp/project/runs/case-a')
})

test('rejects a zstd file with bad framing', () => {
  const file = tempFile('bad.zstd')
  fs.writeFileSync(file, Buffer.from('not a zstd frame at all'))
  assert.throws(() => readSessionText(file), /bad zstd framing/)
})

test('summarizes execution symptoms and reports skipped lines', () => {
  const file = tempFile('session.v4.jsonl')
  const noisy = [
    { type: 'session', agentPreset: 'lead', cwd: '/tmp/run' },
    { type: 'turn/start' },
    { type: 'tool/result', data: { message: { isError: true } } },
    { type: 'tool/result', data: { message: { isError: false } } },
    { type: 'llm/retry' },
    { type: 'permission/preset' },
    { type: 'approval/policy' },
    { type: 'turn/end' },
    { type: 'turn/end' },
  ]
  fs.writeFileSync(file, `${noisy.map(event => JSON.stringify(event)).join('\n')}\n{not json\n`, 'utf8')

  const summary = summarizeSessionLog(file)
  assert.equal(summary.skippedLines, 1)
  assert.equal(summary.counts.toolErrors, 1)
  assert.equal(summary.counts.retries, 1)
  assert.equal(summary.counts.permissions, 2)
  assert.equal(summary.counts.approvalAsks, 0)
  assert.equal(summary.counts.turns, 2)
  assert.equal(summary.cwd, '/tmp/run')
})

test('counts an approval card ask separately from permission policy events', () => {
  const file = tempFile('session.v4.jsonl')
  const rows = [
    { type: 'session', agentPreset: 'lead' },
    { type: 'permission/preset', data: { preset: 'danger-full-access' } },
    { type: 'approval/policy', data: { policy: 'never' } },
    { type: 'approval/asked', data: { id: 'a1' } },
    { type: 'approval/decided', data: { id: 'a1' } },
  ]
  fs.writeFileSync(file, `${rows.map(row => JSON.stringify(row)).join('\n')}\n`, 'utf8')
  const summary = summarizeSessionLog(file)
  assert.equal(summary.counts.permissions, 4)
  assert.equal(summary.counts.approvalAsks, 1)
})

test('summaries keep the last assistant text and the last tool error', () => {
  const file = tempFile('session.v4.jsonl')
  const events = [
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'first' }] } } },
    { type: 'tool/result', data: { message: { isError: true, content: [{ type: 'text', text: 'file not found: x.md' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'second' }] } } },
  ]
  fs.writeFileSync(file, `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  const summary = summarizeSessionLog(file)
  assert.equal(summary.lastAssistant, 'second')
  assert.match(summary.lastError ?? '', /file not found/)
  assert.equal(summary.counts.toolErrors, 1)
})

test('sessionTimeline keeps the symptom rows and tags tool errors', () => {
  const file = tempFile('session.v4.jsonl')
  const events = [
    { type: 'session', cwd: '/tmp/run' },
    { type: 'turn/start' },
    { type: 'tool/call', data: { message: { name: 'read_file' } } },
    { type: 'tool/result', data: { message: { isError: true, content: [{ type: 'text', text: 'no such file' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'Giving up.' }] } } },
    { type: 'turn/end' },
    { type: 'step/start' },
  ]
  fs.writeFileSync(file, `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  const rows = sessionTimeline(file)
  assert.deepEqual(rows.map(row => row.type), ['session', 'turn/start', 'tool/call', 'tool/result', 'assistant/message', 'turn/end'])
  assert.match(rows.find(row => row.type === 'tool/result')!.detail, /^ERROR no such file/)
  assert.match(rows.find(row => row.type === 'tool/call')!.detail, /read_file/)
})

test('sessionTimeline includes prompts, tool arguments, and present records', () => {
  const file = tempFile('session.v4.jsonl')
  const events = [
    { type: 'user/message', data: { message: { content: [{ type: 'text', text: 'answer A' }] } } },
    { type: 'tool/call', data: { message: { name: 'read_file', input: { path: 'basis/BASIS.md' } } } },
    { type: 'deliverables/presented', data: { files: [{ path: '/run/deliverables/FINAL.md' }] } },
    { type: 'turn/failed' },
  ]
  fs.writeFileSync(file, `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  const rows = sessionTimeline(file)
  assert.ok(rows.some(row => row.type === 'user/message' && /answer A/.test(row.detail)))
  assert.ok(rows.some(row => row.type === 'tool/call' && /basis\/BASIS\.md/.test(row.detail)))
  assert.ok(rows.some(row => row.type === 'deliverables/presented' && /FINAL\.md/.test(row.detail)))
  const summary = summarizeSessionLog(file)
  assert.equal(summary.lastTurnOutcome, 'failed')
  assert.equal(summary.turnEnded, false)
})

test('a reasoning block is not mistaken for the visible assistant answer', () => {
  const file = tempFile('session.v4.jsonl')
  const events = [
    {
      type: 'assistant/message',
      data: {
        message: {
          content: [
            { type: 'reasoning', text: 'The user asked for a token; I should answer exactly.' },
            { type: 'text', text: 'BIZSIM-VISIBLE-OK' },
          ],
        },
      },
    },
  ]
  fs.writeFileSync(file, `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  const summary = summarizeSessionLog(file)
  assert.equal(summary.lastAssistant, 'BIZSIM-VISIBLE-OK')
  assert.equal(summary.assistantText, 'BIZSIM-VISIBLE-OK')
})

test('readSessionHeader skips junk and returns null without a session row', () => {
  const file = tempFile('session.v4.jsonl')
  fs.writeFileSync(file, 'not json\n{"type":"turn/start"}\n{"type":"session","agentPreset":"lead"}\n')
  assert.equal(readSessionHeader(file)!.agentPreset, 'lead')

  fs.writeFileSync(file, '{"type":"turn/start"}\n')
  assert.equal(readSessionHeader(file), null)

  const bad = tempFile('session.v4.jsonl.zstd')
  fs.writeFileSync(bad, 'not zstd')
  assert.throws(() => readSessionHeader(bad), /bad zstd framing/)
})

test('summary walks nested content shapes and an aborted turn', () => {
  const file = tempFile('session.v4.jsonl')
  const events = [
    { type: 'assistant/message', data: { message: { content: { text: 'object text' } } } },
    { type: 'assistant/message', data: { message: { content: { content: [{ type: 'text', text: 'nested text' }] } } } },
    { type: 'assistant/message', data: { message: { message: 'message text' } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: 'only reasoning' }] } } },
    { type: 'turn/aborted' },
  ]
  fs.writeFileSync(file, `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  const summary = summarizeSessionLog(file)
  assert.equal(summary.lastAssistant, 'message text')
  assert.equal(summary.lastTurnOutcome, 'aborted')
  assert.equal(summary.counts.aborted, 1)
})

test('the streaming reader visits in order and stops early', () => {
  const file = tempFile('session.v4.jsonl')
  fs.writeFileSync(file, body, 'utf8')
  const seen: string[] = []
  const result = forEachSessionEvent(file, (event) => {
    seen.push(event.type as string)
    return seen.length < 3
  })
  assert.deepEqual(seen, ['session', 'system/message', 'request/header'])
  assert.equal(result.stopped, true)
  assert.equal(result.events, 3)

  assert.equal(findSessionEvent(file, event => event.type === 'turn/end')?.type, 'turn/end')
})

test('a line longer than the read chunk parses once', () => {
  const file = tempFile('session.v4.jsonl')
  const huge = 'x'.repeat(1536 * 1024)
  const line = JSON.stringify({ type: 'tool/result', seq: 1, data: { text: huge } })
  fs.writeFileSync(file, `${JSON.stringify({ type: 'session', agentPreset: 'lead' })}\n${line}\n`, 'utf8')
  const summary = summarizeSessionLog(file)
  assert.equal(summary.eventCount, 2)
  assert.equal(summary.skippedLines, 0)
})

test('a line split across zstd frames parses once', () => {
  const file = tempFile('session.v4.jsonl.zstd')
  const line = `${JSON.stringify({ type: 'tool/result', seq: 7, data: { text: 'split-me' } })}\n`
  const cut = Math.floor(line.length / 2)
  const first = zlib.zstdCompressSync(Buffer.from(line.slice(0, cut)))
  const second = zlib.zstdCompressSync(Buffer.from(line.slice(cut)))
  fs.writeFileSync(file, Buffer.concat([first, second]))
  const seen: number[] = []
  const result = forEachSessionEvent(file, (event) => {
    seen.push(event.seq as number)
  })
  assert.equal(result.events, 1)
  assert.deepEqual(seen, [7])
})

test('skips non-object JSONL rows such as null, scalars, and arrays without crashing', () => {
  const file = tempFile('non-object-rows.v4.jsonl')
  const rows = [
    JSON.stringify({ type: 'session', cwd: '/tmp/ws', agentPreset: 'lead' }),
    'null',
    '123',
    '"text"',
    '[]',
    JSON.stringify({ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'ok' }] } } }),
    JSON.stringify({ type: 'turn/end' }),
  ]
  fs.writeFileSync(file, `${rows.join('\n')}\n`, 'utf8')

  const summary = summarizeSessionLog(file)
  assert.equal(summary.skippedLines, 4)
  assert.equal(summary.eventCount, 3)
  assert.equal(summary.turnEnded, true)
  assert.equal(sessionTimeline(file).length, 3)
  assert.equal(findSessionEvent(file, event => event.type === 'turn/end')?.type, 'turn/end')
})

test('listChildSubagents and process projection discover bare-UUID DSH subagent sessions', () => {
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-uuid-sub-'))
  const groupDir = path.join(sessionsDir, '--workspace-group--')
  const childId = '77d549fe-2627-47ed-8c0f-bac0a694d251'
  const childDir = path.join(groupDir, childId)
  const parentDir = path.join(groupDir, 'session-lead-1')
  const junkDir = path.join(groupDir, 'not-a-session-dir')
  fs.mkdirSync(childDir, { recursive: true })
  fs.mkdirSync(parentDir, { recursive: true })
  fs.mkdirSync(junkDir, { recursive: true })
  // DSH records each direct local child as one `subagent/catalog` event on the
  // parent; that record, not a home-wide scan, is the candidate set.
  fs.writeFileSync(path.join(parentDir, 'session.v4.jsonl'), [
    JSON.stringify({ type: 'session', version: 4, id: 'session-lead-1', cwd: '/tmp/ws' }),
    JSON.stringify({
      type: 'subagent/catalog',
      data: { version: 0, childId, childCreatedAt: 1, mode: 'continuable', label: 'PEV-A validation iter-2' },
    }),
  ].join('\n') + '\n', 'utf8')
  fs.writeFileSync(path.join(childDir, 'session.v4.jsonl'), [
    JSON.stringify({
      type: 'session',
      version: 4,
      id: childId,
      cwd: '/tmp/ws',
      origin: 'subagent',
      parentSession: 'session-lead-1',
      delegationDepth: 1,
      agentPreset: 'validator',
    }),
    JSON.stringify({
      type: 'subagent/descriptor',
      seq: 1,
      data: { label: 'PEV-A validation iter-2', mode: 'continuable' },
    }),
  ].join('\n') + '\n', 'utf8')
  fs.writeFileSync(path.join(junkDir, 'session.v4.jsonl'), JSON.stringify({
    type: 'session',
    id: 'not-a-session-dir',
    origin: 'subagent',
    parentSession: 'session-lead-1',
    agentPreset: 'validator',
  }) + '\n', 'utf8')

  assert.equal(findSessionDir(childId, sessionsDir), childDir)
  assert.equal(hasSessionLog(childId, { sessionsDir }), true)
  assert.equal(hasSessionLog('not-a-session-dir', { sessionsDir }), false)

  const children = listChildSubagents('session-lead-1', { sessionsDir })
  assert.deepEqual(children, [
    { sessionId: childId, mode: 'continuable', role: 'PEV-A validation iter-2' },
  ])

  const runDir = freshRun({ type: 'stress_test' })
  mutateState(runDir, (state) => {
    state.session_id = 'session-lead-1'
  })
  const detail = buildProcessDetail(runDir, readState(runDir), { sessionsDir })
  assert.deepEqual(detail.subagents, [
    { sessionId: childId, mode: 'continuable', role: 'PEV-A validation iter-2', available: true },
  ])
})

test('summarizeSessionLog excludes reasoning blocks from assistantText/lastAssistant and publish refreshes frozen summary', () => {
  const file = tempFile('session.v4.jsonl')
  const logEvents = [
    { type: 'session', agentPreset: 'lead' },
    { type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: 'hidden prelude' }, { type: 'text', text: 'visible reply' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: 'secret internal thought' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'thinking', text: 'more hidden thinking' }] } } },
    { type: 'subagent/catalog', data: { version: 0, childId: 'child-1', childCreatedAt: 1, mode: 'one-shot', label: 'analyst' } },
    { type: 'subagent/catalog', data: { version: 0, childId: 'child-2', childCreatedAt: 2, mode: 'one-shot', label: 'critic' } },
    { type: 'subagent/catalog', data: { version: 0, childId: 'child-1', childCreatedAt: 1, mode: 'one-shot', label: 'analyst' } },
    { type: 'turn/end' },
  ]
  fs.writeFileSync(file, `${logEvents.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  const summary = summarizeSessionLog(file)
  assert.equal(summary.lastAssistant, 'visible reply')
  assert.equal(summary.assistantText, 'visible reply')
  assert.doesNotMatch(summary.assistantText, /hidden prelude|secret internal thought|more hidden thinking/)
  assert.equal(summary.counts.teamMembers, 2)

  const runDir = freshRun()
  mutateState(runDir, (state) => {
    state.phase = 'closed'
    state.status = 'closed_unpublished'
    state.session_id = 'session-publish-sync-1'
  })
  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  fs.mkdirSync(path.dirname(finalPath), { recursive: true })
  fs.writeFileSync(finalPath, '# FINAL\n\n- outcome_kind: adopted\n\nbody\n', 'utf8')

  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pub-freeze-'))
  const logDir = path.join(home, 'sessions', '--group--', 'session-publish-sync-1')
  fs.mkdirSync(logDir, { recursive: true })
  const logFile = path.join(logDir, 'session.v4.jsonl')
  const initialEvents = [
    { type: 'session', id: 'session-publish-sync-1', agentPreset: 'lead', cwd: path.dirname(path.dirname(runDir)) },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'brief presented' }] } } },
    { type: 'goal/change', data: { goal: { id: 'goal-1', revision: 1, objective: 'finish run', phase: 'active', maxGoalRounds: 16 }, roundsStarted: 1 } },
  ]
  fs.writeFileSync(logFile, `${initialEvents.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  withHome(home, () => freezeTraceSummary(runDir))
  const before = readTraceSummary(runDir)
  assert.equal(before!.summary.turnEnded, false)
  assert.equal(before!.summary.goal!.phase, 'active')

  const trailingEvents = [
    { seq: 10, type: 'deliverables/presented', data: { files: [{ path: finalPath, description: 'brief' }] } },
    { seq: 11, type: 'goal/change', data: { goal: { id: 'goal-1', revision: 2, objective: 'finish run', phase: 'complete', maxGoalRounds: 16 }, roundsStarted: 2 } },
    { seq: 12, type: 'turn/end' },
  ]
  fs.appendFileSync(logFile, `${trailingEvents.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  withHome(home, () => publishRun(runDir))
  const after = readTraceSummary(runDir)
  assert.equal(after!.summary.turnEnded, true)
  assert.equal(after!.summary.counts.turns, 1)
  assert.equal(after!.summary.goal!.phase, 'complete')
})

test('unreadable or non-directory sessions root degrades cleanly across process detail, trace, publish, and trace gate', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const workspace = path.dirname(path.dirname(runDir))
  const sessionId = 'session-hostile-root-1'
  mutateState(runDir, (draft) => {
    draft.phase = 'closed'
    draft.status = 'closed_unpublished'
    draft.session_id = sessionId
  })
  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  fs.mkdirSync(path.dirname(finalPath), { recursive: true })
  fs.writeFileSync(finalPath, '# FINAL\n\n- outcome_kind: adopted\n\nbody\n', 'utf8')

  // First freeze a valid summary from a healthy home so traceRun can fall back to it later.
  const healthyHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-healthy-home-'))
  const healthyLogDir = path.join(healthyHome, 'sessions', '--grp--', sessionId)
  fs.mkdirSync(healthyLogDir, { recursive: true })
  fs.writeFileSync(path.join(healthyLogDir, 'session.v4.jsonl'), `${[
    { type: 'session', id: sessionId, agentPreset: 'lead', cwd: workspace },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'frozen reply' }] } } },
    { type: 'turn/end' },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
  withHome(healthyHome, () => freezeTraceSummary(runDir))

  // Case 1: $DSH_HOME/sessions is a regular file (ENOTDIR).
  const fileHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-file-sessions-'))
  fs.writeFileSync(path.join(fileHome, 'sessions'), 'not a dir', 'utf8')
  withHome(fileHome, () => {
    const proc = buildProcessDetail(runDir, readState(runDir))
    assert.equal(proc.schema, 'bizsim-process/1')
    const trace = traceRun(runDir)
    assert.match(trace, /frozen summary:/, 'traceRun must fall back to frozen summary when sessions is a file')
    const gate = checkTrace(runDir)
    assert.equal(gate.ok, false)
    assert.ok(gate.errors.some(e => /session/i.test(e)), `checkTrace must return structured error: ${JSON.stringify(gate.errors)}`)

    const checksBefore = fs.existsSync(path.join(runDir, 'logs/checks.md'))
      ? fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8') : ''
    assert.throws(() => publishRun(runDir), /cannot publish/)
    const checksAfter = fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8')
    assert.ok(checksAfter.length > checksBefore.length && /publish\s*\|\s*FAIL/.test(checksAfter),
      'publishRun must record publish | FAIL audit row even when sessions is a file')
  })

  // Case 2: $DSH_HOME/sessions is chmod 000 (EACCES, non-root).
  if (typeof process.getuid === 'function' && process.getuid() !== 0) {
    const lockedHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-locked-sessions-'))
    const lockedSessions = path.join(lockedHome, 'sessions')
    fs.mkdirSync(lockedSessions, { recursive: true })
    fs.chmodSync(lockedSessions, 0o000)
    try {
      withHome(lockedHome, () => {
        const proc = buildProcessDetail(runDir, readState(runDir))
        assert.equal(proc.schema, 'bizsim-process/1')
        const lookup = describeSessionLookup(sessionId)
        assert.equal(lookup.dir, null)
        assert.equal(lookup.log, null)
      })
    } finally {
      fs.chmodSync(lockedSessions, 0o700)
    }
  }

  // Case 3: Earlier group contains a regular file named <sessionId> shadowing the real dir in a later group.
  const shadowHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-shadow-file-'))
  fs.mkdirSync(path.join(shadowHome, 'sessions', '--000-file--'), { recursive: true })
  fs.writeFileSync(path.join(shadowHome, 'sessions', '--000-file--', sessionId), 'not a dir', 'utf8')
  const realDir = path.join(shadowHome, 'sessions', '--zzz-real--', sessionId)
  fs.mkdirSync(realDir, { recursive: true })
  fs.writeFileSync(path.join(realDir, 'session.v4.jsonl'), `${JSON.stringify({ type: 'session', id: sessionId, cwd: workspace })}\n`, 'utf8')
  assert.equal(findSessionDir(sessionId, path.join(shadowHome, 'sessions')), realDir)
})

test('BSIM_HOME without DSH_HOME is honored consistently across lookup, trace, orphans, attach, and pev gate', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const workspace = path.dirname(path.dirname(runDir))
  const leadId = 'session-bsim-home-lead'
  const childId = '11111111-2222-4333-8444-555555555555'
  const bsimHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-only-home-'))
  const groupDir = path.join(bsimHome, 'sessions', '--ws--')
  fs.mkdirSync(path.join(groupDir, leadId), { recursive: true })
  fs.writeFileSync(path.join(groupDir, leadId, 'session.v4.jsonl'), `${[
    { type: 'session', id: leadId, agentPreset: 'lead', cwd: workspace },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'subagent/catalog', data: { childId, mode: 'one-shot', label: 'validator' } },
    { type: 'turn/end' },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
  fs.mkdirSync(path.join(groupDir, childId), { recursive: true })
  fs.writeFileSync(path.join(groupDir, childId, 'session.v4.jsonl'), `${[
    { type: 'session', id: childId, agentPreset: 'validator', origin: 'subagent', parentSession: leadId, cwd: workspace },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'validated' }] } } },
    { type: 'turn/end' },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')

  const prevBsim = process.env.BSIM_HOME
  const prevDsh = process.env.DSH_HOME
  try {
    process.env.BSIM_HOME = bsimHome
    process.env.DSH_HOME = ''

    assert.equal(sessionsRoot(), path.resolve(bsimHome, 'sessions'))
    const lookup = describeSessionLookup(leadId)
    assert.equal(lookup.home, bsimHome)
    assert.ok(lookup.log, 'describeSessionLookup must find log under BSIM_HOME when DSH_HOME is empty')

    // attachSession must verify against BSIM_HOME and refuse a nonexistent session id.
    assert.throws(() => attachSession(runDir, 'session-deadbeef-0000'), /session log not found/)
    assert.equal(readState(runDir).session_id, null, 'refused attach must not mutate state.json')

    // Valid attach + traceFacts + findWorkspaceSessions must all see BSIM_HOME consistently.
    attachSession(runDir, leadId)
    const facts = traceFacts(runDir)
    assert.equal(facts.lookup!.home, bsimHome)
    assert.ok(facts.summary, 'traceFacts must produce summary under BSIM_HOME')
    assert.equal(facts.childSessions.length, 1)

    const orphans = findWorkspaceSessions(runDir)
    assert.ok(orphans.some(s => s.id === leadId), 'findWorkspaceSessions must read BSIM_HOME')

    // PEV gate must honor BSIM_HOME (not claim DSH_HOME unset) and treat whitespace DSH_HOME as unset.
    writePevLane(runDir, 'pev/a', 1, 'pass')
    const pevWithBsim = checkPev(runDir)
    assert.ok(!(pevWithBsim.note ?? '').includes('DSH_HOME unset'), `checkPev should honor BSIM_HOME: ${JSON.stringify(pevWithBsim)}`)
    assert.ok(!pevWithBsim.errors.some(e => /no validator child session/.test(e)),
      `checkPev should discover validator child in BSIM_HOME: ${JSON.stringify(pevWithBsim.errors)}`)

    process.env.BSIM_HOME = ''
    process.env.DSH_HOME = '   '
    const pevWhitespace = checkPev(runDir)
    assert.match(pevWhitespace.note ?? '', /DSH_HOME unset/, 'whitespace DSH_HOME must be treated as unset')
  } finally {
    if (prevBsim === undefined) delete process.env.BSIM_HOME; else process.env.BSIM_HOME = prevBsim
    if (prevDsh === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = prevDsh
  }
})

test('DSH_HOME outranks ambient BSIM_HOME across session lookup, pev gate, and trajectory diagnosis', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const workspace = path.dirname(path.dirname(runDir))
  const leadId = 'session-dsh-priority-lead'
  const childId = '22222222-3333-4444-8555-666666666666'
  const activeDshHome = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-active-home-'))
  const staleBsimHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-stale-home-'))
  const groupDir = path.join(activeDshHome, 'sessions', '--ws--')
  fs.mkdirSync(path.join(groupDir, leadId), { recursive: true })
  fs.writeFileSync(path.join(groupDir, leadId, 'session.v4.jsonl'), `${[
    { type: 'session', id: leadId, agentPreset: 'lead', cwd: workspace },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'subagent/catalog', data: { childId, mode: 'one-shot', label: 'validator' } },
    { type: 'turn/end' },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
  fs.mkdirSync(path.join(groupDir, childId), { recursive: true })
  fs.writeFileSync(path.join(groupDir, childId, 'session.v4.jsonl'), `${[
    { type: 'session', id: childId, agentPreset: 'validator', origin: 'subagent', parentSession: leadId, cwd: workspace },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'validated' }] } } },
    { type: 'turn/end' },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')

  const prevBsim = process.env.BSIM_HOME
  const prevDsh = process.env.DSH_HOME
  try {
    process.env.DSH_HOME = activeDshHome
    process.env.BSIM_HOME = staleBsimHome

    assert.equal(sessionsRoot(), path.resolve(activeDshHome, 'sessions'))
    const lookup = describeSessionLookup(leadId)
    assert.equal(lookup.home, activeDshHome)
    assert.ok(lookup.log, 'describeSessionLookup must prefer DSH_HOME over ambient BSIM_HOME')

    attachSession(runDir, leadId)
    writePevLane(runDir, 'pev/a', 1, 'pass')
    const pev = checkPev(runDir)
    assert.ok(!pev.errors.some(e => /no validator child session/.test(e)),
      `checkPev must resolve validator child in DSH_HOME even when BSIM_HOME is set: ${JSON.stringify(pev.errors)}`)

    const diag = diagnoseRun(runDir)
    assert.equal(diag.sessions.length, 2, 'diagnoseRun must load sessions from DSH_HOME when BSIM_HOME is set')

    assert.equal(
      portableCaseText(runDir, `${activeDshHome}/sessions/${leadId}`),
      `$DSH_HOME/sessions/${leadId}`,
      'portableCaseText must prefer DSH_HOME over ambient BSIM_HOME',
    )
  } finally {
    if (prevBsim === undefined) delete process.env.BSIM_HOME; else process.env.BSIM_HOME = prevBsim
    if (prevDsh === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = prevDsh
    fs.rmSync(activeDshHome, { recursive: true, force: true })
    fs.rmSync(staleBsimHome, { recursive: true, force: true })
  }
})

test('session-log handles missing trailing newline, cross-frame zstd header and UTF-8, directory shadow, and empty-group shadow', () => {
  // 1. Missing trailing newline in 1-line and 2-line subagent logs.
  const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-edge-396-'))
  const groupDir = path.join(sessionsDir, '--grp--')
  const leadId = 'session-edge-lead'
  const child1 = '22222222-1111-4111-8111-111111111111'
  const child2 = '33333333-1111-4111-8111-111111111111'
  fs.mkdirSync(path.join(groupDir, leadId), { recursive: true })
  fs.writeFileSync(path.join(groupDir, leadId, 'session.v4.jsonl'), `${[
    { type: 'session', id: leadId, cwd: '/tmp/ws' },
    { type: 'subagent/catalog', data: { childId: child1, mode: 'one-shot' } },
    { type: 'subagent/catalog', data: { childId: child2, mode: 'continuable' } },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
  fs.mkdirSync(path.join(groupDir, child1), { recursive: true })
  fs.writeFileSync(path.join(groupDir, child1, 'session.v4.jsonl'),
    JSON.stringify({ type: 'session', id: child1, origin: 'subagent', parentSession: leadId, agentPreset: 'analyst', cwd: '/tmp/ws' }), 'utf8')
  fs.mkdirSync(path.join(groupDir, child2), { recursive: true })
  fs.writeFileSync(path.join(groupDir, child2, 'session.v4.jsonl'), [
    JSON.stringify({ type: 'session', id: child2, origin: 'subagent', parentSession: leadId, agentPreset: 'critic', cwd: '/tmp/ws' }),
    JSON.stringify({ type: 'subagent/descriptor', data: { label: 'critic-seat', mode: 'continuable' } }),
  ].join('\n'), 'utf8')

  const listed = listChildSubagents(leadId, { sessionsDir })
  assert.equal(listed.length, 2, `both trailing-newline-free children must be listed: ${JSON.stringify(listed)}`)
  assert.equal(listed.find(c => c.sessionId === child2)?.mode, 'continuable',
    '2-line log without trailing newline must retain subagent/descriptor mode')

  // 2. Cross-frame zstd session header & split multi-byte UTF-8 CJK characters.
  const zstdFile = tempFile('session.v4.jsonl.zstd')
  const headerLine = `${JSON.stringify({ type: 'session', id: 'session-split-1', agentPreset: 'lead', cwd: '/tmp/ws' })}\n`
  const cjkLine = `${JSON.stringify({ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '商业模拟结论：通过' }] } } })}\n`
  const headerBuf = Buffer.from(headerLine, 'utf8')
  const cjkBuf = Buffer.from(cjkLine, 'utf8')
  // Split right inside the header AND right inside the first 3-byte UTF-8 CJK character '商' (E5 95 86).
  const cjkIdx = cjkBuf.indexOf(Buffer.from('商', 'utf8'))
  const combined = Buffer.concat([
    zlib.zstdCompressSync(headerBuf.subarray(0, 20)),
    zlib.zstdCompressSync(Buffer.concat([headerBuf.subarray(20), cjkBuf.subarray(0, cjkIdx + 1)])),
    zlib.zstdCompressSync(cjkBuf.subarray(cjkIdx + 1)),
  ])
  fs.writeFileSync(zstdFile, combined)
  const parsedHeader = readSessionHeader(zstdFile)
  assert.equal(parsedHeader?.id, 'session-split-1', 'session header split across zstd frames must parse')
  const parsedSummary = summarizeSessionLog(zstdFile)
  assert.equal(parsedSummary.assistantText, '商业模拟结论：通过', 'multi-byte UTF-8 split across zstd frames must not corrupt CJK')

  // 3. Directory named session.v4.jsonl.zstd must not shadow valid regular session.v4.jsonl.
  const dirShadow = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-dir-shadow-'))
  fs.mkdirSync(path.join(dirShadow, 'session.v4.jsonl.zstd'))
  const goodJsonl = path.join(dirShadow, 'session.v4.jsonl')
  fs.writeFileSync(goodJsonl, `${JSON.stringify({ type: 'session', id: 's-1' })}\n`, 'utf8')
  assert.equal(resolveSessionLog(dirShadow), goodJsonl, 'directory candidate must be skipped in favor of regular file')

  // 4. Empty directory in earlier group must not shadow real session log in later group.
  const emptyShadowRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-empty-shadow-'))
  const targetId = 'session-empty-shadow-1'
  fs.mkdirSync(path.join(emptyShadowRoot, '--000-empty--', targetId), { recursive: true })
  const realSessionDir = path.join(emptyShadowRoot, '--zzz-real--', targetId)
  fs.mkdirSync(realSessionDir, { recursive: true })
  fs.writeFileSync(path.join(realSessionDir, 'session.v4.jsonl'), `${JSON.stringify({ type: 'session', id: targetId })}\n`, 'utf8')
  assert.equal(findSessionDir(targetId, emptyShadowRoot), realSessionDir,
    'empty earlier group directory must not shadow a later group with a real session log')
})

test('findWorkspaceSessions skips looping symlink and unreadable session groups without losing healthy sessions', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const workspace = path.dirname(path.dirname(runDir))
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bad-groups-'))
  const sessions = path.join(home, 'sessions')
  fs.mkdirSync(sessions, { recursive: true })

  // Healthy group with a matching session AND a session-level looping symlink (G18)
  const goodId = 'session-healthy-orphan-1'
  const goodGroup = path.join(sessions, '--zzz-good--')
  const goodDir = path.join(goodGroup, goodId)
  fs.mkdirSync(goodDir, { recursive: true })
  fs.writeFileSync(path.join(goodDir, 'session.v4.jsonl'), `${[
    { type: 'session', id: goodId, agentPreset: 'lead', cwd: workspace },
    { type: 'working-directory/change', data: { cwd: runDir } },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
  const sessLoopA = path.join(goodGroup, 'session-loop-a')
  const sessLoopB = path.join(goodGroup, 'session-loop-b')
  fs.symlinkSync(sessLoopB, sessLoopA)
  fs.symlinkSync(sessLoopA, sessLoopB)

  // Looping symlink group (G18)
  const loopA = path.join(sessions, '--000-loop-a--')
  const loopB = path.join(sessions, '--001-loop-b--')
  fs.symlinkSync(loopB, loopA)
  fs.symlinkSync(loopA, loopB)

  // Unreadable chmod 000 group (EACCES)
  const lockedGroup = path.join(sessions, '--002-locked--')
  fs.mkdirSync(lockedGroup, { recursive: true })
  const nonRoot = typeof process.getuid === 'function' && process.getuid() !== 0
  if (nonRoot) fs.chmodSync(lockedGroup, 0o000)

  try {
    const found = withHome(home, () => findWorkspaceSessions(runDir))
    assert.equal(found.length, 1, `healthy session must still be returned despite bad groups: ${JSON.stringify(found)}`)
    assert.equal(found[0]!.id, goodId)
  } finally {
    if (nonRoot) fs.chmodSync(lockedGroup, 0o700)
  }
})

test('session-log skips corrupt head lines, tolerates non-text content shapes, skips corrupt child logs, and rethrows EIO errors', () => {
  const mixedLog = tempFile('mixed.v4.jsonl')
  fs.writeFileSync(mixedLog, [
    JSON.stringify({ type: 'session', id: 's-mixed', agentPreset: 'lead' }),
    '{corrupt-json',
    JSON.stringify({ type: 'assistant/message', data: { message: { content: 42 } } }),
    JSON.stringify({ type: 'assistant/message', data: { message: { content: { extra: true } } } }),
    JSON.stringify({ type: 'turn/end' }),
  ].join('\n') + '\n', 'utf8')
  const mixedSummary = summarizeSessionLog(mixedLog)
  assert.equal(mixedSummary.turnEnded, true)
  assert.equal(mixedSummary.lastAssistant, '')

  const subHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bad-child-'))
  const group = path.join(subHome, 'sessions', '--grp--')
  const parentId = 'session-parent-badchild-1'
  const childId = '77d549fe-2627-47ed-8c0f-000000000099'
  fs.mkdirSync(path.join(group, parentId), { recursive: true })
  fs.mkdirSync(path.join(group, childId), { recursive: true })
  fs.writeFileSync(path.join(group, parentId, 'session.v4.jsonl'), [
    JSON.stringify({ type: 'session', id: parentId, cwd: '/tmp/ws' }),
    JSON.stringify({ type: 'subagent/catalog', data: { childId, mode: 'local' } }),
  ].join('\n') + '\n', 'utf8')
  fs.writeFileSync(path.join(group, childId, 'session.v4.jsonl.zstd'), 'not zstd')
  const listed = listChildSubagents(parentId, { sessionsDir: path.join(subHome, 'sessions') })
  assert.deepEqual(listed, [], 'corrupt child zstd log is skipped cleanly')

  const corruptParentId = 'session-corrupt-parent-1'
  fs.mkdirSync(path.join(group, corruptParentId), { recursive: true })
  fs.writeFileSync(path.join(group, corruptParentId, 'session.v4.jsonl.zstd'), 'not zstd')
  assert.deepEqual(
    childSessionCandidates(corruptParentId, { sessionsDir: path.join(subHome, 'sessions') }),
    [],
    'corrupt parent zstd log stays bounded with zero candidates',
  )

  const origStat = fs.statSync
  const origReaddir = fs.readdirSync
  try {
    Object.assign(fs, {
      statSync: (target: fs.PathLike, ...args: unknown[]) => {
        if (String(target).endsWith('session.v4.jsonl')) throw Object.assign(new Error('EIO'), { code: 'EIO' })
        return Reflect.apply(origStat, fs, [target, ...args]) as fs.Stats
      },
    })
    assert.throws(() => resolveSessionLog(path.join(group, parentId)), /EIO/)
    Object.assign(fs, { statSync: origStat })

    const migratedId = 'session-migrated-v3-v4'
    const migratedDir = path.join(group, migratedId)
    fs.mkdirSync(migratedDir, { recursive: true })
    fs.writeFileSync(path.join(migratedDir, 'session.v3.jsonl'), `${JSON.stringify({ type: 'session', id: migratedId })}\n`, 'utf8')
    fs.writeFileSync(path.join(migratedDir, 'session.v4.jsonl'), `${JSON.stringify({ type: 'session', id: migratedId })}\n`, 'utf8')
    const migratedLookup = withHome(subHome, () => describeSessionLookup(migratedId))
    assert.equal(migratedLookup.log, path.join(migratedDir, 'session.v4.jsonl'))
    assert.deepEqual(migratedLookup.unsupported, [], 'DSH-migrated {v3, v4} directory must resolve v4 without flagging retained v3')

    const futureId = 'session-migrated-v4-v5'
    const futureDir = path.join(group, futureId)
    fs.mkdirSync(futureDir, { recursive: true })
    fs.writeFileSync(path.join(futureDir, 'session.v4.jsonl'), `${JSON.stringify({ type: 'session', id: futureId })}\n`, 'utf8')
    fs.writeFileSync(path.join(futureDir, 'session.v5.jsonl'), `${JSON.stringify({ type: 'session', id: futureId })}\n`, 'utf8')
    assert.equal(resolveSessionLog(futureDir), null, '{v4, v5} directory must fail closed rather than reading stale v4')
    const futureLookup = withHome(subHome, () => describeSessionLookup(futureId))
    assert.equal(futureLookup.log, null)
    assert.deepEqual(futureLookup.unsupported, ['v5'])

    const emptyLogDir = path.join(group, 'session-only-v5')
    fs.mkdirSync(emptyLogDir, { recursive: true })
    fs.readdirSync = ((target: fs.PathLike, ...args: unknown[]) => {
      if (String(target) === emptyLogDir) throw Object.assign(new Error('EIO'), { code: 'EIO' })
      return Reflect.apply(origReaddir, fs, [target, ...args]) as string[]
    }) as typeof fs.readdirSync
    assert.throws(() => findSessionDir('session-only-v5', path.join(subHome, 'sessions')), /EIO/)
  } finally {
    Object.assign(fs, { statSync: origStat })
    fs.readdirSync = origReaddir
    fs.rmSync(subHome, { recursive: true, force: true })
  }
})


test('findSessionDir rethrows a real root-scan failure instead of hiding it', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-'))
  const original = fs.readdirSync
  try {
    Reflect.set(fs, 'readdirSync', () => {
      throw Object.assign(new Error('virtual io failure'), { code: 'EIO' })
    })
    assert.throws(() => findSessionDir('session-find-failure', root), /virtual io failure/)
  } finally {
    Reflect.set(fs, 'readdirSync', original)
  }
})

test('findSessionDir rethrows a real stat failure on a candidate directory', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-'))
  fs.mkdirSync(path.join(root, 'group-a'))
  const original = fs.statSync
  try {
    Reflect.set(fs, 'statSync', (target: fs.PathLike): fs.Stats => {
      if (String(target).includes('session-stat-failure')) {
        throw Object.assign(new Error('virtual stat failure'), { code: 'EIO' })
      }
      return original(target)
    })
    assert.throws(() => findSessionDir('session-stat-failure', root), /virtual stat failure/)
  } finally {
    Reflect.set(fs, 'statSync', original)
  }
})

test('the session tail tolerates a missing file, a directory, and a torn trailing frame', () => {
  const missing = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-')), 'missing.log')
  assert.equal(readSessionTailText(missing), '')
  // A directory opens but cannot be read; the tail reader must not throw.
  assert.equal(readSessionTailText(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-'))), '')

  const file = tempFile('session.v4.jsonl.zstd')
  const frame = zlib.zstdCompressSync(Buffer.from(body))
  const magic = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
  fs.writeFileSync(file, Buffer.concat([frame, magic, Buffer.alloc(20)]))
  assert.equal(readSessionTailText(file), '')
})

test('sessionTimeline names a team member event', () => {
  const file = tempFile('session.v4.jsonl')
  fs.writeFileSync(file, `${JSON.stringify({ type: 'team/member', data: { member: { name: 'analyst' } } })}\n`)
  assert.equal(sessionTimeline(file)[0]?.detail, 'analyst')
})

test('producer-shaped session fixture keeps tool/call arguments as a JSON string', () => {
  const golden = readSessionEvents(path.join(ROOT, 'tests/fixtures/session/tool-call.golden.v4.jsonl'))
  assert.deepEqual(producerShapeErrors(golden), [])
  const goldenCall = golden.find(event => event.type === 'tool/call')
  assert.ok(goldenCall)
  const goldenData = goldenCall.data as Record<string, unknown>
  assert.equal(typeof goldenData.arguments, 'string')
  assert.equal(typeof JSON.parse(goldenData.arguments as string), 'object')

  const goldenHeader = golden.find(event => event.type === 'session')
  assert.ok(goldenHeader)
  const builtHeader = sessionHeader({ id: '{{session:1}}', cwd: '{{cwd}}' })
  assert.deepEqual(Object.keys(builtHeader).sort(), Object.keys(goldenHeader).sort())
  assert.equal(sessionHeader({ id: 'child', cwd: '/w', origin: 'subagent' }).delegationDepth, 1)

  const built = toolCallEvent({ callId: 'call_bsim_init', name: 'bash', args: { command: 'echo ok' } })
  assert.deepEqual(Object.keys(built.data as Record<string, unknown>).sort(), Object.keys(goldenData).sort())
  assert.equal(typeof (built.data as Record<string, unknown>).arguments, 'string')

  const counterexample = readSessionEvents(path.join(ROOT, 'tests/fixtures/session/tool-call.arguments-object.v4.jsonl'))
  const errors = producerShapeErrors(counterexample)
  assert.equal(errors.length, 1)
  assert.match(errors[0] ?? '', /data\.arguments must be a JSON string/)
})

test('handles UTF-8 BOM header and flat data.isError tool results', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bom-log-'))
  const log = path.join(dir, 'bom.jsonl')
  fs.writeFileSync(log, [
    '\uFEFF{"type":"session","id":"session-1","cwd":"/tmp/ws","agentPreset":"lead"}',
    '{"type":"tool/call","time":1000,"data":{"callId":"c1","name":"bash","arguments":{"command":"echo hi"}}}',
    '{"type":"tool/result","time":1500,"data":{"callId":"c1","isError":true,"content":"BOOM"}}',
    '{"type":"turn/end","time":2000,"data":{"reason":{"kind":"completed"}}}',
  ].join('\n'), 'utf8')
  const header = readSessionHeader(log)
  assert.equal(header?.id, 'session-1')
  const summary = summarizeSessionLog(log)
  assert.equal(summary.skippedLines, 0)
  assert.equal(summary.cwd, '/tmp/ws')
  assert.equal(summary.agentPreset, 'lead')
  assert.equal(summary.counts.toolErrors, 1)
  assert.equal(summary.lastError, 'BOOM')
  const timeline = sessionTimeline(log)
  assert.ok(timeline.some(row => row.type === 'tool/result' && row.detail.includes('ERROR BOOM')))
})

test('readSessionTailText skips false ZSTD_MAGIC collisions inside frame payload', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-zstd-magic-'))
  const log = path.join(dir, 'magic-collision.v4.jsonl.zstd')
  const payload = Buffer.concat([
    Buffer.from('{"type":"workspace-root/change","data":{"cwd":"/tmp/ws/runs/case-a"}}\n', 'utf8'),
    Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 0x01, 0x02, 0x03, 0x04]),
    Buffer.from('\n', 'utf8'),
  ])
  // Valid RFC 8878 single-segment raw-block zstd frame (magic + FHD=0x20 + 1-byte FCS + 3-byte block header + payload).
  const frameHeader = Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 0x20, payload.length])
  const blockHeaderVal = (payload.length << 3) | 1
  const blockHeader = Buffer.from([blockHeaderVal & 0xff, (blockHeaderVal >> 8) & 0xff, (blockHeaderVal >> 16) & 0xff])
  const frameBytes = Buffer.concat([frameHeader, blockHeader, payload])
  assert.ok(zlib.zstdDecompressSync(frameBytes).equals(payload), 'test fixture must be a valid zstd frame')
  fs.writeFileSync(log, frameBytes)
  const tail = readSessionTailText(log)
  assert.ok(tail.includes('workspace-root/change'), `expected workspace-root/change in tail, got: ${JSON.stringify(tail)}`)
})

test('goal/change clear tombstones clear summary goal and >1 MiB zstd first frames yield header', () => {
  const clearFile = tempFile('session.v4.jsonl')
  fs.writeFileSync(clearFile, [
    { type: 'session', version: 4, id: 'session-clear-0001', cwd: path.dirname(clearFile), agentPreset: 'lead' },
    { type: 'goal/change', data: { operation: 'create', goal: { id: 'goal-1', revision: 1, objective: 'go', phase: 'active' }, roundsStarted: 0 } },
    { type: 'goal/change', data: { kind: 'goal/change', version: 1, operation: 'clear', cleared: { id: 'goal-1', revision: 1 }, clearedAt: 2 } },
  ].map(e => JSON.stringify(e)).join('\n') + '\n')
  assert.equal(summarizeSessionLog(clearFile).goal, null)

  const fatFile = tempFile('session.v4.jsonl.zstd')
  const header = { type: 'session', version: 4, id: 'session-fat-0001', cwd: '/tmp/ws', agentPreset: 'lead', note: 'x'.repeat(1_500_000) }
  fs.writeFileSync(fatFile, zlib.zstdCompressSync(Buffer.from(`${JSON.stringify(header)}\n${JSON.stringify({ type: 'turn/end', data: {} })}\n`, 'utf8')))
  assert.equal(readSessionHeader(fatFile)?.id, 'session-fat-0001')
  assert.equal(readSessionHeader(fatFile, { includeWorkingDirectory: true }).header?.id, 'session-fat-0001')
  assert.equal(summarizeSessionLog(fatFile).eventCount, 2)
})
