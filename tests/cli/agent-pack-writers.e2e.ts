import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { bsim, freshRun } from '../helpers/run.ts'

test('feedback and block refuse an agent_pack mismatch without writing', () => {
  const runDir = freshRun()
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as {
    run_schema_version: number
    agent_pack: Record<string, unknown>
  }
  // Same schema, different identity: drop the behaviour/asset digests so the
  // full digest decides, then point it at another pack.
  delete state.agent_pack.behaviorDigest
  delete state.agent_pack.assetsDigest
  state.agent_pack.digest = 'f'.repeat(64)
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)

  const feedbackFile = path.join(runDir, 'human/FEEDBACK.md')
  const journalFile = path.join(runDir, 'journal.md')
  const before = {
    feedback: fs.readFileSync(feedbackFile, 'utf8'),
    journal: fs.readFileSync(journalFile, 'utf8'),
    state: fs.readFileSync(stateFile, 'utf8'),
  }

  const feedback = bsim(['feedback', runDir, '--text', 'mismatched feedback must not land'])
  assert.equal(feedback.status, 2, feedback.stdout + feedback.stderr)
  assert.match(feedback.stderr, /agent pack mismatch/)
  const block = bsim(['block', runDir, '--reason', 'mismatched block must not land'])
  assert.equal(block.status, 2, block.stdout + block.stderr)
  assert.match(block.stderr, /agent pack mismatch/)

  assert.equal(fs.readFileSync(feedbackFile, 'utf8'), before.feedback, 'feedback wrote under a pack mismatch')
  assert.equal(fs.readFileSync(journalFile, 'utf8'), before.journal, 'block wrote under a pack mismatch')
  assert.equal(fs.readFileSync(stateFile, 'utf8'), before.state, 'a refused writer changed the state')
})

test('matching pack feedback and block still write', () => {
  const runDir = freshRun()
  const feedback = bsim(['feedback', runDir, '--text', 'feedback under the matching pack'])
  assert.equal(feedback.status, 0, feedback.stderr)
  const block = bsim(['block', runDir, '--reason', 'block under the matching pack'])
  assert.equal(block.status, 0, block.stderr)
  const text = fs.readFileSync(path.join(runDir, 'human/FEEDBACK.md'), 'utf8')
  assert.match(text, /feedback under the matching pack/)
  assert.match(text, /BLOCK REQUEST: block under the matching pack/)
})

test('trace --write and a failing check refuse an agent-pack mismatch without writing', () => {
  const runDir = freshRun()
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as {
    run_schema_version: number
    agent_pack: Record<string, unknown>
  }
  delete state.agent_pack.behaviorDigest
  delete state.agent_pack.assetsDigest
  state.agent_pack.digest = 'f'.repeat(64)
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)

  const traceFile = path.join(runDir, 'TRACE.md')
  const checksFile = path.join(runDir, 'logs/checks.md')
  const before = {
    checks: fs.readFileSync(checksFile, 'utf8'),
    state: fs.readFileSync(stateFile, 'utf8'),
  }
  assert.equal(fs.existsSync(traceFile), false)

  const trace = bsim(['trace', runDir, '--write'])
  assert.equal(trace.status, 2, trace.stdout + trace.stderr)
  assert.match(trace.stderr, /agent pack mismatch/)
  assert.equal(fs.existsSync(traceFile), false, 'trace --write wrote TRACE.md under a pack mismatch')

  const check = bsim(['check', runDir, '--gate', 'structure'])
  assert.equal(check.status, 2, check.stdout + check.stderr)
  assert.match(check.stderr, /agent pack mismatch/)
  assert.equal(fs.readFileSync(checksFile, 'utf8'), before.checks, 'a refused check appended an audit row')
  assert.equal(fs.readFileSync(stateFile, 'utf8'), before.state, 'a refused writer changed the state')

  // `--gate pack` diagnoses the mismatch itself, so its FAIL row MUST still append to logs/checks.md.
  const packCheck = bsim(['check', runDir, '--gate', 'pack'])
  assert.equal(packCheck.status, 1, packCheck.stdout + packCheck.stderr)
  const afterPackChecks = fs.readFileSync(checksFile, 'utf8')
  assert.match(afterPackChecks.slice(before.checks.length), /\|\s*check:pack\s*\|\s*FAIL\s*\|/)
})
