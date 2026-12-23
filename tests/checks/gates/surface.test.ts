/**
 * The surface gate keeps a promise about the tree: one verb per face directory,
 * a position stated in two places that must agree, and a redirect ledger whose
 * rows still resolve. Every rejection path gets a fixture that proves it can go
 * red — a gate that has never caught a violation is decorative (CHARTER §3), and
 * an empty or missing input must fail rather than pass by scanning nothing.
 */
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  checkSurface,
  exceptionCovers,
  RETIRED_PREFIXES,
  RETIRED_TARGETS,
  sectionRows,
} from '../../../checks/gates/surface.ts'
import { tempRoot, write } from '../../helpers/paths.ts'

function expectError(result: { ok: boolean; errors: readonly string[] }, pattern: RegExp, label?: string): void {
  assert.equal(result.ok, false, `${label} must go red`)
  assert.match(result.errors.join('; '), pattern, label)
}

const POSITIONING = `## Root positioning

| Root | Face | Holds | Must not hold | Exceptions |
|---|---|---|---|---|
| \`checks/\` | judge | verdicts | reports and writes | pipeline \`checks/test/\` |
| \`probes/\` | show | evidence | verdicts and writes | none |
| \`tools/\` | operate | state | verdicts and reports | none |
`

const GROUPS = `## Groups

| Group | Face |
|---|---|
| \`checks/gates/\` | judge |
| \`checks/mutants/\` | judge |
| \`checks/quality/\` | judge |
| \`checks/release/\` | judge |
| \`checks/report/\` | 非面 |
| \`checks/verify/\` | judge |
| \`checks/test/\` | 非面 |
| \`probes/analyze/\` | show |
| \`probes/e2e/\` | show |
| \`probes/eval/\` | show |
| \`probes/session/\` | show |
| \`tools/backlog/\` | operate |
| \`tools/build/\` | operate |
| \`tools/dev/\` | operate |
| \`tools/evidence/\` | operate |
| \`tools/openspec/\` | operate |
| \`tools/release/\` | operate |
`

const EXCEPTIONS = `## Exceptions

| Path | Surface | Why |
|---|---|---|
| \`checks/report/*\` | not a surface | the reporter |
| \`checks/test/*\` | not a surface | the runner |
`

const declaration = (face: string): string => (
  `> 面：${face}。**装**：things。**不装**：others。规则 = [surface-contract](../docs/engineering/surfaces.md)。`
)

/** A move keeps the row's kind and (for a file) its name: dir → dir, file → same basename. */
/** The one real row that changes its name: its product is the gate, not a moved module. */
const RENAMED_TARGET = 'checks/gates/archive-status.ts'
const PRESET_MOUNT_PREFIX = 'probes/session/preset-mount-probe.mjs'
const PRESET_MOUNT_TARGET = 'probes/e2e/dsh-page.ts'
const LEDGER_ROUTING_PREFIX = 'checks/gates/ledger-routing.mjs'
const LEDGER_ROUTING_TARGET = 'checks/gates/rejected.ts'
const WHOLE_CLIENT_CFG_PREFIX = 'checks/test/whole-client.vitest.config.ts'
const WHOLE_CLIENT_RUNNER_TARGET = 'checks/test/run-whole-client.ts'
const CENSUS_MJS_PREFIX = 'checks/test/census.mjs'
const CENSUS_TS_PREFIX = 'checks/test/census.ts'
const SUITE_CENSUS_PREFIX = 'checks/test/suite-census.json'
const PLUGIN_EXPORTS_BASELINE_PREFIX = 'checks/quality/plugin-entry-exports.baseline.json'
const CLIENT_GRAPH_BASELINE_PREFIX = 'checks/quality/client-domain-graph.baseline.json'
const MJS_LEGACY_BASELINE_PREFIX = 'checks/quality/mjs-legacy-baseline.json'
const RETIRED_TO_LANES = new Set([CENSUS_MJS_PREFIX, CENSUS_TS_PREFIX, SUITE_CENSUS_PREFIX])
const RETIRED_TO_VERIFY_FAST = new Map<string, string>([
  [PLUGIN_EXPORTS_BASELINE_PREFIX, 'checks/gates/verify-plugin-entry-exports.ts'],
  [CLIENT_GRAPH_BASELINE_PREFIX, 'checks/gates/verify-client-domain-graph.ts'],
  [MJS_LEGACY_BASELINE_PREFIX, 'checks/gates/language-discipline.ts'],
])
const targetOf = (prefix: string): string => (prefix.endsWith('/')
  ? `probes/e2e/moved_${prefix.slice(0, -1).replaceAll('/', '_')}`
  : RETIRED_TARGETS[prefix]
    ?? (RETIRED_TO_LANES.has(prefix)
      ? 'checks/test/lanes.ts'
      : RETIRED_TO_VERIFY_FAST.get(prefix)
        ?? (prefix === 'tools/openspec/status-audit.mjs'
          ? RENAMED_TARGET
          : prefix === PRESET_MOUNT_PREFIX
            ? PRESET_MOUNT_TARGET
            : prefix === LEDGER_ROUTING_PREFIX
              ? LEDGER_ROUTING_TARGET
              : prefix === WHOLE_CLIENT_CFG_PREFIX
                ? WHOLE_CLIENT_RUNNER_TARGET
                : `moved/${prefix.split('/').slice(0, -1).join('_')}/${prefix.split('/').pop()}`)))
const referenceOf = (prefix: string): string => (prefix.endsWith('/') ? `${prefix}entry.mjs` : prefix)

const RENAMED_PREFIX = 'tools/openspec/status-audit.mjs'
const RENAMED_ROW = '| `tools/openspec/status-audit.mjs` | `checks/gates/archive-status.ts` — retired CLI; run `pnpm openspec:check` |'
const TEST_PREFIXES = [...RETIRED_PREFIXES, RENAMED_PREFIX]
/** The `checks/release/` tools moved to `tools/release/*.ts`: the name changed, so each row names its successor command. */
const RELEASE_EXPORT_PREFIX = 'checks/release/export-dist.mjs'
const RELEASE_MARKET_PREFIX = 'checks/release/market-index.mjs'
const RELEASE_MANUAL_PREFIX = 'checks/release/manual-facts.mjs'
const RELEASE_EXPORT_ROW = '| `checks/release/export-dist.mjs` | `tools/release/export-dist.ts` (replaced; run `pnpm export-dist`) |'
const RELEASE_MARKET_ROW = '| `checks/release/market-index.mjs` | `tools/release/market-index.ts` (replaced; run `pnpm market:index`) |'

function validRoot({ withRenamed = false } = {}): string {
  const prefixes = withRenamed ? TEST_PREFIXES : RETIRED_PREFIXES
  const root = tempRoot()
  write(root, 'docs/engineering/surfaces.md', `# contract\n\n${POSITIONING}\n${GROUPS}\n${EXCEPTIONS}`)
  const note = (p: string): string => (p === RENAMED_PREFIX
    ? ' — retired CLI; run `pnpm openspec:check`'
    : RETIRED_TO_LANES.has(p)
      ? ' (retired; run `pnpm test`)'
      : RETIRED_TO_VERIFY_FAST.has(p)
        ? ' (retired; run `pnpm verify:fast`)'
        : p === PRESET_MOUNT_PREFIX
          ? ' (replaced; run `pnpm test:page:dsh`)'
          : p === LEDGER_ROUTING_PREFIX
            ? ' (replaced; run `pnpm verify:fast`)'
            : p === WHOLE_CLIENT_CFG_PREFIX
              ? ' (replaced; run `pnpm test:client:whole`)'
              : p === RELEASE_EXPORT_PREFIX
                ? ' (replaced; run `pnpm export-dist`)'
                : p === RELEASE_MARKET_PREFIX
                  ? ' (replaced; run `pnpm market:index`)'
                  : p === RELEASE_MANUAL_PREFIX
                    ? ' (replaced; run `pnpm export-dist`)'
                    : '')
  const rows = prefixes.map(p => `| \`${p}\` | \`${targetOf(p)}\`${note(p)} |`).join('\n')
  write(root, 'docs/reference/surface-redirects.md', `# redirects\n\n## Redirects\n\n| Retired path | Current path |\n|---|---|\n${rows}\n`)
  for (const prefix of prefixes) {
    const target = targetOf(prefix)
    // A row that names a command must point at a file that command reaches: the
    // release handoff tool imports its fact source.
    const body = target === 'tools/release/export-dist.ts' ? "import './manual-facts.ts'\n" : '// moved\n'
    write(root, prefix.endsWith('/') ? `${target}/keep.mjs` : target, body)
  }
  for (const [dir, face] of [['checks', 'judge'], ['probes', 'show'], ['tools', 'operate']] as const) {
    write(root, `${dir}/README.md`, `# ${dir}\n\n${declaration(face)}\n`)
  }
  for (const group of ['checks/gates', 'checks/verify', 'checks/test', 'probes/analyze', 'probes/e2e', 'tools/backlog', 'tools/build', 'tools/dev', 'tools/evidence', 'tools/openspec', 'tools/release']) {
    const body = group === 'checks/test' ? "import './lanes.ts';\n" : '// entry\n'
    write(root, `${group}/entry.mjs`, body)
  }
  write(
    root,
    'checks/gates/rejected.ts',
    [
      "import './verify-plugin-entry-exports.ts';",
      "import './verify-client-domain-graph.ts';",
      "import './language-discipline.ts';",
    ].join('\n') + '\n',
  )
  // The renamed row's successor command: its entry statically imports the target.
  write(root, 'package.json', JSON.stringify({ scripts: {
    'openspec:check': 'tsx checks/test/successor.mjs',
    'test:page:dsh': 'node probes/e2e/dsh-page.ts',
    'verify:fast': 'tsx checks/gates/rejected.ts',
    typecheck: 'tsx checks/verify/typecheck.ts',
    'test:client:whole': 'tsx checks/test/run-whole-client.ts',
    'export-dist': 'tsx tools/release/export-dist.ts',
    'market:index': 'tsx tools/release/market-index.ts',
    test: 'node checks/test/entry.mjs',
  } }, null, 2))
  write(root, 'checks/test/hop.mjs', "import '../gates/archive-status.ts';\n")
  write(root, 'checks/test/successor.mjs', "import './hop.mjs';\n")
  // Both frozen roots exist and reference every retired prefix, so the ledger is
  // exercised rather than passing over an empty scan.
  const refs = prefixes.map(p => `\`${referenceOf(p)}\``).join(' ')
  write(root, 'openspec/changes/archive/2026-01-01-old/tasks.md', `ran ${refs}\n`)
  write(root, '_backlog/_archive/issues/2026-01-01-old.md', `see ${refs}\n`)
  return root
}

function edit(root: string, rel: string, from: string, to: string): void {
  const file = path.join(root, rel)
  const text = fs.readFileSync(file, 'utf8')
  assert.ok(text.includes(from), `fixture lacks ${from}`)
  fs.writeFileSync(file, text.replace(from, to))
}

const editContract = (root: string, from: string, to: string): void => { edit(root, 'docs/engineering/surfaces.md', from, to) }
const editRedirects = (root: string, from: string, to: string): void => { edit(root, 'docs/reference/surface-redirects.md', from, to) }

test('a valid minimal tree passes with no warnings', () => {
  const result = checkSurface(validRoot())
  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.warnings, [])
  assert.equal(result.ok, true)
})

test('an exception row may name an entry', () => {
  const root = validRoot()
  write(root, 'probes/e2e/dom-replay.ts', '#!/usr/bin/env node\n// CI probe\n')
  editContract(root, '| `checks/test/*` | not a surface | the runner |', '| `checks/test/*` | not a surface | the runner |\n| `probes/e2e/dom-replay.ts` | judge | CI runs it |')
  assert.deepEqual(checkSurface(root).errors, [])
})

test('an exception row naming a library is red, not documentation', () => {
  const root = validRoot()
  write(root, 'checks/terms.ts', '// data only\n')
  editContract(root, '| `checks/test/*` | not a surface | the runner |', '| `checks/test/*` | not a surface | the runner |\n| `checks/terms.ts` | not a surface | data |')
  expectError(checkSurface(root), /checks\/terms\.ts names a non-entry/, 'library row')
})

test('an exception glob that matches nothing is red', () => {
  const root = validRoot()
  editContract(root, '| `checks/test/*` | not a surface | the runner |', '| `checks/test/*.json` | not a surface | the runner |')
  expectError(checkSurface(root), /exception row checks\/test\/\*\.json matches no file/, 'stale glob row')
})

test('an exception glob that matches only a directory is red', () => {
  const root = validRoot()
  // `checks/gate*` matches the `checks/gates/` directory and no file: the row
  // would hide a real entry behind a directory that merely exists.
  editContract(root, '| `checks/test/*` | not a surface | the runner |', '| `checks/test/*` | not a surface | the runner |\n| `checks/gate*` | not a surface | a glob that only matches a directory |')
  expectError(checkSurface(root), /exception row checks\/gate\* matches no file/, 'directory-only glob row')
  write(root, 'checks/gatekeeper.mjs', '#!/usr/bin/env node\n// entry\n')
  assert.deepEqual(checkSurface(root).errors, [])
})

// --- missing and wrong-type inputs are data, never a thrown fs exception ---

test('a missing contract is a failure, not a silent pass', () => {
  const root = validRoot()
  fs.rmSync(path.join(root, 'docs/engineering/surfaces.md'))
  expectError(checkSurface(root), /surfaces\.md: unreadable/, 'missing contract')
})

test('a directory redirect row names the current product directory', () => {
  const root = validRoot()
  assert.deepEqual(checkSurface(root).errors, [], 'the fixture starts green')
  // A target that *is* a declared group is the equality branch.
  editRedirects(root, '| `checks/audit/` | `probes/e2e/moved_checks_audit` |', '| `checks/audit/` | `probes/e2e` |')
  assert.deepEqual(checkSurface(root).errors, [], 'a declared group is a product')
  editRedirects(root, '| `checks/audit/` | `probes/e2e` |', '| `checks/audit/` | `probes/e2e/moved_checks_audit` |')
  editRedirects(root, '| `dev/` | `probes/e2e/moved_dev` |', '| `dev/` | `tools/` |')
  expectError(checkSurface(root), /dev\/ redirects to tools, which is not a declared surface group/, 'face root as product')
})

test('a same-basename redirect target must be the current product', () => {
  const root = validRoot()
  assert.deepEqual(checkSurface(root).errors, [], 'the fixture starts green')
  // A same-name file planted in another group is not the retired entry's product.
  write(root, 'tools/dev/market-index.mjs', '// a different file with the same name\n')
  editRedirects(
    root,
    RELEASE_MARKET_ROW,
    '| `checks/release/market-index.mjs` | `tools/dev/market-index.mjs` |',
  )
  expectError(
    checkSurface(root),
    new RegExp(
      'market-index\\.mjs redirects to tools/dev/market-index\\.mjs, '
      + 'which is not its declared current product \\(tools/release/market-index\\.ts\\)',
    ),
    'same-name fake',
  )

  // A same-basename row with no declared entry is an error, not a pass.
  const renamedRoot = validRoot({ withRenamed: true })
  write(renamedRoot, 'moved/status-audit.mjs', '// same name, undeclared\n')
  editRedirects(
    renamedRoot,
    RENAMED_ROW,
    '| `tools/openspec/status-audit.mjs` | `moved/status-audit.mjs` |',
  )
  expectError(checkSurface(renamedRoot, { retiredPrefixes: TEST_PREFIXES }), /declares no current product/, 'undeclared same-name row')
})

test('a .mjs -> .ts migration row pointing at the wrong .ts target fails with an agreement error', () => {
  const root = validRoot()
  assert.deepEqual(checkSurface(root).errors, [], 'the fixture starts green')

  // Same-stem .mjs -> .ts target that disagrees with RETIRED_TARGETS[prefix].
  write(root, 'checks/release/export-dist.ts', '// wrong ts target\n')
  editRedirects(
    root,
    RELEASE_EXPORT_ROW,
    '| `checks/release/export-dist.mjs` | `checks/release/export-dist.ts` |',
  )
  expectError(
    checkSurface(root),
    new RegExp(
      'export-dist\\.mjs redirects to checks/release/export-dist\\.ts, '
      + 'which is not its declared current product \\(tools/release/export-dist\\.ts\\)',
    ),
    'wrong .ts target for .mjs -> .ts row',
  )

  // A migrated .mjs -> .ts row also fails when RETIRED_TARGETS declares a different .ts product.
  const customTargets = { ...RETIRED_TARGETS, 'checks/gates/pack.mjs': 'tools/gates/pack.ts' }
  expectError(
    checkSurface(validRoot(), { retiredTargets: customTargets }),
    new RegExp(
      'checks/gates/pack\\.mjs redirects to checks/gates/pack\\.ts, '
      + 'which is not its declared current product \\(tools/gates/pack\\.ts\\)',
    ),
    'mismatched RETIRED_TARGETS .ts target',
  )

  // Removing the entry from retiredTargets rejects the same-stem .mjs -> .ts row as undeclared.
  const missingTarget = { ...RETIRED_TARGETS }
  delete missingTarget['checks/gates/pack.mjs']
  expectError(
    checkSurface(validRoot(), { retiredTargets: missingTarget }),
    /checks\/gates\/pack\.mjs keeps its name, but the gate declares no current product; add it to RETIRED_TARGETS/,
    'undeclared .mjs -> .ts migration row',
  )
})

test('a renamed redirect row names the successor command, not any pnpm script', () => {
  const root = validRoot({ withRenamed: true })
  assert.deepEqual(checkSurface(root, { retiredPrefixes: TEST_PREFIXES }).errors, [], 'the declared successor passes')
  editRedirects(root, 'run `pnpm openspec:check`', 'run `pnpm test`')
  expectError(checkSurface(root, { retiredPrefixes: TEST_PREFIXES }), /does not run checks\/gates\/archive-status\.ts/, 'a defined but unrelated script')
})

test('a missing redirect ledger is a failure', () => {
  const root = validRoot()
  fs.rmSync(path.join(root, 'docs/reference/surface-redirects.md'))
  expectError(checkSurface(root), /surface-redirects\.md: unreadable/, 'missing ledger')
})

test('a contract path that is a directory returns an error, not EISDIR', () => {
  const root = validRoot()
  fs.rmSync(path.join(root, 'docs/engineering/surfaces.md'))
  fs.mkdirSync(path.join(root, 'docs/engineering/surfaces.md'))
  expectError(checkSurface(root), /surfaces\.md: not a regular file/, 'wrong-type contract')
})

test('a face root that is a regular file returns an error, not ENOTDIR', () => {
  const root = validRoot()
  fs.rmSync(path.join(root, 'checks'), { recursive: true })
  fs.writeFileSync(path.join(root, 'checks'), 'not a directory\n')
  const result = checkSurface(root)
  expectError(result, /checks\/: not a directory/, 'wrong-type face root')
  assert.match(result.errors.join('; '), /checks\/README\.md: unreadable/, 'README under a file')
})

test('a missing face directory is caught', () => {
  const root = validRoot()
  fs.rmSync(path.join(root, 'probes'), { recursive: true })
  expectError(checkSurface(root), /probes\/: unreadable/, 'missing face dir')
})

test('a missing root README is caught', () => {
  const root = validRoot()
  fs.rmSync(path.join(root, 'tools/README.md'))
  expectError(checkSurface(root), /tools\/README\.md: unreadable/, 'missing README')
})

test('absent frozen roots fail instead of passing over an empty scan', () => {
  const root = validRoot()
  fs.rmSync(path.join(root, 'openspec/changes/archive'), { recursive: true })
  fs.rmSync(path.join(root, '_backlog/_archive'), { recursive: true })
  const result = checkSurface(root)
  expectError(result, /openspec\/changes\/archive: no frozen Markdown found/, 'no frozen scan')
  assert.match(result.errors.join('; '), /_backlog\/_archive: no frozen Markdown found/, 'second frozen root')
})

// --- positioning table ---

test('a missing positioning table is caught', () => {
  const root = validRoot()
  editContract(root, '## Root positioning', '## Root positioning renamed')
  expectError(checkSurface(root), /no '## Root positioning' table/, 'no positioning table')
})

test('a root missing from the positioning table is caught', () => {
  const root = validRoot()
  editContract(root, '| `tools/` | operate | state | verdicts and reports | none |\n', '')
  expectError(checkSurface(root), /does not name tools\//, 'unlisted root')
})

test('a duplicate positioning row is caught', () => {
  const root = validRoot()
  const row = '| `checks/` | judge | verdicts | reports and writes | pipeline `checks/test/` |'
  editContract(root, row, `${row}\n${row}`)
  expectError(checkSurface(root), /duplicate positioning row for checks\//, 'duplicate row')
})

test('a wrong face in the positioning table is caught', () => {
  const root = validRoot()
  editContract(root, '| `checks/` | judge |', '| `checks/` | show |')
  expectError(checkSurface(root), /checks\/ is declared 'show', expected 'judge'/, 'wrong face')
})

test('an empty Holds or Must-not-hold column is caught', () => {
  const root = validRoot()
  editContract(root, '| `probes/` | show | evidence | verdicts and writes |', '| `probes/` | show |  | verdicts and writes |')
  expectError(checkSurface(root), /probes\/ positioning has an empty Holds column/, 'empty holds')
  const second = validRoot()
  editContract(second, '| `probes/` | show | evidence | verdicts and writes |', '| `probes/` | show | evidence |  |')
  expectError(checkSurface(second), /empty 'Must not hold' column/, 'empty refuses')
})

test('an escaped pipe does not shift an empty refuses column out of sight', () => {
  const root = validRoot()
  editContract(root, '| `checks/` | judge | verdicts | reports and writes |', '| `checks/` | judge | verdicts\\|x |  |')
  expectError(checkSurface(root), /checks\/ positioning has an empty 'Must not hold' column/, 'escaped pipe')
})

test('a fourth face root in the positioning table is caught', () => {
  const root = validRoot()
  const row = '| `tools/` | operate | state | verdicts and reports | none |'
  editContract(root, row, `${row}\n| \`dev/\` | operate | state | verdicts | none |`)
  expectError(checkSurface(root), /names dev\/, which is not a face root/, 'fourth root')
})

// --- README first screen ---

test('a README without a face declaration is caught', () => {
  const root = validRoot()
  write(root, 'tools/README.md', '# tools\n\nno declaration here\n')
  expectError(checkSurface(root), /tools\/README\.md: first screen has no '> 面：' declaration/, 'no declaration')
})

test('a README face that disagrees with the contract is caught', () => {
  const root = validRoot()
  write(root, 'checks/README.md', `# checks\n\n${declaration('operate')}\n`)
  expectError(checkSurface(root), /declares 面 'operate', contract says 'judge'/, 'disagreeing face')
})

test('a README that refuses without holding is caught', () => {
  // `不装：` contains `装：`; a substring check would pass this shape.
  const root = validRoot()
  write(root, 'probes/README.md', '> 面：show。**不装**：others。规则 = [surface-contract](../docs/engineering/surfaces.md)。\n')
  const result = checkSurface(root)
  expectError(result, /probes\/README\.md: first screen does not say 装：/, 'refuses without holds')
  assert.doesNotMatch(result.errors.join('; '), /does not say 不装：/, 'the refuses marker is present')
})

test('a README that holds without refusing is caught', () => {
  const root = validRoot()
  write(root, 'probes/README.md', '> 面：show。**装**：things。规则 = [surface-contract](../docs/engineering/surfaces.md)。\n')
  expectError(checkSurface(root), /does not say 不装：/, 'holds without refuses')
})

test('a prose mention of the contract is not a link', () => {
  const root = validRoot()
  write(root, 'tools/README.md', '> 面：operate。**装**：things。**不装**：others。see surface-contract for rules.\n')
  expectError(checkSurface(root), /does not link the surface contract/, 'unlinked README')
})

test('a declaration below the first screen does not count', () => {
  const root = validRoot()
  write(root, 'tools/README.md', `# tools\n\n${'\n'.repeat(14)}${declaration('operate')}\n`)
  expectError(checkSurface(root), /first screen has no '> 面：' declaration/, 'buried declaration')
})

// --- group purity ---

test('a missing Groups table is caught', () => {
  const root = validRoot()
  editContract(root, '## Groups', '## Groups renamed')
  expectError(checkSurface(root), /no '## Groups' table/, 'no Groups table')
})

test('an empty Groups table is caught even when the roots have no groups', () => {
  const root = validRoot()
  editContract(root, GROUPS, '## Groups\n\n| Group | Face |\n|---|---|\n')
  for (const group of ['checks/gates', 'checks/verify', 'checks/test', 'probes/e2e', 'tools/backlog', 'tools/build', 'tools/dev', 'tools/evidence', 'tools/openspec', 'tools/release']) {
    fs.rmSync(path.join(root, group), { recursive: true })
  }
  expectError(checkSurface(root), /Groups table is empty/, 'empty classification')
})

test('an unclassified new group is caught', () => {
  const root = validRoot()
  write(root, 'checks/sneaky/entry.mjs', '// writes state\n')
  expectError(checkSurface(root), /group checks\/sneaky\/ is not classified/, 'unclassified group')
})

test('an operate group inside the judge root is caught', () => {
  const root = validRoot()
  write(root, 'checks/sneaky/entry.mjs', '// writes state\n')
  editContract(root, '| `checks/test/` | 非面 |', '| `checks/sneaky/` | operate |\n| `checks/test/` | 非面 |')
  expectError(checkSurface(root), /checks\/sneaky\/: declared 'operate' inside the judge root/, 'mixed verb')
})

test('a 非面 group without an exception row is caught', () => {
  const root = validRoot()
  write(root, 'checks/extra/entry.mjs', '// support\n')
  editContract(root, '| `checks/test/` | 非面 |', '| `checks/extra/` | 非面 |\n| `checks/test/` | 非面 |')
  expectError(checkSurface(root), /checks\/extra\/: 非面 needs an exception row/, 'unregistered plumbing')
})

test('a Groups row naming a vanished group is caught', () => {
  const root = validRoot()
  fs.rmSync(path.join(root, 'probes/e2e'), { recursive: true })
  expectError(checkSurface(root), /Groups table names probes\/e2e\/, which is not a directory/, 'stale group row')
})

test('a Groups row naming a file is caught', () => {
  const root = validRoot()
  write(root, 'checks/terms.ts', '// data\n')
  editContract(root, '| `checks/test/` | 非面 |', '| `checks/terms.ts` | 非面 |\n| `checks/test/` | 非面 |')
  expectError(checkSurface(root), /names checks\/terms.ts\/, which is not a directory/, 'file as group')
})

test('an asterisk typo in a Groups row is not silently normalised away', () => {
  const root = validRoot()
  editContract(root, '| `checks/gates/` | judge |', '| `checks/gates*` | judge |')
  expectError(checkSurface(root), /group checks\/gates\/ is not classified/, 'glob typo')
})

test('a fenced example cannot stand in for the real Groups table', () => {
  const root = validRoot()
  const fake = '```text\n## Groups\n\n| Group | Face |\n|---|---|\n| `checks/gates/` | judge |\n```\n'
  editContract(root, GROUPS, `${fake}\n## Groups\n\n| Group | Face |\n|---|---|\n`)
  expectError(checkSurface(root), /Groups table is empty/, 'fenced decoy')
})

test('a headerless table is rejected rather than losing its first row', () => {
  const text = '## Groups\n\n| `checks/gates/` | judge |\n| `probes/e2e/` | show |\n'
  assert.equal(sectionRows(text, 'Groups'), null)
})

// --- redirect ledger ---

test('a prose-only ledger with no table is caught', () => {
  const root = validRoot()
  write(root, 'docs/reference/surface-redirects.md', '# redirects\n\n## Redirects\n\nnothing tabulated here\n')
  expectError(checkSurface(root), /no '## Redirects' table/, 'no redirect table')
})

test('a redirect row with an empty column is caught', () => {
  const root = validRoot()
  editRedirects(root, '| `checks/audit/` |', '|  |')
  expectError(checkSurface(root), /a redirect row has an empty column/, 'empty redirect column')
})

test('a redirect row whose retired path came back is caught', () => {
  const root = validRoot()
  write(root, 'checks/audit/legacy.mjs', '// came back\n')
  expectError(checkSurface(root), /checks\/audit still exists; it is not retired/, 'unretired path')
})

test('a redirect row pointing at a missing target is caught', () => {
  const root = validRoot()
  fs.rmSync(path.join(root, targetOf('checks/audit/')), { recursive: true })
  expectError(checkSurface(root), /redirects to .* which does not exist/, 'dead redirect target')
})

test("a redirect row must point at the retired entry's current product, not any existing file", () => {
  // A directory row pointing at a file: existence, the old rule, was satisfied.
  const dirRoot = validRoot()
  write(dirRoot, 'moved/tools_readme.md', '# readme\n')
  editRedirects(dirRoot, '| `dev/` | `probes/e2e/moved_dev` |', '| `dev/` | `moved/tools_readme.md` |')
  expectError(checkSurface(dirRoot), /dev\/ redirects to a file; a directory row needs a directory/, 'dir row -> file')

  // A file row pointing at a different file name: also green under existence.
  const fileRoot = validRoot()
  write(fileRoot, 'moved/checks_release/other.mjs', '// other\n')
  editRedirects(
    fileRoot,
    RELEASE_EXPORT_ROW,
    '| `checks/release/export-dist.mjs` | `moved/checks_release/other.mjs` |',
  )
  expectError(checkSurface(fileRoot), /does not keep its name/, 'file row -> different name')
})

test('a renamed redirect target must declare its successor command', () => {
  const root = validRoot({ withRenamed: true })
  write(root, 'moved/checks_gates/archive-status.mjs', '// the predicate, no CLI\n')
  const baseline = RENAMED_ROW

  // A rename without the marker is red even though the target exists.
  editRedirects(
    root,
    baseline,
    '| `tools/openspec/status-audit.mjs` | `moved/checks_gates/archive-status.mjs` |',
  )
  expectError(checkSurface(root, { retiredPrefixes: TEST_PREFIXES }), /does not keep its name/, 'undeclared rename')

  // A declared replacement without a command is red.
  editRedirects(
    root,
    '| `tools/openspec/status-audit.mjs` | `moved/checks_gates/archive-status.mjs` |',
    '| `tools/openspec/status-audit.mjs` | `moved/checks_gates/archive-status.mjs` — retired CLI |',
  )
  expectError(checkSurface(root, { retiredPrefixes: TEST_PREFIXES }), /names no `pnpm <script>`/, 'no successor command')

  // A dead successor script is not a declaration, it is a dead end.
  editRedirects(root, '— retired CLI |', '— retired CLI; run `pnpm nope:check` |')
  expectError(checkSurface(root, { retiredPrefixes: TEST_PREFIXES }), /names `pnpm nope:check`, which package\.json does not define/, 'dead successor')

  // The declared successor (the fixture's baseline row) is the one legal rename.
  editRedirects(
    root,
    '| `tools/openspec/status-audit.mjs` | `moved/checks_gates/archive-status.mjs` — retired CLI; run `pnpm nope:check` |',
    baseline,
  )
  assert.deepEqual(checkSurface(root, { retiredPrefixes: TEST_PREFIXES }).errors, [])
})

/** A fixture with a real git history, so "did this path ever exist?" can be asked. */
function gitFixture(): { root: string; git: (...args: string[]) => Buffer } {
  const root = validRoot()
  const git = (...args: string[]): Buffer => execFileSync(
    'git',
    ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args],
    { cwd: root },
  )
  git('init', '-q')
  git('add', '-A')
  git('commit', '-qm', 'fixture')
  return { root, git }
}

test('a frozen path that never existed is an example, not a retired claim', () => {
  const { root, git } = gitFixture()
  // A synthetic probe path quoted by a frozen card was never tracked: no row.
  write(root, '_backlog/_archive/bugs/BUG-900-example.md', 'probe `checks/never/here.mjs` then stop\n')
  assert.deepEqual(checkSurface(root).errors, [])

  // A path the tree had and then deleted is a retired path: it still needs a row.
  write(root, 'checks/ghost/file.mjs', '// once\n')
  git('add', '-A')
  git('commit', '-qm', 'add ghost')
  fs.rmSync(path.join(root, 'checks/ghost'), { recursive: true, force: true })
  write(root, '_backlog/_archive/bugs/BUG-901-moved.md', 'moved `checks/ghost/file.mjs` away\n')
  expectError(checkSurface(root), /names retired checks\/ghost\/file\.mjs/, 'a tracked path that moved')
})

test('a shallow checkout keeps the retired-path claim', () => {
  const { root, git } = gitFixture()
  write(root, 'checks/ghost/file.mjs', '// once\n')
  git('add', '-A')
  git('commit', '-qm', 'add ghost')
  fs.rmSync(path.join(root, 'checks/ghost'), { recursive: true, force: true })
  write(root, '_backlog/_archive/bugs/BUG-902-moved.md', 'moved `checks/ghost/file.mjs` away\n')
  git('add', '-A')
  git('commit', '-qm', 'retire ghost')
  // CI clones shallow: the deletion is visible, the add is not. Failing open here
  // would silently drop a real coverage error.
  const shallow = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-shallow-'))
  execFileSync('git', ['clone', '-q', '--depth', '1', `file://${root}`, shallow], { cwd: os.tmpdir() })
  expectError(checkSurface(shallow), /names retired checks\/ghost\/file\.mjs/, 'shallow checkout')
})

test('a retired prefix with no ledger row at all is caught', () => {
  const root = validRoot()
  const file = path.join(root, 'docs/reference/surface-redirects.md')
  const text = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, text.split('\n').filter(line => !line.startsWith('| `checks/audit/`')).join('\n'))
  const result = checkSurface(root)
  expectError(result, /no row leads to retired checks\/audit/, 'missing ledger row')
  assert.match(result.errors.join('; '), /names retired checks\/audit\/.* which no row covers/, 'coverage also fires')
})

test('a ledger row the gate does not know is caught', () => {
  const root = validRoot()
  fs.appendFileSync(path.join(root, 'docs/reference/surface-redirects.md'), '| `checks/ghost/` | `moved/ghost` |\n')
  expectError(checkSurface(root), /RETIRED_PREFIXES does not list checks\/ghost/, 'orphan ledger row')
})

test('a narrowed row leaves its siblings uncovered and only coverage is red', () => {
  const root = validRoot()
  // Narrow the directory row to one file. The prefix is still led by a row below
  // it, so the agreement half stays quiet and only the frozen scan notices.
  editRedirects(root, '| `checks/audit/` |', '| `checks/audit/runs.mjs` |')
  write(root, targetOf('checks/audit/runs.mjs'), '// moved\n')
  write(root, 'openspec/changes/archive/2026-02-02-narrow/tasks.md', 'ran `checks/audit/backlog.mjs` once\n')
  const result = checkSurface(root)
  expectError(result, /names retired checks\/audit\/backlog\.mjs, which no row covers/, 'uncovered frozen reference')
  assert.doesNotMatch(result.errors.join('; '), /no row leads to retired checks\/audit/, 'the prefix is still led')
  assert.doesNotMatch(result.errors.join('; '), /RETIRED_PREFIXES does not list/, 'no agreement error')
})

test('a directory token in the frozen layer is covered too', () => {
  const root = validRoot()
  write(root, 'openspec/changes/archive/2026-03-03-dir/tasks.md', 'hooks lived in `dev/hooks/` then\n')
  assert.deepEqual(checkSurface(root).errors, [])
})

test('an unreferenced row is a warning, not a failure', () => {
  const root = validRoot()
  for (const rel of ['openspec/changes/archive/2026-01-01-old/tasks.md', '_backlog/_archive/issues/2026-01-01-old.md']) {
    const file = path.join(root, rel)
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll('`checks/build/entry.mjs`', '`probes/e2e/entry.mjs`'))
  }
  const result = checkSurface(root)
  assert.deepEqual(result.errors, [])
  assert.equal(result.ok, true)
  assert.match((result.warnings ?? []).join('; '), /row checks\/build has no frozen reference/, 'unreferenced row warns')
})

test('coverage judges the disk, not the prefix list', () => {
  const root = validRoot()
  const frozen = path.join(root, 'openspec/changes/archive/2026-01-01-old/tasks.md')
  // Listed as pre-migration drift, so it is out of scope even though it is dead.
  fs.appendFileSync(frozen, 'also ran `probes/e2e/workspace-session.mjs` once\n')
  assert.deepEqual(checkSurface(root).errors, [])
  // An unlisted dead face-root path is a genuine hole although no prefix names it.
  fs.appendFileSync(frozen, 'and `checks/gates/vanished.mjs`\n')
  expectError(checkSurface(root), /names retired checks\/gates\/vanished\.mjs/, 'independent coverage')
})

// --- pure helpers ---

test('exceptionCovers handles globs, parent globs and file rows', () => {
  assert.equal(exceptionCovers('`checks/test/*`', 'checks/test'), true)
  assert.equal(exceptionCovers('`checks/report/junit.ts`', 'checks/report'), true)
  assert.equal(exceptionCovers('`checks/*`', 'checks/test'), true)
  assert.equal(exceptionCovers('`checks/quality/*.json`', 'checks/quality'), true)
  assert.equal(exceptionCovers('`probes/e2e/report.mjs`', 'checks/report'), false)
  assert.equal(exceptionCovers('`checks/testy/*`', 'checks/test'), false)
})

test('coveredRedirects in _backlog/_archive/ledger.json satisfies redirect coverage and allows empty backlog markdown', () => {
  const root = validRoot()
  for (const rel of ['openspec/changes/archive/2026-01-01-old/tasks.md', '_backlog/_archive/issues/2026-01-01-old.md']) {
    const file = path.join(root, rel)
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll('`checks/build/entry.mjs`', '`probes/e2e/entry.mjs`'))
  }
  const before = checkSurface(root)
  assert.match((before.warnings ?? []).join('; '), /row checks\/build has no frozen reference/)

  // Move checks/build/ coverage into ledger and delete the archived backlog file cleanly.
  fs.rmSync(path.join(root, '_backlog/_archive/issues/2026-01-01-old.md'))
  write(root, '_backlog/_archive/ledger.json', JSON.stringify({
    schema: 1,
    watermark: { nextBugIdFloor: 0 },
    coveredRedirects: ['checks/build/entry.mjs'],
    epochs: [],
  }))

  const after = checkSurface(root)
  assert.deepEqual(after.errors, [])
  assert.deepEqual(after.warnings ?? [], [])
})

test('coveredRedirects in openspec/changes/archive/ledger.json satisfies redirect coverage and allows empty openspec markdown', () => {
  const root = validRoot()
  for (const rel of ['openspec/changes/archive/2026-01-01-old/tasks.md', '_backlog/_archive/issues/2026-01-01-old.md']) {
    const file = path.join(root, rel)
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll('`checks/build/entry.mjs`', '`probes/e2e/entry.mjs`'))
  }
  const before = checkSurface(root)
  assert.match((before.warnings ?? []).join('; '), /row checks\/build has no frozen reference/)

  // Move checks/build/ coverage into openspec ledger and delete the archived openspec change directory cleanly.
  fs.rmSync(path.join(root, 'openspec/changes/archive/2026-01-01-old'), { recursive: true, force: true })
  write(root, 'openspec/changes/archive/ledger.json', JSON.stringify({
    schema: 1,
    epochs: [],
    retiredRequirements: {},
    coveredRedirects: ['checks/build/entry.mjs'],
    prunedChanges: {},
  }))

  const after = checkSurface(root)
  assert.deepEqual(after.errors, [])
  assert.deepEqual(after.warnings ?? [], [])
})

test('sectionRows stops at the next heading and skips the separator', () => {
  const text = '## A\n\n| H | I |\n|---|---|\n| a | b |\n\n## B\n\n| H | I |\n|---|---|\n| c | d |\n'
  assert.deepEqual(sectionRows(text, 'A'), [['a', 'b']])
  assert.deepEqual(sectionRows(text, 'B'), [['c', 'd']])
  assert.equal(sectionRows(text, 'C'), null)
})

test('does not let wildcard exception cover sibling prefix directories', () => {
  assert.equal(exceptionCovers('checks/foo/*', 'checks/foo/sub'), true)
  assert.equal(exceptionCovers('checks/foo/*', 'checks/foobar'), false)
  assert.equal(exceptionCovers('checks/foo/*', 'checks/foo-bar'), false)
})
