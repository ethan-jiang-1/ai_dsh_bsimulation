import { test } from 'vitest'
import assert from 'node:assert/strict'
import { PHASES, TRANSITIONS, isTransitionAllowed, type RunPhase } from '../../../packages/bizsim-pack/src/lib/state.ts'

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
