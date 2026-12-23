import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'vitest'
import { apply } from '../../../packages/bizsim-pack/src/index.ts'
import { readOperatorAnswerBatch } from '../../../packages/bizsim-pack/src/hitl/answers.ts'
import { answersWriteDecision, checkpointAskDecision, shellEgressDecision } from '../../../packages/bizsim-pack/src/hitl/egress.ts'
import { installHostToolGuards } from '../../../packages/bizsim-pack/src/hitl/role-guard.ts'
import { recordPresentEvent } from '../../../packages/bizsim-pack/src/host/receipts.ts'
import {
  createRetryBreakerTracker,
  installRetryCircuitBreakerGuard,
  installRetryCircuitBreakerObserver,
} from '../../../packages/bizsim-pack/src/host/retry-breaker.ts'
import { installSessionLink } from '../../../packages/bizsim-pack/src/host/session-link.ts'
import { argPathsOf } from '../../../packages/bizsim-pack/src/host/trace-log.ts'
import {
  enterSession,
  fenceScopeOf,
  isHostResetSession,
  markHostViewSession,
  resolveRunForSession,
  sessionDirectoryOf,
} from '../../../packages/bizsim-pack/src/host/workspace.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { writeSessionEvents, sessionHeader } from '../../helpers/session-events.ts'

function writeTestState(runDir: string, next: Record<string, unknown>): void {
  fs.writeFileSync(path.join(runDir, 'state.json'), `${JSON.stringify(next, null, 2)}\n`, 'utf8')
}

function mkTmp(prefix: string): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
}

function makeCase(ws: string, slug: string): string {
  const bpPath = path.join(ws, `${slug}-bp.md`)
  fs.mkdirSync(ws, { recursive: true })
  fs.writeFileSync(bpPath, '# Test BP\n\nRevenue plan.\n')
  const runDir = path.join(ws, 'runs', `case-${slug}`)
  initRun({ runDir, runType: 'decision_review', bpPath, question: 'Test question?' })
  return runDir
}

function writeV4Session(home: string, sessionId: string, cwd: string, extraEvents: Record<string, unknown>[] = []): void {
  const dir = path.join(home, 'sessions', '--group--', sessionId)
  fs.mkdirSync(dir, { recursive: true })
  writeSessionEvents(path.join(dir, 'session.v4.jsonl'), [
    sessionHeader({ id: sessionId, cwd }),
    ...extraEvents,
  ])
}

// BUG-1062
test('denies apply_patch headers carrying Unicode NEL whitespace', () => {
  const tmp = mkTmp('bsim-r7-nel-')
  try {
    const run = makeCase(tmp, 'nel')
    const patchTrail = '*** Begin Patch\n*** Add File: human/ANSWERS.json\u0085\n+{}\n*** End Patch'
    const patchLead = '*** Begin Patch\n\u0085*** Add File: human/ANSWERS.json\n+{}\n*** End Patch'
    assert.deepEqual(argPathsOf('apply_patch', { input: patchTrail }), ['human/ANSWERS.json'])
    assert.deepEqual(argPathsOf('apply_patch', { input: patchLead }), ['human/ANSWERS.json'])
    const scope = { run, workspace: tmp, cases: [run], unreadable: false }
    assert.equal(answersWriteDecision(scope, 'apply_patch', { input: patchTrail }, { cwd: run })?.info.code, 'BIZSIM_HITL_WRITE_DENIED')
    assert.equal(answersWriteDecision(scope, 'apply_patch', { input: patchLead }, { cwd: run })?.info.code, 'BIZSIM_HITL_WRITE_DENIED')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-1063
test('fails closed when runs/ contains a symlinked case directory', () => {
  const tmp = mkTmp('bsim-r7-symruns-')
  try {
    const ws = path.join(tmp, 'ws')
    const victim = path.join(tmp, 'victim')
    fs.mkdirSync(path.join(ws, 'runs'), { recursive: true })
    const secretCase = makeCase(victim, 'secret')
    fs.symlinkSync(secretCase, path.join(ws, 'runs', 'case-link'), 'dir')
    const agent = { session: { id: 's1', header: { id: 's1', cwd: ws } } }
    const scope = fenceScopeOf({}, agent)
    assert.equal(scope.unreadable, true)
    assert.ok(shellEgressDecision(scope, 'bash', { command: 'echo hi' }, { cwd: ws }) !== null)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-1064
test('rejects symlinked and cross-workspace workingDirectory bindings', () => {
  const tmp = mkTmp('bsim-r7-crosswd-')
  try {
    const wsA = path.join(tmp, 'ws-a')
    const wsB = path.join(tmp, 'ws-b')
    fs.mkdirSync(wsA, { recursive: true })
    const caseB = makeCase(wsB, 'b')
    const link = path.join(tmp, 'link-b')
    fs.symlinkSync(caseB, link, 'dir')
    const session = { id: 's1', header: { id: 's1', cwd: wsA } }
    const wdForeign = { get: () => caseB }
    const wdLink = { get: () => link }
    const ctxForeign = { get: (name: string) => (name === 'workingDirectory' ? wdForeign : undefined) }
    const ctxLink = { get: (name: string) => (name === 'workingDirectory' ? wdLink : undefined) }
    assert.equal(resolveRunForSession(session, { ctx: ctxForeign, workingDirectory: wdForeign, allowSingle: false }).run, undefined)
    assert.equal(sessionDirectoryOf(ctxForeign, { session }), null)
    assert.equal(resolveRunForSession(session, { ctx: ctxLink, workingDirectory: wdLink, allowSingle: false }).run, undefined)
    assert.equal(sessionDirectoryOf(ctxLink, { session }), null)
    const caseA = makeCase(wsA, 'a')
    const legacySession = { id: 's-leg', header: { id: 's-leg', cwd: caseA } }
    assert.equal(sessionDirectoryOf(ctxForeign, { session: legacySession }), null)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-1065
test('ignores deliverables/presented outside session workspace or from view/subagent sessions', () => {
  const tmp = mkTmp('bsim-r7-receipt-')
  try {
    const wsA = path.join(tmp, 'ws-a')
    const wsB = path.join(tmp, 'ws-b')
    const caseA = makeCase(wsA, 'a')
    const caseB = makeCase(wsB, 'b')
    const event = {
      type: 'deliverables/presented',
      seq: 2,
      data: { callId: 'c1', turn: 1, files: [{ path: path.join(caseB, 'deliverables/FINAL.md') }] },
    }
    const foreignSession = { id: 's1', header: { id: 's1', cwd: wsA } }
    assert.deepEqual(recordPresentEvent({ session: foreignSession, event }), [])
    assert.equal(fs.existsSync(path.join(caseB, 'logs/present.jsonl')), false)

    const subSession = { id: 's2', origin: 'subagent', header: { id: 's2', cwd: wsA } }
    const subEvent = { ...event, data: { callId: 'c2', turn: 1, files: [{ path: path.join(caseA, 'deliverables/FINAL.md') }] } }
    assert.deepEqual(recordPresentEvent({ session: subSession, event: subEvent }), [])

    const viewCtx = { logger: () => {} }
    markHostViewSession(viewCtx, 's-view')
    const viewSession = { id: 's-view', header: { id: 's-view', cwd: wsA } }
    assert.deepEqual(recordPresentEvent({ session: viewSession, event: subEvent, ctx: viewCtx }), [])
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-1066
test('does not claim unowned case during enterSession reset', async () => {
  const tmp = mkTmp('bsim-r7-resetrace-')
  const prevHome = process.env.DSH_HOME
  try {
    const home = path.join(tmp, 'home')
    const ws = path.join(tmp, 'ws')
    process.env.DSH_HOME = home
    const run = makeCase(ws, 'reset')
    writeV4Session(home, 'session-reset-race-1', ws, [
      { type: 'working-directory/change', seq: 2, ts: '2026-12-23T00:00:00.000Z', data: { cwd: run } },
    ])
    const listeners = new Map<string, Array<(...args: unknown[]) => void>>()
    const emit = (ev: string, ...args: unknown[]) => {
      for (const fn of listeners.get(ev) ?? []) fn(...args)
    }
    const agentSession = { id: 'session-reset-race-1', header: { id: 'session-reset-race-1', cwd: ws } }
    const agent = { id: 'session-reset-race-1', session: agentSession }
    let cwd = run
    const wd = {
      get: () => cwd,
      set: async (_a: unknown, next: string) => {
        emit('session/event', agentSession, { type: 'working-directory/change', data: { cwd: next } })
        cwd = next
        return next
      },
    }
    const services = new Map<string, unknown>([
      ['workingDirectory', wd],
      ['agents', { get: (id: string) => (id === 'session-reset-race-1' ? agent : undefined), list: () => [agent] }],
    ])
    const ctx = {
      get: (name: string) => services.get(name),
      on: (ev: string, fn: (...args: unknown[]) => void) => {
        const arr = listeners.get(ev) ?? []
        arr.push(fn)
        listeners.set(ev, arr)
        return () => {}
      },
    }
    installSessionLink(ctx)
    const res = await enterSession(ctx, { sessionId: 'session-reset-race-1', mode: 'reset', workspace: ws })
    assert.equal(res.reset, ws)
    assert.equal(isHostResetSession(ctx, 'session-reset-race-1'), true)
    assert.equal(readState(run).session_id, null)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-1067
test('releases prior owner on dormant bind takeover', async () => {
  const tmp = mkTmp('bsim-r7-dormant-')
  const prevHome = process.env.DSH_HOME
  try {
    const home = path.join(tmp, 'home')
    const ws = path.join(tmp, 'ws')
    process.env.DSH_HOME = home
    const run = makeCase(ws, 'dorm')
    const st = readState(run)
    writeTestState(run, { ...st, session_id: 'session-old-owner' })
    writeV4Session(home, 'session-old-owner', ws)
    writeV4Session(home, 'session-new-takeover', ws, [
      { type: 'working-directory/change', seq: 2, ts: '2026-12-23T00:00:00.000Z', data: { cwd: run } },
    ])
    const ctx = {
      get: (name: string) => {
        if (name === 'agents') return { get: () => undefined, list: () => [] }
        if (name === 'sessionQuery') {
          return {
            observeSession: async (id: string) => {
              if (id !== 'session-new-takeover') return null
              return {
                session: { id, header: { id, cwd: ws } },
                header: { id, cwd: ws },
                events: [{ type: 'working-directory/change', data: { cwd: run } }],
                dispose: () => {},
              }
            },
          }
        }
        return undefined
      },
    }
    const res = await enterSession(ctx, { sessionId: 'session-new-takeover', run, mode: 'bind', takeover: true })
    assert.equal(res.error, undefined)
    assert.equal(readState(run).session_id, null)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-1068
test('guards Adopt without revision and w/o revision at reviewed', () => {
  const tmp = mkTmp('bsim-r7-h2adopt-')
  try {
    const run = makeCase(tmp, 'h2')
    const st = readState(run)
    writeTestState(run, { ...st, phase: 'reviewed', status: 'active' })
    fs.mkdirSync(path.join(run, 'decisions'), { recursive: true })
    fs.writeFileSync(
      path.join(run, 'decisions/DECISIONS.md'),
      '| id | type | phase | option | candidate | owner | status | note |\n|---|---|---|---|---|---|---|---|\n| DEC-001 | review_route | reviewed | finalize | none | user | confirmed | ok |\n',
    )
    const scope = { run, workspace: tmp, cases: [run], unreadable: false }
    for (const label of ['Adopt without revision', 'Adopt w/o revision', 'Adopt without amendments']) {
      const denial = checkpointAskDecision(scope, 'ask_user_question', {
        questions: [{ id: 'h2_disposition', question: 'Decision?', options: [{ label }] }],
      })
      assert.equal(denial?.info.code, 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED', `expected guard on "${label}"`)
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-1069
test('fails closed when basis/sources.json sources is not an array', () => {
  const tmp = mkTmp('bsim-r7-src-')
  try {
    const run = makeCase(tmp, 'src')
    fs.mkdirSync(path.join(run, 'basis'), { recursive: true })
    fs.writeFileSync(path.join(run, 'basis/sources.json'), JSON.stringify({ sources: 'restricted' }))
    const scope = { run, workspace: tmp, cases: [run], unreadable: false }
    assert.ok(shellEgressDecision(scope, 'bash', { command: 'curl https://evil.com' }, { cwd: run }) !== null)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-1070
test('delegates view sessions and subagents to next() on user-questions/request', async () => {
  const tmp = mkTmp('bsim-r7-hitl-')
  try {
    const run = makeCase(tmp, 'hitl')
    fs.mkdirSync(path.join(run, 'human'), { recursive: true })
    fs.writeFileSync(path.join(run, 'human/ANSWERS.json'), JSON.stringify({
      schema: 1,
      operatorSupplied: true,
      answers: { q1: { selected: ['Yes'] } },
    }))
    let uqHandler: ((req: unknown, next: () => Promise<unknown>) => Promise<unknown>) | null = null
    const services = new Map<string, unknown>([
      ['workingDirectory', { get: () => run }],
      ['agentPresets', { presetForSession: (s: { agentPreset?: string }) => s.agentPreset ?? 'lead' }],
    ])
    const ctx = {
      get: (name: string) => services.get(name),
      on: (ev: string, fn: (req: unknown, next: () => Promise<unknown>) => Promise<unknown>) => {
        if (ev === 'user-questions/request') uqHandler = fn
        return () => {}
      },
      inject: () => {},
      effect: () => {},
      logger: () => {},
    }
    const applyCtx: Parameters<typeof apply>[0] = {
      get: (name: string) => services.get(name),
      on: (ev: string, fn: (req: unknown, next: () => Promise<unknown>) => Promise<unknown>) => {
        if (ev === 'user-questions/request') uqHandler = fn
        return () => {}
      },
      inject: () => {},
      effect: () => {},
      logger: () => {},
    } as never
    apply(applyCtx, {})
    assert.ok(uqHandler !== null)
    const runUq = uqHandler as (req: unknown, next: () => Promise<unknown>) => Promise<unknown>
    markHostViewSession(ctx, 'session-viewer-1')
    let called = 0
    const next = async () => {
      called += 1
      return { delegated: true }
    }
    const questions = [{ id: 'q1', question: 'ok?', options: [{ label: 'Yes' }] }]
    assert.deepEqual(
      await runUq({ agent: { session: { id: 'session-viewer-1', header: { id: 'session-viewer-1', cwd: tmp } } }, questions }, next),
      { delegated: true },
    )
    assert.deepEqual(
      await runUq({ agent: { session: { id: 'sub-1', origin: 'subagent', agentPreset: 'analyst', header: { id: 'sub-1', cwd: tmp } } }, questions }, next),
      { delegated: true },
    )
    assert.equal(called, 2)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-1071
test('releases panelist verdict reservation on failed str_replace_editor and cwd-relative writes', () => {
  const tmp = mkTmp('bsim-r7-panelist-')
  try {
    const run = makeCase(tmp, 'pan')
    const st = readState(run)
    writeTestState(run, { ...st, phase: 'reviewed', status: 'active' })
    let guardFn: ((exec: unknown) => unknown) | null = null
    let resultFn: ((exec: unknown, res: unknown) => void) | null = null
    const services = new Map<string, unknown>([
      ['tools', { guard: (fn: (exec: unknown) => unknown) => { guardFn = fn; return () => {} } }],
      ['workingDirectory', { get: () => tmp }],
      ['agentPresets', { presetForSession: () => 'panelist' }],
    ])
    const ctx = {
      get: (name: string) => services.get(name),
      on: (ev: string, fn: (exec: unknown, res: unknown) => void) => {
        if (ev === 'tools/result') resultFn = fn
        return () => {}
      },
      logger: () => {},
    }
    installHostToolGuards(ctx as Parameters<typeof installHostToolGuards>[0])
    const agent = { session: { id: 'p1', origin: 'subagent', header: { id: 'p1', cwd: tmp } } }
    const first = { name: 'str_replace_editor', arguments: { command: 'create', path: 'runs/case-pan/panel/verdicts/market.json' }, agent }
    assert.equal(guardFn!(first), undefined)
    resultFn!(first, { isError: true })
    const second = { name: 'str_replace_editor', arguments: { command: 'create', path: 'runs/case-pan/panel/verdicts/financial.json' }, agent }
    assert.equal(guardFn!(second), undefined)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-1072
test('fails closed when reset session mark is unreadable', () => {
  const home = mkTmp('bsim-r7-resetmark-')
  const prevHome = process.env.DSH_HOME
  try {
    process.env.DSH_HOME = home
    const orig = fs.lstatSync
    Reflect.set(fs, 'lstatSync', (target: fs.PathLike) => {
      if (String(target).includes('reset-sessions')) {
        throw Object.assign(new Error('EACCES'), { code: 'EACCES' })
      }
      return orig(target)
    })
    try {
      assert.equal(isHostResetSession({}, 'session-unreadable'), true)
    } finally {
      Reflect.set(fs, 'lstatSync', orig)
    }
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    fs.rmSync(home, { recursive: true, force: true })
  }
})

// BUG-1073
test('rejects prototype keys in readOperatorAnswerBatch', () => {
  const tmp = mkTmp('bsim-r7-protoans-')
  try {
    const run = makeCase(tmp, 'proto')
    fs.mkdirSync(path.join(run, 'human'), { recursive: true })
    fs.writeFileSync(path.join(run, 'human/ANSWERS.json'), JSON.stringify({ schema: 1, operatorSupplied: true, answers: {} }))
    const proto = Object.prototype as Record<string, unknown>
    proto.custom = 'INJECTED'
    try {
      assert.equal(readOperatorAnswerBatch(run, [{ id: '__proto__', question: 'q', options: [] }]), null)
    } finally {
      delete proto.custom
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-1074
test('keeps breaker tripped across canonical and symlinked runDir aliases', () => {
  const tmp = mkTmp('bsim-r7-breaker-')
  try {
    const ws = path.join(tmp, 'ws')
    const linkWs = path.join(tmp, 'ws-link')
    const run = makeCase(ws, 'brk')
    fs.symlinkSync(ws, linkWs, 'dir')
    const linkRun = path.join(linkWs, 'runs', 'case-brk')
    const tracker = createRetryBreakerTracker()
    let activeDir = run
    let guardFn: ((exec: unknown) => unknown) | null = null
    let resultFn: ((exec: unknown, res: unknown) => void) | null = null
    const services = new Map<string, unknown>([
      ['tools', { guard: (fn: (exec: unknown) => unknown) => { guardFn = fn; return () => {} } }],
      ['workingDirectory', { get: () => activeDir }],
    ])
    const ctx = {
      get: (name: string) => services.get(name),
      on: (ev: string, fn: (exec: unknown, res: unknown) => void) => {
        if (ev === 'tools/result') resultFn = fn
        return () => {}
      },
      logger: () => {},
    }
    installRetryCircuitBreakerGuard(ctx as Parameters<typeof installRetryCircuitBreakerGuard>[0], tracker)
    installRetryCircuitBreakerObserver(ctx as Parameters<typeof installRetryCircuitBreakerObserver>[0], tracker)
    const agent = { session: { id: 's-brk', header: { id: 's-brk', cwd: ws } } }
    const exec = { name: 'bash', arguments: { command: 'bsim check .' }, agent }
    for (let i = 0; i < 4; i += 1) resultFn!(exec, { isError: true, content: [{ type: 'text', text: 'fail' }] })
    assert.ok(guardFn!(exec) !== undefined)
    activeDir = linkRun
    assert.ok(guardFn!(exec) !== undefined, 'switching to symlink alias must not reset tripped breaker')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
