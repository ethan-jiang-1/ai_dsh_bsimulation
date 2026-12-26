import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import {
  bsim,
  decisionReviewedViaCli,
  reviewedViaCli,
  runCliInProcess,
  syncEvidenceHeaders,
  writeCandidate,
  writePevLane,
} from '../../helpers/run.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

function atSimulated(type = 'stress_test') {
  return reviewedViaCli(type, ['framed', 'basis', 'simulated'])
}

function atReviewed(type = 'decision_review') {
  return decisionReviewedViaCli(type)
}

test('a stale assessment iteration or digest fails the assessment gate', () => {
  const runDir = atReviewed('quick_review')
  assert.equal(runGate(runDir, 'assessment').ok, true)
  const file = path.join(runDir, 'assessment/ASSESSMENT.md')
  const original = fs.readFileSync(file, 'utf8')

  fs.writeFileSync(file, original.replace(/- source_iteration: \d+/, '- source_iteration: 9'), 'utf8')
  const stale = runGate(runDir, 'assessment')
  assert.equal(stale.ok, false)
  assert.match(stale.errors.join('; '), /source_iteration/)

  fs.writeFileSync(file, original.replace(/- source_basis_digest: [a-f0-9]+/, `- source_basis_digest: ${'a'.repeat(64)}`), 'utf8')
  const digest = runGate(runDir, 'assessment')
  assert.equal(digest.ok, false)
  assert.match(digest.errors.join('; '), /source_basis_digest/)
})

test('a stale PEV-A basis digest fails', () => {
  const runDir = atSimulated('stress_test')
  writePevLane(runDir, 'pev/a', 1, 'pass')
  syncEvidenceHeaders(runDir)
  assert.equal(runGate(runDir, 'pev').ok, true, 'the synced lane is current')

  const validate = path.join(runDir, 'pev/a/iter-1/VALIDATE.md')
  fs.writeFileSync(validate, fs.readFileSync(validate, 'utf8').replace(/- source_basis_digest: [a-f0-9]+/, `- source_basis_digest: ${'a'.repeat(64)}`), 'utf8')
  const stale = runGate(runDir, 'pev')
  assert.equal(stale.ok, false)
  assert.match(stale.errors.join('; '), /source_basis_digest/)
})

test('PEV follows the active candidate and binds its plan digest', async () => {
  const runDir = atReviewed('decision_review')
  writeCandidate(runDir, 'C1')
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidate', 'C1', '--owner', 'operator'])).status, 0)
  writePevLane(runDir, 'candidates/C1/pev/c', 1, 'pass')
  syncEvidenceHeaders(runDir)
  assert.equal(runGate(runDir, 'pev').ok, true)

  const nonActive = path.join(runDir, 'candidates/C2/pev/c/iter-1')
  fs.mkdirSync(nonActive, { recursive: true })
  for (const name of ['PLAN.md', 'EXECUTE.md', 'DISPOSITION.md']) fs.writeFileSync(path.join(nonActive, name), `# ${name}\n`, 'utf8')
  fs.writeFileSync(path.join(nonActive, 'VALIDATE.md'), 'validation_verdict: fail\n', 'utf8')
  const ignored = runGate(runDir, 'pev')
  assert.equal(ignored.ok, true, 'a non-active lane must not block')
  assert.match(ignored.note ?? '', /superseded/)

  const plan = path.join(runDir, 'candidates/C1/PLAN.md')
  fs.appendFileSync(plan, '\nchanged after validation\n', 'utf8')
  const stale = runGate(runDir, 'pev')
  assert.equal(stale.ok, false)
  assert.match(stale.errors.join('; '), /plan_digest/)
})

test('candidates with no active candidate fail the PEV gate', async () => {
  const runDir = atReviewed('decision_review')
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator'])).status, 0)
  syncEvidenceHeaders(runDir)
  assert.equal(bsim(['advance', runDir, '--to', 'candidates']).status, 0)
  const result = runGate(runDir, 'pev')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /select one first|active candidate/)
})

test('candidate decisions are finite and name a real active candidate', async () => {
  const runDir = atReviewed('decision_review')
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'candidate_selection', '--option', 'maybe', '--owner', 'operator'])).status, 2)
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidate', 'C9', '--owner', 'operator'])).status, 2)

  writeCandidate(runDir, 'C1')
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidate', 'C1', '--owner', 'operator'])).status, 0)
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])).status, 2)
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator'])).status, 0)
  writePevLane(runDir, 'candidates/C1/pev/c', 1, 'pass')
  syncEvidenceHeaders(runDir)
  assert.equal(bsim(['advance', runDir, '--to', 'candidates']).status, 0)
  assert.equal(bsim(['advance', runDir, '--to', 'validated']).status, 0)
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--candidate', 'C2', '--owner', 'operator'])).status, 2)
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])).status, 0)
  const row = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8').trim().split('\n').at(-1) ?? ''
  assert.match(row, /\| C1 \|/)
})

test('a non-candidate run records a disposition with no candidate', async () => {
  const runDir = atReviewed('quick_review')
  assert.equal((await runCliInProcess(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])).status, 0)
  const row = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8').trim().split('\n').at(-1) ?? ''
  assert.match(row, /\| none \|/)
})

test('a v3 run does not apply the v4 PEV source binding', () => {
  // run-protocol scopes the source_iteration/source_basis_digest header checks
  // to v4+. A v3 run keeps the base PEV lane contract, so corrupted v4-only
  // headers must not fail the gate. M11 flips `>= 4` to `>= 3` in pev.mjs;
  // this test is the one that kills that survivor.
  const runDir = atSimulated('stress_test')
  writePevLane(runDir, 'pev/a', 1, 'pass')
  syncEvidenceHeaders(runDir)
  assert.equal(runGate(runDir, 'pev').ok, true)

  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as RunState
  state.run_schema_version = 3
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')

  for (const name of ['PLAN.md', 'VALIDATE.md']) {
    const file = path.join(runDir, 'pev/a/iter-1', name)
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8')
      .replace(/- source_iteration: \d+/, '- source_iteration: 999')
      .replace(/- source_basis_digest: [a-f0-9]+/, `- source_basis_digest: ${'f'.repeat(64)}`), 'utf8')
  }

  const result = runGate(runDir, 'pev')
  assert.equal(result.ok, true, `a v3 run must not apply the v4 binding: ${result.errors.join('; ')}`)
})
