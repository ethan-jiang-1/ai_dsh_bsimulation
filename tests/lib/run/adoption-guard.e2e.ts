import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { bsim, initViaCli, writeCandidate } from '../../helpers/run.ts'
import { makeLegacy } from '../../helpers/legacy.ts'
import { ensureBrief, sampleBrief } from '../../helpers/brief.ts'
import { validateBrief } from '../../../packages/bizsim-pack/src/lib/brief.ts'

interface GuardCondition {
  id: string
  severity: string
  status: string
  text: string
}

interface GuardBrief {
  call?: { recommendation?: string; trigger?: unknown }
  instrument?: { validation?: { conditions?: GuardCondition[] } }
}

function validatedSingleMemberRun(): string {
  const runDir = initViaCli('decision_review')
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  state.phase = 'reviewed'
  state.status = 'human_review_needed'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  writeCandidate(runDir, 'C1')
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1']).status, 0)
  const next = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  next.phase = 'validated'
  next.status = 'human_review_needed'
  next.active_candidate = 'C1'
  next.basis_digest = next.basis_digest ?? 'c'.repeat(64)
  fs.writeFileSync(stateFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  return runDir
}

function setGuard(runDir: string, status: string, recommendation = 'conditional_go'): GuardBrief {
  const file = path.join(runDir, 'assessment/DECISION.json')
  const brief = JSON.parse(fs.readFileSync(file, 'utf8')) as GuardBrief
  const call = brief.call ?? {}
  call.recommendation = recommendation
  if (recommendation !== 'no_go') delete call.trigger
  brief.call = call
  const instrument = brief.instrument ?? {}
  const validation = instrument.validation ?? {}
  validation.conditions = [
    { id: 'G-1', severity: 'critical', status, text: 'funding proof received' },
  ]
  instrument.validation = validation
  brief.instrument = instrument
  fs.writeFileSync(file, `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
  return brief
}

test('an unsatisfied critical guard blocks adoption', () => {
  const runDir = validatedSingleMemberRun()
  ensureBrief(runDir)
  setGuard(runDir, 'unsatisfied')
  const adopt = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human'])
  assert.equal(adopt.status, 2)
  assert.match(adopt.stderr, /critical guard/)
  setGuard(runDir, 'satisfied')
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human']).status, 0)
})

test('an unsatisfied critical guard in brief.call.recommendation blocks adoption', () => {
  const runDir = validatedSingleMemberRun()
  ensureBrief(runDir)
  const invalidBrief = setGuard(runDir, 'unsatisfied', 'conditional_go')
  assert.deepEqual(validateBrief(invalidBrief, { runType: 'decision_review' }).errors, [])

  const stateBefore = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')
  const decisionsBefore = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
  const blocked = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human'])
  assert.equal(blocked.status, 2)
  assert.match(blocked.stderr, /critical guard.*G-1/)
  assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), stateBefore)
  assert.equal(fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8'), decisionsBefore)

  // Boundary: go/no_go with open condition does not block adopt, and satisfied conditional_go passes.
  const goBrief = setGuard(runDir, 'unsatisfied', 'go')
  assert.deepEqual(validateBrief(goBrief, { runType: 'decision_review' }).errors, [])
  const goAdopt = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human'])
  assert.equal(goAdopt.status, 0)

  const runDir2 = validatedSingleMemberRun()
  ensureBrief(runDir2)
  setGuard(runDir2, 'unsatisfied', 'conditional_go')
  assert.equal(bsim(['decide', runDir2, '--type', 'candidate_disposition', '--option', 'revise', '--owner', 'human']).status, 0)

  const runDir3 = validatedSingleMemberRun()
  ensureBrief(runDir3)
  const satBrief = setGuard(runDir3, 'satisfied', 'conditional_go')
  assert.deepEqual(validateBrief(satBrief, { runType: 'decision_review' }).errors, [])
  assert.equal(bsim(['decide', runDir3, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human']).status, 0)
})

test('corrupt or null DECISION.json fails closed on adoption', () => {
  const runDir = validatedSingleMemberRun()
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  const briefFile = path.join(runDir, 'assessment/DECISION.json')
  const stateBefore = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')
  const decisionsBefore = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')

  for (const payload of ['{bad json\n', 'null\n', '[]\n']) {
    fs.writeFileSync(briefFile, payload, 'utf8')
    const adopt = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human'])
    assert.equal(adopt.status, 2)
    assert.match(adopt.stderr, /DECISION\.json|JSON|corrupt/i)
    assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), stateBefore)
    assert.equal(fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8'), decisionsBefore)
  }

  // Non-adopt disposition is not blocked by adopt-guard reading.
  const revise = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'revise', '--owner', 'human'])
  assert.equal(revise.status, 0)

  // A current-schema case at validated owns its brief: absence is a refusal.
  const currentRun = validatedSingleMemberRun()
  fs.rmSync(path.join(currentRun, 'assessment/DECISION.json'), { force: true })
  assert.equal(fs.existsSync(path.join(currentRun, 'assessment/DECISION.json')), false)
  const absent = bsim(['decide', currentRun, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human'])
  assert.equal(absent.status, 2)
  assert.match(absent.stderr, /adopt requires assessment\/DECISION\.json/)

  // A legacy bundle (no run_schema_version) keeps the historical adoption path.
  const runDirLegacy = validatedSingleMemberRun()
  fs.rmSync(path.join(runDirLegacy, 'assessment/DECISION.json'), { force: true })
  makeLegacy(runDirLegacy)
  const legacyBriefCheck = sampleBrief(runDirLegacy)
  assert.ok(legacyBriefCheck)
  fs.rmSync(path.join(runDirLegacy, 'assessment/DECISION.json'), { force: true })
  assert.equal(
    bsim(['decide', runDirLegacy, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human']).status,
    0,
    'a legacy bundle keeps adopting without a brief',
  )
})
