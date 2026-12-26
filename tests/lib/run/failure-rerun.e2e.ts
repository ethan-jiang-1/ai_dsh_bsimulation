import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { bsim, initViaCli, reviewedViaCli, runCliInProcess, writeCandidate } from '../../helpers/run.ts'
import { comparisonSet } from '../../../packages/bizsim-pack/src/lib/decisions.ts'

function atSimulated() {
  return reviewedViaCli('quick_review', ['framed', 'basis', 'simulated'])
}

test('a block request is human-routed and does not set the status', async () => {
  const runDir = atSimulated()
  const result = await runCliInProcess(['block', runDir, '--reason', 'Basis source unreachable'])
  assert.equal(result.status, 0, result.stderr)
  assert.equal(readState(runDir).status, 'draft_by_agent')
  const feedback = fs.readFileSync(path.join(runDir, 'human/FEEDBACK.md'), 'utf8')
  assert.match(feedback, /BLOCK REQUEST: Basis source unreachable/)
  assert.match(feedback, /\| pending \| human_decision \|/)
  const status = await runCliInProcess(['status', runDir])
  assert.match(status.stderr, /block requested/)
})

test('only a human block_disposition changes the blocked status', async () => {
  const runDir = atSimulated()
  assert.equal((await runCliInProcess(['block', runDir, '--reason', 'needs a human'])).status, 0)
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'block_disposition', '--option', 'block', '--owner', 'operator'])).status, 0)
  assert.equal(readState(runDir).status, 'blocked')

  const blockedAdvance = await runCliInProcess(['advance', runDir, '--to', 'reviewed'])
  assert.equal(blockedAdvance.status, 2)
  assert.match(blockedAdvance.stderr, /blocked/)
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])).status, 2)

  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'block_disposition', '--option', 'resume', '--owner', 'operator'])).status, 0)
  assert.equal(readState(runDir).status, 'draft_by_agent')
})

test('supersede is a terminal human control state', async () => {
  const runDir = atSimulated()
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'block_disposition', '--option', 'supersede', '--owner', 'operator'])).status, 0)
  assert.equal(readState(runDir).status, 'superseded')
  assert.equal((await runCliInProcess(['advance', runDir, '--to', 'reviewed'])).status, 2)
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'block_disposition', '--option', 'resume', '--owner', 'operator'])).status, 2)
})

test('feedback routes are finite', async () => {
  const runDir = atSimulated()
  assert.equal((await runCliInProcess(['feedback', runDir, '--text', 'route me', '--route', 'rerun'])).status, 0)
  assert.equal((await runCliInProcess(['feedback', runDir, '--text', 'nope', '--route', 'banana'])).status, 2)
  const feedback = fs.readFileSync(path.join(runDir, 'human/FEEDBACK.md'), 'utf8')
  assert.match(feedback, /\| rerun \|/)
  assert.doesNotMatch(feedback, /banana/)
})

test('rerun archives evidence, increments the iteration, and returns to basis', () => {
  const runDir = atSimulated()
  assert.equal(readState(runDir).iteration, 0)
  const result = bsim(['rerun', runDir, '--reason', 'material assumption changed'])
  assert.equal(result.status, 0, result.stderr)
  const state = readState(runDir)
  assert.equal(state.iteration, 1)
  assert.equal(state.phase, 'basis')
  assert.equal(state.status, 'draft_by_agent')
  assert.equal(state.basis_digest, null)
  assert.equal(state.active_candidate, null)
  assert.ok(fs.existsSync(path.join(runDir, 'history/iter-0/assessment')))
  assert.ok(fs.existsSync(path.join(runDir, 'history/iter-0/scenarios')))
  assert.equal(fs.existsSync(path.join(runDir, 'assessment/ASSESSMENT.md')), false, 'the live assessment is a later-phase artifact')
  assert.equal(runGate(runDir, 'structure').ok, true)
  assert.equal(runGate(runDir, 'assessment').ok, false, 'the old settled assessment is not current')
})

test('rerun is refused on a legacy run and outside the material phases', async () => {
  const legacy = atSimulated()
  const stateFile = path.join(legacy, 'state.json')
  const data = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  delete data.run_schema_version
  delete data.created_with
  fs.writeFileSync(stateFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  const legacyResult = await runCliInProcess(['rerun', legacy, '--reason', 'legacy'])
  assert.equal(legacyResult.status, 2)
  assert.match(legacyResult.stderr, /v4\+/)

  const intake = initViaCli('quick_review')
  const early = await runCliInProcess(['rerun', intake, '--reason', 'too early'])
  assert.equal(early.status, 2)
  assert.match(early.stderr, /simulated\|reviewed\|validated/)
})

test('a material rerun starts a fresh comparison round', async () => {
  const runDir = initViaCli('decision_review', { seed: true })
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  state.phase = 'reviewed'
  state.status = 'human_review_needed'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)
  for (const id of ['C1', 'C2']) writeCandidate(runDir, id)
  const set = await runCliInProcess(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2', '--owner', 'operator'])
  assert.equal(set.status, 0, set.stderr)
  assert.equal(readState(runDir).comparison_round, 1)
  const rerun = await runCliInProcess(['rerun', runDir, '--reason', 'material assumption changed'])
  assert.equal(rerun.status, 0, rerun.stderr)
  assert.equal(readState(runDir).comparison_round ?? 0, 0, 'a rerun starts a fresh comparison round')
  assert.equal(comparisonSet(runDir), null, 'the old set does not carry into the new iteration')
  const pev = runGate(runDir, 'pev')
  assert.doesNotMatch(pev.errors.join('; '), /comparison round/, 'the archived round does not arm the PEV set flow')
})

test('rerun refuses a symlinked history directory without writing outside the case', async () => {
  const runDir = atSimulated()
  const outside = path.join(path.dirname(runDir), 'outside-history')
  fs.mkdirSync(outside, { recursive: true })
  fs.symlinkSync(outside, path.join(runDir, 'history'), 'dir')

  const result = bsim(['rerun', runDir, '--reason', 'escape test'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /G18|symlink/i)
  assert.deepEqual(fs.readdirSync(outside), [])

  const dangling = atSimulated()
  const deliv = path.join(dangling, 'deliverables')
  fs.rmSync(deliv, { recursive: true, force: true })
  fs.symlinkSync(path.join(path.dirname(dangling), 'missing-outside-deliverables'), deliv, 'dir')
  const danglingRes = await runCliInProcess(['rerun', dangling, '--reason', 'dangling symlink'])
  assert.equal(danglingRes.status, 2)
  assert.match(danglingRes.stderr, /G18|symlink/i)
  assert.equal(fs.existsSync(path.join(path.dirname(dangling), 'missing-outside-deliverables')), false)

  const danglingHistory = atSimulated()
  const missingOutsideHistory = path.join(path.dirname(danglingHistory), 'missing-outside-history')
  fs.symlinkSync(missingOutsideHistory, path.join(danglingHistory, 'history'), 'dir')
  const danglingHistoryRes = await runCliInProcess(['rerun', danglingHistory, '--reason', 'dangling history symlink'])
  assert.equal(danglingHistoryRes.status, 2)
  assert.match(danglingHistoryRes.stderr, /G18|symlink/i)
  assert.equal(fs.existsSync(missingOutsideHistory), false)
})

test('rerun leaves all iteration directories intact when history target already collides', async () => {
  const runDir = atSimulated()
  const collisionFile = path.join(runDir, 'history/iter-0/panel/keep.txt')
  fs.mkdirSync(path.dirname(collisionFile), { recursive: true })
  fs.writeFileSync(collisionFile, 'keep\n', 'utf8')
  const assessmentBefore = fs.readdirSync(path.join(runDir, 'assessment'))
  const stateBefore = readState(runDir)

  const result = await runCliInProcess(['rerun', runDir, '--reason', 'collision check'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /G20|collision|exists|iter-0/i)
  assert.deepEqual(fs.readdirSync(path.join(runDir, 'assessment')), assessmentBefore)
  assert.equal(fs.existsSync(path.join(runDir, 'candidates')), true)
  assert.equal(fs.existsSync(path.join(runDir, 'pev')), true)
  assert.equal(fs.existsSync(path.join(runDir, 'panel')), true)
  assert.equal(fs.readFileSync(collisionFile, 'utf8'), 'keep\n')
  assert.equal(readState(runDir).iteration, stateBefore.iteration)
})


test('rerun leaves iteration directories untouched and retryable when state/compass commit fails', async () => {
  const runDir = atSimulated()
  const goal = path.join(runDir, 'frame/GOAL.md')
  const original = fs.readFileSync(goal, 'utf8')
  const outside = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bug249-')), 'GOAL.md')
  fs.writeFileSync(outside, original, 'utf8')
  fs.rmSync(goal)
  fs.symlinkSync(outside, goal)

  const before = readState(runDir)
  const failed = await runCliInProcess(['rerun', runDir, '--reason', 'reprice the offer'])
  assert.equal(failed.status, 2, failed.stderr)
  assert.match(failed.stderr, /G18|outside the case|symlink/i)

  // A half-rotated case: directories moved, state not advanced, retry locked out.
  assert.equal(fs.existsSync(path.join(runDir, 'history', `iter-${before.iteration}`)), false, 'no history dir is left behind')
  assert.equal(fs.existsSync(path.join(runDir, 'assessment/ASSESSMENT.md')), true, 'the working assessment stays in place')
  assert.equal(readState(runDir).iteration, before.iteration, 'the iteration is not advanced')
  assert.equal(readState(runDir).revision, before.revision, 'the revision is not advanced')

  // Restore the cause and retry: the same case must be able to rerun.
  fs.rmSync(goal)
  fs.writeFileSync(goal, original, 'utf8')
  const retry = await runCliInProcess(['rerun', runDir, '--reason', 'reprice the offer'])
  assert.equal(retry.status, 0, retry.stderr)
  assert.equal(readState(runDir).iteration, before.iteration + 1)
})
