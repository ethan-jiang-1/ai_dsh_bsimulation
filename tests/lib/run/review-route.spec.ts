import { test } from 'vitest'
import assert from 'node:assert/strict'
import { reviewRouteProblem } from '../../../packages/bizsim-pack/src/lib/decisions.ts'

const decide = (overrides = {}) => reviewRouteProblem({
  target: 'closed',
  runType: 'decision_review',
  runSchemaVersion: 10,
  phase: 'reviewed',
  route: { option: 'finalize' },
  ...overrides,
})

// The review route used to be enforced inside `bsim advance`, so the only way to
// see it was to spawn the CLI and watch it fail. It is a pure judgement now, and
// these are the cells of its matrix.

test('a run below schema v3 has no candidate route to enforce', () => {
  assert.equal(decide({ runSchemaVersion: 2, route: null }), null)
  assert.equal(decide({ runSchemaVersion: undefined, route: null }), null)
})

test('a target outside candidates/closed is not route-bound', () => {
  assert.equal(decide({ target: 'validated', route: null }), null)
  assert.equal(decide({ target: 'simulated', route: null }), null)
})

test('candidates needs a decision_review and a candidates route', () => {
  assert.match(
    decide({ target: 'candidates', route: { option: 'candidates' }, runType: 'quick_review' }) ?? '',
    /only available for decision_review/,
  )
  assert.match(decide({ target: 'candidates', route: { option: 'finalize' } }) ?? '', /not candidates/)
  assert.match(decide({ target: 'candidates', route: null }) ?? '', /review_route is missing, not candidates/)
  assert.equal(decide({ target: 'candidates', route: { option: 'candidates' }, phase: 'reviewed' }), null)
})

test('a candidates route closes only from a validated decision_review', () => {
  assert.equal(decide({ route: { option: 'candidates' }, phase: 'validated' }), null)
  assert.match(decide({ route: { option: 'candidates' }, phase: 'reviewed' }) ?? '', /only after a validated decision_review/)
  assert.match(
    decide({ route: { option: 'candidates' }, phase: 'validated', runType: 'quick_review' }) ?? '',
    /only after a validated decision_review/,
  )
})

test('every other run closes only on a finalize route', () => {
  assert.equal(decide({ route: { option: 'finalize' }, runType: 'quick_review' }), null)
  assert.match(decide({ route: { option: 'rerun' } }) ?? '', /not finalize/)
  assert.match(decide({ route: null }) ?? '', /review_route is missing, not finalize/)
  assert.match(decide({ route: { option: 'stop' } }) ?? '', /not finalize/)
})

// BUG-765 regression
test('re-entering the phase the run is already in is an idempotent repair', () => {
  // `advance` hands `reviewRouteProblem` the *current* phase, so a same-phase
  // re-entry (target === phase === closed) could never satisfy "candidates close
  // only after a validated review" and the documented repair was always refused
  // (BUG-765). A real cross-phase close is still refused.
  assert.equal(
    decide({ target: 'closed', phase: 'closed', route: { option: 'candidates' } }),
    null,
    'the same-phase repair is allowed',
  )
  assert.match(
    decide({ target: 'closed', phase: 'reviewed', route: { option: 'candidates' } }) ?? '',
    /can close only after a validated/,
    'a real cross-phase close stays refused',
  )
})
