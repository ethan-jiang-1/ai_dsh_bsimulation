import { test } from 'vitest'
import assert from 'node:assert/strict'
import { DOC_MIN_TESTS } from '../../../checks/test/docs-suites.ts'
import { docsResultProblems } from '../../../checks/test/run-docs.ts'

test('a clean docs-lane result passes the floor', () => {
  assert.deepEqual(docsResultProblems({ numTotalTests: DOC_MIN_TESTS, numPassedTests: DOC_MIN_TESTS }), [])
})

test('failed, pending, and todo tests are all failures', () => {
  assert.match(docsResultProblems({ numTotalTests: DOC_MIN_TESTS, numPassedTests: DOC_MIN_TESTS - 1, numFailedTests: 1 }).join('\n'), /1 failed/)
  assert.match(docsResultProblems({ numTotalTests: DOC_MIN_TESTS, numPassedTests: DOC_MIN_TESTS - 1, numPendingTests: 1 }).join('\n'), /1 pending/)
  assert.match(docsResultProblems({ numTotalTests: DOC_MIN_TESTS, numPassedTests: DOC_MIN_TESTS, numTodoTests: 1 }).join('\n'), /1 todo/)
})

test('a suite that stops executing tests cannot pass locally', () => {
  assert.match(
    docsResultProblems({ numTotalTests: DOC_MIN_TESTS - 1, numPassedTests: DOC_MIN_TESTS - 1 }).join('\n'),
    new RegExp(`below the ${DOC_MIN_TESTS} floor`),
  )
  assert.match(
    docsResultProblems({ numTotalTests: DOC_MIN_TESTS, numPassedTests: DOC_MIN_TESTS - 1 }).join('\n'),
    new RegExp(`passed ${DOC_MIN_TESTS - 1} of ${DOC_MIN_TESTS}`),
  )
})
