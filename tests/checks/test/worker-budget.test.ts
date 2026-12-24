import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../../helpers/paths.ts'
import { vitestWorkerBudget } from '../../../checks/test/worker-budget.ts'

test('vitestWorkerBudget keeps half the cores for the host and caps the pool at four', () => {
  assert.equal(vitestWorkerBudget({}, 1), 1)
  assert.equal(vitestWorkerBudget({}, 2), 1)
  assert.equal(vitestWorkerBudget({}, 4), 2)
  assert.equal(vitestWorkerBudget({}, 10), 4)
  assert.equal(vitestWorkerBudget({}, 64), 4)
})

test('BSIM_TEST_WORKERS overrides the budget and junk falls back to the default', () => {
  assert.equal(vitestWorkerBudget({ BSIM_TEST_WORKERS: '7' }, 10), 7)
  assert.equal(vitestWorkerBudget({ BSIM_TEST_WORKERS: ' 2 ' }, 10), 2)
  for (const raw of ['', '0', '-1', '1.5', 'lots']) {
    assert.equal(vitestWorkerBudget({ BSIM_TEST_WORKERS: raw }, 10), 4, `ignored override: ${raw}`)
  }
})

test('the runner and vitest config apply the worker budget to every run, not only coverage', () => {
  const runner = fs.readFileSync(path.join(ROOT, 'checks/test/run.ts'), 'utf8')
  const config = fs.readFileSync(path.join(ROOT, 'vitest.config.ts'), 'utf8')
  const runVitest = runner.slice(runner.indexOf('function runVitest('), runner.indexOf('/** Fail when a required lane'))
  const budgetIndex = runVitest.indexOf('const maxWorkers = vitestWorkerBudget()')
  const capIndex = runVitest.indexOf('args.push(`--maxWorkers=${maxWorkers}`)')
  const coverageIndex = runVitest.indexOf("if (coverage) args.push('--coverage')")
  assert.ok(budgetIndex >= 0 && capIndex > budgetIndex, 'runVitest must pass the worker budget to Vitest')
  assert.ok(coverageIndex >= 0, 'runVitest must still pass --coverage')
  assert.ok(capIndex < coverageIndex, 'the worker cap must not sit inside the coverage-only branch')
  assert.match(config, /maxWorkers: vitestWorkerBudget\(\)/)
})
