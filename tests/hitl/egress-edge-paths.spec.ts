import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { answersWriteDecision, archiveTargetDir, h2AdoptGuardReason } from '../../packages/bizsim-pack/src/hitl/egress.ts'
import { freshRun } from '../helpers/run.ts'

function scratchRun(): string {
  const runDir = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(runDir, 'work'), { recursive: true })
  return runDir
}

test('a nested ANSI-C word scans its closing quote and an unterminated substitution stays allowed', () => {
  const runDir = scratchRun()
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: "echo $(echo $'x') > work/out.txt" }, { cwd: runDir }),
    null,
  )
  assert.equal(answersWriteDecision(runDir, 'bash', { command: 'echo $(foo' }, { cwd: runDir }), null)
})

test('an eval statement with a redirect outside the script keeps the redirect-only statement benign', () => {
  const runDir = scratchRun()
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'eval echo hi > work/out.txt' }, { cwd: runDir }),
    null,
  )
})

test('copying a non-protected file onto the case root is allowed, not an unowned protected write', () => {
  const runDir = scratchRun()
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'cp work/forged.json .' }, { cwd: runDir }),
    null,
  )
})

test('pax has no archive-directory flag parser and defaults its target to the case cwd', () => {
  const runDir = scratchRun()
  const decision = answersWriteDecision(runDir, 'bash', { command: 'pax -r -f in.tar' }, { cwd: runDir })
  assert.match(decision?.reason ?? '', /mutates a protected case directory/)
})

test('an awk script that neither writes nor names a protected path is read-only', () => {
  const runDir = scratchRun()
  fs.writeFileSync(path.join(runDir, 'work/script.awk'), 'BEGIN { print "hi" }\n', 'utf8')
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'awk -f work/script.awk input.txt' }, { cwd: runDir }),
    null,
  )
})

test('a shell reads an ordinary heredoc as a nested script without touching a protected path', () => {
  const runDir = scratchRun()
  assert.equal(
    answersWriteDecision(runDir, 'bash', { command: 'bash <<EOF\necho hi\nEOF' }, { cwd: runDir }),
    null,
  )
})


test('an archive head outside the recognized set keeps the current directory as its target', () => {
  assert.equal(archiveTargetDir('unknown-archive-head', [], '/work/case'), '/work/case')
})

test('a throwing state getter during the H2 adopt guard becomes an explicit refusal', () => {
  const runDir = scratchRun()
  const state = { get phase(): string { throw new Error('state read failed') } } as Record<string, unknown>
  assert.match(h2AdoptGuardReason(runDir, state) ?? '', /cannot verify adoption guards/)
})
