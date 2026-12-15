import { test } from 'vitest'
import assert from 'node:assert/strict'
import { SUPPORTED_NODE_RANGE, nodeVersionProblems } from '../../../tools/dev/require-node.ts'

test('Node 22 is refused with the floor and the fix', () => {
  const problems = nodeVersionProblems('22.23.5')
  assert.equal(problems.length, 1)
  assert.match(problems[0] ?? '', new RegExp(SUPPORTED_NODE_RANGE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(problems[0] ?? '', /nvm use 24\.23\.0/)
})

test('24.22.2 and Node 25 are refused; 24.22.3 and later 24.x pass', () => {
  assert.match(nodeVersionProblems('24.22.2').join('\n'), /\^24\.22\.3 \|\| >=26\.13\.1/)
  assert.deepEqual(nodeVersionProblems('24.22.3'), [])
  assert.deepEqual(nodeVersionProblems('24.23.0'), [])
  assert.match(nodeVersionProblems('24.9.0').join('\n'), /\^24\.22\.3/)
  assert.match(nodeVersionProblems('25.0.0').join('\n'), /\^24\.22\.3/)
})

test('26.13.1 and later lines pass; 26.13.0 is refused', () => {
  assert.match(nodeVersionProblems('26.13.0').join('\n'), />=26\.13\.1/)
  assert.deepEqual(nodeVersionProblems('26.13.1'), [])
  assert.deepEqual(nodeVersionProblems('27.0.0'), [])
})

test('an unparseable version is refused rather than silently allowed', () => {
  assert.match(nodeVersionProblems('node').join('\n'), /cannot parse/)
  assert.match(nodeVersionProblems('').join('\n'), /cannot parse/)
})
