import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  LINT_RULESET_BASELINE,
  normalizeRuleset,
  overrideRuleCounts,
  readLiveRuleset,
  rulesetProblems,
} from '../../../checks/quality/lint-ruleset.ts'
import { ROOT } from '../../helpers/paths.ts'

function tracked(): unknown {
  return JSON.parse(fs.readFileSync(path.join(ROOT, LINT_RULESET_BASELINE), 'utf8'))
}

test('the Oxlint rule set matches the tracked severity ledger', () => {
  const live = readLiveRuleset(ROOT)
  const problems = rulesetProblems(tracked(), live)
  assert.deepEqual(problems, [], problems.join('\n'))
})

test('the ledger records every override with its rules, so a downgrade is visible in review', () => {
  const live = readLiveRuleset(ROOT)
  assert.ok(live.overrides.length > 0, 'an empty rule set proves nothing')
  assert.deepEqual(
    overrideRuleCounts(live),
    [69, 6, 6, 2, 8, 10],
    'adding or removing a rule changes an override count; update the ledger with an independent review',
  )
  for (const [index, override] of live.overrides.entries()) {
    assert.ok(Object.keys(override.rules).length > 0, `override[${index}] (${override.files}) records no rules`)
  }
  const total = live.overrides.reduce((sum, override) => sum + Object.keys(override.rules).length, 0)
  assert.ok(total >= 100, `the ledger should cover the whole explicit rule set (got ${total})`)
})

test('a single severity downgrade fails with the override, the rule, and both levels', () => {
  const live = readLiveRuleset(ROOT)
  const first = live.overrides[0]
  assert.ok(first)
  const name = Object.keys(first.rules)[0]
  assert.ok(name)
  const downgraded = normalizeRuleset({
    overrides: live.overrides.map((override, index) => ({
      files: override.files.split(', '),
      rules: index === 0 ? { ...override.rules, [name]: 'off' } : override.rules,
    })),
  })
  const problems = rulesetProblems(tracked(), downgraded).join('\n')
  assert.match(problems, new RegExp(`override\\[0\\].*rule downgraded ${name.replaceAll('/', '\\/')} error -> off`))
})

test('a missing or empty ledger fails closed instead of passing vacuously', () => {
  assert.match(rulesetProblems(null, readLiveRuleset(ROOT)).join('\n'), /missing or malformed/)
  const empty = rulesetProblems({ overrides: [] }, normalizeRuleset({ overrides: [] })).join('\n')
  assert.match(empty, /no overrides parsed/)
})
