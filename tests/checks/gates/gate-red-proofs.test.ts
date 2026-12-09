import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { GATE_LIST } from '../../../checks/gates/index.ts'
import {
  GATE_RED_PROOFS,
  gateRedProofProblems,
  hasExactTestTitle,
  parseGateRedProof,
} from '../../../checks/quality/gate-red-proofs.ts'
import { ROOT } from '../../helpers/paths.ts'

const GATE_NAMES = GATE_LIST.map(([name]) => name)

function tracked(): unknown {
  return JSON.parse(fs.readFileSync(path.join(ROOT, GATE_RED_PROOFS), 'utf8'))
}

test('every registered gate names a red proof that exists', () => {
  const problems = gateRedProofProblems(tracked(), GATE_NAMES, ROOT)
  assert.deepEqual(problems, [], problems.join('\n'))
})

test('the ledger covers the registry in both directions', () => {
  const entries = Object.keys((tracked() as { proofs: Record<string, unknown> }).proofs)
  assert.deepEqual([...entries].sort(), [...GATE_NAMES].sort(), 'ledger keys must equal GATE_LIST names')
  assert.ok(GATE_NAMES.length >= 30, `the registry should stay at its current size (got ${GATE_NAMES.length})`)
})

test('a gate without a red proof fails, and an orphan row fails', () => {
  const proofs = (tracked() as { proofs: Record<string, string> }).proofs
  const firstGate = GATE_NAMES[0] ?? ''
  const { [firstGate]: _dropped, ...rest } = proofs
  const missing = { proofs: rest }
  assert.match(
    gateRedProofProblems(missing, GATE_NAMES, ROOT).join('\n'),
    /has no red proof/,
  )

  const orphan = { proofs: { ...proofs, 'not-a-registered-gate': `${GATE_NAMES[0]}` } }
  assert.match(gateRedProofProblems(orphan, GATE_NAMES, ROOT).join('\n'), /is not in GATE_LIST/)
})

test('a pointer that names no declared title fails, and a substring is not proof', () => {
  const proofs = (tracked() as { proofs: Record<string, string> }).proofs
  const first = GATE_NAMES[0] ?? ''
  const broken = { proofs: { ...proofs, [first]: 'tests/checks/gates/repo-gates.test.ts :: no such test title' } }
  assert.match(gateRedProofProblems(broken, GATE_NAMES, ROOT).join('\n'), /does not declare/)

  assert.equal(hasExactTestTitle("test('a real title', () => {})", 'a real title'), true)
  assert.equal(hasExactTestTitle("test('a real title', () => {})", 'real title'), false, 'a substring is not proof')
  assert.equal(hasExactTestTitle("// test('a real title', () => {})", 'a real title'), false, 'a comment is not proof')
  assert.equal(hasExactTestTitle('test(`a ${x} title`, () => {})', 'a title'), false, 'a template is not a literal')
})

test('a malformed ledger fails closed instead of passing vacuously', () => {
  assert.match(gateRedProofProblems(null, GATE_NAMES, ROOT).join('\n'), /missing or malformed/)
  assert.match(gateRedProofProblems({ proofs: {} }, [], ROOT).join('\n'), /no gates to check/)
  assert.equal(parseGateRedProof('tests/x.test.ts'), null)
  assert.deepEqual(parseGateRedProof('tests/x.test.ts :: a :: b'), {
    file: 'tests/x.test.ts',
    title: 'a :: b',
  })
})

test('two gates may not share one red proof, and a proof may not escape tests/', () => {
  const proofs = (tracked() as { proofs: Record<string, string> }).proofs
  const [first, second] = GATE_NAMES
  assert.ok(first && second)
  const shared = proofs[first] ?? ''
  const borrowed = { proofs: { ...proofs, [second]: shared } }
  assert.match(gateRedProofProblems(borrowed, GATE_NAMES, ROOT).join('\n'), /reuses the proof already registered by/)

  const escaping = { proofs: { ...proofs, [first]: 'tests/../checks/gates/static-shapes.ts :: any' } }
  assert.match(gateRedProofProblems(escaping, GATE_NAMES, ROOT).join('\n'), /must live under tests\//)
})
