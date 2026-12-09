import { test } from 'vitest'
import assert from 'node:assert/strict'
import { mapProblems, tableRowNames, type DocMapEntry } from '../../../checks/gates/doc-maps.ts'
import { tempRoot, write } from '../../helpers/paths.ts'

const TABLE_MAP: DocMapEntry = {
  file: 'tests/contracts/README.md',
  dir: 'tests/contracts',
  dirs: false,
  files: true,
  table: true,
}

const PROSE_MAP: DocMapEntry = { ...TABLE_MAP, table: false }

function writeIndex(root: string, rows: readonly string[], prose = ''): void {
  write(root, 'tests/contracts/README.md', [
    '# contracts',
    '',
    prose,
    '',
    '| Suite | Proves |',
    '|---|---|',
    ...rows.map(row => `| \`${row}\` | proof |`),
    '',
  ].join('\n'))
}

test('a complete table map is clean', () => {
  const root = tempRoot()
  write(root, 'tests/contracts/a.spec.ts', '// a\n')
  write(root, 'tests/contracts/b.spec.ts', '// b\n')
  writeIndex(root, ['a.spec.ts', 'b.spec.ts'])
  assert.deepEqual(mapProblems(root, { maps: [TABLE_MAP] }), [])
})

test('a suite named only in prose is not indexed', () => {
  const root = tempRoot()
  write(root, 'tests/contracts/a.spec.ts', '// a\n')
  write(root, 'tests/contracts/b.spec.ts', '// b\n')
  writeIndex(root, ['a.spec.ts'], '`b.spec.ts` is mentioned here.')
  // The old map rule (a token anywhere) still passes, so this asserts the
  // table rule is what catches the drop.
  assert.deepEqual(mapProblems(root, { maps: [PROSE_MAP] }), [])
  assert.match(mapProblems(root, { maps: [TABLE_MAP] }).join('\n'), /table does not index b\.spec\.ts/)
})

test('a table row that names no file is a broken pointer', () => {
  const root = tempRoot()
  write(root, 'tests/contracts/a.spec.ts', '// a\n')
  writeIndex(root, ['a.spec.ts', 'ghost.spec.ts'])
  assert.match(mapProblems(root, { maps: [TABLE_MAP] }).join('\n'), /table row ghost\.spec\.ts names no entry/)
})

test('a repeated table row is a second source of truth', () => {
  const root = tempRoot()
  write(root, 'tests/contracts/a.spec.ts', '// a\n')
  writeIndex(root, ['a.spec.ts', 'a.spec.ts'])
  assert.match(mapProblems(root, { maps: [TABLE_MAP] }).join('\n'), /table repeats a\.spec\.ts/)
})

test('tableRowNames reads only first-column backticked rows', () => {
  const text = [
    '| Suite | Proves |',
    '|---|---|',
    '| `a.spec.ts` | a |',
    '| prose only | b |',
    '| `b.spec.ts` | b |',
  ].join('\n')
  assert.deepEqual(tableRowNames(text), ['a.spec.ts', 'b.spec.ts'])
})
