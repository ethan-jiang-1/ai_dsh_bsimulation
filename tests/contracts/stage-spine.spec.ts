import { test } from 'vitest'
import assert from 'node:assert/strict'
import { deriveStageSpine, STAGE_IDS } from '../../packages/bizsim-pack/src/client/contract/stage-spine.ts'
import { deriveCaseSituation } from '../../packages/bizsim-pack/src/client/contract/situation.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { ZH_INTAKE } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts'
import { EN_INTAKE } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts'
import type { ProjectionData } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { PHASES } from '../../packages/bizsim-pack/src/lib/state.ts'
import { classifyRunStatus, RUN_STATUSES } from '../../packages/bizsim-pack/src/shared/contracts.ts'

// Change B of 2026-12-09-kickoff-briefing-and-stage-spine: the progress strip speaks the five-stage vocabulary the
// Lead speaks (change A) and always answers "do you need me now?". Pure derivation from fields the projection
// already carries; no new read, route, slot or component.

const STAGE_STATES = (p: ProjectionData): string[] => deriveStageSpine(p).steps.map(step => step.state)

function proj(
  phase: string,
  type: string,
  steps: Array<[string, string]> = [],
  hitl: string | null = null,
  refusals: string[] = [],
): ProjectionData {
  return {
    run: { id: 'case-x', phase, type },
    process: { steps: steps.map(([id, state]) => ({ id, state })), refusals },
    ask: hitl ? { hitl: { type: hitl } } : null,
  }
}

test('the stage spine maps every run phase, run type and review progress onto the five stages', () => {
  assert.deepEqual([...STAGE_IDS], ['frame', 'basis', 'simulate', 'review', 'decide'])
  const missing: Array<[string, string]> = [['panel', 'missing'], ['pev-a', 'missing']]
  const panelRan: Array<[string, string]> = [['panel', 'ran'], ['pev-a', 'missing']]
  const pevRunning: Array<[string, string]> = [['panel', 'missing'], ['pev-a', 'running']]
  const full = 'decision_review'
  const table: Array<[string, string, Array<[string, string]>, string[]]> = [
    ['intake', full, [], ['active', 'missing', 'missing', 'missing', 'missing']],
    ['framed', full, [], ['ran', 'active', 'missing', 'missing', 'missing']],
    ['basis', full, [], ['ran', 'active', 'missing', 'missing', 'missing']],
    ['simulated', full, missing, ['ran', 'ran', 'active', 'missing', 'missing']],
    ['simulated', full, panelRan, ['ran', 'ran', 'ran', 'active', 'missing']],
    ['simulated', full, pevRunning, ['ran', 'ran', 'ran', 'active', 'missing']],
    // the route (H1) is answered and nothing is pending: the finalize/H2 work is Decide
    ['reviewed', full, panelRan, ['ran', 'ran', 'ran', 'ran', 'active']],
    ['candidates', full, panelRan, ['ran', 'ran', 'ran', 'ran', 'active']],
    ['validated', full, panelRan, ['ran', 'ran', 'ran', 'ran', 'active']],
    ['closed', full, panelRan, ['ran', 'ran', 'ran', 'ran', 'ran']],
    ['framed', 'stress_test', [], ['ran', 'active', 'missing', 'missing', 'missing']],
    ['simulated', 'quick_review', [['panel', 'n/a'], ['pev-a', 'n/a']], ['ran', 'ran', 'active', 'n/a', 'missing']],
    ['reviewed', 'quick_review', [['panel', 'n/a'], ['pev-a', 'n/a']], ['ran', 'ran', 'ran', 'n/a', 'active']],
    ['closed', 'quick_review', [['panel', 'n/a']], ['ran', 'ran', 'ran', 'n/a', 'ran']],
  ]
  for (const [phase, type, steps, expected] of table) {
    assert.deepEqual(STAGE_STATES(proj(phase, type, steps)), expected, `${type}/${phase}`)
  }
  // every real phase is covered by the table or falls back, never throws
  for (const phase of PHASES) assert.doesNotThrow(() => deriveStageSpine(proj(phase, full)), phase)
  assert.deepEqual(deriveStageSpine(proj('basis', full)).steps.map(step => step.id), STAGE_IDS.map(id => `stage.${id}`))
})

test('the stage spine keeps Review active only while the route choice is open, and Decide covers finalize and H2', () => {
  const review = (hitl: string | null, refusals: string[] = []): string[] =>
    STAGE_STATES(proj('reviewed', 'decision_review', [['panel', 'ran'], ['pev-a', 'ran']], hitl, refusals))
  assert.deepEqual(review('review_route'), ['ran', 'ran', 'ran', 'active', 'missing'])
  assert.deepEqual(review('candidate_selection'), ['ran', 'ran', 'ran', 'ran', 'active'])
  assert.deepEqual(review('candidate_disposition'), ['ran', 'ran', 'ran', 'ran', 'active'])
  assert.deepEqual(review(null, ['review_route: stop']), ['ran', 'ran', 'ran', 'active', 'missing'])
  assert.equal(deriveStageSpine(proj('reviewed', 'decision_review', [], 'candidate_disposition')).need, 'you')
  // back-edges from the candidate route return to Review only when the route is asked again
  assert.deepEqual(STAGE_STATES(proj('validated', 'decision_review', [['panel', 'ran']])), ['ran', 'ran', 'ran', 'ran', 'active'])
})

test('the stage spine says whether the human is needed now', () => {
  assert.equal(deriveStageSpine(proj('simulated', 'decision_review')).need, 'running')
  assert.equal(deriveStageSpine(proj('basis', 'decision_review', [], 'basis_authorize')).need, 'you')
  assert.equal(deriveStageSpine(proj('reviewed', 'decision_review', [], null, ['review_route: stop'])).need, 'stopped')
  assert.equal(deriveStageSpine(proj('reviewed', 'decision_review', [], null, ['block requested: a human must record block_disposition'])).need, 'you')
  assert.equal(deriveStageSpine(proj('reviewed', 'decision_review', [], 'review_route')).need, 'you')
  assert.equal(deriveStageSpine(proj('closed', 'decision_review')).need, 'done')
  const blocked = deriveStageSpine(proj('simulated', 'decision_review', [['panel', 'missing']], 'blocked'))
  assert.equal(blocked.need, 'you')
  assert.deepEqual(blocked.steps.map(step => step.state), ['ran', 'ran', 'blocked', 'missing', 'missing'])
})

test('the stage spine degrades to the raw evidence steps for an unknown phase and to nothing without a run', () => {
  const legacy = proj('scenarios', 'decision_review', [['frame', 'ran'], ['scenarios', 'running'], ['x', 'n/a']])
  assert.deepEqual(deriveStageSpine(legacy).steps, [{ id: 'frame', state: 'ran' }, { id: 'scenarios', state: 'running' }])
  assert.deepEqual(deriveStageSpine({}).steps, [])
  assert.equal(deriveStageSpine({}).need, 'running')
})

test('an answered review route is blocked on Decide rather than Review', () => {
  const answered = {
    ...proj('reviewed', 'decision_review', [['panel', 'ran'], ['pev-a', 'ran']], 'blocked'),
    decisions: [{ id: 'DEC-006', type: 'review_route', phase: 'reviewed', option: 'finalize', candidate: '', owner: 'human', status: 'confirmed' }],
  }
  const result = deriveStageSpine(answered)
  assert.deepEqual(result.steps.map(step => step.state), ['ran', 'ran', 'ran', 'ran', 'blocked'])
  assert.equal(result.need, 'you')
})

test('a superseded run is not derived as running and has no active stage', () => {
  const superseded: ProjectionData = {
    ...proj('intake', 'decision_review'),
    run: { id: 'case-x', phase: 'intake', type: 'decision_review', status: 'superseded' },
  }
  const spine = deriveStageSpine(superseded)
  assert.notEqual(spine.need, 'running', 'a superseded terminal run must not claim to be in progress')
  assert.equal(spine.steps.some(step => step.state === 'active'), false, 'a superseded run must have no active stage')
  const situation = deriveCaseSituation({ projection: superseded })
  assert.equal(situation.stage, 'closed')
  assert.equal(situation.owner, 'none')
  assert.equal(situation.canAct, false, 'a superseded run accepts no further actions')
})

test('both dictionaries name the five stages, the need tags and the roadmap line, and the Basis has one word', () => {
  const zh: Record<string, string> = { ...ZH, ...ZH_INTAKE }
  const en: Record<string, string> = { ...EN, ...EN_INTAKE }
  assert.deepEqual(STAGE_IDS.map(id => zh[`step.stage.${id}`]), ['确认问题', '整理依据', '推演测算', '专家会审', '定案交付'])
  assert.deepEqual(STAGE_IDS.map(id => en[`step.stage.${id}`]), ['Frame', 'Basis', 'Simulate', 'Review', 'Decide'])
  for (const key of ['ambient.needNone', 'ambient.needYou', 'ambient.needYouAny', 'ambient.needStopped', 'hero.subtitle']) {
    assert.ok(zh[key] && en[key], `${key} must exist in both languages`)
  }
  assert.match(zh['ambient.needNone'] ?? '', /暂不需要你/u)
  assert.match(zh['ambient.needYou'] ?? '', /\{label\}/u)
  assert.match(en['ambient.needYou'] ?? '', /\{label\}/u)
  for (const key of ['step.basis', 'phase.basis', 'hitl.basis_authorize']) {
    const value = zh[key] ?? ''
    assert.match(value, /依据/u, `${key} must use the glossary word`)
    assert.doesNotMatch(value, /基准|基座/u, `${key} must not call the Basis a baseline or a pedestal`)
  }
})

test('RUN_STATUSES × RUN_PHASES matrix classifies superseded and blocked statuses exhaustively', () => {
  for (const status of RUN_STATUSES) {
    const cls = classifyRunStatus(status)
    assert.ok(['working', 'human_wait', 'blocked', 'superseded'].includes(cls))
    for (const phase of PHASES) {
      const p: ProjectionData = {
        ...proj(phase, 'decision_review'),
        run: { id: 'case-matrix', phase, type: 'decision_review', status },
      }
      const spine = deriveStageSpine(p)
      const situation = deriveCaseSituation({ projection: p })
      if (status === 'superseded') {
        assert.notEqual(spine.need, 'running', `superseded/${phase} must not be running`)
        assert.equal(spine.steps.some(step => step.state === 'active'), false)
        assert.equal(situation.stage, 'closed')
        assert.equal(situation.canAct, false)
      } else if (status === 'blocked' && phase !== 'closed') {
        assert.equal(spine.need, 'you', `blocked/${phase} must require human`)
        assert.equal(situation.fault, 'blocked')
      } else if (status === 'human_review_needed' && phase !== 'closed') {
        assert.equal(spine.need, 'you', `human_review_needed/${phase} must require human`)
        assert.equal(situation.owner, 'human')
      }
    }
  }
})
