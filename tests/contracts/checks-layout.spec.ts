import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isSuiteFile } from '../../checks/test/lanes.ts'

/**
 * `tests/checks` is the policy-test lane, not a mirror of `checks/`. Its direct
 * children name the subject group a suite proves; the group name must exist in
 * `checks/`, `tools/`, or `probes/`. The README is the map; this guard keeps the
 * map, the family vocabulary, and the flat/nested shape from drifting.
 */
const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const DIR = 'tests/checks'
const MAP = 'tests/checks/README.md'
const SUFFIXES = ['.test.mjs', '.test.ts', '.test.tsx']
const FAMILIES = [
  'analyze',
  'backlog',
  'dev',
  'e2e',
  'eval',
  'gates',
  'openspec',
  'quality',
  'release',
  'test',
  'verify',
]
const GROUP_ROOTS = ['checks', 'tools', 'probes']

function readText(file: string): string {
  return fs.readFileSync(file, 'utf8')
}

/** Parse the README table: `| \`family/\` | subject group | \`suite\`, ... |`. */
function mapRows(text: string): Map<string, string[]> {
  const rows = new Map<string, string[]>()
  for (const line of text.split('\n')) {
    const match = /^\|\s*`([a-z][a-z0-9-]*)\/`\s*\|/.exec(line)
    if (!match?.[1]) continue
    const cells = line.split('|').map(cell => cell.trim())
    const suites = [...(cells[3] ?? '').matchAll(/`([^`]+)`/g)].map(entry => entry[1] ?? '').filter(Boolean)
    const list = rows.get(match[1]) ?? []
    list.push(...suites)
    rows.set(match[1], list)
  }
  return rows
}

function layoutProblems(root: string, families: readonly string[], mapText: string): string[] {
  const errors: string[] = []
  const dir = path.join(root, DIR)
  if (!fs.existsSync(dir)) return [`${DIR} is missing`]

  const entries = fs.readdirSync(dir, { withFileTypes: true })
  const flat = entries.filter(entry => entry.isFile() && isSuiteFile(entry.name)).map(entry => entry.name)
  if (flat.length > 0) errors.push(`flat suites under ${DIR}/: ${flat.join(', ')}`)

  const actual = entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort()
  const expected = [...families].sort()
  if (actual.join(',') !== expected.join(',')) {
    errors.push(`family directories are ${actual.join(', ') || '(none)'}; expected ${expected.join(', ')}`)
  }

  const onDisk = new Map<string, string>()
  for (const family of families) {
    const familyDir = path.join(dir, family)
    if (!fs.existsSync(familyDir)) continue
    if (!GROUP_ROOTS.some(group => fs.existsSync(path.join(root, group, family)))) {
      errors.push(`${family}/ is not a group directory under ${GROUP_ROOTS.map(group => `${group}/`).join(', ')}`)
    }
    for (const entry of fs.readdirSync(familyDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        errors.push(`${DIR}/${family}/${entry.name}/ is nested; suites live one level deep`)
        continue
      }
      const suffix = SUFFIXES.find(candidate => entry.name.endsWith(candidate))
      if (!suffix) {
        errors.push(`${DIR}/${family}/${entry.name} is not a ${SUFFIXES.join(' / ')} suite`)
        continue
      }
      const key = `${family}/${entry.name.slice(0, -suffix.length)}`
      if (onDisk.has(key)) errors.push(`${DIR}/${key} has duplicate test suite extensions`)
      onDisk.set(key, `${family}/${entry.name}`)
    }
  }

  const mapped = mapRows(mapText)
  if (mapped.size === 0) errors.push(`${MAP}: no family rows found`)
  const seen = new Set<string>()
  for (const [family, suites] of mapped) {
    if (!families.includes(family)) errors.push(`${MAP}: row for unknown family ${family}/`)
    for (const suite of suites) {
      const key = `${family}/${suite}`
      if (seen.has(key)) errors.push(`${MAP}: ${key} is listed twice`)
      seen.add(key)
      if (!onDisk.has(key)) errors.push(`${MAP}: ${key} does not exist`)
    }
  }
  for (const [key, rel] of onDisk) {
    if (!seen.has(key)) errors.push(`${DIR}/${rel} is not in ${MAP}`)
  }
  for (const family of families) {
    if (!mapped.has(family)) errors.push(`${MAP}: no row for family ${family}/`)
  }
  return errors
}

function mapFor(families: readonly string[]): string {
  return [
    '| Family | Subject group(s) | Suites |',
    '|---|---|---|',
    ...families.map(family => `| \`${family}/\` | \`checks/${family}/\` | \`${family}-suite\` |`),
  ].join('\n')
}

function fixture(families: readonly string[], suites: Record<string, readonly string[]> = {}): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'checks-layout-'))
  for (const family of families) {
    fs.mkdirSync(path.join(root, 'tests/checks', family), { recursive: true })
    fs.mkdirSync(path.join(root, 'checks', family), { recursive: true })
    for (const suite of suites[family] ?? []) {
      fs.writeFileSync(
        path.join(root, 'tests/checks', family, `${suite}.test.mjs`),
        "import test from 'node:test';\ntest('x', () => {});\n",
      )
    }
  }
  return root
}

test('the live tests/checks tree is subject-grouped and mapped', () => {
  const mapFile = path.join(ROOT, MAP)
  const mapText = fs.existsSync(mapFile) ? readText(mapFile) : ''
  assert.deepEqual(layoutProblems(ROOT, FAMILIES, mapText), [])
})

test('a flat suite is rejected', () => {
  const root = fixture(['gates'])
  try {
    fs.writeFileSync(
      path.join(root, 'tests/checks/flat.test.mjs'),
      "import test from 'node:test';\ntest('x', () => {});\n",
    )
    assert.match(layoutProblems(root, ['gates'], mapFor(['gates'])).join('\n'), /flat suites/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a family without a subject group is rejected', () => {
  const root = fixture(['gates'])
  try {
    fs.mkdirSync(path.join(root, 'tests/checks/not-a-group'), { recursive: true })
    const errors = layoutProblems(root, ['gates', 'not-a-group'], mapFor(['gates', 'not-a-group'])).join('\n')
    assert.match(errors, /not-a-group\/ is not a group directory/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a nested or unlisted suite is rejected', () => {
  const root = fixture(['gates'], { gates: ['surface'] })
  try {
    fs.mkdirSync(path.join(root, 'tests/checks/gates/nested'), { recursive: true })
    fs.writeFileSync(
      path.join(root, 'tests/checks/gates/nested/deep.test.mjs'),
      "import test from 'node:test';\ntest('x', () => {});\n",
    )
    fs.writeFileSync(
      path.join(root, 'tests/checks/gates/unlisted.test.mjs'),
      "import test from 'node:test';\ntest('x', () => {});\n",
    )
    const errors = layoutProblems(
      root,
      ['gates'],
      '| Family | Subject group(s) | Suites |\n|---|---|---|\n| `gates/` | `checks/gates/` | `surface` |\n',
    ).join('\n')
    assert.match(errors, /is nested/)
    assert.match(errors, /unlisted\.test\.mjs is not in/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a mapped suite that does not exist is rejected', () => {
  const root = fixture(['gates'])
  try {
    const errors = layoutProblems(
      root,
      ['gates'],
      '| Family | Subject group(s) | Suites |\n|---|---|---|\n| `gates/` | `checks/gates/` | `ghost` |\n',
    ).join('\n')
    assert.match(errors, /gates\/ghost does not exist/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
