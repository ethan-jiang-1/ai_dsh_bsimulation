import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { caseFiles, readTextResult } from '../../../packages/bizsim-pack/src/lib/read.ts'
import { assertContainedPath } from '../../../packages/bizsim-pack/src/lib/paths.ts'
import { tempDir } from '../../helpers/paths.ts'

test('caseFiles.read reads the canonical target, not the lexical path', () => {
  const base = fs.realpathSync(tempDir('bsim-round2-read-'))
  const root = path.join(base, 'case')
  fs.mkdirSync(path.join(root, 'x/y'), { recursive: true })
  // `jump` shortens the depth so the walker's `..` folds stay inside the case
  // while the lexical path.resolve(root, target) lands beside it.
  fs.symlinkSync('x/y', path.join(root, 'jump'))
  fs.writeFileSync(path.join(root, 'secret.txt'), 'INSIDE_SECRET\n')
  fs.writeFileSync(path.join(base, 'secret.txt'), 'OUTSIDE_SECRET\n')

  const target = 'jump/../../secret.txt'
  const canonical = path.join(root, 'secret.txt')
  assert.equal(assertContainedPath(root, target).target, canonical, 'the containment walk resolves to the inside file')

  const viaResult = readTextResult(root, target)
  assert.equal(viaResult.ok, true)
  assert.equal(viaResult.ok ? viaResult.value : '', 'INSIDE_SECRET\n')

  const files = caseFiles(root)
  assert.equal(files.path(target), canonical, 'caseFiles.path returns the canonical contained target')
  assert.equal(files.read(target), 'INSIDE_SECRET\n', 'caseFiles.read reads the canonical target, not the lexical path')

  // Boundaries that must keep their old value: a plain read and the G17/G18 refusals.
  assert.equal(files.read('secret.txt'), 'INSIDE_SECRET\n')
  assert.equal(files.path('secret.txt'), canonical)
  fs.writeFileSync(path.join(base, 'outside.txt'), 'OUTSIDE\n')
  assert.throws(
    () => files.read('../outside.txt'),
    (thrown: unknown) => (thrown as { name?: string; message?: string }).name === 'GrammarError'
      && /G17/.test((thrown as { message?: string }).message ?? ''),
    'a lexical escape still fails G17',
  )
  fs.symlinkSync(path.join(base, 'outside.txt'), path.join(root, 'escape.txt'))
  assert.throws(
    () => files.read('escape.txt'),
    (thrown: unknown) => (thrown as { name?: string; message?: string }).name === 'GrammarError'
      && /G18/.test((thrown as { message?: string }).message ?? ''),
    'a symlink leaving the case still fails G18',
  )
})
