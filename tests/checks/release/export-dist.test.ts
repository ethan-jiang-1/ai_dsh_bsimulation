import { test } from 'vitest'
import assert from 'node:assert/strict'
import { dirtyTreeProblem } from '../../../tools/release/dirty-guard.mjs'

test('a clean tree does not block export-dist', () => {
  assert.equal(dirtyTreeProblem(''), null)
  assert.equal(dirtyTreeProblem('  \n'), null)
})

test('a dirty tree blocks export-dist unless explicitly allowed', () => {
  const status = ' M packages/bizsim-pack/presets/lead/preset.patch.yml\n?? tests/checks/dev/fresh-start.test.ts\n'
  assert.match(dirtyTreeProblem(status) ?? '', /working tree is dirty/)
  assert.match(dirtyTreeProblem(status) ?? '', /preset\.patch\.yml/)
  assert.equal(dirtyTreeProblem(status, true), null)
})

test('the dirty guard names every changed path', () => {
  const status = ' M a\n M b\n?? c\n'
  const message = dirtyTreeProblem(status)
  assert.ok(message)
  for (const line of status.trim().split('\n')) assert.ok(message.includes(line))
})
