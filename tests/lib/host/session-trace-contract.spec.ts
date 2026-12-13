import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { attachSession, findWorkspaceSessions, traceRun } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { summarizeSessionLog } from '../../../packages/bizsim-pack/src/lib/session-log.ts'
import { checkTrace } from '../../../packages/bizsim-pack/src/lib/gates/trace.ts'
import { clearHostViewSession, isHostViewSession, markHostViewSession } from '../../../packages/bizsim-pack/src/host/workspace.ts'
import { BP, freshRun } from '../../helpers/run.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'

interface SessionEvent {
  type: string
  [key: string]: unknown
}

function scratch(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-contract-'))
}

function writeLog(home: string, sessionId: string, events: readonly SessionEvent[], group = '--group--'): string {
  const dir = path.join(home, 'sessions', group, sessionId)
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'session.v4.jsonl')
  fs.writeFileSync(file, `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  return file
}

function sessionEvents(id: string, cwd: string, workingDirectory: string | null, tail: readonly SessionEvent[] = []): SessionEvent[] {
  return [
    { type: 'session', id, cwd },
    ...(workingDirectory === null ? [] : [{ type: 'working-directory/change', data: { cwd: workingDirectory } }]),
    ...tail,
  ]
}

function withHome<T>(home: string, fn: () => T): T {
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    return fn()
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
}

function projectOf(runDir: string): string {
  return path.dirname(path.dirname(runDir))
}

/** A second run in the same project workspace (freshRun makes a new project). */
function siblingRun(runDir: string, slug = 'case-sibling'): string {
  const target = path.join(projectOf(runDir), 'runs', slug)
  fs.rmSync(target, { recursive: true, force: true })
  initRun({ runDir: target, bpPath: BP, runType: 'quick_review' })
  return target
}

test('a read-only viewer mark is visible from every Cordis context in the process', () => {
  const parentContext = { id: 'parent' }
  const childContext = { id: 'child' }
  markHostViewSession(childContext, 'session-view-0001')
  try {
    assert.equal(isHostViewSession(parentContext, 'session-view-0001'), true)
    assert.equal(isHostViewSession(childContext, 'session-view-0001'), true)
    assert.equal(isHostViewSession(parentContext, 'session-other-0001'), false)
  } finally {
    // The mark is process-wide by design; clear it (memory and durable state)
    // so later tests stay isolated.
    clearHostViewSession(childContext, 'session-view-0001')
  }
})

test('attachSession refuses a session whose last working directory is another run', () => {
  const home = scratch()
  const runA = freshRun({ type: 'quick_review' })
  const runB = siblingRun(runA)
  writeLog(home, 'session-moved-0001', sessionEvents(
    'session-moved-0001',
    projectOf(runA),
    runA,
    [
      ...Array.from({ length: 4000 }, (_, index) => ({ type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: `step ${index} ${'x'.repeat(160)}` }] } } })),
      { type: 'working-directory/change', data: { cwd: runB } },
      { type: 'turn/end' },
    ],
  ))
  withHome(home, () => {
    assert.throws(() => attachSession(runA, 'session-moved-0001'), /is working in .*not .*; refusing to link two runs/)
    // The run it really works in accepts the bind instead.
    attachSession(runB, 'session-moved-0001')
  })
})

test('traceRun labels a session working in another run as not this run', () => {
  const home = scratch()
  const runA = freshRun({ type: 'quick_review' })
  const runB = siblingRun(runA)
  writeLog(home, 'session-foreign-0001', sessionEvents('session-foreign-0001', projectOf(runA), runB, [{ type: 'turn/end' }]))
  withHome(home, () => {
    attachSession(runB, 'session-foreign-0001')
    // A stale link: run A names a session that is working in run B.
    const stateFile = path.join(runA, 'state.json')
    const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
    state.session_id = 'session-foreign-0001'
    fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)
    const text = traceRun(runA)
    assert.match(text, /NOT this run's/)
    assert.match(text, /another directory/)
  })
})

test('an open final turn fails the trace gate instead of passing as completed', () => {
  const home = scratch()
  const runDir = freshRun({ type: 'quick_review' })
  writeLog(home, 'session-open-0001', sessionEvents('session-open-0001', projectOf(runDir), runDir, [
    { type: 'turn/start' },
    { type: 'turn/end' },
    { type: 'turn/start' },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'working' }] } } },
  ]))
  withHome(home, () => {
    const summary = summarizeSessionLog(path.join(home, 'sessions', '--group--', 'session-open-0001', 'session.v4.jsonl'))
    assert.equal(summary.turnEnded, false)
    assert.equal(summary.lastTurnOutcome, null)
    assert.equal(checkTrace(runDir).ok, false)
  })
})

test('a torn trailing frame keeps the committed frames readable', () => {
  const home = scratch()
  const sessionId = 'session-torn-0001'
  const runDir = freshRun({ type: 'quick_review' })
  const group = '--group--'
  const dir = path.join(home, 'sessions', group, sessionId)
  fs.mkdirSync(dir, { recursive: true })
  const good = Buffer.from(`${JSON.stringify({ type: 'session', id: sessionId, cwd: projectOf(runDir) })}\n${JSON.stringify({ type: 'working-directory/change', data: { cwd: runDir } })}\n${JSON.stringify({ type: 'turn/end' })}\n`, 'utf8')
  const torn = Buffer.from('a torn frame', 'utf8')
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'), Buffer.concat([zlib.zstdCompressSync(good), torn]))
  withHome(home, () => {
    const summary = summarizeSessionLog(path.join(dir, 'session.v4.jsonl.zstd'))
    assert.equal(summary.workingDirectory, runDir)
    assert.equal(summary.lastTurnOutcome, 'end')
  })
})

test('a stale recorded owner can be relinked to the live session', () => {
  const home = scratch()
  const runDir = freshRun({ type: 'quick_review' })
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  state.session_id = 'session-gone-0001'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)
  writeLog(home, 'session-live-0001', sessionEvents('session-live-0001', projectOf(runDir), runDir, [{ type: 'turn/end' }]))
  withHome(home, () => {
    const linked = attachSession(runDir, 'session-live-0001')
    assert.equal(linked.session_id, 'session-live-0001')
  })
})

test('orphan listing includes the session that works in the run now', () => {
  const home = scratch()
  const runA = freshRun({ type: 'quick_review' })
  const runB = siblingRun(runA)
  writeLog(home, 'session-orphan-0001', sessionEvents('session-orphan-0001', projectOf(runB), runA, [
    ...Array.from({ length: 4000 }, (_, index) => ({ type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: `step ${index} ${'x'.repeat(160)}` }] } } })),
    { type: 'working-directory/change', data: { cwd: runB } },
  ]))
  withHome(home, () => {
    const ids = findWorkspaceSessions(runB).map(entry => entry.id)
    assert.ok(ids.includes('session-orphan-0001'), `expected the working session, got ${JSON.stringify(ids)}`)
  })
})
