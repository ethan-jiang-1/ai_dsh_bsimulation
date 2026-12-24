import { test } from 'vitest'
import assert from 'node:assert/strict'
import { PHASES, TRANSITIONS, deriveCurrent, isTransitionAllowed, type RunPhase, type RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

function state(overrides: Partial<RunState> = {}): RunState {
  return {
    run_id: 'graph',
    run_type: 'stress_test',
    phase: 'intake',
    status: 'draft_by_agent',
    iteration: 0,
    revision: 0,
    active_decision: null,
    active_candidate: null,
    session_id: null,
    bp_sha256: 'a'.repeat(64),
    basis_digest: null,
    created_at: '2026-10-22T00:00:00.000Z',
    updated_at: '2026-10-22T00:00:00.000Z',
    ...overrides,
  }
}

test('every ordered phase pair matches the transition table', () => {
  for (const from of PHASES) {
    const row = TRANSITIONS[from]
    assert.ok(row, `no transition row for ${from}`)
    for (const to of PHASES) {
      assert.equal(
        isTransitionAllowed(from, to),
        row.includes(to),
        `${from} -> ${to} disagrees with the table`,
      )
    }
    for (const to of row) assert.ok((PHASES as readonly string[]).includes(to), `${from} points at unknown phase ${to}`)
  }
})

test('every phase is reachable from intake', () => {
  const seen = new Set<RunPhase>(['intake'])
  const queue: RunPhase[] = ['intake']
  while (queue.length > 0) {
    const from = queue.shift()
    if (from === undefined) break
    const row = TRANSITIONS[from]
    assert.ok(row, `no transition row for ${from}`)
    for (const to of row) {
      if (seen.has(to)) continue
      seen.add(to)
      queue.push(to)
    }
  }
  assert.deepEqual([...seen].sort(), [...PHASES].sort())
})

test('every phase has a next action, so CURRENT never falls back', () => {
  for (const phase of PHASES) {
    const text = deriveCurrent(state({ phase }))
    assert.doesNotMatch(text, /No next action defined/, `phase ${phase} has no next action`)
  }
})

test('CURRENT for one state is a stable projection', () => {
  const text = deriveCurrent(state({
    run_id: 'golden',
    phase: 'simulated',
    revision: 4,
    active_decision: 'DEC-002',
    session_id: 'session-golden-0001',
    basis_digest: 'b'.repeat(64),
  }))
  assert.equal(text, [
    '# CURRENT',
    '',
    '> Derived view. Do not edit. Regenerate with `bsim advance` or `bsim status`.',
    '',
    '- run: golden',
    '- run_type: stress_test',
    '- language: zh',
    '- simulation: what-if',
    '- run_schema_version: legacy',
    '- agent_pack: unpinned',
    '- phase: simulated',
    '- status: draft_by_agent',
    '- iteration: 0',
    `- basis_digest: ${'b'.repeat(64)}`,
    '- revision: 4',
    '- active_decision: DEC-002',
    '- active_candidate: none',
    '- session_id: session-golden-0001',
    '',
    '## Next action',
    '',
    'H1: review the assessment, scenarios, and panel; choose finalize, candidates, rerun, or stop.',
    '',
    '## Human checkpoints',
    '',
    '- H0: framing; H1: assessment review; H2: candidate disposition.',
    '- Do not ask mid-phase. Ordinary gaps become assumptions, branches, or backlog.',
    '',
  ].join('\n'))
})
