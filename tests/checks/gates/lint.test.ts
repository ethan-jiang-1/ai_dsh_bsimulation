import { test } from 'vitest'
import assert from 'node:assert/strict'
import { lintFailure, LINT_TARGETS } from '../../../checks/gates/lint.ts'

test('a failed lint run names the file and rule, not just an exit code', () => {
  const [error] = lintFailure(1, [
    'tests/contracts/x.spec.ts:11:59: error typescript(no-unnecessary-type-assertion): unnecessary',
    'Found 1 warning and 1 error.',
  ].join('\n'))
  assert.match(error ?? '', /exit 1/)
  assert.match(error ?? '', /x\.spec\.ts:11:59/)
  assert.match(error ?? '', /no-unnecessary-type-assertion/)
})

test('the gate and the pnpm script lint the same roots', async () => {
  const pkg = await import('../../../package.json', { with: { type: 'json' } }) as { default: { scripts: Record<string, string> } }
  for (const target of LINT_TARGETS) assert.ok(pkg.default.scripts.lint?.includes(target), `pnpm lint drops ${target}`)
})

test('a signal exit is reported as a signal rather than a zero status', () => {
  assert.match(lintFailure(null, '')[0] ?? '', /exit signal/)
})
