import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import * as readLib from '../../../packages/bizsim-pack/src/lib/read.ts'
import { assertContainedPath } from '../../../packages/bizsim-pack/src/lib/paths.ts'
import * as valueLib from '../../../packages/bizsim-pack/src/lib/value.ts'
import { BP, tempDir } from '../../helpers/paths.ts'

function makeCase() {
  const root = tempDir('bsim-read-spec-')
  const runDir = path.join(root, 'project', 'runs', 'case-read')
  initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  const outside = path.join(root, 'outside-secret.txt')
  fs.writeFileSync(outside, 'TOP-SECRET\n', 'utf8')
  return { root, runDir, outside }
}

test('caseFiles.stat returns null only for ENOENT and propagates G17/G18 escapes', () => {
  const { runDir, outside } = makeCase()
  const files = readLib.caseFiles(runDir)

  assert.equal(files.stat('missing-file.md'), null, 'genuine ENOENT returns null')
  assert.equal(files.stat('state.json')?.isFile(), true, 'existing regular file returns Stats')

  const escapeLink = path.join(runDir, 'deliverables', 'FINAL.md')
  fs.mkdirSync(path.dirname(escapeLink), { recursive: true })
  fs.symlinkSync(outside, escapeLink)

  assert.throws(
    () => files.stat('deliverables/FINAL.md'),
    (thrown) => {
      const error = thrown as { name?: string; message?: string }
      return error.name === 'GrammarError' && /G18/.test(error.message ?? '')
    },
    'caseFiles.stat must never swallow symlink escape G18 as null',
  )
  assert.throws(
    () => files.stat('../outside-secret.txt'),
    (thrown) => {
      const error = thrown as { name?: string; message?: string }
      return error.name === 'GrammarError' && /G17/.test(error.message ?? '')
    },
    'caseFiles.stat must never swallow containment escape G17 as null',
  )
})

test('readTextResult and readJsonObject discriminate ok, absent, escaped, corrupt, and unreadable', () => {
  assert.equal(typeof readLib.readTextResult, 'function', 'readTextResult must be exported')
  assert.equal(typeof readLib.parseJsonObject, 'function', 'parseJsonObject must be exported')
  assert.equal(typeof readLib.readJsonObject, 'function', 'readJsonObject must be exported')

  const { runDir, outside } = makeCase()

  assert.equal(readLib.readTextResult(runDir, 'missing.txt').status, 'absent')
  const escapedText = readLib.readTextResult(runDir, '../outside-secret.txt')
  assert.equal(escapedText.ok, false)
  assert.equal(escapedText.status, 'escaped')

  const dirCollision = path.join(runDir, 'logs', 'dir-not-file.json')
  fs.mkdirSync(dirCollision, { recursive: true })
  const unreadableText = readLib.readTextResult(runDir, 'logs/dir-not-file.json')
  assert.equal(unreadableText.ok, false)
  assert.equal(unreadableText.status, 'unreadable')

  const escapeJsonLink = path.join(runDir, 'assessment', 'escape.json')
  fs.mkdirSync(path.dirname(escapeJsonLink), { recursive: true })
  fs.symlinkSync(outside, escapeJsonLink)
  assert.equal(readLib.readJsonObject(runDir, 'assessment/escape.json').status, 'escaped')

  assert.equal(readLib.readJsonObject(runDir, 'missing.json').status, 'absent')

  for (const [label, raw] of [
    ['empty', ''],
    ['truncated', '{"a":'],
    ['null', 'null'],
    ['array', '[]'],
    ['string', '"hi"'],
    ['number', '42'],
  ]) {
    const parsed = readLib.parseJsonObject(raw, label)
    assert.equal(parsed.ok, false, `${label} must fail parseJsonObject`)
    assert.equal(parsed.status, 'corrupt', `${label} must be classified corrupt`)
  }

  fs.writeFileSync(path.join(runDir, 'logs', 'null.json'), 'null\n', 'utf8')
  assert.equal(readLib.readJsonObject(runDir, 'logs/null.json').status, 'corrupt')

  const okJson = readLib.readJsonObject(runDir, 'state.json')
  assert.equal(okJson.ok, true)
  assert.equal(okJson.status, 'ok')
  assert.equal(okJson.value.run_id, 'case-read')
})

test('assertNever rejects unexpected discriminated variants', () => {
  assert.equal(typeof valueLib.assertNever, 'function', 'value.mjs must export assertNever')
  assert.throws(
    () => (valueLib.assertNever as (value: string, label?: string) => never)('unexpected_status', 'ReadResult.status'),
    /unexpected.*ReadResult\.status.*unexpected_status/i,
  )
  assert.match(readLib.describeReadFailure({ ok: false, status: 'absent', error: new Error('ENOENT') }), /ENOENT/)
  assert.match(readLib.describeReadFailure({ ok: false, status: 'escaped', error: new Error('G18') }), /G18/)
  assert.match(readLib.describeReadFailure({ ok: false, status: 'corrupt', error: new Error('bad json') }), /bad json/)
  assert.match(readLib.describeReadFailure({ ok: false, status: 'unreadable', error: new Error('EACCES') }), /EACCES/)
  assert.throws(
    () => (readLib.describeReadFailure as (result: unknown) => string)({ ok: false, status: 'unknown', error: null }),
    /unexpected.*ReadResult\.status/i,
  )
})

test('caseFiles.read reads the canonical contained target, not the lexical path', () => {
  const base = fs.realpathSync(tempDir('bsim-canonical-read-'))
  const root = path.join(base, 'case')
  fs.mkdirSync(path.join(root, 'x/y'), { recursive: true })
  fs.symlinkSync('x/y', path.join(root, 'jump'))
  fs.writeFileSync(path.join(root, 'secret.txt'), 'INSIDE_SECRET\n')
  fs.writeFileSync(path.join(base, 'secret.txt'), 'OUTSIDE_SECRET\n')
  const target = 'jump/../../secret.txt'
  const canonical = path.join(root, 'secret.txt')
  assert.equal(assertContainedPath(root, target).target, canonical)
  const viaResult = readLib.readTextResult(root, target)
  assert.equal(viaResult.ok && viaResult.value, 'INSIDE_SECRET\n')
  const files = readLib.caseFiles(root)
  assert.equal(files.path(target), canonical)
  assert.equal(files.read(target), 'INSIDE_SECRET\n')
})
