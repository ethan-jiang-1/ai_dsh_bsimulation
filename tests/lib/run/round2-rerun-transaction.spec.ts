import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { readState, writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { appendPresentReceipt, findPresentReceipt } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { rerun } from '../../../packages/bizsim-pack/scripts/bsim/commands/rerun.ts'
import {
  writeAssessment,
  writeBasis,
  writeFinal,
  writeFrame,
  writePanel,
  writePevLane,
  writeScenarios,
} from '../../helpers/run.ts'
import { BP, tempDir } from '../../helpers/paths.ts'
import { fileHashes } from '../../helpers/hash.ts'

function setState(runDir: string, patch: Record<string, unknown>): void {
  const file = path.join(runDir, 'state.json')
  const current = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  fs.writeFileSync(file, `${JSON.stringify({ ...current, ...patch }, null, 2)}\n`)
}

/** A reviewed quick_review run with a linked session and a present receipt. */
function seedReviewedCase(runDir: string): void {
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Should we launch?' })
  writeFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  setState(runDir, { phase: 'basis', status: 'draft_by_agent', basis_digest: digest })
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  setState(runDir, { phase: 'reviewed', status: 'human_review_needed', basis_digest: digest, session_id: 'session-seq' })
  writeFinal(runDir)
  writeCurrent(runDir)
  appendPresentReceipt(runDir, {
    schema: 1,
    session_id: 'session-seq',
    path: 'deliverables/FINAL.md',
    seq: 7,
    call_id: null,
    turn: null,
    presented_at: new Date().toISOString(),
    pack: null,
  })
}

test('a failed invalidation write rolls back the rerun', () => {
  const root = tempDir('bsim-round2-rerun-')
  const runDir = path.join(root, 'ws', 'runs', 'case-rerun-tx')
  seedReviewedCase(runDir)

  // The hostile shape: the invalidation marker path is a directory, so the
  // rerun's evidence invalidation cannot be committed.
  const marker = path.join(runDir, 'logs/present.invalidated.json')
  fs.mkdirSync(marker, { recursive: true })
  const before = readState(runDir)
  const beforeHashes = fileHashes(runDir)

  assert.throws(
    () => rerun.run({ positional: ['rerun', runDir], flags: { reason: 'revise' } }),
    /present\.invalidated|not a regular file/i,
  )

  const after = readState(runDir)
  assert.equal(after.phase, before.phase, 'a failed rerun must not advance the phase')
  assert.equal(after.iteration, before.iteration, 'a failed rerun must not advance the iteration')
  assert.equal(after.revision, before.revision, 'a failed rerun must not advance the revision')
  assert.deepEqual(fileHashes(runDir), beforeHashes, 'a failed rerun must leave every case file unchanged')
  assert.equal(fs.existsSync(path.join(runDir, 'history', `iter-${before.iteration}`)), false, 'no history dir is left behind')
  assert.equal(fs.existsSync(path.join(runDir, 'deliverables/FINAL.md')), true, 'deliverables stay in place')
  assert.equal(fs.existsSync(path.join(runDir, 'decisions/DECISIONS.md')), true, 'the decision ledger stays in place')
  assert.equal(
    findPresentReceipt(runDir, 'session-seq', 'deliverables/FINAL.md')?.seq,
    7,
    'the old receipt must survive the failed transaction',
  )

  // Retry: remove the hostile directory and the same rerun must succeed.
  fs.rmdirSync(marker)
  assert.equal(rerun.run({ positional: ['rerun', runDir], flags: { reason: 'revise' } }), 0)
  assert.equal(readState(runDir).phase, 'basis')
  assert.equal(readState(runDir).iteration, before.iteration + 1)
  assert.ok(
    fs.existsSync(path.join(runDir, 'history', `iter-${before.iteration}`, 'deliverables/FINAL.md')),
    'the successful rerun archives the iteration',
  )
  assert.ok(
    fs.existsSync(path.join(runDir, 'history', `iter-${before.iteration}`, 'basis/basis.json')),
    'the successful rerun snapshots basis/basis.json',
  )
  assert.ok(
    fs.existsSync(path.join(runDir, 'history', `iter-${before.iteration}`, 'basis/sources.json')),
    'the successful rerun snapshots basis/sources.json',
  )
  assert.equal(fs.existsSync(path.join(runDir, 'basis/basis.json')), true, 'live basis.json remains intact')
  assert.equal(fs.existsSync(path.join(runDir, 'basis/sources.json')), true, 'live sources.json remains intact')
  const written = JSON.parse(fs.readFileSync(marker, 'utf8')) as { session_id: string; max_seq: number | null }
  assert.equal(written.session_id, 'session-seq')
  assert.equal(
    findPresentReceipt(runDir, 'session-seq', 'deliverables/FINAL.md'),
    null,
    'the successful rerun retires the old presentation receipt',
  )
})

test('a symlinked basis/basis.json fails closed before rotating iteration directories', () => {
  const root = tempDir('bsim-round2-rerun-sym-')
  const runDir = path.join(root, 'ws', 'runs', 'case-rerun-sym')
  seedReviewedCase(runDir)
  const outside = path.join(root, 'outside-basis.json')
  fs.copyFileSync(path.join(runDir, 'basis/basis.json'), outside)
  fs.rmSync(path.join(runDir, 'basis/basis.json'))
  fs.symlinkSync(outside, path.join(runDir, 'basis/basis.json'))
  const before = readState(runDir)
  assert.throws(
    () => rerun.run({ positional: ['rerun', runDir], flags: { reason: 'symlink check' } }),
    /symlink|G18|outside/i,
  )
  assert.equal(readState(runDir).iteration, before.iteration)
  assert.equal(fs.existsSync(path.join(runDir, 'history', `iter-${before.iteration}`)), false)
  assert.equal(fs.existsSync(path.join(runDir, 'assessment/ASSESSMENT.md')), true)
})
