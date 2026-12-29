import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { attachSession, findWorkspaceSessions, freezeTraceSummary, readTraceSummary, traceEvents, traceFacts, traceRun, writeTrace } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { summarizeSessionLog } from '../../../packages/bizsim-pack/src/lib/session-log.ts'
import { diagnoseRun } from '../../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { portableCaseText } from '../../../packages/bizsim-pack/src/lib/paths.ts'
import { withHome } from '../../helpers/run.ts'
import { BP } from '../../helpers/paths.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

const bp = BP

function freshRun() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-'))
  const runDir = path.join(root, 'run')
  initRun({ runDir, bpPath: bp, runType: 'quick_review' })
  withHome(undefined, () => attachSession(runDir, 'session-missing-0001'))
  return runDir
}

test('trace gate names the sessions root it searched', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(result.ok, false)
  const text = result.errors.join('; ')
  assert.match(text, /session-missing-0001/)
  assert.ok(text.includes(path.join(home, 'sessions')), text)
  assert.match(text, /set DSH_HOME/)
})

test('trace gate reports an unset DSH_HOME instead of throwing', () => {
  const runDir = freshRun()
  const result = withHome(undefined, () => runGate(runDir, 'trace'))
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /DSH_HOME is unset/)
})

test('trace gate reports a session directory without a log', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  const dir = path.join(home, 'sessions', '--group--', 'session-missing-0001')
  fs.mkdirSync(dir, { recursive: true })
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(result.ok, false)
  const text = result.errors.join('; ')
  assert.ok(text.includes(dir), text)
  assert.match(text, /none of session\.v4\.jsonl/)
})

test('a corrupt session log is refused and the error names the log', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  const sessionId = 'session-corrupt-0001'
  const dir = path.join(home, 'sessions', '--group--', sessionId)
  fs.mkdirSync(dir, { recursive: true })
  // A .zstd log with no frame header: summarizeSessionLog throws ('bad zstd
  // framing'), and attachSession must turn that into a refusal that names the
  // file (not a bare zstd error). The plain .jsonl path tolerates bad lines.
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'), Buffer.from('not a zstd frame\n'))
  assert.throws(
    () => withHome(home, () => attachSession(runDir, sessionId)),
    /cannot read .*session\.v4\.jsonl\.zstd/,
  )
})

interface SessionOverrides {
  agentPreset?: string
  parentSession?: string
  origin?: string
  delegationDepth?: number
  label?: string
  catalogs?: string[]
  goal?: unknown
  omitWorkingDirectory?: boolean
  workingDirectoryEvent?: 'working-directory/change' | 'workspace-root/change'
  persona?: string
  tools?: Array<{ name: string }>
  selection?: string
}

function writeSessionLog(home: string, sessionId: string, workspace: string, run: string, overrides: SessionOverrides = {}, group = '--group--') {
  const dir = path.join(home, 'sessions', group, sessionId)
  fs.mkdirSync(dir, { recursive: true })
  const events = [
    {
      type: 'session',
      id: sessionId,
      agentPreset: overrides.agentPreset ?? 'lead',
      cwd: workspace,
      ...(overrides.parentSession ? { parentSession: overrides.parentSession } : {}),
      ...(overrides.origin ? { origin: overrides.origin } : {}),
      ...(Number.isInteger(overrides.delegationDepth) ? { delegationDepth: overrides.delegationDepth } : {}),
    },
    ...(overrides.label ? [{ type: 'subagent/descriptor', data: { label: overrides.label } }] : []),
    ...(overrides.catalogs ?? []).map(childId => ({
      type: 'subagent/catalog',
      data: { version: 0, childId, childCreatedAt: 1, mode: 'one-shot' },
    })),
    ...(overrides.goal ? [{ type: 'goal/change', data: { operation: 'create', goal: overrides.goal, roundsStarted: 0 } }] : []),
    ...(overrides.omitWorkingDirectory ? [] : [{ type: overrides.workingDirectoryEvent ?? 'working-directory/change', data: { cwd: run } }]),
    { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: overrides.persona ?? '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: overrides.tools ?? [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'OK' }] } } },
    ...(overrides.selection ? [{ type: 'agent-preset/selected', seq: 4, data: { agentPreset: overrides.selection } }] : []),
    { type: 'turn/end' },
  ]
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
}


function appendCatalogEntry(home: string, parentId: string, childId: string, group = '--group--') {
  const parentLog = path.join(home, 'sessions', group, parentId, 'session.v4.jsonl')
  if (!fs.existsSync(parentLog)) return
  fs.appendFileSync(
    parentLog,
    `${JSON.stringify({ type: 'subagent/catalog', data: { version: 0, childId, childCreatedAt: 1, mode: 'one-shot' } })}\n`,
    'utf8',
  )
}

function writeQuickReviewChildren(home: string, workspace: string, run: string) {
  writeSessionLog(home, 'session-analyst-0001', workspace, run, {
    parentSession: 'session-missing-0001', origin: 'subagent', delegationDepth: 1, agentPreset: 'analyst',
  })
  writeSessionLog(home, 'session-critic-0001', workspace, run, {
    parentSession: 'session-missing-0001', origin: 'subagent', delegationDepth: 1, agentPreset: 'critic',
  })
  appendCatalogEntry(home, 'session-missing-0001', 'session-analyst-0001')
  appendCatalogEntry(home, 'session-missing-0001', 'session-critic-0001')
}
test('trace gate rejects a session bound to another run directory', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), path.join(path.dirname(runDir), 'other-run'))
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(result.ok, false)
  const text = result.errors.join('; ')
  assert.match(text, /other-run/)
  assert.ok(text.includes(path.resolve(runDir)), text)
})

test('attachSession refuses a session owned by another workspace', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-other-0002', path.dirname(runDir), path.join(path.dirname(runDir), 'other-run'))
  withHome(home, () => {
    assert.throws(() => attachSession(runDir, 'session-other-0002'), /other-run/)
  })
})

test('trace gate names a legacy session created on the run directory', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', runDir, runDir)
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.match(result.errors.join('; '), /legacy-cwd-is-run/)
})

test('trace gate names a session from another workspace', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.join(path.dirname(runDir), 'elsewhere'), runDir)
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.match(result.errors.join('; '), /belongs to workspace/)
})

test('trace gate names a session without a working directory', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { omitWorkingDirectory: true })
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.match(result.errors.join('; '), /no workspace-root\/change/)
})

test('trace gate names an empty run goal objective', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
    goal: { phase: 'complete', objective: '' },
  })
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as RunState
  state.status = 'blocked'
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2))
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.match(result.errors.join('; '), /run goal has no objective/)
})

test('trace gate accepts a 0.3.0 session bound through workspace-root/change', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { workingDirectoryEvent: 'workspace-root/change' })
  writeQuickReviewChildren(home, path.dirname(runDir), runDir)
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('trace gate accepts a session bound to this run directory', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir)
  writeQuickReviewChildren(home, path.dirname(runDir), runDir)
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(result.ok, true, result.errors.join('; '))
  withHome(home, () => {
    const text = traceRun(runDir)
    assert.match(text, /session cwd: this case/)
    assert.doesNotMatch(text, /another directory/)
  })
})

test('trace gate rejects a session run under a different preset', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { agentPreset: 'analyst' })
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /session preset analyst, expected lead/)
})

test('a later seat selection satisfies the Lead preset gate', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { agentPreset: 'standard', selection: 'lead' })
  writeQuickReviewChildren(home, path.dirname(runDir), runDir)
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('trace gate accepts a session without the prose persona marker', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { persona: 'a generic assistant' })
  writeQuickReviewChildren(home, path.dirname(runDir), runDir)
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('trace gate rejects a session missing a Lead tool', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { tools: [{ name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] })
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /lead tool face missing: ask_user_question/)
})

test('trace projection names a child session with its preset and depth', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { catalogs: ['session-child-0002'] })
  writeSessionLog(home, 'session-child-0002', path.dirname(runDir), runDir, {
    parentSession: 'session-missing-0001',
    origin: 'subagent',
    delegationDepth: 1,
    agentPreset: 'panelist',
    label: 'PEV-A iter-1',
  })
  withHome(home, () => {
    const facts = traceFacts(runDir)
    assert.equal(facts.childSessions.length, 1)
    assert.equal(facts.childSessions[0]!.id, 'session-child-0002')
    assert.equal(facts.childSessions[0]!.agentPreset, 'panelist')
    assert.equal(facts.childSessions[0]!.delegationDepth, 1)
    const text = traceRun(runDir)
    assert.match(text, /## Child sessions/)
    assert.match(text, /session-child-0002/)
    assert.match(text, /preset=panelist/)
    assert.match(text, /depth=1/)
  })
})

test('trace child discovery ignores a matching child outside the parent catalogue', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  const workspace = path.dirname(runDir)
  writeSessionLog(home, 'session-missing-0001', workspace, runDir, { catalogs: ['session-child-0002'] })
  writeSessionLog(home, 'session-child-0002', workspace, runDir, {
    parentSession: 'session-missing-0001',
    origin: 'subagent',
    delegationDepth: 1,
    agentPreset: 'analyst',
  })
  // A header-matching child in another bucket would have been found by the old
  // home-wide scan; the parent's catalog is the only candidate set now.
  writeSessionLog(home, 'session-child-0003', workspace, runDir, {
    parentSession: 'session-missing-0001',
    origin: 'subagent',
    delegationDepth: 1,
    agentPreset: 'critic',
  }, '--other-group--')
  withHome(home, () => {
    assert.deepEqual(traceFacts(runDir).childSessions.map(child => child.id), ['session-child-0002'])
  })
})

test('a catalogued child that ran in another run of the workspace is not counted', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  const workspace = path.dirname(runDir)
  writeSessionLog(home, 'session-missing-0001', workspace, runDir, { catalogs: ['session-child-0002'] })
  // The child's header cwd is inherited from the parent; the directory it ran in
  // is its working-directory change, and that is the run it belongs to.
  writeSessionLog(home, 'session-child-0002', workspace, path.join(workspace, 'other-run'), {
    parentSession: 'session-missing-0001',
    origin: 'subagent',
    delegationDepth: 1,
    agentPreset: 'critic',
  })
  withHome(home, () => {
    assert.deepEqual(traceFacts(runDir).childSessions, [])
  })
})

test('trace gate rejects a role-clone child in a full run', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, { catalogs: ['session-child-0002'] })
  writeSessionLog(home, 'session-child-0002', path.dirname(runDir), runDir, {
    parentSession: 'session-missing-0001',
    origin: 'subagent',
    delegationDepth: 1,
    agentPreset: 'lead',
  })
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /role-clone child session-child-0002/)
})

test('trace gate requires a validator child in a stress_test run', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-stress-'))
  const runDir = path.join(root, 'runs', 'case-stress')
  initRun({ runDir, bpPath: bp, runType: 'stress_test' })
  withHome(undefined, () => attachSession(runDir, 'session-missing-0001'))
  const workspace = root
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', workspace, runDir, {
    catalogs: ['session-analyst-0001', 'session-critic-0001', 'session-panelist-0001', 'session-panelist-0002', 'session-panelist-0003'],
  })
  for (const [id, preset] of [
    ['session-analyst-0001', 'analyst'],
    ['session-critic-0001', 'critic'],
    ['session-panelist-0001', 'panelist'],
    ['session-panelist-0002', 'panelist'],
    ['session-panelist-0003', 'panelist'],
  ] as const) {
    writeSessionLog(home, id, workspace, runDir, {
      parentSession: 'session-missing-0001',
      origin: 'subagent',
      delegationDepth: 1,
      agentPreset: preset,
    })
  }
  const withoutValidator = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(withoutValidator.ok, false, 'stress_test without validator child must fail trace gate')
  assert.match(withoutValidator.errors.join('; '), /full run missing validator child/)

  writeSessionLog(home, 'session-validator-0001', workspace, runDir, {
    parentSession: 'session-missing-0001',
    origin: 'subagent',
    delegationDepth: 1,
    agentPreset: 'validator',
  })
  appendCatalogEntry(home, 'session-missing-0001', 'session-validator-0001')
  const withValidator = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(withValidator.ok, true, withValidator.errors.join('; '))
})

test('trace gate requires a completed run goal at close', () => {
  const runDir = freshRun()
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as RunState
  state.phase = 'closed'
  state.status = 'closed_unpublished'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir)
  writeQuickReviewChildren(home, path.dirname(runDir), runDir)
  const missing = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(missing.ok, false)
  assert.match(missing.errors.join('; '), /no run goal/)

  const quickCatalogs = ['session-analyst-0001', 'session-critic-0001']
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
    catalogs: quickCatalogs,
    goal: { id: 'goal-1', revision: 1, objective: 'finish the run', phase: 'active', maxGoalRounds: 16 },
  })
  const active = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(active.ok, false)
  assert.match(active.errors.join('; '), /not complete/)

  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
    catalogs: quickCatalogs,
    goal: { id: 'goal-1', revision: 2, objective: 'finish the run', phase: 'complete', maxGoalRounds: 16 },
  })
  const complete = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(complete.ok, true, complete.errors.join('; '))
})

test('a blocked run with an active goal fails the trace gate', () => {
  const runDir = freshRun()
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as RunState
  state.phase = 'simulated'
  state.status = 'blocked'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  const quickCatalogs = ['session-analyst-0001', 'session-critic-0001']
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
    catalogs: quickCatalogs,
    goal: { id: 'goal-1', revision: 1, objective: 'finish the run', phase: 'active', maxGoalRounds: 16 },
  })
  writeQuickReviewChildren(home, path.dirname(runDir), runDir)
  const active = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(active.ok, false, 'a blocked run with an active goal must fail')
  assert.match(active.errors.join('; '), /not complete\|blocked/)

  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
    catalogs: quickCatalogs,
    goal: { id: 'goal-1', revision: 2, objective: 'finish the run', phase: 'blocked', maxGoalRounds: 16 },
  })
  const blockedGoal = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(blockedGoal.ok, true, blockedGoal.errors.join('; '))

  state.status = 'superseded'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
    catalogs: quickCatalogs,
    goal: { id: 'goal-1', revision: 3, objective: 'finish the run', phase: 'active', maxGoalRounds: 16 },
  })
  const superseded = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(superseded.ok, false, 'a superseded run with an active goal must fail')
})

test('trace gate reports an unreadable state.json instead of throwing', () => {
  const runDir = freshRun()
  fs.writeFileSync(path.join(runDir, 'state.json'), '{not json', 'utf8')
  const result = runGate(runDir, 'trace')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /^state: /)
})

test('attachSession rejects a malformed session id', () => {
  const runDir = freshRun()
  assert.throws(() => attachSession(runDir, 'not a session id'), /invalid session id/)
})

test('writeTrace derives TRACE.md in place and names it non-authoritative', () => {
  const runDir = freshRun()
  const file = writeTrace(runDir)
  assert.equal(file, path.join(runDir, 'TRACE.md'))
  const text = fs.readFileSync(file, 'utf8')
  assert.match(text, /Derived projection\. Do not edit/)
  assert.match(text, /session_id: session-missing-0001/)
})

test('traceEvents degrades to an empty timeline when the log is unreadable', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  const dir = path.join(home, 'sessions', '--group--', 'session-missing-0001')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'), Buffer.from('not zstd'))
  withHome(home, () => {
    assert.deepEqual(traceEvents(runDir), [])
  })
})

test('the derived trace keeps the machine out of the case', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-home-'))
  const file = withHome(home, () => writeTrace(runDir))
  const text = fs.readFileSync(file, 'utf8')
  assert.match(text, /\$DSH_HOME\/sessions/)
  assert.equal(text.includes(home), false, 'TRACE.md carries the absolute DSH home')
  assert.equal(text.includes(os.homedir()), false, 'TRACE.md carries the OS home')
})

test('portableCaseText rewrites the case root, the DSH home, and the OS home', () => {
  const runDir = '/tmp/bsim-portable-case'
  const previous = process.env.DSH_HOME
  try {
    process.env.DSH_HOME = '/tmp/bsim-portable-home'
    assert.equal(portableCaseText(runDir, `${runDir}/state.json`), './state.json')
    assert.equal(portableCaseText(runDir, '/tmp/bsim-portable-home/sessions/a'), '$DSH_HOME/sessions/a')
    assert.equal(portableCaseText(runDir, path.join(os.homedir(), 'notes.md')), '~/notes.md')
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
})

test('attachSession refuses legacy, unbound, foreign, and cwd-less sessions', () => {
  const runDir = freshRun()
  const workspace = path.dirname(runDir)
  const other = path.join(workspace, 'other-run')
  fs.mkdirSync(other, { recursive: true })
  const writeLog = (id: string, events: unknown[]) => {
    const dir = path.join(workspace, 'home', 'sessions', '--group--', id)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`)
  }
  writeLog('session-legacy-0001', [{ type: 'session', id: 'session-legacy-0001', cwd: runDir }])
  writeLog('session-unbound-0001', [{ type: 'session', id: 'session-unbound-0001', cwd: workspace }])
  writeLog('session-foreign-0001', [
    { type: 'session', id: 'session-foreign-0001', cwd: workspace },
    { type: 'working-directory/change', data: { cwd: other } },
  ])
  writeLog('session-nocwd-0001', [{ type: 'session', id: 'session-nocwd-0001' }])
  withHome(path.join(workspace, 'home'), () => {
    assert.throws(() => attachSession(runDir, 'session-legacy-0001'), /legacy-cwd-is-run/)
    assert.throws(() => attachSession(runDir, 'session-unbound-0001'), /not yet bound/)
    assert.throws(() => attachSession(runDir, 'session-foreign-0001'), /working in/)
    assert.throws(() => attachSession(runDir, 'session-nocwd-0001'), /no session\.cwd/)
  })
})

test('traceRun names a legacy cwd-is-run session as the gate failure it is', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  const dir = path.join(home, 'sessions', '--group--', 'session-missing-0001')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${JSON.stringify({ type: 'session', id: 'session-missing-0001', cwd: runDir })}\n`)
  withHome(home, () => {
    const text = traceRun(runDir)
    assert.match(text, /legacy cwd-is-run/)
    assert.match(text, /trace gate rejects it/)
  })
})

test('a closed run keeps its projection when the home is gone', () => {
  // The session log lives in the DSH home, not in the run bundle. Freezing the
  // projection at close is what lets a delivered run still say what happened
  // after the home is cleared, without copying the raw log into a user project.
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir)

  const written = withHome(home, () => freezeTraceSummary(runDir))
  assert.ok(written && written.endsWith('logs/session-summary.json'), 'closing a run must freeze the projection')

  const frozen = readTraceSummary(runDir)
  assert.equal(frozen!.schema, 1)
  assert.ok(frozen!.frozen_at, 'the frozen record must say when it was taken')
  assert.ok(frozen!.source!.log, 'the frozen record must name the log it came from')
  assert.ok(frozen!.summary.counts.turns >= 1)

  // With the log still readable the live log wins and the frozen one stays quiet.
  const live = withHome(home, () => traceRun(runDir))
  assert.doesNotMatch(live, /frozen into the run/)

  // Clear the home, keep the run: the run must still answer.
  fs.rmSync(home, { recursive: true, force: true })
  const after = withHome(home, () => traceRun(runDir))
  assert.match(after, /The session log is gone\. These are the facts frozen into the run at/)
  assert.doesNotMatch(after, /symptoms unavailable/)
})

test('the trace page reports an escaping FINAL as absent instead of throwing', () => {
  const runDir = freshRun()
  fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
  const outside = path.join(path.dirname(runDir), 'outside-final.md')
  fs.writeFileSync(outside, '# FINAL\n', 'utf8')
  fs.symlinkSync(outside, path.join(runDir, 'deliverables/FINAL.md'), 'file')

  const text = traceRun(runDir)
  assert.match(text, /FINAL: absent \(leaves the case\)/)
})

test('trace gate rejects a session whose assistant/message contains only reasoning blocks', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-reasoning-'))
  const dir = path.join(home, 'sessions', '--group--', 'session-missing-0001')
  fs.mkdirSync(dir, { recursive: true })
  const events = [
    { type: 'session', id: 'session-missing-0001', agentPreset: 'lead', cwd: path.dirname(runDir) },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: 'internal reasoning only' }] } } },
    { type: 'turn/end' },
  ]
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  const result = withHome(home, () => runGate(runDir, 'trace'))
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /assistant/i)
})

test('DSH v4 turn/end with error, aborted, max-tokens, or interrupted reason fails trace and records aborted in diagnosis', () => {
  const cases = [
    {
      label: 'error',
      reason: { kind: 'error', error: { code: 'AUTH', status: 401, message: 'unauthorized' } },
      expectedOutcome: 'error',
      detailPattern: /error.*AUTH 401/,
    },
    {
      label: 'aborted',
      reason: { kind: 'aborted', reason: { kind: 'user' } },
      expectedOutcome: 'aborted',
      detailPattern: /aborted.*user/,
    },
    {
      label: 'max-tokens',
      reason: { kind: 'max-tokens' },
      expectedOutcome: 'max-tokens',
      detailPattern: /max-tokens/,
    },
    {
      label: 'interrupted',
      reason: { kind: 'interrupted' },
      expectedOutcome: 'interrupted',
      detailPattern: /interrupted/,
    },
  ]

  for (const item of cases) {
    const runDir = freshRun()
    const workspace = path.dirname(runDir)
    const home = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-v4-turn-end-${item.label}-`))
    const leadId = 'session-missing-0001'
    const dir = path.join(home, 'sessions', '--group--', leadId)
    fs.mkdirSync(dir, { recursive: true })
    const logPath = path.join(dir, 'session.v4.jsonl')
    const events = [
      { type: 'session', id: leadId, agentPreset: 'lead', cwd: workspace },
      { type: 'working-directory/change', data: { cwd: runDir } },
      { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
      { type: 'turn/start', seq: 1, time: 1000, data: { turn: 1 } },
      { type: 'llm/retry', seq: 2, time: 1500, data: { attempt: 1, reason: 'stream_disconnect' } },
      { type: 'assistant/message', seq: 3, time: 2000, data: { message: { content: [{ type: 'text', text: 'Partial output before failure' }] } } },
      { type: 'turn/end', seq: 4, time: 2500, data: { turn: 1, reason: item.reason } },
    ]
    fs.writeFileSync(logPath, `${events.map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
    writeQuickReviewChildren(home, workspace, runDir)

    const summary = summarizeSessionLog(logPath)
    assert.equal(summary.lastTurnOutcome, item.expectedOutcome, `${item.label}: lastTurnOutcome`)
    assert.equal(summary.turnEnded, false, `${item.label}: turnEnded must be false`)
    assert.equal(summary.counts.aborted, 1, `${item.label}: counts.aborted must be 1`)

    const gate = withHome(home, () => runGate(runDir, 'trace'))
    assert.equal(gate.ok, false, `${item.label}: trace gate must fail`)
    assert.match(gate.errors.join('; '), new RegExp(item.expectedOutcome))

    const diag = diagnoseRun(runDir, { home })
    assert.ok(diag.totals.aborted >= 1, `${item.label}: diagnoseRun totals.aborted must be >= 1`)
    assert.equal(diag.sessions[0]!.turnEnded, false, `${item.label}: diagnoseRun lead.turnEnded must be false`)

    const rows = withHome(home, () => traceEvents(runDir))
    const endRow = rows.find(r => r.type === 'turn/end')
    const retryRow = rows.find(r => r.type === 'llm/retry')
    assert.match(endRow?.detail ?? '', item.detailPattern, `${item.label}: turn/end timeline detail`)
    assert.match(retryRow?.detail ?? '', /attempt 1.*stream_disconnect/, `${item.label}: llm/retry timeline detail`)

    if (item.label === 'error') {
      withHome(home, () => freezeTraceSummary(runDir))
      const frozen = readTraceSummary(runDir)
      assert.equal(frozen!.summary.lastTurnOutcome, 'error')
      assert.equal(frozen!.summary.counts.aborted, 1)
    }
    fs.rmSync(home, { recursive: true, force: true })
    fs.rmSync(workspace, { recursive: true, force: true })
  }

  // Boundary: explicit DSH v4 `reason: { kind: 'completed' }` passes trace and records 0 aborted.
  const okRunDir = freshRun()
  const okWorkspace = path.dirname(okRunDir)
  const okHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-v4-turn-end-ok-'))
  const okDir = path.join(okHome, 'sessions', '--group--', 'session-missing-0001')
  fs.mkdirSync(okDir, { recursive: true })
  const okLog = path.join(okDir, 'session.v4.jsonl')
  fs.writeFileSync(okLog, `${[
    { type: 'session', id: 'session-missing-0001', agentPreset: 'lead', cwd: okWorkspace },
    { type: 'working-directory/change', data: { cwd: okRunDir } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'Done.' }] } } },
    { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
  ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
  writeQuickReviewChildren(okHome, okWorkspace, okRunDir)
  const okSummary = summarizeSessionLog(okLog)
  assert.equal(okSummary.lastTurnOutcome, 'end')
  assert.equal(okSummary.turnEnded, true)
  assert.equal(okSummary.counts.aborted, 0)
  const okGate = withHome(okHome, () => runGate(okRunDir, 'trace'))
  assert.equal(okGate.ok, true, okGate.errors.join('; '))
  const okDiag = diagnoseRun(okRunDir, { home: okHome })
  assert.equal(okDiag.totals.aborted, 0)
  fs.rmSync(okHome, { recursive: true, force: true })
  fs.rmSync(okWorkspace, { recursive: true, force: true })
})

test('trace gate rejects crashed, stalled, and zero-output child subagents instead of satisfying required roles', () => {
  const makeDecisionReview = () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-child-fail-'))
    const runDir = path.join(root, 'runs', 'case-review')
    initRun({ runDir, bpPath: bp, runType: 'decision_review' })
    withHome(undefined, () => attachSession(runDir, 'session-missing-0001'))
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-child-fail-'))
    const childIds = ['session-analyst-0001', 'session-critic-0001', 'session-panelist-0001', 'session-validator-0001']
    writeSessionLog(home, 'session-missing-0001', root, runDir, { catalogs: childIds })
    return { root, runDir, home }
  }

  const writeRawChild = (home: string, id: string, preset: string, workspace: string, runDir: string, tailEvents: unknown[]) => {
    const dir = path.join(home, 'sessions', '--group--', id)
    fs.mkdirSync(dir, { recursive: true })
    const events = [
      { type: 'session', id, agentPreset: preset, cwd: workspace, parentSession: 'session-missing-0001', origin: 'subagent', delegationDepth: 1 },
      { type: 'working-directory/change', data: { cwd: runDir } },
      ...tailEvents,
    ]
    fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
  }

  // Case A: all 4 children crash with DSH v4 error turn/end and zero assistant output.
  const crashed = makeDecisionReview()
  try {
    for (const preset of ['analyst', 'critic', 'panelist', 'validator']) {
      writeRawChild(crashed.home, `session-${preset}-0001`, preset, crashed.root, crashed.runDir, [
        { type: 'turn/start', data: { turn: 1 } },
        { type: 'turn/end', data: { turn: 1, reason: { kind: 'error', error: { code: 'AUTH', status: 401 } } } },
      ])
    }
    const res = withHome(crashed.home, () => runGate(crashed.runDir, 'trace'))
    assert.equal(res.ok, false, 'crashed child subagents must fail trace gate')
    const joined = res.errors.join('; ')
    assert.match(joined, /session-analyst-0001.*error/)
    assert.match(joined, /full run missing analyst child/)
    assert.match(joined, /full run missing validator child/)
  } finally {
    fs.rmSync(crashed.home, { recursive: true, force: true })
    fs.rmSync(crashed.root, { recursive: true, force: true })
  }

  // Case B: analyst stalls permanently with no turn/end while the other 3 complete normally.
  const stalled = makeDecisionReview()
  try {
    writeRawChild(stalled.home, 'session-analyst-0001', 'analyst', stalled.root, stalled.runDir, [
      { type: 'turn/start', data: { turn: 1 } },
      { type: 'step/start', data: { turn: 1, step: 1 } },
    ])
    for (const preset of ['critic', 'panelist', 'validator']) {
      writeRawChild(stalled.home, `session-${preset}-0001`, preset, stalled.root, stalled.runDir, [
        { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: `${preset} done` }] } } },
        { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
      ])
    }
    for (const extra of ['session-panelist-0002', 'session-panelist-0003']) {
      appendCatalogEntry(stalled.home, 'session-missing-0001', extra)
      writeRawChild(stalled.home, extra, 'panelist', stalled.root, stalled.runDir, [
        { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'panelist done' }] } } },
        { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
      ])
    }
    const res = withHome(stalled.home, () => runGate(stalled.runDir, 'trace'))
    assert.equal(res.ok, false, 'stalled child subagent must fail trace gate')
    const joined = res.errors.join('; ')
    assert.match(joined, /session-analyst-0001.*no completed turn\/end/)
    assert.match(joined, /full run missing analyst child/)

    // Case C: analyst completes turn/end with reasoning-only (zero visible output).
    writeRawChild(stalled.home, 'session-analyst-0001', 'analyst', stalled.root, stalled.runDir, [
      { type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: 'hidden' }] } } },
      { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
    ])
    const zeroOut = withHome(stalled.home, () => runGate(stalled.runDir, 'trace'))
    assert.equal(zeroOut.ok, false, 'zero-output child subagent must fail trace gate')
    assert.match(zeroOut.errors.join('; '), /session-analyst-0001.*no assistant message/)
    assert.match(zeroOut.errors.join('; '), /full run missing analyst child/)

    // Boundary: when analyst finishes with visible output + completed turn/end, trace gate passes.
    writeRawChild(stalled.home, 'session-analyst-0001', 'analyst', stalled.root, stalled.runDir, [
      { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'analyst done' }] } } },
      { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
    ])
    const ok = withHome(stalled.home, () => runGate(stalled.runDir, 'trace'))
    assert.equal(ok.ok, true, ok.errors.join('; '))
  } finally {
    fs.rmSync(stalled.home, { recursive: true, force: true })
    fs.rmSync(stalled.root, { recursive: true, force: true })
  }
})

test('traceRun renders active goal details and findWorkspaceSessions skips corrupt logs safely', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-goal-'))
  try {
    writeSessionLog(home, 'session-missing-0001', path.dirname(runDir), runDir, {
      goal: { phase: 'complete', objective: 'Deliver governed decision brief', roundsStarted: 1, maxGoalRounds: 4 },
    })
    const text = withHome(home, () => traceRun(runDir))
    assert.match(text, /- objective: Deliver governed decision brief/)
    assert.match(text, /- phase: complete/)
    assert.match(text, /- rounds: \d+\/4/)

    const badZstdDir = path.join(home, 'sessions', '--grp--', 'session-corrupt-zstd-1')
    fs.mkdirSync(badZstdDir, { recursive: true })
    fs.writeFileSync(path.join(badZstdDir, 'session.v4.jsonl.zstd'), 'not-zstd')

    const badPermDir = path.join(home, 'sessions', '--grp--', 'session-unreadable-1')
    fs.mkdirSync(badPermDir, { recursive: true })
    const badPermLog = path.join(badPermDir, 'session.v4.jsonl')
    fs.writeFileSync(badPermLog, '{"type":"session"}\n', 'utf8')
    const nonRoot = process.platform !== 'win32' && typeof process.getuid === 'function' && process.getuid() !== 0
    if (nonRoot) fs.chmodSync(badPermLog, 0o000)
    try {
      const found = withHome(home, () => findWorkspaceSessions(runDir, { includeUnreadable: true }))
      assert.ok(found.some(entry => entry.id === 'session-missing-0001'))
      assert.equal(found.some(entry => entry.id === 'session-corrupt-zstd-1'), false)
      const hidden = withHome(home, () => findWorkspaceSessions(runDir))
      assert.ok(hidden.some(entry => entry.id === 'session-missing-0001'))
    } finally {
      if (nonRoot) fs.chmodSync(badPermLog, 0o644)
    }

    const origReaddir = fs.readdirSync
    const eioGroup = path.join(home, 'sessions', '--eio--')
    fs.mkdirSync(eioGroup, { recursive: true })
    Object.assign(fs, {
      readdirSync: (target: fs.PathLike, ...args: unknown[]) => {
        if (String(target) === eioGroup) throw Object.assign(new Error('EIO'), { code: 'EIO' })
        return Reflect.apply(origReaddir, fs, [target, ...args]) as string[]
      },
    })
    try {
      assert.throws(() => withHome(home, () => findWorkspaceSessions(runDir)), /EIO/)
    } finally {
      Object.assign(fs, { readdirSync: origReaddir })
    }

    const decFile = path.join(runDir, 'decisions', 'DECISIONS.md')
    const decText = fs.readFileSync(decFile, 'utf8')
    fs.rmSync(decFile)
    fs.mkdirSync(decFile, { recursive: true })
    try {
      assert.throws(() => withHome(home, () => traceRun(runDir)), /is a directory, not a regular file/)
    } finally {
      fs.rmSync(decFile, { recursive: true, force: true })
      fs.writeFileSync(decFile, decText, 'utf8')
    }
  } finally {
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('trace gate rejects catalogued child with unreadable or missing log', async () => {
  const leadId = 'session-lead-0001'
  const analystId = 'session-analyst-0001'
  const criticId = 'session-critic-0001'
  const TOOLS = ['ask_user_question', 'present', 'analyst', 'critic', 'panelist', 'validator'].map(name => ({ name }))

  type Extra = { id: string; kind: 'healthy' | 'empty-dir' | 'corrupt-zstd' | 'chmod000' | 'unknown-preset' }

  function leadEvents(catalogs: string[]): unknown[] {
    return [
      { type: 'session', id: leadId, agentPreset: 'lead', cwd: '' },
      ...catalogs.map(childId => ({ type: 'subagent/catalog', data: { version: 0, childId, childCreatedAt: 1, mode: 'one-shot' } })),
      { type: 'request/header', data: { header: { tools: TOOLS } } },
      { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'OK' }] } } },
      { type: 'turn/end' },
    ]
  }

  function childEvents(id: string, preset: string): unknown[] {
    return [
      { type: 'session', id, agentPreset: preset, cwd: '', parentSession: leadId, origin: 'subagent', delegationDepth: 1 },
      { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: `${preset} done` }] } } },
      { type: 'turn/end' },
    ]
  }

  function fillPaths(events: unknown[], workspace: string, runDir: string): string {
    const out = events.map((event) => {
      const rec = event as Record<string, unknown>
      if (rec.type === 'session') return { ...rec, cwd: workspace }
      return rec
    })
    // insert the working-directory binding right after the header event
    out.splice(1, 0, { type: 'working-directory/change', data: { cwd: runDir } })
    return `${out.map(event => JSON.stringify(event)).join('\n')}\n`
  }

  function sessionDir(home: string, id: string): string {
    return path.join(home, 'sessions', '--group--', id)
  }

  function seed(extras: Extra[]): { root: string; runDir: string; home: string } {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r4-gates3-trace-'))
    const runDir = path.join(root, 'runs', 'case-trace')
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r4-gates3-home-'))
    initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Should we launch the pilot?', language: 'en' })
    // Link while no DSH_HOME is configured (same pattern as the existing trace tests).
    withHome(undefined, () => attachSession(runDir, leadId))
    const workspace = root
    const allChildIds = [analystId, criticId, ...extras.map(e => e.id)]
    const leadDir = sessionDir(home, leadId)
    fs.mkdirSync(leadDir, { recursive: true })
    fs.writeFileSync(path.join(leadDir, 'session.v4.jsonl'), fillPaths(leadEvents(allChildIds), workspace, runDir))
    for (const [id, preset] of [[analystId, 'analyst'], [criticId, 'critic']] as const) {
      const dir = sessionDir(home, id)
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), fillPaths(childEvents(id, preset), workspace, runDir))
    }
    for (const extra of extras) {
      const dir = sessionDir(home, extra.id)
      fs.mkdirSync(dir, { recursive: true })
      if (extra.kind === 'empty-dir') continue
      if (extra.kind === 'corrupt-zstd') {
        fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'), Buffer.from('not a zstd frame\n'))
      } else if (extra.kind === 'chmod000') {
        const file = path.join(dir, 'session.v4.jsonl')
        fs.writeFileSync(file, fillPaths(childEvents(extra.id, 'analyst'), workspace, runDir))
        fs.chmodSync(file, 0o000)
      } else {
        const preset = extra.kind === 'unknown-preset' ? 'mystery' : 'analyst'
        fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), fillPaths(childEvents(extra.id, preset), workspace, runDir))
      }
    }
    return { root, runDir, home }
  }

  function show(label: string, seeded: { root: string; runDir: string; home: string }): void {
    const res = withHome(seeded.home, () => runGate(seeded.runDir, 'trace'))
    console.log(JSON.stringify({ label, ok: res.ok, errors: res.errors, note: res.note, legacy: res.legacy }))
  }

  const base = seed([])
  show('baseline healthy analyst+critic', base)

  const unknown = seed([{ id: 'session-extra-0001', kind: 'unknown-preset' }])
  show('control: healthy child with unknown preset', unknown)

  const empty = seed([{ id: 'session-extra-0001', kind: 'empty-dir' }])
  show('catalogued child, session dir with NO log file', empty)

  const corrupt = seed([{ id: 'session-extra-0001', kind: 'corrupt-zstd' }])
  show('catalogued child, corrupt zstd log', corrupt)

  const chmod = seed([{ id: 'session-extra-0001', kind: 'chmod000' }])
  show('catalogued child, chmod 000 log', chmod)

  const extraDir = sessionDir(corrupt.home, 'session-extra-0001')
  console.log(JSON.stringify({ label: 'corrupt child on disk', dir: extraDir, files: fs.readdirSync(extraDir) }))
  for (const [label, seeded] of [['empty', empty], ['corrupt', corrupt], ['chmod', chmod]] as const) {
    const check = withHome(seeded.home, () => runGate(seeded.runDir, 'trace'))
    assert.equal(check.ok, false, `${label} unreadable child must fail`)
    assert.match(check.errors.join('; '), /session-extra-0001.*unavailable/)
  }
})

test('a frozen trace summary with a malformed shape is rejected instead of throwing', () => {
  const runDir = freshRun()
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'logs/session-summary.json'), JSON.stringify({ schema: 1, frozen_at: 'x', summary: {} }))
  assert.equal(readTraceSummary(runDir), null)
  assert.doesNotThrow(() => traceRun(runDir))
})
