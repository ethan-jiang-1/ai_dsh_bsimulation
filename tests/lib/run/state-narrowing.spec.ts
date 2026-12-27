import { test } from 'vitest'
import assert from 'node:assert/strict'
import {
  isBlockedRunState,
  isClosedRunState,
  isPostBasisRunState,
  type RunPhase,
  type RunState,
  type RunStatus,
} from '../../../packages/bizsim-pack/src/lib/state.ts'

function baseState(overrides: Partial<RunState> = {}): RunState {
  return {
    run_id: 'case-narrowing',
    run_type: 'decision_review',
    run_schema_version: 14,
    phase: 'intake',
    status: 'draft_by_agent',
    iteration: 0,
    bp_sha256: 'a'.repeat(64),
    basis_digest: null,
    active_decision: null,
    active_candidate: null,
    session_id: null,
    created_at: '2026-12-27T00:00:00.000Z',
    updated_at: '2026-12-27T00:00:00.000Z',
    revision: 1,
    ...overrides,
  }
}

test('isPostBasisRunState requires post-basis phase and non-empty basis_digest', () => {
  const preBasis: RunPhase[] = ['intake', 'framed', 'basis']
  for (const phase of preBasis) {
    assert.equal(isPostBasisRunState(baseState({ phase, basis_digest: 'b'.repeat(64) })), false, phase)
  }

  const postBasis: RunPhase[] = ['simulated', 'reviewed', 'candidates', 'validated', 'closed']
  for (const phase of postBasis) {
    assert.equal(isPostBasisRunState(baseState({ phase, basis_digest: null })), false, `${phase} null`)
    assert.equal(isPostBasisRunState(baseState({ phase, basis_digest: '' })), false, `${phase} empty`)
    assert.equal(isPostBasisRunState(baseState({ phase, basis_digest: '   ' })), false, `${phase} whitespace`)
    const valid = baseState({ phase, basis_digest: 'c'.repeat(64) })
    assert.equal(isPostBasisRunState(valid), true, `${phase} valid`)
    if (isPostBasisRunState(valid)) {
      const digest: string = valid.basis_digest
      assert.equal(digest.length, 64)
    }
  }
})

test('isClosedRunState matches only closed phase with publishable or published status', () => {
  assert.equal(isClosedRunState(baseState({ phase: 'closed', status: 'closed_unpublished' })), true)
  assert.equal(isClosedRunState(baseState({ phase: 'closed', status: 'accepted_working_view' })), true)

  const nonClosedStatuses: RunStatus[] = ['draft_by_agent', 'human_review_needed', 'blocked', 'superseded']
  for (const status of nonClosedStatuses) {
    assert.equal(isClosedRunState(baseState({ phase: 'closed', status })), false, status)
  }
  assert.equal(isClosedRunState(baseState({ phase: 'validated', status: 'closed_unpublished' })), false)
  assert.equal(isClosedRunState(baseState({ phase: 'reviewed', status: 'accepted_working_view' })), false)
})

test('isBlockedRunState matches only blocked or superseded statuses', () => {
  assert.equal(isBlockedRunState(baseState({ status: 'blocked' })), true)
  assert.equal(isBlockedRunState(baseState({ status: 'superseded' })), true)
  assert.equal(isBlockedRunState(baseState({ phase: 'closed', status: 'blocked' })), true)

  const allowedStatuses: RunStatus[] = ['draft_by_agent', 'human_review_needed', 'closed_unpublished', 'accepted_working_view']
  for (const status of allowedStatuses) {
    assert.equal(isBlockedRunState(baseState({ status })), false, status)
  }
})
