import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { appendAskReceipt, makeAskReceipt } from '../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import { mutateState, readState } from '../../packages/bizsim-pack/src/lib/state.ts'
import {
  CLI,
  advanceViaCli,
  bsim,
  cachedCliTemplate,
  initViaCli,
  reviewedViaCli,
  runCliInProcess,
  seedReviewed,
  syncEvidenceHeaders,
  workspaceOf,
  writeAssessment,
  writeBasis,
  writeFinal,
  writePanel,
  writePevLane,
  writeScenarios,
} from '../helpers/run.ts'

/** The init, trace facts, and simulated state rows these assertions read. */
interface InitJson {
  run_id: string
  phase: string
  revision: number
}

interface TraceFacts {
  summary: { counts: { turns: number }; agentPreset: string }
}

interface CwdJson {
  cwdMismatch: boolean
}

/** One `trace --orphans --json` row and its summary. */
interface OrphanRow {
  id: string
  mtime: string
}

interface TraceOrphansReport {
  linked_session_id: string
  count: number
  orphans: OrphanRow[]
}

function tempRun(type = 'quick_review') {
  return initViaCli(type)
}

function advance(runDir: string, phases: string[]) {
  return advanceViaCli(runDir, phases)
}

function simulatedStressRun() {
  return cachedCliTemplate('surface:simulated-stress', () => {
    const runDir = initViaCli('stress_test', { seed: true })
    return advanceViaCli(runDir, ['framed', 'basis', 'simulated'])
  })
}

test('help lists every command', () => {
  const { status, stdout } = bsim(['--help'])
  assert.equal(status, 0)
  for (const name of ['init', 'status', 'check', 'brief', 'diff', 'method', 'methods', 'advance', 'decide', 'session', 'feedback', 'journal', 'trace', 'publish']) {
    assert.match(stdout, new RegExp(`bsim ${name} `))
  }
  assert.match(stdout, /bsim setup \[--home <dir>\]/)
  assert.doesNotMatch(stdout, /Checkers are read-only/)
  assert.match(stdout, /failing checks append to logs\/checks\.md under the run lock/)
})

test('diff help and flag validation are pinned', async () => {
  const help = await runCliInProcess(['diff', '--help'])
  assert.equal(help.status, 0)
  assert.match(help.stdout, /bsim diff <runDir>/)
  const badFlag = await runCliInProcess(['diff', tempRun(), '--bogus'])
  assert.equal(badFlag.status, 2)
  assert.match(badFlag.stderr, /unknown flag/i)
})

test('status prints the run state and regenerates CURRENT', () => {
  const runDir = tempRun()
  const result = bsim(['status', runDir])
  assert.equal(result.status, 0, result.stderr)
  const parsed = JSON.parse(result.stdout) as TraceFacts & { run_id?: string; phase?: string; revision?: number }
  assert.equal(parsed.run_id, path.basename(runDir))
  assert.equal(parsed.phase, 'intake')
  assert.equal(parsed.revision, 0)
  assert.match(fs.readFileSync(path.join(runDir, 'CURRENT.md'), 'utf8'), /- phase: intake/)
})

test('check requires --gate and never prints a bare PASS', () => {
  const runDir = tempRun()
  const missing = bsim(['check', runDir])
  assert.equal(missing.status, 2, 'a missing gate flag is a usage error')
  assert.equal(/\bPASS\b/.test(missing.stdout), false)
  assert.match(`${missing.stderr}${missing.stdout}`, /--gate/)
})

test('check --gate all on a blank run reports FAIL', () => {
  const runDir = tempRun()
  const result = bsim(['check', runDir, '--gate', 'all'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /^FAIL all/m)
  assert.match(result.stdout, /basis|assessment|scenario/)
})

test('a failing check appends an audit row and touches no state; a pass stays silent', () => {
  const runDir = tempRun()
  const before = {
    state: fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'),
    current: fs.readFileSync(path.join(runDir, 'CURRENT.md'), 'utf8'),
  }
  const failed = bsim(['check', runDir, '--gate', 'panel'])
  assert.equal(failed.status, 1)
  const checks = fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8')
  assert.match(checks, /\| check:panel \| FAIL \|/)
  assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), before.state)
  assert.equal(fs.readFileSync(path.join(runDir, 'CURRENT.md'), 'utf8'), before.current)

  const passed = bsim(['check', runDir, '--gate', 'structure'])
  assert.equal(passed.status, 0)
  assert.equal(fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8'), checks, 'a passing check appends nothing')
})

test('advance blocks a blank Basis, then accepts a filled run', () => {
  const runDir = tempRun()
  assert.equal(readState(runDir).phase, 'intake')
  assert.equal(bsim(['check', runDir, '--gate', 'structure']).status, 0)

  advance(runDir, ['framed', 'basis'])

  const blocked = bsim(['advance', runDir, '--to', 'simulated'])
  assert.equal(blocked.status, 2)
  assert.match(blocked.stderr, /gates failed \[basis/)
  assert.equal(readState(runDir).phase, 'basis')

  writeBasis(runDir)
  advance(runDir, ['simulated'])

  const needsAssessment = bsim(['advance', runDir, '--to', 'reviewed'])
  assert.equal(needsAssessment.status, 2)
  assert.match(needsAssessment.stderr, /assessment/)

  writeScenarios(runDir)
  writeAssessment(runDir)
  advance(runDir, ['reviewed'])
  assert.match(readState(runDir).basis_digest ?? '', /^[a-f0-9]{64}$/)
})

// The no-FINAL close refusal lives in tests/cli/lifecycle.e2e.ts
// ("reviewed without FINAL stays reviewed"); this is the distinct case where
// FINAL exists but the H2 disposition row does not.
test('FINAL without a candidate_disposition row still cannot close', async () => {
  const runDir = reviewedViaCli('quick_review')
  writeFinal(runDir)

  const withoutDisposition = await runCliInProcess(['advance', runDir, '--to', 'closed'])
  assert.equal(withoutDisposition.status, 2)
  assert.match(withoutDisposition.stderr, /candidate_disposition|H2/)
  assert.equal(readState(runDir).phase, 'reviewed')
})

test('a hand-edited state.json is caught by the structure gate', async () => {
  const runDir = tempRun()
  seedReviewed(runDir)
  const before = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')
  const state = JSON.parse(before) as InitJson
  state.phase = 'simulated'
  fs.writeFileSync(path.join(runDir, 'state.json'), `${JSON.stringify(state, null, 2)}\n`, 'utf8')

  const result = await runCliInProcess(['check', runDir, '--gate', 'structure'])
  assert.equal(result.status, 1)
  const text = result.stdout
  assert.match(text, /CURRENT\.md is not derived from state\.json/)
  assert.match(text, /basis_digest missing after simulated/)
  // The check observes the tamper; it never rewrites state to hide it.
  assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), `${JSON.stringify(state, null, 2)}\n`)
  assert.notEqual(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), before)
})

test('advance refuses a phase jump and leaves state unchanged', async () => {
  const runDir = tempRun()
  const before = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')
  const result = await runCliInProcess(['advance', runDir, '--to', 'closed'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /illegal transition/)
  assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), before)
  assert.equal(readState(runDir).phase, 'intake')
})

test('stress_test cannot reach reviewed without panel and PEV', async () => {
  const runDir = simulatedStressRun()

  const blocked = await runCliInProcess(['advance', runDir, '--to', 'reviewed'])
  assert.equal(blocked.status, 2)
  assert.match(blocked.stderr, /panel/)
  assert.match(blocked.stderr, /pev/)
  assert.equal(readState(runDir).phase, 'simulated')

  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  syncEvidenceHeaders(runDir)
  assert.equal((await runCliInProcess(['advance', runDir, '--to', 'reviewed'])).status, 0)

  writePevLane(runDir, 'pev/a', 2, 'fail')
  const regressed = await runCliInProcess(['advance', runDir, '--to', 'closed'])
  assert.equal(regressed.status, 2)
  assert.match(regressed.stderr, /pev/)
  assert.equal(readState(runDir).phase, 'reviewed')
})

test('decide records who supplied the decision', async () => {
  const runDir = tempRun()
  const file = path.join(runDir, 'decisions/DECISIONS.md')

  const operator = await runCliInProcess(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator'])
  assert.equal(operator.status, 0)
  assert.match(fs.readFileSync(file, 'utf8'), /\| operator \|/)

  const before = fs.readFileSync(file, 'utf8')
  const robot = await runCliInProcess(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'robot'])
  assert.equal(robot.status, 2, 'an unknown owner is a usage error')
  assert.match(robot.stderr, /unknown decision owner/)
  assert.equal(fs.readFileSync(file, 'utf8'), before, 'a rejected decision must not be recorded')

  appendAskReceipt(runDir, makeAskReceipt({ sessionId: 'session-surf-human', callId: 'call-surf-human', source: 'tools_result', answerCount: 1 }))
  const human = await runCliInProcess(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human', '--call-id', 'call-surf-human'])
  assert.equal(human.status, 0)
  assert.match(fs.readFileSync(file, 'utf8'), /\| user \|/)
})

test('session link, feedback, trace, and the trace gate are wired', async () => {
  const runDir = tempRun()

  const session = await runCliInProcess(['session', runDir, '--id', 'session-test-1234'], { DSH_HOME: '' })
  assert.equal(session.status, 0)
  assert.equal(readState(runDir).session_id, 'session-test-1234')

  const stolen = await runCliInProcess(['session', runDir, '--id', 'session-other-5678'], { DSH_HOME: '' })
  assert.notEqual(stolen.status, 0, 'a different session must not replace the owner')
  assert.match(stolen.stderr, /already linked to session-test-1234/)
  assert.equal(readState(runDir).session_id, 'session-test-1234')

  const linkedRevision = readState(runDir).revision
  const repeat = await runCliInProcess(['session', runDir, '--id', 'session-test-1234'], { DSH_HOME: '' })
  assert.equal(repeat.status, 0, repeat.stderr)
  assert.equal(readState(runDir).session_id, 'session-test-1234')
  assert.equal(readState(runDir).revision, linkedRevision, 'repeating the same id is a no-op')

  const feedback = await runCliInProcess(['feedback', runDir, '--text', 'The churn assumption needs a source.', '--source', 'human', '--disposition', 'deferred'])
  assert.equal(feedback.status, 0)
  const ledger = fs.readFileSync(path.join(runDir, 'human/FEEDBACK.md'), 'utf8')
  assert.match(ledger, /churn assumption/)
  assert.match(ledger, /session-test-1234/)

  const trace = await runCliInProcess(['trace', runDir])
  assert.equal(trace.status, 0)
  assert.match(trace.stdout, /# TRACE/)
  assert.match(trace.stdout, /session-test-1234/)
  assert.match(trace.stdout, /churn assumption/)
  assert.match(trace.stdout, /Execution symptoms/)

  const home = path.join(path.dirname(runDir), 'home')
  const sessionDir = path.join(home, 'sessions', '--test-group--', 'session-test-1234')
  fs.mkdirSync(sessionDir, { recursive: true })
  const events = [
    { type: 'session', id: 'session-test-1234', agentPreset: 'lead', cwd: workspaceOf(runDir) },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'subagent/catalog', data: { version: 0, childId: 'session-analyst-1234', childCreatedAt: 1, mode: 'one-shot', label: 'analyst' } },
    { type: 'subagent/catalog', data: { version: 0, childId: 'session-critic-1234', childCreatedAt: 2, mode: 'one-shot', label: 'critic' } },
    { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
    { type: 'assistant/message', time: '2026-10-22T10:00:00.000Z', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'OK' }] } } },
    { type: 'turn/end', time: '2026-10-22T10:00:01.000Z' },
  ]
  fs.writeFileSync(path.join(sessionDir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')

  for (const [childId, preset] of [['session-analyst-1234', 'analyst'], ['session-critic-1234', 'critic']] as [string, string][]) {
    const childDir = path.join(home, 'sessions', '--test-group--', childId)
    fs.mkdirSync(childDir, { recursive: true })
    const childEvents = [
      { type: 'session', id: childId, agentPreset: preset, cwd: workspaceOf(runDir), parentSession: 'session-test-1234', origin: 'subagent', delegationDepth: 1 },
      { type: 'working-directory/change', data: { cwd: runDir } },
      { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'child done' }] } } },
      { type: 'turn/end' },
    ]
    fs.writeFileSync(path.join(childDir, 'session.v4.jsonl'), `${childEvents.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  }

  const checked = await runCliInProcess(['check', runDir, '--gate', 'trace'], { DSH_HOME: home })
  assert.equal(checked.status, 0, checked.stdout + checked.stderr)
  assert.match(checked.stdout, /PASS trace/)

  const facts = await runCliInProcess(['trace', runDir, '--json'], { DSH_HOME: home })
  assert.equal(facts.status, 0, facts.stderr)
  const parsed = JSON.parse(facts.stdout) as TraceFacts
  assert.equal(parsed.summary.counts.turns, 1)
  assert.equal(parsed.summary.agentPreset, 'lead')

  const timeline = await runCliInProcess(['trace', runDir, '--events'], { DSH_HOME: home })
  assert.equal(timeline.status, 0, timeline.stderr)
  assert.match(timeline.stdout, /assistant\/message/)
  assert.match(timeline.stdout, /turn\/end/)
  assert.match(timeline.stdout, /^2026-10-22T10:00:00\.000Z assistant\/message/m, 'the timeline carries full ISO instants, not bare times')

  const emptyHome = await runCliInProcess(['check', runDir, '--gate', 'trace'], { DSH_HOME: path.join(path.dirname(runDir), 'empty-home') })
  assert.equal(emptyHome.status, 1)
  assert.match(emptyHome.stdout, /FAIL trace/)
})

test('trace --orphans lists workspace sessions the run does not link', async () => {
  const runDir = tempRun()
  await runCliInProcess(['session', runDir, '--id', 'session-orph-0001'], { DSH_HOME: '' })
  const home = path.join(path.dirname(runDir), 'orphans-home')
  for (const [id, cwd] of [
    ['session-orph-0001', runDir],
    ['session-orph-0002', runDir],
    ['session-orph-0003', path.join(path.dirname(runDir), 'other-run')],
  ] as [string, string][]) {
    const dir = path.join(home, 'sessions', '--group--', id)
    fs.mkdirSync(dir, { recursive: true })
    const events = [
      { type: 'session', id, agentPreset: 'lead', cwd },
      { type: 'turn/end' },
    ]
    fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  }

  const result = await runCliInProcess(['trace', runDir, '--orphans'], { DSH_HOME: home })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /^session-orph-0002  /m)
  assert.doesNotMatch(result.stdout, /session-orph-0003/)
  assert.match(result.stdout, /the run links session-orph-0001/, 'the summary names the linked session')

  const json = await runCliInProcess(['trace', runDir, '--orphans', '--json'], { DSH_HOME: home })
  assert.equal(json.status, 0, json.stderr)
  const report = JSON.parse(json.stdout) as TraceOrphansReport
  assert.equal(report.linked_session_id, 'session-orph-0001')
  assert.equal(report.count, 1)
  assert.deepEqual(report.orphans.map(row => row.id), ['session-orph-0002'])
  const firstOrphan = report.orphans[0]
  assert.ok(firstOrphan, 'the orphan report must carry the unlinked session')
  assert.match(firstOrphan.mtime, /^\d{4}-\d{2}-\d{2}T/)

  const noHome = await runCliInProcess(['trace', runDir, '--orphans'], { DSH_HOME: '' })
  assert.equal(noHome.status, 2)
  assert.match(noHome.stderr, /DSH_HOME/)
})

test('trace gate rejects a log without a completed assistant turn', async () => {
  const runDir = tempRun()
  await runCliInProcess(['session', runDir, '--id', 'session-test-9999'], { DSH_HOME: '' })
  const home = path.join(path.dirname(runDir), 'home')
  const sessionDir = path.join(home, 'sessions', '--test-group--', 'session-test-9999')
  fs.mkdirSync(sessionDir, { recursive: true })
  const events = [
    { type: 'session', id: 'session-test-9999', agentPreset: 'lead', cwd: runDir },
    { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
  ]
  fs.writeFileSync(path.join(sessionDir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')

  const result = await runCliInProcess(['check', runDir, '--gate', 'trace'], { DSH_HOME: home })
  assert.equal(result.status, 1)
  assert.match(result.stdout, /turn\/end/)
})


test('two concurrent decide calls get distinct ids', async () => {
  const runDir = tempRun()
  const run = () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, 'decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer | string) => { stdout += String(chunk) })
    child.stderr.on('data', (chunk: Buffer | string) => { stderr += String(chunk) })
    child.on('error', reject)
    child.on('close', (code) => { if (code === 0) resolve(stdout.trim()); else reject(new Error(`${code}: ${stderr}`)) })
  })

  const ids = await Promise.all([run(), run()])
  assert.equal(new Set(ids).size, 2, `expected two ids, got ${ids.join(',')}`)
  const rows = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
    .split('\n')
    .filter(line => /^\|\s*DEC-\d+/.test(line))
  assert.equal(rows.length, 2)
  assert.equal(fs.existsSync(path.join(runDir, '.bsim.lock')), false)
})

test('the CLI rejects a missing value and an unknown flag', async () => {
  const runDir = tempRun()

  const missingOption = await runCliInProcess(['decide', runDir, '--type', 'frame_run', '--owner', 'operator'])
  assert.equal(missingOption.status, 2)
  assert.match(missingOption.stderr, /missing --option/)

  const unknownFlag = await runCliInProcess(['status', runDir, '--bogus'])
  assert.equal(unknownFlag.status, 2)
  assert.match(unknownFlag.stderr, /unknown flag/)

  const sibling = path.join(path.dirname(runDir), 'second')
  fs.mkdirSync(sibling, { recursive: true })
  const missingBp = await runCliInProcess(['init', '--workspace', sibling, '--type', 'quick_review'])
  assert.equal(missingBp.status, 2)
  assert.match(missingBp.stderr, /missing --bp/)
  assert.equal(fs.existsSync(path.join(sibling, 'runs')), false, 'a rejected init must not create the run set')

  const ledger = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
  assert.equal(/undefined/.test(ledger), false, 'a rejected decide must not write a row')
})

test('decide and feedback reject values outside their enums', async () => {
  const runDir = tempRun()
  const decisions = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')

  const badType = await runCliInProcess(['decide', runDir, '--type', 'robot_decision', '--option', 'x', '--owner', 'operator'])
  assert.equal(badType.status, 2)
  assert.match(badType.stderr, /unknown decision type/)
  assert.equal(fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8'), decisions)

  const badSource = await runCliInProcess(['feedback', runDir, '--text', 'x', '--source', 'robot'])
  assert.equal(badSource.status, 2)
  assert.match(badSource.stderr, /unknown feedback source/)

  const badDisposition = await runCliInProcess(['feedback', runDir, '--text', 'x', '--disposition', 'banana'])
  assert.equal(badDisposition.status, 2)
  assert.match(badDisposition.stderr, /unknown feedback disposition/)
  assert.doesNotMatch(fs.readFileSync(path.join(runDir, 'human/FEEDBACK.md'), 'utf8'), /banana/)
})

test('a candidate_disposition at intake is rejected and seeds no H2 row', async () => {
  const runDir = tempRun()
  const before = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
  const result = await runCliInProcess(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /recorded at reviewed or validated/)
  assert.equal(fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8'), before)
})

test('a closed run rejects a new decision and keeps its status', async () => {
  const runDir = tempRun()
  mutateState(runDir, (state) => {
    state.phase = 'closed'
    state.status = 'accepted_working_view'
  })
  const result = await runCliInProcess(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /closed run/)
  assert.equal(readState(runDir).status, 'accepted_working_view')
})

test('status warns when the run manual drifts from the pack', async () => {
  const runDir = tempRun()
  fs.appendFileSync(path.join(runDir, 'AGENTS.md'), '\nold rule\n')
  const result = await runCliInProcess(['status', runDir])
  assert.equal(result.status, 0)
  assert.match(result.stderr, /run manual does not match the pack/)
})

test('a failed check on a missing run leaves no directory', async () => {
  const runDir = tempRun()
  const missing = path.join(path.dirname(runDir), 'typo-run')
  const result = await runCliInProcess(['check', missing, '--gate', 'structure'])
  assert.equal(result.status, 1)
  assert.equal(fs.existsSync(missing), false, 'a checker must not create a run-shaped path to audit a typo')
})

test('a gate that hits a directory artifact is a data FAIL with an audit row', async () => {
  const runDir = tempRun()
  const basis = path.join(runDir, 'basis/BASIS.md')
  fs.mkdirSync(basis)
  const result = await runCliInProcess(['check', runDir, '--gate', 'basis'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /^FAIL basis/m)
  assert.match(result.stdout, /is a directory, not a regular file/)
  assert.ok(!/gate crashed|EISDIR/.test(result.stdout), 'no internal errno or crash prefix')
  const checks = fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8')
  assert.match(checks, /\| check:basis \| FAIL \|/)
})

function sessionEvents(id: string, cwd: string | undefined, turn = 'turn/end') {
  const header: { type: string; id: string; agentPreset: string; cwd?: string } = { type: 'session', id, agentPreset: 'lead' }
  if (cwd !== undefined) header.cwd = cwd
  return [
    header,
    { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
    { type: 'assistant/message', time: '2026-10-22T10:00:00.000Z', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'OK' }] } } },
    { type: turn, time: '2026-10-22T10:00:01.000Z' },
  ]
}

function writeSessionLog(home: string, id: string, events: unknown[]): void {
  const dir = path.join(home, 'sessions', '--group--', id)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
}

test('trace gate rejects a failed last turn and a missing cwd', async () => {
  const runDir = tempRun()
  const home = path.join(path.dirname(runDir), 'home-trace-fail')
  await runCliInProcess(['session', runDir, '--id', 'session-fail-0001'], { DSH_HOME: '' })
  writeSessionLog(home, 'session-fail-0001', sessionEvents('session-fail-0001', runDir, 'turn/failed'))
  const failed = await runCliInProcess(['check', runDir, '--gate', 'trace'], { DSH_HOME: home })
  assert.equal(failed.status, 1)
  assert.match(failed.stdout, /last turn ended as failed/)

  writeSessionLog(home, 'session-fail-0001', sessionEvents('session-fail-0001', undefined, 'turn/end'))
  const noCwd = await runCliInProcess(['check', runDir, '--gate', 'trace'], { DSH_HOME: home })
  assert.equal(noCwd.status, 1)
  assert.match(noCwd.stdout, /has no session\.cwd/)
})

test('session refuses to link a log it cannot find when DSH_HOME is set', async () => {
  const runDir = tempRun()
  const home = path.join(path.dirname(runDir), 'empty-home')
  fs.mkdirSync(path.join(home, 'sessions'), { recursive: true })
  const result = await runCliInProcess(['session', runDir, '--id', 'session-missing-0001'], { DSH_HOME: home })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /refusing to link an unverified session/)
  assert.equal(readState(runDir).session_id, null)
})

test('a 0.3.0 workspace-root/change session binds through bsim session and passes the trace gate', async () => {
  const runDir = tempRun()
  const workspace = path.dirname(path.dirname(runDir))
  const home = path.join(workspace, 'home-0300')
  const leadId = 'session-root-0001'
  const analystId = 'session-analyst-0300'
  const criticId = 'session-critic-0300'

  const leadEvents: unknown[] = sessionEvents(leadId, workspace)
  leadEvents.splice(1, 0, { type: 'workspace-root/change', data: { cwd: runDir } }, {
    type: 'subagent/catalog',
    data: { version: 0, childId: analystId, childCreatedAt: 1, mode: 'one-shot' },
  }, {
    type: 'subagent/catalog',
    data: { version: 0, childId: criticId, childCreatedAt: 1, mode: 'one-shot' },
  })
  writeSessionLog(home, leadId, leadEvents)

  const childEvents = (id: string, preset: string) => [
    {
      type: 'session', id, agentPreset: preset, cwd: workspace,
      parentSession: leadId, origin: 'subagent', delegationDepth: 1,
    },
    { type: 'workspace-root/change', data: { cwd: runDir } },
    { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'OK' }] } } },
    { type: 'turn/end' },
  ]
  writeSessionLog(home, analystId, childEvents(analystId, 'analyst'))
  writeSessionLog(home, criticId, childEvents(criticId, 'critic'))

  const linked = await runCliInProcess(['session', runDir, '--id', leadId], { DSH_HOME: home })
  assert.equal(linked.status, 0, linked.stderr)
  assert.equal(readState(runDir).session_id, leadId)
  const gate = await runCliInProcess(['check', runDir, '--gate', 'trace'], { DSH_HOME: home })
  assert.equal(gate.status, 0, gate.stdout + gate.stderr)
})

test('trace warns when its session belongs to another run', async () => {
  const runDir = tempRun()
  const home = path.join(path.dirname(runDir), 'home-mismatch')
  const other = path.join(path.dirname(runDir), 'other-run')
  fs.mkdirSync(other, { recursive: true })
  writeSessionLog(home, 'session-other-0001', sessionEvents('session-other-0001', other))
  await runCliInProcess(['session', runDir, '--id', 'session-other-0001'], { DSH_HOME: '' })

  const text = await runCliInProcess(['trace', runDir], { DSH_HOME: home })
  assert.equal(text.status, 0, text.stderr)
  assert.match(text.stdout, /WARNING: this session belongs to/)
  assert.match(text.stdout, /NOT this run's/)

  const json = JSON.parse((await runCliInProcess(['trace', runDir, '--json'], { DSH_HOME: home })).stdout) as CwdJson
  assert.equal(json.cwdMismatch, true)

  const events = await runCliInProcess(['trace', runDir, '--events'], { DSH_HOME: home })
  assert.equal(events.status, 0)
  assert.match(events.stderr, /NOT this run's/)
})

test('trace --events names a missing DSH_HOME instead of an empty replay', async () => {
  const runDir = tempRun()
  await runCliInProcess(['session', runDir, '--id', 'session-unset-0001'], { DSH_HOME: '' })
  const result = await runCliInProcess(['trace', runDir, '--events'], { DSH_HOME: '' })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /DSH_HOME is unset/)
})

test('block refuses closed, blocked, and superseded runs', async () => {
  const runDir = tempRun()
  assert.equal((await runCliInProcess(['block', runDir, '--reason', 'need a human'])).status, 0)
  mutateState(runDir, (state) => { state.status = 'blocked' })
  const again = await runCliInProcess(['block', runDir, '--reason', 'again'])
  assert.equal(again.status, 2)
  assert.match(again.stderr, /already blocked/)
  mutateState(runDir, (state) => { state.phase = 'closed' })
  assert.match((await runCliInProcess(['block', runDir, '--reason', 'x'])).stderr, /closed run/)
  mutateState(runDir, (state) => { state.phase = 'intake'; state.status = 'superseded' })
  assert.match((await runCliInProcess(['block', runDir, '--reason', 'x'])).stderr, /superseded/)
})

test('trace --events names no link, unset home, missing log, and a bad tail', async () => {
  const runDir = tempRun()
  mutateState(runDir, (state) => { state.session_id = null })
  const none = await runCliInProcess(['trace', runDir, '--events'])
  assert.equal(none.status, 0)
  assert.match(none.stdout, /no session linked/)
  await runCliInProcess(['session', runDir, '--id', 'session-events-0001'], { DSH_HOME: '' })
  const unset = await runCliInProcess(['trace', runDir, '--events'], { DSH_HOME: '' })
  assert.equal(unset.status, 2)
  assert.match(unset.stderr, /DSH_HOME is unset/)
  const empty = await runCliInProcess(['trace', runDir, '--events'], { DSH_HOME: path.join(path.dirname(runDir), 'no-home') })
  assert.equal(empty.status, 2)
  assert.match(empty.stderr, /not found/)
  const home = path.join(path.dirname(runDir), 'events-home')
  const dir = path.join(home, 'sessions', '--group--', 'session-events-0001')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${JSON.stringify({ type: 'session', id: 'session-events-0001', cwd: runDir })}\n`)
  const tail = await runCliInProcess(['trace', runDir, '--events', '--tail', '0'], { DSH_HOME: home })
  assert.equal(tail.status, 2)
  assert.match(tail.stderr, /positive integer/)
})

// BUG-802 regression
test('bsim session refuses a session marked as a read-only view', async () => {
  const runDir = tempRun()
  const workspace = path.dirname(path.dirname(runDir))
  const home = path.join(workspace, 'home-view-802')
  const viewId = 'session-view-0802'
  const events: unknown[] = sessionEvents(viewId, workspace)
  events.splice(1, 0, { type: 'workspace-root/change', data: { cwd: runDir } })
  writeSessionLog(home, viewId, events)
  const markDir = path.join(home, 'logs', 'view-sessions')
  fs.mkdirSync(markDir, { recursive: true })
  fs.writeFileSync(path.join(markDir, `${viewId}.json`), JSON.stringify({ schema: 1, mode: 'view', session_id: viewId }))

  const res = await runCliInProcess(['session', runDir, '--id', viewId], { DSH_HOME: home })
  assert.notEqual(res.status, 0, 'bsim session must refuse a view-marked session')
  assert.match(res.stderr, /read-only view/i)
  assert.equal(readState(runDir).session_id, null, 'state.session_id must remain unset')
})

test('bsim journal appends under lock and rejects missing text, invalid actor, and unknown flags', async () => {
  const runDir = tempRun()
  const okDefault = await runCliInProcess(['journal', runDir, '--text', 'intake summary'])
  assert.equal(okDefault.status, 0, okDefault.stderr)
  assert.match(okDefault.stdout, /appended by lead/)

  const okCustom = await runCliInProcess(['journal', runDir, '--actor', 'analyst_1', '--text', '--flag-like note'])
  assert.equal(okCustom.status, 0, okCustom.stderr)
  assert.match(okCustom.stdout, /appended by analyst_1/)

  const body = fs.readFileSync(path.join(runDir, 'journal.md'), 'utf8')
  assert.match(body, /## .+ · lead\n\nintake summary\n/)
  assert.match(body, /## .+ · analyst_1\n\n--flag-like note\n/)

  const missingText = await runCliInProcess(['journal', runDir])
  assert.equal(missingText.status, 2)
  assert.match(missingText.stderr, /--text/)

  const badActor = await runCliInProcess(['journal', runDir, '--actor', 'lead\n## forged', '--text', 'hi'])
  assert.equal(badActor.status, 2)
  assert.match(badActor.stderr, /invalid --actor/)

  const badFlag = await runCliInProcess(['journal', runDir, '--text', 'hi', '--bogus'])
  assert.equal(badFlag.status, 2)
  assert.match(badFlag.stderr, /unknown flag/i)
})
