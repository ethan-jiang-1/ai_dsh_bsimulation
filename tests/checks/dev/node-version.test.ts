import { test } from 'vitest'
import assert from 'node:assert/strict'
import { MIN_NODE, nodeVersionProblems } from '../../../tools/dev/require-node.ts'

test('Node 22 is refused with the floor and the fix', () => {
  const problems = nodeVersionProblems('22.23.5')
  assert.equal(problems.length, 1)
  assert.match(problems[0] ?? '', new RegExp(`>=${MIN_NODE.replaceAll('.', '\\.')}`))
  assert.match(problems[0] ?? '', /nvm use 24\.23\.0/)
})

test('24.8 is refused; 24.9 and every later line pass', () => {
  assert.match(nodeVersionProblems('24.8.9').join('\n'), />=24\.9\.0/)
  assert.deepEqual(nodeVersionProblems('24.9.0'), [])
  assert.deepEqual(nodeVersionProblems('24.23.0'), [])
  assert.deepEqual(nodeVersionProblems('25.0.0'), [])
})

test('an unparseable version is refused rather than silently allowed', () => {
  assert.match(nodeVersionProblems('node').join('\n'), /cannot parse/)
  assert.match(nodeVersionProblems('').join('\n'), /cannot parse/)
})
