import { test } from 'vitest'
import assert from 'node:assert/strict'
import { docsResultProblems } from '../../../checks/test/run-docs.ts'

test('a clean docs-lane result passes the floor', () => {
  assert.deepEqual(docsResultProblems({ numTotalTests: 138, numPassedTests: 138 }), [])
})

test('failed, pending, and todo tests are all failures', () => {
  assert.match(docsResultProblems({ numTotalTests: 138, numPassedTests: 137, numFailedTests: 1 }).join('\n'), /1 failed/)
  assert.match(docsResultProblems({ numTotalTests: 138, numPassedTests: 137, numPendingTests: 1 }).join('\n'), /1 pending/)
  assert.match(docsResultProblems({ numTotalTests: 138, numPassedTests: 138, numTodoTests: 1 }).join('\n'), /1 todo/)
})

test('a suite that stops executing tests cannot pass locally', () => {
  assert.match(docsResultProblems({ numTotalTests: 137, numPassedTests: 137 }).join('\n'), /below the 138 floor/)
  assert.match(docsResultProblems({ numTotalTests: 138, numPassedTests: 137 }).join('\n'), /passed 137 of 138/)
})
