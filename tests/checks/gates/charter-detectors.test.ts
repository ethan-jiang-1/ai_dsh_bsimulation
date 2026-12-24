import { test } from 'vitest'
import assert from 'node:assert/strict'
import { charterDetectorProblems, charterDetectorRows } from '../../../checks/gates/charter-detectors.ts'
import { tempRoot, write } from '../../helpers/paths.ts'

function chartered(charter: string): string {
  const root = tempRoot()
  write(root, 'CHARTER.md', charter)
  write(root, 'package.json', JSON.stringify({ scripts: { verify: 'true' } }))
  write(root, 'tests/demo.spec.ts', '// a test\n')
  write(root, 'checks/gates/demo.ts', '// a gate\n')
  return root
}

const GOOD = `# CHARTER

## 1. First

- **Invariant:** x.
- **Detector:** \`pnpm verify\`.

## 2. Second

- **Invariant:** y.
- **Detector:** 无（no mechanical detector yet）.
`

test('a charter detector line must resolve or declare 无 with a reason', () => {
  const root = chartered(GOOD)
  assert.deepEqual(charterDetectorProblems(root), [])
  const rows = charterDetectorRows(root)
  assert.equal(rows.length, 2)
  assert.equal(rows[0]!.enforced, true)
  assert.equal(rows[1]!.declaresNone, true)
  assert.equal(rows[1]!.noneReason, 'no mechanical detector yet')
})

test('a prose-only detector is red; a resolved path, test file and gate name are green', () => {
  const prose = chartered('# CHARTER\n\n## 1. One\n\n- **Invariant:** x.\n- **Detector:** the reviewer looks at it.\n')
  assert.match(charterDetectorProblems(prose).join('\n'), /no \*\*Detector:\*\* line names anything that resolves/)

  const path = chartered('# CHARTER\n\n## 1. One\n\n- **Invariant:** x.\n- **Detector:** `checks/gates/demo.ts`.\n')
  assert.deepEqual(charterDetectorProblems(path), [])

  const testFile = chartered('# CHARTER\n\n## 1. One\n\n- **Invariant:** x.\n- **Detector:** `tests/demo.spec.ts`.\n')
  assert.deepEqual(charterDetectorProblems(testFile), [])

  const gate = chartered('# CHARTER\n\n## 1. One\n\n- **Invariant:** x.\n- **Detector:** `root` gate.\n')
  assert.deepEqual(charterDetectorProblems(gate), [])
})

test('an unresolved reference, an empty 无 and a missing detector line are each red', () => {
  const unresolved = chartered('# CHARTER\n\n## 1. One\n\n- **Invariant:** x.\n- **Detector:** `checks/gates/nope.ts`.\n')
  assert.match(charterDetectorProblems(unresolved).join('\n'), /resolve to nothing/)

  const empty = chartered('# CHARTER\n\n## 1. One\n\n- **Invariant:** x.\n- **Detector:** 无（）.\n')
  assert.match(charterDetectorProblems(empty).join('\n'), /without a reason/)

  const missing = chartered('# CHARTER\n\n## 1. One\n\n- **Invariant:** x.\n')
  assert.match(charterDetectorProblems(missing).join('\n'), /no \*\*Detector:\*\* line names anything/)

  assert.match(charterDetectorProblems(chartered('# CHARTER only\n')).join('\n'), /no numbered invariant found/)
})

test('a Markdown doc or policy link on a Detector line is rejected as non-executable', () => {
  const root = chartered('# CHARTER\n\n## 1. One\n\n- **Invariant:** x.\n- **Detector:** [policy](openspec/policies/rule.md).\n')
  write(root, 'openspec/policies/rule.md', '# Policy\n')
  const rows = charterDetectorRows(root)
  assert.equal(rows[0]?.enforced, false)
  assert.equal(rows[0]?.refs[0]?.kind, 'doc')
  assert.match(charterDetectorProblems(root).join('\n'), /point at Markdown docs, not executable detectors/)
})
