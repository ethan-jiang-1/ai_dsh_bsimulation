import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { isSuiteFile, spawnsProcess, suiteName } from '../../checks/test/lanes.ts'
import { fileURLToPath } from 'node:url'

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const DIR_LIB = path.join(root, 'tests', 'lib')

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), 'utf8')
}

function docsPages(): string[] {
  const pages: string[] = []
  const walk = (rel: string): void => {
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = path.join(rel, entry.name)
      if (entry.isDirectory()) walk(child)
      else if (entry.name.endsWith('.md')) pages.push(child)
    }
  }
  walk('docs')
  return pages
}

/** A table row is any line whose first non-space character is `|`. */
const isRow = (line: string): boolean => line.trim().startsWith('|')
const isHeading = (line: string): boolean => /^##\s+/.test(line)

/**
 * The footer is a structural promise in docs/README: every docs page links
 * its neighbours in a final `## See also` block. A section appended below it
 * renders as a second ending and hides the new content from a reader who stops
 * at the footer; this test makes the promise executable.
 */
test('every docs page ends with one See also block', () => {
  const failures: string[] = []
  for (const rel of docsPages()) {
    const lines = read(rel).split('\n')
    const headings = lines.map((line, index) => ({ line, index })).filter(({ line }) => isHeading(line))
    const seeAlso = headings.filter(({ line }) => /^##\s+See also\s*$/i.test(line))
    if (seeAlso.length !== 1) {
      failures.push(`${rel}: expected exactly one '## See also', found ${seeAlso.length}`)
      continue
    }
    const firstSeeAlso = seeAlso[0]
    assert.ok(firstSeeAlso)
    const { index } = firstSeeAlso
    const later = headings.filter(heading => heading.index > index)
    if (later.length > 0) failures.push(`${rel}: '## See also' is followed by ${later.map(h => h.line).join(', ')}`)
    const links = lines.slice(index + 1).filter(line => /\]\([^)]+\)/.test(line))
    if (links.length === 0) failures.push(`${rel}: '## See also' has no link`)
  }
  assert.deepEqual(failures, [], failures.join('\n'))
})

/**
 * One table per heading scope, no blank/prose lines inside it. A two-table page
 * is legal; a row appended after a blank line or a paragraph is not, because it
 * renders outside the table and the requirement→proof map silently loses shape.
 */
function tableInterruptions(lines: readonly string[]): Array<{ line: number; text: string }> {
  const interruptions: Array<{ line: number; text: string }> = []
  let scopeStart = 0
  for (let index = 0; index <= lines.length; index += 1) {
    const line = lines[index]
    const boundary = line === undefined || isHeading(line)
    if (!boundary) continue
    const scope = lines.slice(scopeStart, index)
    const first = scope.findIndex(isRow)
    const last = scope.length - 1 - [...scope].reverse().findIndex(isRow)
    if (first >= 0) {
      for (let offset = first; offset <= last; offset += 1) {
        const rowLine = scope[offset] ?? ''
        if (!isRow(rowLine)) interruptions.push({ line: scopeStart + offset + 1, text: rowLine.trim() })
      }
    }
    scopeStart = index
  }
  return interruptions
}

test('governance tables stay contiguous', () => {
  const failures: string[] = []
  for (const rel of ['docs/reference/spec-trace.md', 'openspec/triggers.md']) {
    const lines = read(rel).split('\n')
    for (const item of tableInterruptions(lines)) {
      failures.push(`${rel}:${item.line}: non-table line inside the table: ${JSON.stringify(item.text)}`)
    }
    const seeAlso = lines.findIndex(line => /^##\s+See also\s*$/i.test(line))
    if (seeAlso >= 0 && lines.slice(seeAlso + 1).some(isRow)) {
      failures.push(`${rel}: table rows appear after '## See also'`)
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'))
})

/** The src map is only useful if a new module cannot silently fall out of it. */
test('the src map names every source module', () => {
  const source = 'packages/bizsim-pack/src'
  const files: string[] = []
  const walk = (rel: string): void => {
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = path.join(rel, entry.name)
      if (entry.isDirectory()) walk(child)
      else if (/\.(mjs|js|ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) files.push(child)
    }
  }
  walk(source)
  const map = read(`${source}/README.md`)
  const missing = files
    .map(file => file.slice(source.length + 1))
    .filter((inner) => {
      if (inner.startsWith('lib/gates/') && (map.includes('gates/*.mjs') || map.includes('gates/*.ts'))) return false
      if (inner.startsWith('client/') && /client\/\*\*\/\*\.(?:mjs|ts|tsx|\{ts,tsx\})/.test(map)) return false
      return !map.includes(inner) && !map.includes(path.basename(inner))
    })
  assert.deepEqual(missing, [], `modules missing from ${source}/README.md: ${missing.join(', ')}`)
})

/**
 * The one group vocabulary. `src/README.md`'s lib table is the module map, and
 * the test tree reuses its row labels: a module joins exactly one row, and a
 * `tests/lib` directory is either one of those rows or a declared carrier
 * (`src/<dir>` awaiting its own top-level test directory). Changing this set is
 * a contract edit, not a rename — the guard is the point of the map.
 */
const LIB_GROUPS = ['run', 'gates', 'case', 'delivery', 'evidence', 'method']
const LIB_CARRIERS = ['host', 'cockpit']

/** Parse the lib table as data: row label → module cell text. */
function libTable(): Map<string, string> {
  const rows = new Map<string, string>()
  let inSection = false
  for (const line of read('packages/bizsim-pack/src/README.md').split('\n')) {
    if (/^##\s+lib\b/i.test(line)) {
      inSection = true
      continue
    }
    if (inSection && /^##\s/.test(line)) break
    if (!inSection) continue
    const cells = line.split('|').slice(1, -1).map(cell => cell.trim())
    const cell0 = cells[0]
    const cell1 = cells[1]
    if (cells.length < 3 || cell0 === undefined || cell1 === undefined) continue
    const label = cell0.replaceAll('`', '')
    if (!/^[a-z][a-z-]*$/.test(label)) continue
    rows.set(label, cell1)
  }
  return rows
}

test('the lib map names every flat module in exactly one group', () => {
  const rows = libTable()
  assert.deepEqual([...rows.keys()].sort(), [...LIB_GROUPS].sort(), 'the lib table declares the six groups')
  const lib = path.join(root, 'packages/bizsim-pack/src/lib')
  const failures: string[] = []
  const isModuleFile = (name: string): boolean => (name.endsWith('.mjs') || name.endsWith('.ts')) && !name.endsWith('.d.ts')
  for (const module of fs.readdirSync(lib).filter(isModuleFile)) {
    const owners = [...rows].filter(([, modules]) => modules.includes(`\`${module}\``)).map(([label]) => label)
    if (owners.length !== 1) failures.push(`${module} sits in ${owners.length} groups (${owners.join(', ') || 'none'})`)
  }
  for (const [label, modules] of rows) {
    if (modules.includes('gates/*.mjs') || modules.includes('gates/*.ts')) {
      const gates = fs.readdirSync(path.join(lib, 'gates')).filter(isModuleFile)
      if (gates.length === 0) failures.push(`${label} declares gates but the directory is empty`)
      continue
    }
    const named = [...modules.matchAll(/`([a-z0-9-]+\.(?:mjs|ts))`/g)].map(match => match[1] ?? '').filter(Boolean)
    if (named.length === 0) failures.push(`${label} names no module`)
    for (const name of named) {
      if (!fs.existsSync(path.join(lib, name))) failures.push(`${label} names a missing module: ${name}`)
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'))
})

/** The grouped lib suite stays discoverable only if every file is on the map. */
test('the tests/lib map names every suite', () => {
  const dir = 'tests/lib'
  const files: string[] = []
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    for (const name of fs.readdirSync(path.join(root, dir, entry.name))) {
      if (isSuiteFile(name)) files.push(suiteName(name))
    }
  }
  const map = read(`${dir}/README.md`)
  const missing = files.filter(name => !map.includes(`\`${name}\``))
  assert.deepEqual(missing, [], `suites missing from ${dir}/README.md: ${missing.join(', ')}`)
})

test('the tests/helpers map names every bundle module', () => {
  const dir = 'tests/helpers/bundle'
  const files = fs.readdirSync(path.join(root, dir)).filter(name => name.endsWith('.mjs'))
  const map = read('tests/helpers/README.md')
  const missing = files.filter(name => !map.includes(`bundle/${name}`))
  assert.deepEqual(missing, [], `bundle modules missing from tests/helpers/README.md: ${missing.join(', ')}`)
})

test('tests/lib has no flat suites and uses the lib vocabulary plus declared carriers', () => {
  const dir = 'tests/lib'
  const entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true })
  const flat = entries.filter(entry => entry.isFile() && isSuiteFile(entry.name)).map(entry => entry.name)
  const groups = entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort()
  assert.deepEqual(flat, [], `flat suites under ${dir}/: ${flat.join(', ')}`)
  const expected = [...LIB_GROUPS, ...LIB_CARRIERS].sort()
  assert.deepEqual(groups, expected, 'a tests/lib directory names a lib group (src/README) or a declared carrier')
})

/** The tests/lib table is the only map of group → suite; parse it as data. */
function libMap(): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const line of read('tests/lib/README.md').split('\n')) {
    const match = /^\|\s*`([a-z]+)\/`\s*\|(.*?)\|/.exec(line)
    if (!match?.[1] || match[2] === undefined) continue
    map.set(match[1], [...match[2].matchAll(/`([^`]+)`/g)].map(entry => entry[1] ?? '').filter(Boolean))
  }
  return map
}

test('the tests/lib map places every suite in the group that owns it', () => {
  const map = libMap()
  const failures: string[] = []
  const listed = new Map<string, string>()
  for (const [group, suites] of map) {
    for (const suite of suites) {
      if (listed.has(suite) && listed.get(suite) !== group) {
        failures.push(`${suite} is listed under both ${listed.get(suite)}/ and ${group}/`)
      }
      listed.set(suite, group)
    }
  }
  // The table is group → suite, so a duplicate basename is ambiguous and a
  // nested suite is invisible to a depth-one listing even though the runner
  // discovers it. Walk the whole subtree and compare group/name pairs.
  const onDisk = new Map<string, string>()
  const walk = (dir: string, group: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        failures.push(`${path.relative(root, full)}: suites live one level deep under a group, not nested`)
        walk(full, group)
        continue
      }
      if (!isSuiteFile(entry.name)) continue
      const suite = suiteName(entry.name)
      if (onDisk.has(suite)) failures.push(`duplicate suite name ${suite} in ${onDisk.get(suite)}/ and ${group}/`)
      onDisk.set(suite, group)
    }
  }
  for (const entry of fs.readdirSync(path.join(root, 'tests/lib'), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    walk(path.join(root, 'tests/lib', entry.name), entry.name)
  }
  for (const [suite, group] of listed) {
    if (onDisk.get(suite) !== group) {
      failures.push(`${suite} is listed under ${group}/ but the file sits in ${onDisk.get(suite) ?? 'no directory'}`)
    }
  }
  for (const [suite, group] of onDisk) {
    if (!listed.has(suite)) failures.push(`${group}/${suite} is not in the tests/lib map`)
  }
  assert.deepEqual(failures, [], failures.join('\n'))
})

test('tests/README names every top-level suite directory', () => {
  const readme = read('tests/README.md')
  const missing = fs.readdirSync(path.join(root, 'tests'), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name !== 'fixtures' && entry.name !== 'helpers')
    .filter(entry => fs.readdirSync(path.join(root, 'tests', entry.name)).some(isSuiteFile))
    .map(entry => entry.name)
    // A table row, not a substring: `lib/` names six groups and must not stand in
    // for an `evidence/` row.
    .filter(name => !new RegExp(`^\\|\\s*\`${name}/\``, 'm').test(readme))
  assert.deepEqual(missing, [], `tests/README.md does not name: ${missing.join(', ')}`)
})

test('tests/README names every fixture subdirectory', () => {
  const readme = read('tests/README.md')
  const missing = fs.readdirSync(path.join(root, 'tests/fixtures'), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .filter(name => !readme.includes(`fixtures/${name}/`))
  assert.deepEqual(missing, [], `tests/README.md does not name: ${missing.join(', ')}`)
})

test('inline test paths name existing files', () => {
  const files = [
    'tests/README.md',
    'tests/lib/README.md',
    'packages/bizsim-pack/src/README.md',
    'packages/bizsim-pack/src/client/README.md',
  ]
  const missing: string[] = []
  for (const rel of files) {
    for (const match of read(rel).matchAll(/`(tests\/[^`]+\.(?:mjs|ts|tsx))`/g)) {
      // A glob or an angle-bracket placeholder is a pattern, not a path claim
      // (`tests/lib/<name>.spec.mjs`); the same rule docs-links uses.
      const candidate = match[1]
      if (!candidate || /[*<>{}]/.exec(candidate)) continue
      if (!fs.existsSync(path.join(root, candidate))) missing.push(`${rel}: ${candidate}`)
    }
  }
  assert.deepEqual(missing, [], `inline test paths that do not exist:\n${missing.join('\n')}`)
})

test('every docs page declares when to read it', () => {
  // `Read when:` is the mechanism that makes lazy loading possible: the router
  // says which page, the page says which task. Without a guard it is a habit, and
  // a habit survives until the first new page is added in a hurry.
  const pages: string[] = []
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.md')) pages.push(path.relative(root, full))
    }
  }
  walk(path.join(root, 'docs'))
  const missing = pages.filter(rel => !/^(?:>|\s)*Read when:/m.test(read(rel).split('\n').slice(0, 8).join('\n')))
  assert.deepEqual(missing, [], `docs pages without a leading "> Read when:" block:\n${missing.join('\n')}`)
})

test('the CLI verb map equals the command table', () => {
  // A verb's file is not always named after the verb (`bsim trace` lives in
  // ledger.mjs), so the only way to find one is the table. A hand-kept table
  // without a guard is the drift this repository keeps re-learning.
  const cli = read('packages/bizsim-pack/scripts/bsim/cli-main.ts')
  const moduleOf = new Map<string, string>()
  for (const match of cli.matchAll(/import \{([^}]+)\} from '\.\/commands\/([A-Za-z0-9_-]+)\.(?:mjs|ts)'/g)) {
    const imports = match[1]
    const mod = match[2]
    if (!imports || !mod) continue
    for (const name of imports.split(',').map(item => item.trim()).filter(Boolean)) {
      moduleOf.set(name, mod)
    }
  }
  const tableMatch = cli.match(/export const COMMANDS(?:\s*:\s*[^=]+)?\s*=\s*\{([^}]*)\}/)
  const table = tableMatch?.[1]
  assert.ok(table !== undefined, 'COMMANDS table not found in cli-main.ts')
  const pairs = table.split(',').map(part => part.trim()).filter(Boolean).map((part) => {
    const [rawKey, rawValue] = part.split(':').map(item => item.trim())
    const verb = (rawKey ?? '').replace(/^'|'$/g, '')
    return { verb, module: moduleOf.get(rawValue ?? rawKey ?? '') }
  })
  const unresolved = pairs.filter(pair => !pair.module)
  assert.deepEqual(unresolved.map(pair => pair.verb), [], 'a COMMANDS entry has no command import')

  const page = read('packages/bizsim-pack/scripts/bsim/README.md')
  const rows = new Map<string, string[]>()
  for (const match of page.matchAll(/^\| `([a-z-]+)\.(?:mjs|ts)` \| ([^|]+) \|$/gm)) {
    const mod = match[1]
    const verbsCell = match[2]
    if (!mod || !verbsCell) continue
    rows.set(mod, verbsCell.split(',').map(verb => verb.trim()).filter(Boolean).sort())
  }
  const byModule = new Map<string, string[]>()
  for (const { verb, module } of pairs) {
    if (!module) continue
    const list = byModule.get(module) ?? []
    list.push(verb)
    byModule.set(module, list)
  }
  const problems: string[] = []
  for (const [module, verbs] of byModule) {
    const documented = rows.get(module)
    if (!documented) {
      problems.push(`README.md has no row for ${module}.mjs (owns ${verbs.sort().join(', ')})`)
      continue
    }
    if (documented.join(',') !== [...verbs].sort().join(',')) {
      problems.push(`${module}.mjs row says "${documented.join(', ')}" but the table says "${verbs.sort().join(', ')}"`)
    }
  }
  for (const module of rows.keys()) {
    if (!byModule.has(module)) problems.push(`README.md documents ${module}.mjs, which owns no verb`)
  }
  assert.deepEqual(problems, [], problems.join('\n'))
})

test('the lib map names every suite that drives the CLI', () => {
  // `lib/` names the subject, not the mechanism: a library rule whose only public
  // door is the command line still belongs there. What a reader cannot see is
  // *which* suites spawn a process, and that is the difference between a two-second
  // file and a thirty-second one. The map must carry it, and it must carry exactly
  // the truth.
  const measured: string[] = []
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) { walk(full); continue }
      if (!/\.e2e\.(?:mjs|ts|tsx)$/.test(entry.name)) continue
      const text = fs.readFileSync(full, 'utf8')
      if (spawnsProcess(text)) measured.push(suiteName(path.relative(DIR_LIB, full).split(path.sep).join('/')))
    }
  }
  walk(DIR_LIB)
  const page = read('tests/lib/README.md')
  const section = page.split('## Suites that drive the CLI')[1] ?? ''
  const documented = [...section.matchAll(/`([a-z0-9-]+\/[a-z0-9-]+)`/g)].map(match => match[1] ?? '').filter(Boolean)
  assert.deepEqual(
    [...new Set(documented)].sort(),
    [...new Set(measured)].sort(),
    'tests/lib/README.md must list exactly the suites that spawn a process',
  )
})

test('the contracts README counts the suites it lists', () => {
  const dir = path.join(root, 'tests', 'contracts')
  const suites = fs.readdirSync(dir).filter(name => isSuiteFile(name) && /\.spec\.(?:mjs|ts|tsx)$/.test(name))
  const page = read('tests/contracts/README.md')
  const match = /^(\w[\w-]*) `\.spec\.(?:mjs|ts)` suites/m.exec(page)
  assert.ok(match?.[1], 'the contracts README opens with its suite count')
  const words: Record<string, number> = { twenty: 20, 'twenty-one': 21, 'twenty-two': 22, 'twenty-three': 23, 'twenty-four': 24,
    'twenty-five': 25, 'twenty-six': 26, 'twenty-seven': 27, 'twenty-eight': 28, 'twenty-nine': 29,
    thirty: 30, 'thirty-one': 31, 'thirty-two': 32, 'thirty-three': 33, 'thirty-four': 34,
    'thirty-five': 35, 'thirty-six': 36, 'thirty-seven': 37, 'thirty-eight': 38, 'thirty-nine': 39,
    forty: 40, 'forty-one': 41, 'forty-two': 42, 'forty-three': 43, 'forty-four': 44, 'forty-five': 45,
    'forty-six': 46, 'forty-seven': 47, 'forty-eight': 48, 'forty-nine': 49, fifty: 50,
    'fifty-one': 51, 'fifty-two': 52, 'fifty-three': 53, 'fifty-four': 54, 'fifty-five': 55,
    'fifty-six': 56, 'fifty-seven': 57, 'fifty-eight': 58, 'fifty-nine': 59, sixty: 60,
    'sixty-one': 61, 'sixty-two': 62, 'sixty-three': 63, 'sixty-four': 64, 'sixty-five': 65,
    'sixty-six': 66, 'sixty-seven': 67, 'sixty-eight': 68, 'sixty-nine': 69, seventy: 70 }
  const stated = words[match[1].toLowerCase()]
  assert.equal(stated, suites.length, `the README says ${match[1]} but ${suites.length} spec suites exist`)
})

