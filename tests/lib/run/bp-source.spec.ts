import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { BP } from '../../helpers/paths.ts'

function freshRun() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bp-source-'))
  return { root, runDir: path.join(root, 'case') }
}

interface BpSourceNote {
  schema: number
  name: string
  sha256: string
  captured_at: string
}

function noteText(runDir: string): string {
  return fs.readFileSync(path.join(runDir, 'input/BP.source.json'), 'utf8')
}

function note(runDir: string): BpSourceNote {
  return JSON.parse(noteText(runDir)) as BpSourceNote
}

test('init records the BP basename, digest, and capture time', () => {
  const { runDir } = freshRun()
  const state = initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  const source = note(runDir)
  assert.equal(source.schema, 1)
  assert.equal(source.name, path.basename(BP))
  assert.equal(source.sha256, state.bp_sha256)
  assert.match(source.captured_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)
})

test('a present BP.source.json note must match state and stay relative', () => {
  const { runDir } = freshRun()
  initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  assert.equal(runGate(runDir, 'structure').ok, true, 'the fresh note passes')

  const file = path.join(runDir, 'input/BP.source.json')
  const original = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, original.replace(/"sha256": "[a-f0-9]+"/, `"sha256": "${'a'.repeat(64)}"`))
  const digest = runGate(runDir, 'structure')
  assert.equal(digest.ok, false, 'a tampered digest must fail')
  assert.match(digest.errors.join('; '), /BP\.source\.json/)

  fs.writeFileSync(file, original.replace(/"name": "[^"]+"/, '"name": "/srv/private/bp.md"'))
  const name = runGate(runDir, 'structure')
  assert.equal(name.ok, false, 'a path in the name must fail')
  assert.match(name.errors.join('; '), /BP\.source\.json/)
})

test('the provenance note never carries the source directory', () => {
  const { runDir } = freshRun()
  initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  const text = noteText(runDir)
  assert.equal(text.includes(path.dirname(BP)), false)
  assert.equal(text.includes(path.sep), false, 'the note holds a basename, not a path')
  assert.equal(note(runDir).name, path.basename(BP))
})

test('a case without the note stays valid for status and the structure gate', () => {
  const { runDir } = freshRun()
  initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  fs.rmSync(path.join(runDir, 'input/BP.source.json'))
  assert.equal(readState(runDir).run_id, path.basename(runDir))
  const structure = runGate(runDir, 'structure')
  assert.equal(structure.ok, true, structure.errors.join('; '))
})
