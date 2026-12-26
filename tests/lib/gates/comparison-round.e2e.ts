import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { planDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { at } from '../../helpers/paths.ts'
import { advanceViaCli, bsim, confirmFrame, initViaCli, seedReviewed, writeCandidate, writePanel, writePevLane } from '../../helpers/run.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

function candidatesPhaseRun(ids: string[]) {
  const runDir = initViaCli('decision_review')
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as RunState
  state.phase = 'reviewed'
  state.status = 'human_review_needed'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  for (const id of ids) writeCandidate(runDir, id)
  const selected = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', ids.join(','), '--owner', 'operator'])
  assert.equal(selected.status, 0, selected.stderr)
  const next = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as RunState
  next.phase = 'candidates'
  next.status = 'draft_by_agent'
  next.basis_digest = 'c'.repeat(64)
  fs.writeFileSync(stateFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  // The fixture PLAN headers carry a TBD basis digest; align them so only the
  // round binding varies in these tests.
  for (const id of ids) {
    const plan = path.join(runDir, 'candidates', id, 'PLAN.md')
    fs.writeFileSync(plan, fs.readFileSync(plan, 'utf8').replace('source_basis_digest: TBD', `source_basis_digest: ${'c'.repeat(64)}`), 'utf8')
  }
  return runDir
}

function writeRoundLane(runDir: string, candidate: string, { round, verdict = 'pass' }: { round: number; verdict?: string }) {
  const state = readState(runDir)
  const lane = path.join(runDir, 'candidates', candidate, 'pev/c', 'iter-1')
  fs.mkdirSync(lane, { recursive: true })
  const headers = [
    `- source_iteration: ${state.iteration}`,
    `- plan_digest: ${planDigest(runDir, candidate)}`,
    `- comparison_round: ${round}`,
    '- validated_by: validator',
    '- source_set: PLAN.md',
  ].join('\n')
  const plan = `# PLAN\n\n${headers}\n\n## Hooks\n\n| hook_id | check | required evidence | pass condition |\n|---|---|---|---|\n| H-001 | artifact exists | the artifact | non-empty |\n`
  const hookResult = verdict === 'pass' ? 'pass' : 'fail'
  const validate = `# VALIDATE\n\n${headers}\n\nvalidation_verdict: ${verdict}\n\n## Hook results\n\n| hook_id | result | evidence |\n|---|---|---|\n| H-001 | ${hookResult} | basis/basis.json B-001 verified via bsim check |\n\n## Findings\n\n| finding_id | severity | basis_refs | required_action |\n|---|---|---|---|\n`
  const disposition = `# DISPOSITION\n\n## Disposition\n\n| finding_id | disposition | reason | landing |\n|---|---|---|---|\n\n## Next\n\n- ${verdict === 'pass' ? 'advance' : 'repair or escalate'}\n`
  fs.writeFileSync(path.join(lane, 'PLAN.md'), plan, 'utf8')
  fs.writeFileSync(path.join(lane, 'EXECUTE.md'), '# EXECUTE\n', 'utf8')
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), validate, 'utf8')
  fs.writeFileSync(path.join(lane, 'DISPOSITION.md'), disposition, 'utf8')
}

test('a confirmed set stamps comparison round 1', () => {
  const runDir = candidatesPhaseRun(['C1', 'C2'])
  assert.equal(readState(runDir).comparison_round, 1)
})

test('a candidate PEV-C iteration must carry the open comparison round', () => {
  const runDir = candidatesPhaseRun(['C1', 'C2'])
  writeRoundLane(runDir, 'C1', { round: 2 })
  const result = runGate(runDir, 'pev')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /comparison_round 2 does not match 1/)

  const strict = [...fs.readdirSync(path.join(runDir, 'candidates/C1/pev/c/iter-1'))]
  assert.ok(strict.includes('VALIDATE.md'))
  for (const name of ['PLAN.md', 'VALIDATE.md']) {
    const file = path.join(runDir, 'candidates/C1/pev/c/iter-1', name)
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('comparison_round: 2', 'comparison_round: 1'), 'utf8')
  }
  // Aggregate completeness: C2 still owes its current-round lane.
  writeRoundLane(runDir, 'C2', { round: 1, verdict: 'pass' })
  assert.equal(runGate(runDir, 'pev').ok, true, runGate(runDir, 'pev').errors.join('; '))
})

test('the pev gate aggregates every confirmed member in the current round', () => {
  const runDir = candidatesPhaseRun(['C1', 'C2'])
  writeRoundLane(runDir, 'C1', { round: 1, verdict: 'pass' })

  // C2 has no lane at all: the set is incomplete.
  const missing = runGate(runDir, 'pev')
  assert.equal(missing.ok, false)
  assert.match(missing.errors.join('; '), /C2.*has no current-round PEV-C/)

  // C2 presents a stale-round pass: still not a current-round result.
  writeRoundLane(runDir, 'C2', { round: 2, verdict: 'pass' })
  const stale = runGate(runDir, 'pev')
  assert.equal(stale.ok, false)
  assert.match(stale.errors.join('; '), /comparison_round 2 does not match 1/)

  // C2 presents the current round: the set passes.
  const iter2 = path.join(runDir, 'candidates/C2/pev/c/iter-1')
  for (const name of ['PLAN.md', 'VALIDATE.md']) {
    const file = path.join(iter2, name)
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('comparison_round: 2', 'comparison_round: 1'), 'utf8')
  }
  const complete = runGate(runDir, 'pev')
  assert.equal(complete.ok, true, complete.errors.join('; '))

  // A newest failing iteration on C2 fails the set even with an earlier pass.
  writeRoundLane(runDir, 'C2', { round: 1, verdict: 'fail' })
  const lane = path.join(runDir, 'candidates/C2/pev/c/iter-2')
  fs.mkdirSync(lane, { recursive: true })
  for (const name of ['PLAN.md', 'EXECUTE.md', 'DISPOSITION.md', 'VALIDATE.md']) {
    fs.copyFileSync(path.join(iter2, name), path.join(lane, name))
  }
  const validate = path.join(lane, 'VALIDATE.md')
  fs.writeFileSync(validate, fs.readFileSync(validate, 'utf8').replace('validation_verdict: pass', 'validation_verdict: fail'), 'utf8')
  const regressed = runGate(runDir, 'pev')
  assert.equal(regressed.ok, false)
  assert.match(regressed.errors.join('; '), /iter-2 validation_verdict is fail/)
})

function reviewedDecisionRun() {
  const runDir = initViaCli('decision_review')
  confirmFrame(runDir)
  advanceViaCli(runDir, ['framed', 'basis'])
  seedReviewed(runDir)
  advanceViaCli(runDir, ['simulated'])
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  advanceViaCli(runDir, ['reviewed'])
  return runDir
}

test('a confirmed multi-member set advances to validated and records H2', () => {
  const runDir = reviewedDecisionRun()
  writeCandidate(runDir, 'C1')
  writeCandidate(runDir, 'C2')
  const selected = bsim([
    'decide', runDir, '--type', 'candidate_selection', '--option', 'select',
    '--candidates', 'C1,C2', '--owner', 'operator',
  ])
  assert.equal(selected.status, 0, selected.stderr)
  const routed = bsim(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator'])
  assert.equal(routed.status, 0, routed.stderr)
  const candidates = bsim(['advance', runDir, '--to', 'candidates'])
  assert.equal(candidates.status, 0, candidates.stderr)

  writeRoundLane(runDir, 'C1', { round: 1 })
  writeRoundLane(runDir, 'C2', { round: 1 })
  const pev = runGate(runDir, 'pev')
  assert.equal(pev.ok, true, pev.errors.join('; '))

  const validated = bsim(['advance', runDir, '--to', 'validated'])
  assert.equal(validated.status, 0, validated.stderr)
  assert.equal(readState(runDir).phase, 'validated')

  const h2 = bsim([
    'decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt',
    '--candidate', 'C2', '--owner', 'operator',
  ])
  assert.equal(h2.status, 0, h2.stderr)
  const ledger = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
  assert.match(ledger, /\| DEC-\d+ \| candidate_disposition \| validated \| adopt \| C2 \|/)
})

test('checkPev rejects empty candidate pev-c directory without iter folders under confirmed comparison set', () => {
  const runDir = reviewedDecisionRun()
  writeCandidate(runDir, 'C1')
  writeCandidate(runDir, 'C2')
  assert.equal(
    bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2', '--owner', 'operator']).status,
    0,
  )
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator']).status, 0)
  assert.equal(bsim(['advance', runDir, '--to', 'candidates']).status, 0)

  writeRoundLane(runDir, 'C1', { round: 1 })
  fs.mkdirSync(path.join(runDir, 'candidates/C2/pev/c'), { recursive: true })
  const pev = runGate(runDir, 'pev')
  assert.equal(pev.ok, false)
  assert.match(pev.errors.join('; '), /candidates\/C2\/pev\/c has no current-round PEV-C iteration/)
})

test('candidate_selection retry reconfirmation succeeds at candidates phase and candidate skill orders selection before plan gate', () => {
  const skill = fs.readFileSync(at('packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md'), 'utf8')
  const selectPos = skill.indexOf('--type candidate_selection')
  const planCheckPos = skill.indexOf('--gate plan')
  assert.ok(selectPos !== -1 && planCheckPos !== -1 && selectPos < planCheckPos,
    'candidate/SKILL.md must order candidate_selection before --gate plan')

  const runDir = reviewedDecisionRun()
  writeCandidate(runDir, 'C1')
  writeCandidate(runDir, 'C2')
  assert.equal(
    bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2', '--owner', 'operator']).status,
    0,
  )
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator']).status, 0)
  assert.equal(bsim(['advance', runDir, '--to', 'candidates']).status, 0)
  assert.equal(readState(runDir).phase, 'candidates')
  assert.equal(readState(runDir).comparison_round, 1)

  writeRoundLane(runDir, 'C1', { round: 1, verdict: 'fail' })
  writeRoundLane(runDir, 'C2', { round: 1, verdict: 'pass' })

  // Boundary: non-select option or wrong-member set at candidates still fails.
  const reviseRes = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'revise', '--owner', 'operator'])
  assert.notEqual(reviseRes.status, 0)

  // Boundary: candidates phase without an existing confirmed comparison set rejects initial selection.
  const emptyCandidatesRun = reviewedDecisionRun()
  writeCandidate(emptyCandidatesRun, 'C1')
  const stUnconfirmed = JSON.parse(fs.readFileSync(path.join(emptyCandidatesRun, 'state.json'), 'utf8')) as RunState
  stUnconfirmed.phase = 'candidates'
  fs.writeFileSync(path.join(emptyCandidatesRun, 'state.json'), `${JSON.stringify(stUnconfirmed, null, 2)}\n`, 'utf8')
  const unconfirmedRes = bsim(['decide', emptyCandidatesRun, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1', '--owner', 'operator'])
  assert.notEqual(unconfirmedRes.status, 0)
  assert.match(unconfirmedRes.stderr, /no confirmed comparison set/)

  // Revise C1 PLAN.md and reconfirm at candidates phase -> round advances to 2.
  fs.appendFileSync(path.join(runDir, 'candidates/C1/PLAN.md'), '\nRevised constraint.\n', 'utf8')
  const retry = bsim([
    'decide', runDir, '--type', 'candidate_selection', '--option', 'select',
    '--candidates', 'C1,C2', '--owner', 'operator',
  ])
  assert.equal(retry.status, 0, retry.stderr)
  assert.equal(readState(runDir).comparison_round, 2)
})
