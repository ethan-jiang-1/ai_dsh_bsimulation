import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import {
  LANGUAGES,
  PHASES,
  STATUSES,
  TRANSITIONS,
  isTransitionAllowed,
  deriveCurrent,
  languageOf,
  mutateState,
  newState,
  readState,
  validateState,
  withLock,
} from '../../../packages/bizsim-pack/src/lib/state.ts'
import { appendDecision, appendJournal, archivedDecisionLines, type AppendDecisionInput } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { phaseGates, runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { deriveCompass, nextGate } from '../../../packages/bizsim-pack/src/lib/navigation.ts'
import { bsim, confirmFrame, freshRun, initViaCli } from '../../helpers/run.ts'
import { at } from '../../helpers/paths.ts'

test('phase graph has no accidental skips', () => {
  assert.deepEqual(Object.keys(TRANSITIONS), PHASES)
  assert.equal(isTransitionAllowed('intake', 'framed'), true)
  assert.equal(isTransitionAllowed('intake', 'simulated'), false)
  assert.equal(isTransitionAllowed('reviewed', 'candidates'), true)
  assert.equal(isTransitionAllowed('reviewed', 'closed'), true)
  assert.equal(isTransitionAllowed('closed', 'intake'), false)
})

test('new state starts at intake with revision 0', () => {
  const state = newState({ runId: 'r1', runType: 'stress_test', bpSha256: 'a'.repeat(64) })
  assert.equal(state.phase, 'intake')
  assert.equal(state.revision, 0)
  assert.equal(state.iteration, 0)
  assert.equal(state.active_decision, null)
  assert.equal(state.session_id, null)
  assert.equal(state.basis_digest_version, 2)
})

test('new state records zh by default, accepts en, and rejects another language', () => {
  const zh = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'a'.repeat(64) })
  assert.equal(zh.language, 'zh')
  const en = newState({ runId: 'r2', runType: 'quick_review', bpSha256: 'a'.repeat(64), language: 'en' })
  assert.equal(en.language, 'en')
  assert.throws(() => newState({ runId: 'r3', runType: 'quick_review', bpSha256: 'a'.repeat(64), language: 'fr' }), /invalid language/)
  assert.deepEqual(LANGUAGES, ['zh', 'en'])
})

test('validateState rejects an unknown language and reads an absent one as zh', () => {
  const state = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'a'.repeat(64) })
  assert.throws(() => validateState({ ...state, language: 'fr' }), /invalid language/)
  const legacy = { ...state }
  delete legacy.language
  assert.ok(state.language)
  assert.equal(validateState(legacy), true)
  assert.equal(languageOf(legacy), 'zh')
  assert.match(deriveCurrent({ ...state, language: 'en' }), /- language: en/)
})

test('validateState rejects an unknown phase', () => {
  const state = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'b'.repeat(64) })
  assert.throws(() => validateState({ ...state, phase: 'bogus' }), /invalid phase: bogus/)
  assert.throws(() => validateState({ ...state, run_type: 'bogus' }), /invalid run_type: bogus/)
})

test('mutateState increments revision by exactly one', () => {
  const runDir = freshRun()
  const before = readState(runDir)
  mutateState(runDir, (state) => { state.iteration += 1 })
  const after = readState(runDir)
  assert.equal(after.revision, before.revision + 1)
  assert.equal(after.iteration, before.iteration + 1)
})

test('validateState accepts digest versions 1 and 2 and rejects others', () => {
  const state = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'f'.repeat(64) })
  assert.equal(validateState({ ...state, basis_digest_version: 1 }), true)
  assert.equal(validateState({ ...state, basis_digest_version: 2 }), true)
  const { basis_digest_version, ...legacy } = state
  assert.ok(basis_digest_version)
  assert.equal(validateState(legacy), true, 'an absent field is legacy version 1')
  assert.throws(() => validateState({ ...state, basis_digest_version: 3 }), /basis_digest_version/)
  assert.throws(() => validateState({ ...state, basis_digest_version: '2' }), /basis_digest_version/)
})

test('CURRENT is derived from state', () => {
  const state = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'b'.repeat(64) })
  const text = deriveCurrent(state)
  assert.match(text, /- phase: intake/)
  assert.match(text, /- session_id: none/)
  assert.match(text, /## Next action/)
  assert.match(text, /H0/)
})

test('CURRENT.md must match every derived field, not only phase', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const compass = path.join(runDir, 'CURRENT.md')
  const good = fs.readFileSync(compass, 'utf8')
  assert.equal(runGate(runDir, 'structure').ok, true, 'the fresh compass passes')
  const swaps: Array<[string, string]> = [
    ['- status: agent working (draft_by_agent)', '- status: blocked by agent (blocked_by_agent)'],
    ['- language: zh', '- language: en'],
    ['- iteration: 0', '- iteration: 99'],
    ['- schema: 14', '- schema: 10'],
    ['- run_type: quick_review', '- run_type: stress_test'],
    ['- active_decision: none', '- active_decision: DEC-001'],
    ['- active_candidate: none', '- active_candidate: cand-a'],
  ]
  for (const [from, to] of swaps) {
    assert.ok(good.includes(from), `the fresh compass has ${from}`)
    fs.writeFileSync(compass, good.replace(from, to), 'utf8')
    const result = runGate(runDir, 'structure')
    assert.equal(result.ok, false, `${from} must not satisfy structure`)
    assert.match(result.errors.join('; '), /CURRENT\.md/, from)
    assert.match(result.errors.join('; '), /mismatch/, `${from} names the field`)
  }
})

test('validateState rejects a status outside the declared enum', () => {
  const state = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'c'.repeat(64) })
  assert.equal(validateState(state), true)
  for (const status of STATUSES) {
    const phase = status === 'closed_unpublished' || status === 'accepted_working_view' ? 'closed' : state.phase
    assert.equal(validateState({ ...state, phase, status }), true, status)
  }
  assert.throws(() => validateState({ ...state, status: 'agent_confident' }), /invalid status/)
})

test('validateState rejects a bad digest, revision, or missing field', () => {
  const state = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'd'.repeat(64) })
  assert.throws(() => validateState({ ...state, bp_sha256: 'zz' }), /bp_sha256 must be 64 hex/)
  assert.throws(() => validateState({ ...state, revision: -1 }), /revision must be a non-negative integer/)
  assert.throws(() => validateState({ ...state, revision: 1.5 }), /revision must be a non-negative integer/)
  const { run_type, ...withoutType } = state
  assert.ok(run_type)
  assert.throws(() => validateState(withoutType), /missing field: run_type/)
})

test('validateState rejects wrong types, not only missing fields', () => {
  const state = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'e'.repeat(64) })
  assert.throws(() => validateState({ ...state, iteration: 'many' }), /iteration must be a non-negative integer/)
  assert.throws(() => validateState({ ...state, session_id: 42 }), /session_id must be a string or null/)
  assert.throws(() => validateState({ ...state, created_at: null }), /created_at must be an ISO-8601 timestamp/)
  assert.throws(() => validateState({ ...state, basis_digest: 'nothex' }), /basis_digest must be null or 64 hex/)
  assert.throws(() => validateState({ ...state, run_id: '' }), /run_id must be a non-empty string/)
})

const exitedPid = async () => {
  const child = spawn(process.execPath, ['-e', 'process.exit(0)'])
  await new Promise(resolve => child.on('exit', resolve))
  return child.pid
}

test('withLock reclaims a stale lock whose writer is dead', async () => {
  const runDir = freshRun({ type: 'quick_review' })
  fs.writeFileSync(path.join(runDir, '.bsim.lock'), String(await exitedPid()), 'utf8')
  const next = mutateState(runDir, (draft) => {
    draft.status = 'draft_by_agent'
  })
  assert.equal(next.revision, 1, 'a dead writer must not block the run')
  assert.equal(fs.existsSync(path.join(runDir, '.bsim.lock')), false, 'the reclaimed lock is cleaned up')
})

test('withLock still refuses a lock held by a live writer', async () => {
  const runDir = freshRun({ type: 'quick_review' })
  const holder = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 4000)'], { stdio: 'ignore' })
  fs.writeFileSync(path.join(runDir, '.bsim.lock'), String(holder.pid), 'utf8')
  try {
    assert.throws(() => mutateState(runDir, () => {}), /run is locked by another bsim process/)
  } finally {
    holder.kill('SIGKILL')
  }
})

test('withLock removes only the lock token it acquired', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const lock = path.join(runDir, '.bsim.lock')
  withLock(runDir, () => {
    // Simulate another writer replacing the lock after acquisition. The
    // release path must not delete a lock it no longer owns.
    fs.rmSync(lock, { force: true })
    fs.writeFileSync(lock, 'foreign-owner\n', 'utf8')
  })
  assert.equal(fs.readFileSync(lock, 'utf8').trim(), 'foreign-owner')
  fs.rmSync(lock, { force: true })
})

test('appendDecision names each invalid type, option, owner, digest, and phase', () => {
  const runDir = freshRun()
  const digest = 'a'.repeat(64)
  const cases: Array<[AppendDecisionInput, RegExp]> = [
    [{ type: 'bogus', option: 'x' }, /unknown decision type/],
    [{ type: 'frame_run', option: 'confirm', authorizeCandidates: true, owner: 'operator' }, /requires owner human/],
    [{ type: 'basis_authorize', option: 'approve', authorizeCandidates: true }, /only valid for frame_run/],
    [{ type: 'frame_run', option: 'bogus' }, /unknown option/],
    [{ type: 'frame_run', option: 'confirm', digest }, /only valid for basis_authorize/],
    [{ type: 'basis_authorize', option: 'revise', digest }, /only valid for basis_authorize --option approve/],
    [{ type: 'basis_authorize', option: 'approve', digest: 'nope' }, /64 lowercase hex/],
    [{ type: 'basis_authorize', option: 'approve' }, /requires --digest/],
    [{ type: 'frame_run', option: 'confirm', owner: 'robot' }, /unknown decision owner/],
    [{ type: 'basis_authorize', option: 'approve', digest }, /basis_authorize is recorded at basis/],
  ]
  for (const [input, pattern] of cases) {
    assert.throws(() => appendDecision(runDir, input), pattern)
  }
  mutateState(runDir, (state) => { state.phase = 'closed'; state.status = 'closed_unpublished' })
  assert.throws(() => appendDecision(runDir, { type: 'frame_run', option: 'confirm' }), /closed run/)
  mutateState(runDir, (state) => { state.phase = 'intake'; state.status = 'superseded' })
  assert.throws(() => appendDecision(runDir, { type: 'frame_run', option: 'confirm' }), /superseded/)
  mutateState(runDir, (state) => { state.status = 'blocked' })
  assert.throws(() => appendDecision(runDir, { type: 'frame_run', option: 'confirm' }), /run is blocked/)
  mutateState(runDir, (state) => { state.status = 'draft_by_agent'; state.phase = 'reviewed' })
  assert.throws(() => appendDecision(runDir, { type: 'candidate_selection', option: 'select', owner: 'operator' }), /requires --candidate/)
})

test('a parked advance refuses a run that moved while it waited', async () => {
  const runDir = initViaCli('quick_review')
  confirmFrame(runDir)
  assert.equal(bsim(['advance', runDir, '--to', 'framed']).status, 0)
  assert.equal(readState(runDir).phase, 'framed')
  const stateModule = at('packages/bizsim-pack/src/lib/state.ts')
  const helper = path.join(runDir, '..', '..', 'mover.mjs')
  fs.writeFileSync(helper, `import { withLock, mutateState } from ${JSON.stringify(stateModule)};\n`
    + `withLock(${JSON.stringify(runDir)}, () => {\n`
    + '  const hold = Date.now() + 900; while (Date.now() < hold) {}\n'
    + `  mutateState(${JSON.stringify(runDir)}, (draft) => { draft.phase = 'basis'; });\n`
    + '  const gap = Date.now() + 50; while (Date.now() < gap) {}\n'
    + `  mutateState(${JSON.stringify(runDir)}, (draft) => { draft.phase = 'simulated'; });\n`
    + '  const tail = Date.now() + 300; while (Date.now() < tail) {}\n'
    + '});\n', 'utf8')
  const mover = spawn(process.execPath, [helper], { stdio: 'ignore' })
  const moverExit = new Promise(resolve => mover.on('exit', resolve))
  await new Promise(resolve => setTimeout(resolve, 200))
  const child = spawn(process.execPath, [at('packages/bizsim-pack/scripts/bsim/cli.mjs'), 'advance', runDir, '--to', 'basis'])
  let output = ''
  child.stdout.on('data', (chunk: Buffer) => { output += chunk.toString() })
  child.stderr.on('data', (chunk: Buffer) => { output += chunk.toString() })
  const childExit = new Promise(resolve => child.on('exit', resolve))
  const code = await childExit
  await moverExit
  assert.notEqual(code, 0, `the parked advance must refuse a moved run (got: ${output})`)
  assert.match(output, /moved while the advance was parked/)
  assert.equal(readState(runDir).phase, 'simulated', 'the advance did not overwrite the committed phase')
  assert.match(fs.readFileSync(path.join(runDir, 'CURRENT.md'), 'utf8'), /- phase: simulated/, 'the derived view matches the winning state')
})

test('mutateState does not commit state.json when deriving CURRENT.md fails', () => {
  const runDir = initViaCli('quick_review')
  const beforeState = readState(runDir)
  const beforeCurrent = fs.readFileSync(path.join(runDir, 'CURRENT.md'), 'utf8')
  const outside = path.join(path.dirname(runDir), `outside-goal-${process.pid}.md`)
  fs.writeFileSync(outside, '# GOAL\n', 'utf8')
  const goalFile = path.join(runDir, 'frame', 'GOAL.md')
  fs.rmSync(goalFile, { force: true })
  fs.symlinkSync(outside, goalFile)

  try {
    assert.throws(
      () => mutateState(runDir, (draft) => { draft.phase = 'framed' }),
      (error: unknown) => {
        const record = error as { name?: unknown; rule?: unknown }
        return record.name === 'GrammarError' && record.rule === 'G18'
      },
    )
    const afterState = readState(runDir)
    assert.equal(afterState.phase, beforeState.phase)
    assert.equal(afterState.revision, beforeState.revision)
    assert.equal(fs.readFileSync(path.join(runDir, 'CURRENT.md'), 'utf8'), beforeCurrent)
  } finally {
    fs.rmSync(outside, { force: true })
  }
})



test('CURRENT.md fails when the Question or posture diverges and when a field repeats', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const file = path.join(runDir, 'CURRENT.md')
  const text = fs.readFileSync(file, 'utf8')

  fs.writeFileSync(file, text.replace(/- phase: /, '- phase: intake\n- phase: intake'), 'utf8')
  const repeated = runGate(runDir, 'structure')
  assert.equal(repeated.ok, false)
  assert.match(repeated.errors.join('; '), /repeats .*phase|\bG15\b/i)

  fs.writeFileSync(file, text.replace(/- posture: [^\n]*/, '- posture: bogus_posture'), 'utf8')
  const posture = runGate(runDir, 'structure')
  assert.equal(posture.ok, false)
  assert.match(posture.errors.join('; '), /posture is not derived from state\.json/)

  fs.writeFileSync(file, text.replace(/## Question\n\n[^\n]*/, '## Question\n\na forged question'), 'utf8')
  const question = runGate(runDir, 'structure')
  assert.equal(question.ok, false)
  assert.match(question.errors.join('; '), /Question is not derived from state\.json|Question/)
})

test('the compass Gate line names exactly the gates phaseGates returns', () => {
  const runDir = freshRun({ type: 'stress_test' })
  const state = readState(runDir)
  const compass = deriveCompass(runDir, state)
  const line = compass.split('\n').find(row => row.startsWith('- Gate:'))
  assert.ok(line, 'the compass carries a Gate line')
  // The rendered line must name the gate owner's set, brief included.
  const expectedTarget = nextGate(state).target
  assert.ok(expectedTarget, 'the intake run has a next gate target')
  const expectedNames = phaseGates(state.run_type, expectedTarget)
  for (const name of expectedNames) assert.match(line, new RegExp(`\\b${name}\\b`), `the Gate line names ${name}`)
  for (const phase of ['basis', 'simulated', 'candidates', 'validated'] as const) {
    const next = nextGate({ ...state, phase })
    if (!next.target) continue
    const expected = phaseGates(state.run_type, next.target)
    assert.deepEqual(next.gates, expected, `${phase} -> ${next.target}`)
  }
})

test('validateState version/migration guards and ledger journal/corrupt history helpers handle edge cases', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const base = newState({ runId: 'r-edge', runType: 'quick_review', bpSha256: 'e'.repeat(64) })

  assert.throws(() => validateState({ ...base, run_schema_version: 0 }), /run_schema_version must be a positive integer/)
  assert.throws(() => validateState({ ...base, created_with: '' }), /created_with must be a non-empty string/)
  assert.throws(() => validateState({ ...base, pack_accept: { digest: 'short' } }), /pack_accept must be null or carry a 64-hex digest/)
  assert.throws(() => validateState({ ...base, migrated_from: {} }), /migrated_from must be null or name the source run_id/)

  appendJournal(runDir, 'lead', 'edge audit note')
  assert.match(fs.readFileSync(path.join(runDir, 'journal.md'), 'utf8'), /edge audit note/)

  const badHistDir = path.join(runDir, 'history', 'iter-0', 'decisions')
  fs.mkdirSync(badHistDir, { recursive: true })
  fs.writeFileSync(path.join(badHistDir, 'DECISIONS.md'), '# Malformed decisions without table\n', 'utf8')
  assert.deepEqual(archivedDecisionLines(runDir, 0, 'frame_run'), [])
})
