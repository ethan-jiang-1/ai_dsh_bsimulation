import { test } from 'vitest'
import assert from 'node:assert/strict'
import { bsim, initViaCli } from '../helpers/run.ts'

/** The `brief --json` readiness row this suite reads. */
interface BriefJson {
  readiness: { state: string; completeness: string }
  digest: string
}

test('brief --json reports readiness and --write renders', () => {
  const runDir = initViaCli('quick_review', { seed: true })
  const json = bsim(['brief', runDir, '--json'])
  assert.equal(json.status, 0, json.stderr)
  const parsed = JSON.parse(json.stdout) as BriefJson
  assert.equal(parsed.readiness.state, 'ready_with_gaps')
  assert.equal(parsed.readiness.completeness, 'complete')
  assert.match(parsed.digest, /^[a-f0-9]{64}$/)

  const write = bsim(['brief', runDir, '--write'])
  assert.equal(write.status, 0, write.stderr)
  assert.match(write.stdout.trim(), /^[a-f0-9]{64}$/)

  const check = bsim(['check', runDir, '--gate', 'brief'])
  assert.equal(check.status, 0, check.stdout + check.stderr)
  assert.match(check.stdout, /PASS brief/)
})

test('brief names a missing assessment/DECISION.json', () => {
  const runDir = initViaCli('quick_review')
  const result = bsim(['brief', runDir])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /assessment\/DECISION\.json|missing/)
})

test('brief refuses an unknown flag', () => {
  const runDir = initViaCli('quick_review', { seed: true })
  const result = bsim(['brief', runDir, '--nope'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /unknown flag/)
})
