import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ensureBrief } from '../../helpers/brief.ts'
import {
  phaseSkill,
  nextAction,
  nextGate,
  readQuestion,
  readCompassFacts,
  deriveCompass,
} from '../../../packages/bizsim-pack/src/lib/navigation.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { mutateState, newState, readState, type RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { bsim, confirmFrame, freshRun, workspaceOf } from '../../helpers/run.ts'

/** A complete RunState; each resolver case overrides only the fields it names. */
function navState(overrides: Partial<RunState>): RunState {
  return {
    ...newState({ runId: 'case-nav', runType: 'decision_review', bpSha256: 'a'.repeat(64) }),
    ...overrides,
  }
}

function at(runDir: string, phase: RunState['phase'], status: RunState['status'] = 'draft_by_agent'): RunState {
  mutateState(runDir, (state) => {
    state.phase = phase
    state.status = status
  })
  return readState(runDir)
}

test('the resolver covers every reachable state and route', () => {
  const runDir = freshRun({ type: 'decision_review' })
  assert.equal(phaseSkill(readState(runDir)), 'intake')
  assert.equal(phaseSkill(at(runDir, 'framed')), 'basis')
  assert.equal(phaseSkill(at(runDir, 'basis')), 'basis')
  assert.equal(phaseSkill(at(runDir, 'simulated')), 'simulate')
  assert.equal(phaseSkill(at(runDir, 'reviewed', 'human_review_needed')), 'synthesize')
  assert.equal(phaseSkill(at(runDir, 'reviewed', 'human_review_needed'), { reviewRoute: 'finalize' }), 'deliver')
  assert.equal(phaseSkill(at(runDir, 'reviewed', 'human_review_needed'), { reviewRoute: 'candidates' }), 'candidate')
  assert.equal(
    phaseSkill(at(runDir, 'reviewed', 'human_review_needed'), { reviewRoute: 'candidates', candidateDisposition: 'adopt' }),
    'candidate',
  )
  assert.equal(phaseSkill(at(runDir, 'reviewed', 'human_review_needed'), { reviewRoute: 'stop' }), null)
  assert.equal(phaseSkill(at(runDir, 'candidates')), 'candidate')
  assert.equal(phaseSkill(at(runDir, 'validated')), 'deliver')
  assert.equal(phaseSkill(at(runDir, 'closed', 'closed_unpublished')), 'deliver')
  assert.equal(phaseSkill(at(runDir, 'closed', 'accepted_working_view')), null)
  assert.equal(phaseSkill(at(runDir, 'closed')), null, 'legacy closed+draft is repairable, not a deliverable skill')
  assert.match(nextAction(at(runDir, 'closed')), /advance --to closed/)
  assert.equal(phaseSkill(at(runDir, 'simulated', 'blocked')), null)
  assert.equal(phaseSkill(at(runDir, 'simulated', 'superseded')), null)
})

test('the resolver reads the recorded route and disposition from the case', () => {
  const runDir = freshRun({ type: 'decision_review' })
  at(runDir, 'reviewed', 'human_review_needed')
  appendDecision(runDir, { type: 'review_route', option: 'candidates', owner: 'operator' })
  const reviewed = readState(runDir)
  const facts = readCompassFacts(runDir)
  assert.equal(phaseSkill(reviewed, facts), 'candidate')
  assert.match(nextAction(reviewed, facts), /candidate|PEV-C/i)
  mutateState(runDir, (state) => {
    state.phase = 'validated'
    state.active_candidate = 'C1'
  })
  fs.mkdirSync(path.join(runDir, 'candidates/C1'), { recursive: true })
  // Adopt verifies the brief's guards: a current-schema case at validated owns one.
  ensureBrief(runDir)
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  const returned = readState(runDir)
  assert.equal(phaseSkill(returned, readCompassFacts(runDir)), 'deliver')
})

test('the next gate matches the phase graph for short and long runs', () => {
  const runDir = freshRun({ type: 'quick_review' })
  assert.deepEqual(nextGate(readState(runDir)), { target: 'framed', gates: ['frame'] })
  assert.deepEqual(nextGate(at(runDir, 'basis')), {
    target: 'simulated',
    gates: ['basis', 'sources', 'authorize'],
  })
  assert.deepEqual(nextGate(at(runDir, 'simulated')), {
    target: 'reviewed',
    gates: ['authorize', 'structure', 'brief', 'assessment', 'scenario'],
  })
  assert.deepEqual(nextGate(at(runDir, 'validated')), {
    target: 'closed',
    gates: ['authorize', 'structure', 'brief', 'record', 'final', 'review'],
  })

  const long = freshRun({ type: 'stress_test' })
  assert.deepEqual(nextGate(at(long, 'simulated')), {
    target: 'reviewed',
    gates: ['authorize', 'structure', 'brief', 'assessment', 'scenario', 'panel', 'pev'],
  })
})

test('the question is pending until H0 explicitly confirms RUN.md', () => {
  const runDir = freshRun({ type: 'quick_review' })
  assert.equal(readQuestion(runDir), '(H0 pending)')
  const before = deriveCompass(runDir, readState(runDir))
  assert.match(before, /## Question\n\n\(H0 pending\)/)
  assert.match(before, /Entry skill: `intake`/)

  const runFile = path.join(runDir, 'RUN.md')
  fs.writeFileSync(runFile, fs.readFileSync(runFile, 'utf8').replace('TBD in H0.', 'Should we enter DACH?'), 'utf8')
  assert.equal(readQuestion(runDir), '(H0 pending)')
  assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0)
  assert.equal(readQuestion(runDir), 'Should we enter DACH?')
  const after = deriveCompass(runDir, readState(runDir))
  assert.match(after, /Should we enter DACH\?/)
  assert.doesNotMatch(after, /\(H0 pending\)/)

  const listed = bsim(['list', '--workspace', workspaceOf(runDir)])
  assert.equal(listed.status, 0, listed.stderr)
  assert.match(listed.stdout, /Should we enter DACH\?/)
})

test('the compass is derived, route-aware, and byte-identical', () => {
  const runDir = freshRun({ type: 'stress_test' })
  const state = readState(runDir)
  const text = deriveCompass(runDir, state)
  assert.match(text, new RegExp(`^# CASE — ${path.basename(runDir)}$`, 'm'))
  assert.match(text, /- phase: intake/)
  assert.match(text, /- status: agent working \(draft_by_agent\)/)
  assert.match(text, /- run_type: stress_test/)
  assert.match(text, /- schema: 12/)
  assert.match(text, /- posture: none/)
  assert.match(text, /Entry skill: `intake`/)
  assert.match(text, /FINAL: `deliverables\/FINAL\.md` \(not yet\)/)
  assert.doesNotMatch(text, /session_id|basis_digest|- revision:|- updated_at:/)

  const first = deriveCompass(runDir, state)
  assert.equal(first, text)
})

test('the compass names the next skill when the route is known', () => {
  const runDir = freshRun({ type: 'decision_review' })
  at(runDir, 'reviewed', 'human_review_needed')
  appendDecision(runDir, { type: 'review_route', option: 'finalize', owner: 'operator' })
  const text = deriveCompass(runDir, readState(runDir))
  assert.match(text, /Entry skill: `deliver`/)
  assert.match(text, /H2|FINAL/)
})

test('the candidates next action names the confirmed set and its round', () => {
  const runDir = freshRun({ type: 'decision_review' })
  mutateState(runDir, (state) => {
    state.phase = 'candidates'
    state.status = 'draft_by_agent'
    state.comparison_round = 2
  })
  const text = nextAction(readState(runDir))
  assert.match(text, /every confirmed set member/)
  assert.match(text, /comparison round 2/)
  assert.doesNotMatch(text, /the active candidate/)
})

test('an exhausted candidate route is not told to record H2', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const fsx = fs
  mutateState(runDir, (state) => {
    state.phase = 'validated'
    state.status = 'blocked'
    state.comparison_round = 3
  })
  fsx.mkdirSync(path.join(runDir, 'candidates/C1/pev/c'), { recursive: true })
  fsx.writeFileSync(path.join(runDir, 'candidates/C1/PLAN.md'), '# PLAN\n', 'utf8')
  fsx.mkdirSync(path.join(runDir, 'decisions'), { recursive: true })
  fsx.writeFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-001 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
      '',
    ].join('\n'),
    'utf8',
  )
  for (const iteration of [1, 2, 3]) {
    const lane = path.join(runDir, `candidates/C1/pev/c/iter-${iteration}`)
    fsx.mkdirSync(lane, { recursive: true })
    fsx.writeFileSync(path.join(lane, 'VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n', 'utf8')
  }
  // The compass is the surface a human actually reads; it must not point at a
  // decision the CLI refuses.
  const compass = deriveCompass(runDir, readState(runDir))
  assert.match(compass, /terminal-blocked/i)
  assert.doesNotMatch(compass, /record candidate_disposition/)
  assert.match(nextAction(readState(runDir), { routeExhausted: true }), /terminal-blocked/i)
})

test('the compass names a declared posture', () => {
  const runDir = freshRun({ type: 'quick_review' })
  confirmFrame(runDir)
  const text = deriveCompass(runDir, readState(runDir))
  assert.match(text, /- posture: family=underwriting, evidence=bp_only, output=brief/)
})

test('a duplicate posture table shows none in the compass', () => {
  const runDir = freshRun({ type: 'quick_review' })
  confirmFrame(runDir)
  fs.appendFileSync(
    path.join(runDir, 'frame/GOAL.md'),
    '\n## Run posture\n\n| field | value | source | note |\n|---|---|---|---|\n'
      + '| family | platform | declared | second table |\n',
    'utf8',
  )
  const text = deriveCompass(runDir, readState(runDir))
  assert.match(text, /- posture: none/)
})

test('a blocked run never advises block_disposition block, and a candidates-route H2 is never advised at reviewed', () => {
  const blocked = navState({
    run_id: 'case-blocked',
    phase: 'simulated',
    status: 'blocked',
  })
  const blockedAdvice = nextAction(blocked)
  assert.match(blockedAdvice, /block_disposition\s+resume\|supersede/)
  assert.doesNotMatch(blockedAdvice, /block_disposition\s+block\b/, `must not advise block on an already-blocked run: ${blockedAdvice}`)
  assert.equal(phaseSkill(blocked), null)

  // Boundary: a closed+blocked run accepts no block_disposition options at all.
  const closedBlocked: RunState = { ...blocked, phase: 'closed' }
  assert.equal(nextAction(closedBlocked), 'Terminal; no further action.')

  const reviewedCandidates = navState({
    run_id: 'case-reviewed',
    phase: 'reviewed',
    status: 'human_review_needed',
  })
  const legacyFacts = { reviewRoute: 'candidates', candidateDisposition: 'adopt' }
  const reviewedAdvice = nextAction(reviewedCandidates, legacyFacts)
  assert.doesNotMatch(reviewedAdvice, /record candidate_disposition|advance to closed/i, `must not advise H2 at reviewed on candidates route: ${reviewedAdvice}`)
  assert.match(reviewedAdvice, /candidate|PEV-C/i)
  assert.equal(phaseSkill(reviewedCandidates, legacyFacts), 'candidate')

  // Verify deriveCompass / reviewedGate on a reviewed candidates-route run with legacy H2 row.
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-nav-spec-'))
  try {
    fs.mkdirSync(path.join(runDir, 'decisions'), { recursive: true })
    fs.writeFileSync(
      path.join(runDir, 'decisions/DECISIONS.md'),
      [
        '| decision_id | type | node | option | candidate_id | owner | status | note |',
        '|---|---|---|---|---|---|---|---|',
        '| DEC-001 | review_route | reviewed | candidates | none | user | confirmed | |',
        '| DEC-002 | candidate_disposition | reviewed | adopt | none | user | confirmed | legacy |',
        '',
      ].join('\n'),
      'utf8',
    )
    const compass = deriveCompass(runDir, navState({
      ...reviewedCandidates,
      iteration: 1,
      run_schema_version: 11,
      active_decision: 'DEC-002',
      active_candidate: null,
      language: 'zh',
    }))
    assert.match(compass, /- Gate: candidates: `review`/, `reviewedGate must not route candidates+legacy-H2 to closed:\n${compass}`)
    assert.doesNotMatch(compass, /- Gate: closed:/)
  } finally {
    fs.rmSync(runDir, { recursive: true, force: true })
  }

  // Boundary: finalize at reviewed and validated on candidates route still advise H2/deliver.
  assert.match(nextAction(reviewedCandidates, { reviewRoute: 'finalize' }), /candidate_disposition/)
  assert.equal(phaseSkill(reviewedCandidates, { reviewRoute: 'finalize' }), 'deliver')
  const validated: RunState = { ...reviewedCandidates, phase: 'validated', status: 'draft_by_agent' }
  assert.match(nextAction(validated, legacyFacts), /candidate_disposition/)
  assert.equal(phaseSkill(validated, legacyFacts), 'deliver')
})
