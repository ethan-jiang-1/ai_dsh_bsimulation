import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { refreshCaseCliShims, refreshWorkspaceCliShims } from '../../../packages/bizsim-pack/src/lib/pack-accept.ts'
import { freshRun, workspaceOf } from '../../helpers/run.ts'

const cleanup: string[] = []
afterEach(() => {
  for (const dir of cleanup.splice(0)) {
    try {
      fs.chmodSync(dir, 0o755)
    } catch {
      // already readable, or a file
    }
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a non-ENOENT read error on a case shim is propagated rather than treated as missing', () => {
  const runDir = freshRun({ type: 'quick_review' })
  cleanup.push(workspaceOf(runDir))
  const shim = path.join(runDir, 'bin', 'bsim.mjs')
  fs.chmodSync(shim, 0o000)
  try {
    assert.throws(() => refreshCaseCliShims(runDir), /EACCES|permission denied/)
  } finally {
    fs.chmodSync(shim, 0o644)
  }
})

test('a case whose shim lost its fallback marker is refreshed exactly once', () => {
  const runDir = freshRun({ type: 'quick_review' })
  cleanup.push(workspaceOf(runDir))
  const shim = path.join(runDir, 'bin', 'bsim.mjs')
  fs.writeFileSync(shim, fs.readFileSync(shim, 'utf8').replaceAll('COMPAT_FALLBACK_VERBS', 'NO_MARKER'))
  assert.equal(refreshCaseCliShims(runDir), true)
  assert.equal(refreshCaseCliShims(runDir), false)
})

test('workspace refresh skips a file, a hidden directory, and an underscore directory, and still refreshes a case', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const workspace = workspaceOf(runDir)
  cleanup.push(workspace)
  const shim = path.join(runDir, 'bin', 'bsim.mjs')
  fs.writeFileSync(shim, fs.readFileSync(shim, 'utf8').replaceAll('COMPAT_FALLBACK_VERBS', 'NO_MARKER'))
  fs.writeFileSync(path.join(workspace, 'runs', 'file.txt'), 'x')
  fs.mkdirSync(path.join(workspace, 'runs', '.hidden'), { recursive: true })
  fs.mkdirSync(path.join(workspace, 'runs', '_staging'), { recursive: true })
  assert.equal(refreshWorkspaceCliShims(workspace), 1)
})

test('a runs path that is not a directory degrades workspace refresh to zero', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pack-accept-runsfile-'))
  cleanup.push(workspace)
  fs.writeFileSync(path.join(workspace, 'runs'), 'not a directory')
  assert.equal(refreshWorkspaceCliShims(workspace), 0)
})

test('an unreadable runs directory degrades workspace refresh to zero', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pack-accept-unreadable-'))
  cleanup.push(workspace)
  const runs = path.join(workspace, 'runs')
  fs.mkdirSync(runs)
  fs.chmodSync(runs, 0o000)
  try {
    assert.equal(refreshWorkspaceCliShims(workspace), 0)
  } finally {
    fs.chmodSync(runs, 0o755)
  }
})
