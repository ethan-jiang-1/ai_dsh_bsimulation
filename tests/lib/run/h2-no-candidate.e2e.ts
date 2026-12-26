import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { bsim, initViaCli, writeFinal } from '../../helpers/run.ts'
import { ensureBrief } from '../../helpers/brief.ts'

function reviewedFinalizeRun(): string {
  const runDir = initViaCli('decision_review')
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  state.phase = 'reviewed'
  state.status = 'human_review_needed'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  const h1 = bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator'])
  assert.equal(h1.status, 0, h1.stderr)
  // H2 adopt verifies the brief's guards: a current-schema case owns one.
  ensureBrief(runDir)
  return runDir
}

test('a decision_review finalize H2 adopt records candidate none', () => {
  const runDir = reviewedFinalizeRun()
  const h2 = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])
  assert.equal(h2.status, 0, h2.stderr)

  const ledger = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
  assert.match(ledger, /\| DEC-\d+ \| candidate_disposition \| reviewed \| adopt \| none \| (human|user|operator) \| confirmed \|/)
})

test('a no-candidate finalize H2 accepts all four dispositions', () => {
  for (const option of ['revise', 'alternative', 'reject']) {
    const runDir = reviewedFinalizeRun()
    const h2 = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', option, '--owner', 'operator'])
    assert.equal(h2.status, 0, `${option}: ${h2.stderr}`)
    const ledger = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
    assert.match(ledger, new RegExp(`\\| DEC-\\d+ \\| candidate_disposition \\| reviewed \\| ${option} \\| none \\| (human|user|operator) \\| confirmed \\|`))
  }
})

function candidateRouteRun(): string {
  const runDir = initViaCli('decision_review')
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  state.phase = 'reviewed'
  state.status = 'human_review_needed'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  fs.mkdirSync(path.join(runDir, 'candidates/C1'), { recursive: true })
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidate', 'C1', '--owner', 'operator']).status, 0)
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator']).status, 0)
  return runDir
}

test('a candidate-route H2 before validated fails without a row', () => {
  const runDir = candidateRouteRun()
  const ledgerFile = path.join(runDir, 'decisions/DECISIONS.md')
  const stateFile = path.join(runDir, 'state.json')
  const ledger = fs.readFileSync(ledgerFile, 'utf8')
  const state = fs.readFileSync(stateFile, 'utf8')
  const refused = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])
  assert.equal(refused.status, 2)
  assert.match(refused.stderr, /validated/)
  assert.equal(fs.readFileSync(ledgerFile, 'utf8'), ledger, 'a refused H2 appended a row')
  assert.equal(fs.readFileSync(stateFile, 'utf8'), state, 'a refused H2 changed state')
})

test('a candidates route at validated still requires a set member', () => {
  const runDir = reviewedFinalizeRun()
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator']).status, 0)
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  state.phase = 'validated'
  state.status = 'draft_by_agent'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  const refused = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])
  assert.equal(refused.status, 2)
  assert.match(refused.stderr, /candidate/)
})

test('without an H2 row, FINAL cannot close the no-candidate run', () => {
  const runDir = reviewedFinalizeRun()
  writeFinal(runDir)
  const blocked = bsim(['advance', runDir, '--to', 'closed'])
  assert.equal(blocked.status, 2)
  assert.match(blocked.stderr, /candidate_disposition/)
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as { phase?: unknown }
  assert.equal(state.phase, 'reviewed')
})
