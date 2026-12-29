import { test } from 'vitest'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {
  checkDevIsolation,
  checkDevParity,
  checkDocsLinks,
  checkDocMaps,
  checkHygiene,
  checkHostBoundary,
  checkPack,
  checkPackInstall,
  checkProcess,
  checkRoot,
  checkVendor,
  checkWorkspace,
  distManualProblems,
  hygieneViolations,
  localMarkdownLinks,
  parseRootLayout,
  parseRuntimeSlots,
  releaseViolations,
  runtimeSlotViolations,
} from '../../../checks/gates/index.ts'
import { tempDir, tempRoot, write } from '../../helpers/paths.ts'

function expectError(result: { ok: boolean; errors: readonly string[] }, pattern: RegExp, label?: string): void {
  assert.equal(result.ok, false, `${label} must go red`)
  assert.match(result.errors.join('; '), pattern, label)
}

test('root gate catches a removed notes layer', () => {
  const root = tempRoot()
  write(root, 'notes/leftover.md', '# stale')
  expectError(checkRoot(root), /notes\/ exists/, 'notes')
})

test('root gate catches a package.json script that names a vanished file', () => {
  const root = tempRoot()
  write(root, 'tests/live.spec.ts', '// live\n')
  write(root, 'package.json', JSON.stringify({
    scripts: {
      ok: 'tsx tests/live.spec.ts',
      stale: 'node --test tests/gone.e2e.mjs',
    },
  }))
  expectError(checkRoot(root), /script "stale" names a missing path: tests\/gone\.e2e\.mjs/, 'root')

  // A glob, a placeholder, and an environment variable are not nameable files.
  write(root, 'tools/dev/run-silent.sh', '#!/usr/bin/env bash\n')
  write(root, 'package.json', JSON.stringify({
    scripts: {
      ok: 'tsx tests/live.spec.ts',
      glob: 'tsx tests/**/*.spec.ts',
      tpl: 'bash tools/dev/run-silent.sh <label> tsx tests/live.spec.ts',
    },
  }))
  assert.deepEqual(checkRoot(root).errors.filter(error => error.startsWith('package.json script')), [])
})

type RootLayoutRow = readonly [entry: string, role: string, decision?: string]

/** The registered root of the gate fixture; every staged top-level entry has a row. */
const LAYOUT_ROWS: readonly RootLayoutRow[] = [
  ['AGENTS.md', 'agent entry chain'],
  ['README.md', 'product front page'],
  ['CONTEXT-MAP.md', 'fact-location map'],
  ['package.json', 'root scripts'],
  ['pnpm-workspace.yaml', 'workspace graph'],
  ['tsconfig.json', 'TypeScript config'],
  ['vitest.config.ts', 'test runner config'],
  ['.gitignore', 'tracked / local boundary'],
  ['tools/', 'operate surface'],
  ['checks/', 'judge surface'],
  ['docs/', 'derived guides'],
]

function rootLayoutDoc(rows: readonly RootLayoutRow[]): string {
  return [
    '# Repo hygiene',
    '',
    '## Root layout registry',
    '',
    '| Entry | Role | Decision |',
    '|---|---|---|',
    ...rows.map(([entry, role, decision]) => `| \`${entry}\` | ${role} | \`${decision ?? 'human:2026-12-09'}\` |`),
    '',
  ].join('\n')
}

/** Process env without hook `GIT_*` overrides, so a fixture git call cannot hit the real index. */
function fixtureEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env }
  delete env.GIT_DIR
  delete env.GIT_WORK_TREE
  delete env.GIT_INDEX_FILE
  delete env.GIT_COMMON_DIR
  delete env.GIT_OBJECT_DIRECTORY
  delete env.GIT_ALTERNATE_OBJECT_DIRECTORIES
  delete env.GIT_PREFIX
  return env
}

/** Run git in a temp repo under the scrubbed environment. */
function gitIn(root: string, args: readonly string[]): void {
  execFileSync('git', [...args], { cwd: root, stdio: 'ignore', env: fixtureEnv() })
}

/** A temp repo whose staged root is exactly the registered set. */
function layoutRoot(): string {
  const root = tempDir()
  write(root, 'AGENTS.md', '# agents\n')
  write(root, 'README.md', '# readme\n')
  write(root, 'CONTEXT-MAP.md', '# map\n')
  write(root, 'package.json', JSON.stringify({ scripts: {} }))
  write(root, 'pnpm-workspace.yaml', 'packages: []\n')
  write(root, 'tsconfig.json', '{}\n')
  write(root, 'vitest.config.ts', '// runner\n')
  write(root, '.gitignore', 'runtime/\n')
  write(root, 'tools/dev/env.sh', '#!/usr/bin/env bash\n')
  write(root, 'checks/verify/verify.ts', '// verify\n')
  write(root, 'docs/engineering/repo-hygiene.md', rootLayoutDoc(LAYOUT_ROWS))
  gitIn(root, ['init', '-q'])
  gitIn(root, ['add', '-A'])
  return root
}

test('root gate freezes the tracked top level behind a human decision', () => {
  const root = layoutRoot()
  assert.deepEqual(checkRoot(root).errors, [])

  // A staged root entry that no row names is red: the root is not a scratch pad.
  write(root, 'weird.md', '# weird\n')
  gitIn(root, ['add', 'weird.md'])
  expectError(checkRoot(root), /unregistered root entry weird\.md: .*ask a human/, 'unregistered root entry')

  // A row is not enough: the decision must be a human authorization date.
  write(root, 'docs/engineering/repo-hygiene.md', rootLayoutDoc([...LAYOUT_ROWS, ['weird.md', 'scratch', 'agent:2026-12-09']]))
  expectError(checkRoot(root), /weird\.md needs Decision human:<YYYY-MM-DD>/, 'decision is not human')

  write(root, 'docs/engineering/repo-hygiene.md', rootLayoutDoc([...LAYOUT_ROWS, ['weird.md', 'scratch']]))
  assert.deepEqual(checkRoot(root).errors, [])

  // A stray untracked directory is red until it is registered or ignored as local.
  write(root, 'scratch/note.md', '# scratch\n')
  expectError(checkRoot(root), /untracked root entry scratch: /, 'untracked root entry')
  write(root, '.gitignore', 'runtime/\nscratch/\n')
  assert.deepEqual(checkRoot(root).errors, [])
})

test('root gate rejects a stale registry row and a wrong kind marker', () => {
  const root = layoutRoot()
  const registry = 'docs/engineering/repo-hygiene.md'

  write(root, registry, rootLayoutDoc([...LAYOUT_ROWS, ['ghost/', 'invented directory']]))
  expectError(checkRoot(root), /root layout registry names ghost\/, which git does not track/, 'stale row')

  const wrongKind = LAYOUT_ROWS.map(([entry, role]): readonly [string, string] => entry === 'tools/' ? ['tools', role] : [entry, role])
  write(root, registry, rootLayoutDoc(wrongKind))
  expectError(checkRoot(root), /root layout entry tools is a directory; write it with a trailing slash/, 'wrong kind')
})

test('root gate fails closed when the root layout registry is missing or empty', () => {
  const root = layoutRoot()
  const registry = 'docs/engineering/repo-hygiene.md'

  fs.rmSync(path.join(root, registry))
  expectError(checkRoot(root), /missing docs\/engineering\/repo-hygiene\.md \(the root layout registry\)/, 'missing registry')

  write(root, registry, '# Repo hygiene\n')
  expectError(checkRoot(root), /missing the "## Root layout registry" section/, 'missing section')
  write(root, registry, '## Root layout registry\n\nno table here\n')
  expectError(checkRoot(root), /root layout registry has no table/, 'empty table')
  write(root, registry, rootLayoutDoc([]))
  expectError(checkRoot(root), /root layout registry has no rows/, 'empty registry')
})

test('root layout registry rejects malformed rows, duplicates, and placeholders', () => {
  const registry = (rows: readonly string[]): string => [
    '# Repo hygiene',
    '',
    '## Root layout registry',
    '',
    '| Entry | Role | Decision |',
    '|---|---|---|',
    ...rows,
    '',
  ].join('\n')
  const errorsOf = (text: string): string => parseRootLayout(text).errors.join('\n')

  assert.match(errorsOf(registry(['| `a/` | role | `human:2026-12-09` |', '| `a/` | role | `human:2026-12-09` |'])), /repeats a\//)
  assert.match(errorsOf(registry(['| `bad name` | role | `human:2026-12-09` |'])), /invalid entry/)
  assert.match(errorsOf(registry(['| `a/` | role |'])), /has 2 column\(s\), expected 3/)
  assert.match(errorsOf(registry(['| `a/` | | `human:2026-12-09` |'])), /a\/ needs a real Role/)
  assert.match(errorsOf(registry(['| `a/` | role | `TBD` |'])), /a\/ needs Decision human:/)
  assert.match(errorsOf(registry(['| `a/` | role | `human:2026-13-45` |'])), /a\/ needs Decision human:/)
  assert.match(errorsOf('## Root layout registry\n\n| A | B | C |\n|---|---|---|\n'), /header must be/)
  assert.match(parseRootLayout('# nothing\n').errors.join('\n'), /missing the "## Root layout registry" section/)
})

test('docs-links ignores expected output and every dependency tree, at any depth', () => {
  // A dependency's README is not this repository's carrier, and a pinned
  // `*.expected.md` is data: a prompt legitimately quotes paths that resolve
  // nowhere here. Both rules must hold below the repository root, not only at it.
  const root = tempRoot()
  write(root, 'docs/ok.md', '# fine\n')
  write(root, 'packages/bizsim-pack/node_modules/dep/README.md', '[dep page](missing-dep-page.md)\n')
  write(root, 'snapshots/session/x/system-prompt.expected.md', '![d](<path/to/image.png>)\n')
  write(root, 'packages/bizsim-pack/README.md', '# pack\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])
  // The same broken link outside an excluded tree is still red.
  write(root, 'docs/bad.md', '[gone](missing-doc.md)\n')
  expectError(checkDocsLinks(root), /missing missing-doc\.md/, 'docs-links')
})

test('docs-links gate catches a broken Markdown link', () => {
  const root = tempRoot()
  write(root, 'docs/a.md', '[missing](missing.md)\n')
  expectError(checkDocsLinks(root), /missing missing\.md/, 'docs-links')
})

test('docs-links gate catches an inline path that no longer exists', () => {
  const root = tempRoot()
  write(root, 'tests/lib/host/host-publish.spec.mjs', '// present\n')
  write(root, 'docs/a.md', 'See `tests/lib/host-publish.spec.mjs` for the proof.\n')
  expectError(checkDocsLinks(root), /inline path tests\/lib\/host-publish\.spec\.mjs does not resolve/, 'docs-links')

  write(root, 'docs/b.md', 'See `tests/lib/host/host-publish.spec.mjs`.\n')
  assert.equal(checkDocsLinks(root).errors.some(error => error.includes('docs/b.md')), false)
})

test('docs-links gate tolerates declared build outputs absent in a clean clone', () => {
  const root = tempRoot()
  write(root, 'docs/a.md', 'Build `vendor/dsh/apps/web/dist/index.html` and `vendor/dsh/apps/cli/lib/bin.js` once.\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])
})

test('docs-links gate does not rewrite archive history', () => {
  const root = tempRoot()
  write(root, 'openspec/changes/archive/old/tasks.md', '`tests/lib/gone.test.mjs`\n')
  write(root, '_backlog/_archive/research/old/note.md', '`tests/lib/gone.test.mjs`\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])
})

test('docs-links skips a main-spec requirement superseded by an active MODIFIED or REMOVED delta while still checking the delta and sibling requirements', () => {
  const root = tempRoot()
  write(root, 'packages/bizsim-pack/client/client.js', '// moved bundle\n')
  write(root, 'packages/bizsim-pack/src/live.mjs', '// live\n')
  write(root, 'openspec/specs/distribution/spec.md', [
    '# distribution Specification',
    '',
    '## Requirements',
    '',
    '### Requirement: Superseded requirement',
    '',
    'Ships `src/client/client.js`.',
    '',
    '### Requirement: Unmodified sibling requirement',
    '',
    'Ships `src/live.mjs`.',
    '',
  ].join('\n'))
  expectError(checkDocsLinks(root), /inline path src\/client\/client\.js does not resolve/, 'unmodified main spec fails')

  write(root, 'openspec/changes/move-client/specs/distribution/spec.md', [
    '## MODIFIED Requirements',
    '',
    '### Requirement: Superseded requirement',
    '',
    'Ships `client/client.js`.',
    '',
  ].join('\n'))
  assert.deepEqual(checkDocsLinks(root).errors, [])

  // A broken path in an unmodified sibling requirement still fails while the superseded block is skipped.
  write(root, 'openspec/specs/distribution/spec.md', [
    '# distribution Specification',
    '',
    '## Requirements',
    '',
    '### Requirement: Superseded requirement',
    '',
    'Ships `src/client/client.js`.',
    '',
    '### Requirement: Unmodified sibling requirement',
    '',
    'Ships `src/missing-sibling.mjs`.',
    '',
  ].join('\n'))
  expectError(checkDocsLinks(root), /inline path src\/missing-sibling\.mjs does not resolve/, 'broken sibling requirement fails')

  // Restore sibling and verify ## REMOVED Requirements also supersedes the main-spec requirement.
  write(root, 'openspec/specs/distribution/spec.md', [
    '# distribution Specification',
    '',
    '## Requirements',
    '',
    '### Requirement: Superseded requirement',
    '',
    'Ships `src/client/client.js`.',
    '',
    '### Requirement: Unmodified sibling requirement',
    '',
    'Ships `src/live.mjs`.',
    '',
  ].join('\n'))
  write(root, 'openspec/changes/move-client/specs/distribution/spec.md', [
    '## REMOVED Requirements',
    '',
    '### Requirement: Superseded requirement',
    '',
    '**Reason**: Retired.',
    '',
  ].join('\n'))
  assert.deepEqual(checkDocsLinks(root).errors, [])

  // A broken path inside the active replacement delta still fails.
  write(root, 'openspec/changes/move-client/specs/distribution/spec.md', [
    '## MODIFIED Requirements',
    '',
    '### Requirement: Superseded requirement',
    '',
    'Ships `client/missing.js`.',
    '',
  ].join('\n'))
  expectError(checkDocsLinks(root), /inline path client\/missing\.js does not resolve/, 'broken path in active delta fails')
})

test('docs-links fails a glob that matches nothing', () => {
  const root = tempRoot()
  write(root, 'docs/a.md', 'See `tests/lib/*.spec.mjs` for the proof.\n')
  expectError(checkDocsLinks(root), /inline glob tests\/lib\/\*\.spec\.mjs matches no file/, 'docs-links')
  write(root, 'tests/lib/one.spec.mjs', '// present\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])
})

test('docs-links resolves a relative token beside the document, and a named root at the repo root', () => {
  const root = tempRoot()
  write(root, 'tests/installation/one.e2e.mjs', '// present\n')
  write(root, 'tests/README.md', 'See `installation/*.test.mjs`.\n')
  expectError(checkDocsLinks(root), /inline glob installation\/\*\.test\.mjs matches no file/, 'docs-links')
  write(root, 'tests/README.md', 'See `installation/*.e2e.mjs`.\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])

  // A named root must not fall back to the document's directory: `checks/**`
  // in tests/README must not silently mean tests/checks/**.
  write(root, 'tests/checks/one.test.mjs', '// present\n')
  write(root, 'tests/README.md', 'See `checks/**/*.test.mjs`.\n')
  expectError(checkDocsLinks(root), /inline glob checks\/\*\*\/\*\.test\.mjs matches no file/, 'docs-links')
  write(root, 'tests/README.md', 'See `tests/checks/**/*.test.mjs`.\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])
})

test('an inline glob that matches only a directory is not a resolved path', () => {
  const root = tempRoot()
  // A glob ending in `.mjs` matches `one.mjs/`, a directory, and nothing else:
  // `fs.globSync` counts it, but a directory is not the file a reader was promised.
  // The token is assembled so this fixture does not spell the glob-star sequence:
  // the proof extractor strips block comments with a regex and would swallow the
  // following tests (BUG-104).
  const token = ['checks/probe/', '*', '.mjs'].join('')
  fs.mkdirSync(path.join(root, 'checks/probe/one.mjs'), { recursive: true })
  write(root, 'docs/probe.md', `\`${token}\`\n`)
  expectError(checkDocsLinks(root), /inline glob checks\/probe\/\*\.mjs matches no file/, 'directory-only glob')
  write(root, 'checks/probe/real.mjs', '// present\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])
})

test('a dead path in the tracked install manual is red', () => {
  const root = tempRoot()
  // `_dist/安装手册.md` is the one tracked handoff file and the install entry a
  // reader follows. It was outside the old roots list, so its paths went unchecked.
  write(root, '_dist/安装手册.md', '安装见 `checks/nope.mjs`。\n')
  expectError(checkDocsLinks(root), /_dist\/安装手册\.md -> inline path checks\/nope\.mjs does not resolve/, 'install manual')
  write(root, 'checks/nope.mjs', '// present\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])
})

test('an empty carrier set is red, not a clean scan', () => {
  const root = tempRoot()
  // Fail-closed discovery must not pass by finding nothing.
  expectError(checkDocsLinks(root), /no live Markdown carrier found/, 'empty carrier set')
  write(root, 'docs/a.md', '# carrier\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])
})

test("a card's diff-fenced evidence patch is not resolved as prose", () => {
  const root = tempRoot()
  // A patch inside the evidence block names paths relative to the files it reverts;
  // it is data, not a live claim from the card's directory.
  write(root, '_backlog/bugs/BUG-900-x.md', [
    '# x',
    '',
    '## 红绿证据',
    '',
    '```diff',
    '--- a/README.md',
    '+++ b/README.md',
    '@@ -1 +1 @@',
    '-[p](scaffold/AGENTS.md)',
    '+[q](scaffold/NODES.md)',
    '```',
    '',
    '## 修复关联',
    '',
    '`checks/present.mjs`',
    '',
  ].join('\n'))
  write(root, 'checks/present.mjs', '// present\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])

  // A dead link in the card's prose is still a claim.
  write(root, '_backlog/bugs/BUG-900-x.md', '# x\n\n[dead](gone.md)\n')
  expectError(checkDocsLinks(root), /missing gone\.md/, 'prose link')

  // A path inside a non-diff example is still checked.
  write(root, '_backlog/bugs/BUG-900-x.md', '# x\n\n```sh\nsee `checks/nope.mjs`\n```\n')
  expectError(checkDocsLinks(root), /inline path checks\/nope\.mjs does not resolve/, 'example path')

  // A tilde fence with the same language is the same data.
  write(root, '_backlog/bugs/BUG-900-x.md', '# x\n\n~~~diff\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-[p](scaffold/AGENTS.md)\n+[q](scaffold/NODES.md)\n~~~\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])

  // An unclosed diff opener is malformed: its text is scanned as prose, so a
  // dead link there is reported rather than silently swallowed.
  write(root, '_backlog/bugs/BUG-900-x.md', '# x\n\n```diff\n--- a/x\n+++ b/x\n[dead](gone.md)\n')
  expectError(checkDocsLinks(root), /missing gone\.md/, 'unclosed diff fence')
})

test('docs-links leaves explicit run-relative paths out of scope', () => {
  const root = tempRoot()
  write(root, 'docs/a.md', 'The run shows `./logs/present.jsonl` and `basis/BASIS.md`.\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])
})

test('archive card pointers resolve without re-checking historical test paths', () => {
  const root = tempRoot()
  write(root, '_backlog/issues/2026-01-01-x.md', '# live\n')
  write(root, '_backlog/research/topic/README.md', '# topic\n')
  write(root, '_backlog/_archive/bugs/BUG-001-x.md',
    '[live](../../issues/2026-01-01-x.md)\n\n[topic](../../research/topic/README.md)\n\n`tests/lib/gone.spec.mjs`\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])

  write(root, '_backlog/_archive/bugs/BUG-001-x.md',
    '[live](../issues/2026-01-01-x.md)\n\n`tests/lib/gone.spec.mjs`\n')
  expectError(checkDocsLinks(root), /BUG-001-x\.md -> stale archive pointer \.\.\/issues\/2026-01-01-x\.md/, 'stale issue pointer')

  write(root, '_backlog/_archive/issues/2026-01-02-y.md', '[topic](../research/topic/README.md)\n')
  expectError(checkDocsLinks(root), /stale archive pointer \.\.\/research\/topic\/README\.md/, 'stale research pointer')
})

test('a stale ../_archive pointer is reported', () => {
  const root = tempRoot()
  write(root, '_backlog/_archive/issues/2026-01-01-x.md', '# archived\n')
  write(root, '_backlog/_archive/bugs/BUG-001-x.md', '[issue](../_archive/issues/2026-01-01-x.md)\n')
  expectError(checkDocsLinks(root), /BUG-001-x\.md -> stale archive pointer \.\.\/_archive\/issues\/2026-01-01-x\.md/, 'stale _archive pointer')
})

test('an archive inline card pointer follows its archived target', () => {
  const root = tempRoot()
  write(root, '_backlog/_archive/issues/2026-01-01-x.md', '# archived\n')
  write(root, '_backlog/_archive/bugs/BUG-001-x.md', 'See `_backlog/issues/2026-01-01-x.md` and `tests/lib/gone.spec.mjs`.\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])

  write(root, '_backlog/_archive/bugs/BUG-001-x.md', 'See `_backlog/issues/gone.md`.\n')
  expectError(checkDocsLinks(root), /archive inline card pointer _backlog\/issues\/gone\.md does not resolve/, 'missing inline card pointer')
})

test('an archive inline placeholder is not a card pointer', () => {
  const root = tempRoot()
  write(root, '_backlog/_archive/bugs/BUG-001-x.md', 'See `_backlog/issues/...` and `_backlog/_archive/issues/...`.\n')
  assert.deepEqual(checkDocsLinks(root).errors, [])
})

test('host-boundary gate catches a vendor/dsh import', () => {
  const root = tempRoot()
  write(root, 'packages/bizsim-pack/src/bad.mjs', "import x from '../../vendor/dsh/x.js';\n")
  expectError(checkHostBoundary(root), /imports vendor\/dsh internals/, 'host-boundary')
})

test('vendor gate catches a tracked-copy manifest', () => {
  const root = tempRoot()
  write(root, 'vendor/MANIFEST.json', JSON.stringify({ mode: 'copy' }))
  expectError(checkVendor(root), /vendor mode must be submodule/, 'vendor')
})

test('pack gate catches an empty bundle patch list', () => {
  const root = tempRoot()
  write(root, 'packages/bizsim-pack/package.json', JSON.stringify({ dsh: { bundle: { patch: [] } } }))
  expectError(checkPack(root), /dsh\.bundle\.patch missing or empty/, 'pack')
})

test('workspace gate catches a missing run template', () => {
  const root = tempRoot()
  expectError(checkWorkspace(root), /missing scaffold\/AGENTS\.md/, 'workspace')
})

test('process gate catches a missing intent carrier', () => {
  const root = tempRoot()
  expectError(checkProcess(root), /missing _backlog\/issues/, 'process')
})

function processRoot() {
  const root = tempRoot()
  for (const rel of ['_backlog/issues', '_backlog/bugs', '_backlog/research', 'openspec/methods']) {
    fs.mkdirSync(path.join(root, rel), { recursive: true })
  }
  write(root, 'openspec/triggers.md', '# triggers\n')
  write(root, '_backlog/README.md', '# backlog\n')
  write(root, '_backlog/AGENTS.md', '# upstream\n\n## Five gates\n\n- 待落地\n- 修就绪\n- review\n')
  write(root, '_backlog/issues/README.md', '## Change map\n')
  write(root, 'openspec/AGENTS.md', '# downstream\n\n## Change lifecycle\n\n- proposed\n- archived\n- review\n')
  for (const template of ['issue.md', 'bug.md', 'research.md']) {
    write(root, `tools/backlog/templates/${template}`, '# template\n')
  }
  write(root, 'openspec/specs/run-protocol/spec.md', '# run protocol\n')
  write(root, 'openspec/schemas/bizsim/templates/proposal.md', '## Decomposition\n')
  write(root, 'openspec/config.yaml', '## Change cardinality\n')
  write(root, 'docs/README.md', '# index\n')
  write(root, 'docs/engineering/evaluation.md', '# evaluation\n')
  write(root, 'openspec/methods/issues-to-openspec.md', `# Method

## Step 2.5 — decide the change set

Change cardinality. Change map.
`)
  write(root, 'openspec/CAPABILITIES.md', `# Capabilities

## Capability Catalog

| Behavior | Capability |
|---|---|
| phases, state, transitions, HITL | \`run-protocol\` |
`)
  // The rule ↔ enforcer column is derived from CHARTER.md; a fixture without
  // one is red by design, so every process fixture carries a minimal charter
  // whose detectors resolve (or declare 无 with a reason).
  write(root, 'CHARTER.md', `# CHARTER

## 1. One rule

- **Invariant:** x.
- **Owner:** y.
- **Detector:** \`pnpm verify\`.
`)
  write(root, 'package.json', JSON.stringify({ scripts: { verify: 'true' } }))
  return root
}

test('process gate goes red when a charter invariant names only a prose detector', () => {
  const root = processRoot()
  write(root, 'CHARTER.md', '# CHARTER\n\n## 1. One rule\n\n- **Invariant:** x.\n- **Detector:** the maintainer reviews it.\n')
  assert.match(checkProcess(root).errors.join('\n'), /no \*\*Detector:\*\* line names anything that resolves/)
})

test('process gate checks the capability table in both directions', () => {
  const root = processRoot()
  assert.deepEqual(checkProcess(root).errors, [])

  // The guide file itself is an input: its absence is a missing-file failure,
  // never a silent skip of the 1:1 check.
  const noGuide = processRoot()
  fs.rmSync(path.join(noGuide, 'openspec/CAPABILITIES.md'), { force: true })
  expectError(checkProcess(noGuide), /missing openspec\/CAPABILITIES\.md/, 'process missing guide')

  fs.rmSync(path.join(root, 'openspec/specs/run-protocol'), { recursive: true, force: true })
  expectError(checkProcess(root), /capability map names run-protocol but no openspec\/specs\/run-protocol\/spec\.md or active delta exists/, 'process missing spec')

  const rowRoot = processRoot()
  const guide = path.join(rowRoot, 'openspec/CAPABILITIES.md')
  fs.writeFileSync(guide, fs.readFileSync(guide, 'utf8').replace(/^\| phases, state, transitions, HITL \| `run-protocol` \|\n/m, ''))
  expectError(checkProcess(rowRoot), /CAPABILITIES\.md capability map missing: run-protocol/, 'process missing row')
})


test('process gate accepts a capability registered by an active delta', () => {
  const root = processRoot()
  write(root, 'openspec/changes/new-change/specs/new-cap/spec.md', '## ADDED Requirements\n\n### Requirement: x\n\nText.\n\n#### Scenario: y\n\n- **WHEN** a\n- **THEN** b\n')
  expectError(checkProcess(root), /capability map missing: new-cap/, 'process active delta missing row')

  const guide = path.join(root, 'openspec/CAPABILITIES.md')
  fs.writeFileSync(
    guide,
    fs.readFileSync(guide, 'utf8').replace(
      '| phases, state, transitions, HITL | `run-protocol` |',
      '| phases, state, transitions, HITL | `run-protocol` |\n| new capability | `new-cap` |',
    ),
  )
  assert.deepEqual(checkProcess(root).errors, [])
})

test('process gate parses 5-column thin Capability Catalog including nested domain/capability paths', () => {
  const root = processRoot()
  fs.rmSync(path.join(root, 'openspec/specs/run-protocol'), { recursive: true, force: true })
  write(root, 'openspec/specs/agent/orchestration/spec.md', '# orchestration\n')
  write(root, 'openspec/specs/run/protocol/spec.md', '# protocol\n')
  write(root, 'openspec/CAPABILITIES.md', `# Capabilities

## Capability Catalog

| Capability | Domain | Purpose | Keywords | Not in scope |
|---|---|---|---|---|
| \`agent/orchestration\` | agent | Model-visible presets and skills | presets, skills | state writes |
| \`run/protocol\` | run | Phase state machine | state, advance | export |
`)
  assert.deepEqual(checkProcess(root).errors, [])

  write(root, 'openspec/specs/cockpit/ui/spec.md', '# ui\n')
  expectError(checkProcess(root), /CAPABILITIES\.md capability map missing: cockpit\/ui/, 'process nested missing row')

  // Truncated / empty / duplicate / malformed rows in 5-column catalog must fail closed.
  const bad5 = processRoot()
  write(bad5, 'openspec/CAPABILITIES.md', `# Capabilities

## Capability Catalog

| Capability | Domain | Purpose | Keywords | Not in scope |
|---|---|---|---|---|
| \`run-protocol\` | run | state machine | state | export |
| \`run-protocol\` | run | duplicate | state | export |
| \`empty-cell\` | run | | state | export |
| \`truncated\` | run |
| bogus | run | unbackticked | x | y |

### Capability evolution

\`\`\`markdown
| Capability | Domain |
|---|---|
| \`ignored-fence\` | run |
\`\`\`

| \`ignored-subtable\` | run |
`)
  const badErrors = checkProcess(bad5).errors.join('\n')
  assert.match(badErrors, /empty cell/)
  assert.match(badErrors, /repeats capability: run-protocol/)
  assert.match(badErrors, /has 2 column\(s\), expected 5/)
  assert.match(badErrors, /invalid capability path "bogus"/)
  assert.doesNotMatch(badErrors, /ignored-fence|ignored-subtable/)

  // Legacy 2-column row with backticked col 0 resolves col 1 (Capability), not col 0.
  const legacyBacktick = processRoot()
  fs.rmSync(path.join(legacyBacktick, 'openspec/specs/run-protocol'), { recursive: true, force: true })
  write(legacyBacktick, 'openspec/specs/deployment/spec.md', '# deployment\n')
  write(legacyBacktick, 'openspec/CAPABILITIES.md', `# Capabilities

## Capability Catalog

| Behavior | Capability |
|---|---|
| \`bsim\` | \`deployment\` |
`)
  assert.deepEqual(checkProcess(legacyBacktick).errors, [])
})

test('process gate enforces slim 100-line budget on root AGENTS.md', () => {
  const root = processRoot()
  write(root, 'AGENTS.md', `${Array.from({ length: 100 }, (_, i) => `rule ${i + 1}`).join('\n')}\n`)
  assert.deepEqual(checkProcess(root).errors, [])
  write(root, 'AGENTS.md', `${Array.from({ length: 101 }, (_, i) => `rule ${i + 1}`).join('\n')}\n`)
  expectError(checkProcess(root), /AGENTS\.md has 101 non-empty lines \(budget 100\)/, 'process AGENTS budget')
})

test('process gate enforces disclosure budgets on bug-fix.md and issues-to-openspec.md', () => {
  const root = processRoot()
  write(root, 'openspec/methods/bug-fix.md', `${Array.from({ length: 261 }, (_, i) => `line ${i + 1}`).join('\n')}\n`)
  expectError(checkProcess(root), /openspec\/methods\/bug-fix\.md has 261 non-empty lines \(budget 260\)/, 'bug-fix budget')

  const root2 = processRoot()
  const base = '# Method\nChange cardinality\nChange map\nStep 2.5\n'
  write(root2, 'openspec/methods/issues-to-openspec.md', `${base}${Array.from({ length: 197 }, (_, i) => `line ${i + 1}`).join('\n')}\n`)
  expectError(checkProcess(root2), /openspec\/methods\/issues-to-openspec\.md has 201 non-empty lines \(budget 200\)/, 'issues-to-openspec budget')
})

test('dev-isolation gate catches a global-home reference', () => {
  const root = tempRoot()
  write(root, 'tools/dev/env.sh', 'export DSH_HOME="runtime/harness-home"\n')
  write(root, 'tools/dev/README.md', '# dev\n\nIsolation contract\n')
  write(root, 'AGENTS.md', 'Isolated dev home\n')
  write(root, 'docs/engineering/dev-environment.md', '# guide\n')
  write(root, 'package.json', JSON.stringify({ scripts: { dsh: 'node vendor/dsh/apps/cli/src/bin.ts' } }))
  write(root, 'probes/bad.mjs', 'const home = "~/.dsh";\n')
  expectError(checkDevIsolation(root), /references the global home/, 'dev-isolation')
})

/** The five independent inputs `checkDevIsolation` reads, plus a code file per scan root. */
function isolationRoot() {
  const root = tempRoot()
  write(root, 'tools/dev/env.sh', 'export DSH_HOME="runtime/harness-home"\n')
  write(root, 'tools/dev/README.md', '# dev\n\nIsolation contract\n')
  write(root, 'AGENTS.md', 'Isolated dev home\n')
  write(root, 'docs/engineering/dev-environment.md', '# guide\n')
  write(root, 'package.json', JSON.stringify({ scripts: { dsh: 'node vendor/dsh/apps/cli/src/bin.ts' } }))
  write(root, 'tools/dev/run.mjs', '// code\n')
  write(root, 'probes/p.mjs', '// code\n')
  write(root, 'checks/gates/g.mjs', '// code\n')
  return root
}

test('a missing maintenance scan root is a gate error, not an empty pass', () => {
  const root = isolationRoot()
  assert.deepEqual(checkDevIsolation(root), { ok: true, errors: [] })
  // No `probes/`: the forbidden-literal scan observed zero files and must say so
  // instead of reporting that none of them broke the rule.
  fs.rmSync(path.join(root, 'probes'), { recursive: true, force: true })
  expectError(checkDevIsolation(root), /probes\/: no code files found/, 'empty scan root')
})

test('hygiene gate rejects tracked local data and run residue', () => {
  const errors = hygieneViolations([
    'runs/case-x/state.json',
    'runtime/README.md',
    'runtime/harness-home/sessions/x.jsonl',
    '_backlog/research/evidence/2026-10-25-check/state.snapshot.json',
    '_backlog/research/evidence/2026-10-25-check/run.log',
    'packages/bizsim-pack/lib/client.js',
    'packages/bizsim-pack/dsh-bizsim-pack-0.1.0.tgz',
    'packages/bizsim-pack/debug.log',
    'tests/fixtures/session/lead-l1.v4.jsonl',
    'snapshots/visual/page-contract.png',
    'packages/bizsim-pack/icon.svg',
    'docs/engineering/repo-hygiene.md',
    // Research figures track wherever a tracked note cites them.
    '_backlog/research/2026-10-29-bizsim-product-journey/journey-map.svg',
    '_backlog/_archive/research/2026-10-25-cockpit-process/process-1280.png',
    '_backlog/research/evidence/2026-10-25-check/shot.png',
  ])
  const joined = errors.join('\n')
  assert.match(joined, /runs\/case-x\/state\.json/)
  assert.match(joined, /runtime\/README\.md/)
  assert.match(joined, /runtime\/harness-home/)
  assert.match(joined, /state\.snapshot\.json/)
  assert.match(joined, /run\.log/)
  assert.match(joined, /packages\/bizsim-pack\/lib\/client\.js/)
  assert.match(joined, /\.tgz/)
  assert.match(joined, /debug\.log/)
  assert.doesNotMatch(joined, /lead-l1\.v4\.jsonl/)
  assert.doesNotMatch(joined, /page-contract\.png/)
  assert.doesNotMatch(joined, /packages\/bizsim-pack\/icon\.svg/)
  assert.doesNotMatch(joined, /repo-hygiene\.md/)
  assert.doesNotMatch(joined, /journey-map\.svg/)
  assert.doesNotMatch(joined, /process-1280\.png/)
  assert.doesNotMatch(joined, /shot\.png/)
})

test('hygiene gate still rejects figures outside _backlog', () => {
  const errors = hygieneViolations([
    'docs/sketch.png',
    'notes/diagram.svg',
    'probes/out/shot.png',
    'tests/fixtures/logo.svg',
  ])
  const joined = errors.join('\n')
  assert.match(joined, /docs\/sketch\.png/)
  assert.match(joined, /notes\/diagram\.svg/)
  assert.match(joined, /probes\/out\/shot\.png/)
  assert.match(joined, /tests\/fixtures\/logo\.svg/)
})

test('hygiene gate rejects a tracked file over the size budget', () => {
  const errors = hygieneViolations(['_backlog/big.png'], { largeFiles: ['_backlog/big.png'] })
  assert.ok(errors.some(error => /over 1 MiB/.test(error)))
})

test('hygiene gate rejects archived data', () => {
  const errors = hygieneViolations([
    'docs/export.pdf',
    'notes/data.sqlite',
    'bundle.zip',
    'tests/fixtures/other/a.pdf',
    'tests/fixtures/ingest/sub/a.pdf',
    'tests/fixtures/ingest/bad.zip',
  ])
  const joined = errors.join('\n')
  assert.match(joined, /export\.pdf/)
  assert.match(joined, /data\.sqlite/)
  assert.match(joined, /bundle\.zip/)
  assert.match(joined, /other\/a\.pdf/)
  assert.match(joined, /ingest\/sub\/a\.pdf/)
  assert.match(joined, /ingest\/bad\.zip/)

  // Compact synthetic ingest golden corpus (flat pdf/docx/pptx <= 150 KiB total) is allowed; over-budget is rejected.
  assert.deepEqual(
    hygieneViolations(
      ['tests/fixtures/ingest/bp-zh-en-chrome.pdf', 'tests/fixtures/ingest/bp-rich.docx', 'tests/fixtures/ingest/bp-deck.pptx'],
      { ingestFixtureBytes: 50_000 },
    ),
    [],
  )
  const overBudget = hygieneViolations(
    ['tests/fixtures/ingest/bp-zh-en-chrome.pdf'],
    { ingestFixtureBytes: 160 * 1024 },
  ).join('\n')
  assert.match(overBudget, /exceeds 150 KiB budget/)
})

test('hygiene gate requires pinned line endings and a pinned toolchain', () => {
  const root = tempRoot()
  write(root, 'AGENTS.md', 'Portable by default\n')
  write(root, 'docs/engineering/repo-hygiene.md', '# guide\n')
  const result = checkHygiene(root)
  const joined = result.errors.join('\n')
  assert.match(joined, /gitattributes/)
  assert.match(joined, /package\.json/)
})

test('hygiene gate finds links into local run data', () => {
  assert.deepEqual(
    localMarkdownLinks('_backlog/review.md', '[FINAL](../runs/case-a/deliverables/FINAL.md)'),
    ['runs/case-a/deliverables/FINAL.md'],
  )
  assert.deepEqual(localMarkdownLinks('docs/a.md', '[README](../README.md)'), [])
  assert.deepEqual(localMarkdownLinks('docs/a.md', '[web](https://example.com/runs/x)'), [])
})

test('hygiene gate parses runtime slot registry from repo-hygiene fail-closed and rejects unregistered slots or e2e chrome defaults', () => {
  const missingHeading = parseRuntimeSlots('# Repo hygiene\n')
  assert.ok(missingHeading.errors.length > 0)
  const emptyTable = parseRuntimeSlots('# Repo hygiene\n\n## Runtime slot registry\n\nno table here\n')
  assert.ok(emptyTable.errors.length > 0)

  const root = tempRoot()
  write(root, 'docs/engineering/repo-hygiene.md', [
    '# Repo hygiene',
    '',
    '## Runtime slot registry',
    '',
    '| Slot | Class | Owner | Retention |',
    '|---|---|---|---|',
    '| `cache/` | `disposable` | `probes/e2e` | wipe |',
    '| `tmp/` | `disposable` | `tools/backlog` | ttl |',
    '| `e2e/` | `evidence` | `probes/e2e` | manual |',
    '',
  ].join('\n'))
  write(root, 'tools/dev/ok.mjs', "const dir = 'runtime/tmp/run';\nconst prefix = 'foo-runtime/ignored';\n")
  write(root, 'probes/e2e/ok.mjs', "const profile = 'runtime/cache/chrome/shot';\n")
  write(root, 'checks/gates/ok.mjs', "const p = 'runtime/e2e/report.json';\n")
  write(root, 'package.json', JSON.stringify({ scripts: { ok: 'node tools/dev/ok.mjs' } }))

  const parsed = parseRuntimeSlots(fs.readFileSync(path.join(root, 'docs/engineering/repo-hygiene.md'), 'utf8'))
  assert.deepEqual(parsed.errors, [])
  assert.deepEqual(runtimeSlotViolations(root, parsed.slots), [])

  write(root, 'tools/dev/bad.mjs', "const stray = 'runtime/wild-slot/out';\n")
  write(root, 'probes/e2e/bad.mjs', "const chromeProfile = flag('--chrome-profile', 'runtime/e2e/replay-chrome');\nconst dir = 'runtime/e2e/chrome-shot';\n")
  write(root, 'package.json', JSON.stringify({ scripts: { bad: 'echo runtime/ad-hoc-script' } }))
  const bad = runtimeSlotViolations(root, parsed.slots).join('\n')
  assert.match(bad, /unregistered runtime slot "wild-slot"/)
  assert.match(bad, /unregistered runtime slot "ad-hoc-script"/)
  assert.match(bad, /Chrome profiles must default under runtime\/cache\/chrome/)
})

test('dist manual pins version, tarball name, digest, and host baseline', () => {
  const root = tempRoot()
  const manifest = { name: 'dsh-bizsim-pack', version: '0.1.0' }
  const manual = [
    '# manual',
    '',
    '| | |',
    '|---|---|',
    '| 版本 | 0.1.0 |',
    '| 安装包 | `dsh-bizsim-pack-0.1.0.tgz`（与本手册同目录） |',
    '| SHA-256 | `' + 'a'.repeat(64) + '` |',
    '| 验证基线 | DSH `dsh-v0.2.1-rc.2`（Node 22.19+） |',
    '',
  ].join('\n')
  const file = write(root, '_dist/安装手册.md', manual)
  const artifactPath = write(root, 'checks/release/artifact-manifest.json', JSON.stringify({
    format: 1,
    name: 'dsh-bizsim-pack',
    version: '0.1.0',
    tarball: 'dsh-bizsim-pack-0.1.0.tgz',
    bytes: 1234,
    sha256: 'a'.repeat(64),
    baseline: 'dsh-v0.2.1-rc.2',
  }))
  const base = { manualPath: file, artifactPath, manifest, vendorTag: 'dsh-v0.2.1-rc.2' }
  assert.deepEqual(distManualProblems(base), [])
  assert.match(distManualProblems({ ...base, manifest: { ...manifest, version: '0.2.0' } }).join('\n'), /版本 row/)
  assert.match(distManualProblems({ ...base, vendorTag: 'dsh-v0.2.1-rc.3' }).join('\n'), /baseline|验证基线/)
  const noDigest = manual.replace(/^\| SHA-256 .*\n/m, '')
  assert.match(distManualProblems({ ...base, manualPath: write(root, '_dist/安装手册.md', noDigest) }).join('\n'), /SHA-256 row is missing/)
  assert.match(distManualProblems({ ...base, manualPath: path.join(root, 'nope.md') }).join('\n'), /missing/)
})

test('release gate keeps the tag and both package versions aligned', () => {
  const tag = { name: '0.1.0', rootVersion: '0.1.0', packVersion: '0.1.0', annotated: true }
  assert.deepEqual(releaseViolations({ rootVersion: '0.1.0', packVersion: '0.1.0', tags: [tag] }).errors, [])

  const drift = releaseViolations({ rootVersion: '0.1.0', packVersion: '0.1.1', tags: [] })
  assert.match(drift.errors.join('\n'), /root 0\.1\.0 != pack 0\.1\.1/)

  const prefixed = releaseViolations({
    rootVersion: '0.2.0',
    packVersion: '0.2.0',
    tags: [{ name: 'v0.2.0', rootVersion: '0.2.0', packVersion: '0.2.0', annotated: true }],
  })
  assert.match(prefixed.errors.join('\n'), /drop the v prefix/)

  const stale = releaseViolations({
    rootVersion: '0.2.0',
    packVersion: '0.2.0',
    tags: [{ name: '0.2.0', rootVersion: '0.1.0', packVersion: '0.1.0', annotated: true }],
  })
  assert.match(stale.errors.join('\n'), /tag 0\.2\.0: pack version 0\.1\.0 != 0\.2\.0/)
})

test('the parity table is required and its rows name evidence', () => {
  const root = tempRoot()
  const readme = (rows: readonly string[]): string => [
    '# dev',
    '',
    '## Dev/product parity',
    '',
    '| # | Mechanism | Dev | Product | Allowed? | Evidence |',
    '|---|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n')
  const all = [
    '| P1 | a | b | c | yes | `tests/cli/resolver.e2e.ts` |',
    '| P2 | a | b | c | no | `checks/gates/pack.mjs` |',
    '| P3 | a | b | c | yes | `tools/dev/env.sh` |',
    '| P4 | a | b | c | yes | `checks/release/profile-smoke.mjs` |',
    '| P5 | a | b | c | yes | `checks/release/profile-smoke.mjs` |',
    '| P6 | a | b | c | yes | `docs/guides/64-repo-hygiene.md` |',
  ]
  write(root, 'tools/dev/README.md', readme(all))
  assert.deepEqual(checkDevParity(root).errors, [])
  write(root, 'tools/dev/README.md', readme(all.slice(0, 5)))
  assert.match(checkDevParity(root).errors.join('\n'), /missing row P6/)
  write(root, 'tools/dev/README.md', readme([(all[0] ?? '').replace('`tests/cli/resolver.e2e.ts`', 'somewhere'), ...all.slice(1)]))
  assert.match(checkDevParity(root).errors.join('\n'), /no evidence/)
  write(root, 'tools/dev/README.md', '# dev\n')
  assert.match(checkDevParity(root).errors.join('\n'), /no "## Dev\/product parity" section/)

  // Negative & positive control: vendor/dsh install command drift across carriers
  write(root, 'tools/dev/README.md', readme(all))
  write(root, 'checks/test/run.ts', "const hint = 'pnpm --dir vendor/dsh install && bash tools/dev/vendor-build.sh';\n")
  expectError(checkDevParity(root), /checks\/test\/run\.ts:1:.*--pm-on-fail=ignore/, 'bare vendor install')
  write(root, 'checks/test/run.ts', "const hint = 'CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore && bash tools/dev/vendor-build.sh';\n")
  assert.deepEqual(checkDevParity(root).errors, [])
})

test('docs-links gate scans dev and snapshots, not only the core roots', () => {
  const root = tempDir()
  write(root, 'tools/dev/README.md', '[gone](missing.md)\n')
  expectError(checkDocsLinks(root), /tools\/dev\/README\.md -> missing missing\.md/, 'docs-links dev')
  write(root, 'snapshots/README.md', '`tests/gone.spec.mjs`\n')
  expectError(checkDocsLinks(root), /inline path tests\/gone\.spec\.mjs/, 'docs-links snapshots')
})

test('doc-maps gate catches an unnamed child and a stale directory', () => {
  const root = tempDir()
  const maps = [{ file: 'checks/README.md', dir: 'checks', dirs: true, files: true }]
  write(root, 'checks/README.md', '| `a/` |\n')
  write(root, 'checks/a/one.mjs', '')
  write(root, 'checks/b/two.mjs', '')
  expectError(checkDocMaps(root, { maps, gateNames: [] }), /does not name b\//, 'doc-maps child')

  write(root, 'checks/README.md', '| `a/` |\n| `b/` |\n| `ghost/` |\n')
  expectError(checkDocMaps(root, { maps, gateNames: [] }), /ghost\/ does not resolve/, 'doc-maps stale dir')

  write(root, 'checks/README.md', '| `a/` |\n| `b/` |\n')
  assert.deepEqual(checkDocMaps(root, { maps, gateNames: [] }).errors, [])
})

test('doc-maps gate treats an empty map list as red and names every gate', () => {
  const root = tempDir()
  expectError(checkDocMaps(root, { maps: [], gateNames: [] }), /no maps declared/, 'doc-maps empty')
  write(root, 'checks/README.md', '| `a/` |\n')
  write(root, 'checks/a/one.mjs', '')
  const maps = [{ file: 'checks/README.md', dir: 'checks', dirs: true, files: true }]
  expectError(checkDocMaps(root, { maps, gateNames: ['root', 'doc-maps'] }), /does not name gate doc-maps/, 'doc-maps gates')
})

test('docs-links gate catches a broken heading anchor', () => {
  const root = tempRoot()
  write(root, 'docs/a.md', '# A\n\n## Real heading\n')
  write(root, 'docs/b.md', '[ok](a.md#real-heading)\n')
  assert.equal(checkDocsLinks(root).ok, true)
  write(root, 'docs/c.md', '[gone](a.md#gone)\n')
  expectError(checkDocsLinks(root), /no heading anchor/, 'docs-links anchor')
})

test('host-boundary gate catches src importing the CLI tree', () => {
  const root = tempRoot()
  write(root, 'packages/bizsim-pack/src/bad.mjs', "import x from '../../scripts/bsim/env.mjs';\n")
  expectError(checkHostBoundary(root), /CLI tree/, 'host-boundary src->scripts')
})

test('host-boundary gate accepts a clean host half', () => {
  const root = tempRoot()
  write(root, 'packages/bizsim-pack/src/ok.mjs', 'export const value = 1;\n')
  assert.deepEqual(checkHostBoundary(root), { ok: true, errors: [] })
})

test('host-boundary gate catches an approval-reliant carrier through the zero-approval scan', () => {
  const root = tempRoot()
  write(root, 'packages/bizsim-pack/src/ok.mjs', 'export const value = 1;\n')
  write(root, 'packages/bizsim-pack/README.md', 'Run `plugin_manager` to inspect installed bundles.\n')
  expectError(checkHostBoundary(root), /plugin_manager/, 'host-boundary zero-approval wiring')
})

test('a host-boundary scan over no code files is red', () => {
  const root = tempRoot()
  // A pack with no source is not a clean pack: the scan observed nothing, so it
  // cannot claim the boundary held (CHARTER §3, `static-shapes`' empty-input rule).
  write(root, 'packages/bizsim-pack/README.md', '# pack\n')
  expectError(checkHostBoundary(root), /packages\/bizsim-pack: no code files found/, 'empty host-boundary scan')
})

test('host-boundary gate blocks experimental package imports via AST without false positives on hostService or constants', () => {
  const root = tempRoot()
  // Clean runtime duck-typing, string constants, and comments must NOT trigger false positives
  write(root, 'packages/bizsim-pack/src/ok.ts', [
    '// Never import @deepseek-ai/dsh-webhook here',
    "export const REFUSED = '@deepseek-ai/dsh-experimental-agent-team-profile'",
    "export function probe(ctx: { get?: (k: string) => unknown }): unknown { return ctx.get?.('inspector') }",
  ].join('\n'))
  assert.deepEqual(checkHostBoundary(root), { ok: true, errors: [] })

  // Static import, subpath re-export, dynamic import(), require(), type import(), import=require, resolve(), and .mts must all fail
  write(root, 'packages/bizsim-pack/src/bad-static.ts', "import '@deepseek-ai/dsh-experimental-inspector-profile'\n")
  write(root, 'packages/bizsim-pack/src/bad-subpath.ts', "export { x } from '@deepseek-ai/dsh-tool-ralph/subpath'\n")
  write(root, 'packages/bizsim-pack/src/bad-dynamic.ts', "export const load = () => import('@deepseek-ai/dsh-experimental-inspector')\n")
  write(root, 'packages/bizsim-pack/scripts/bsim/bad-req.ts', "export const mod = require('@deepseek-ai/dsh-webhook')\n")
  write(root, 'packages/bizsim-pack/src/bad-type.ts', "export type Foo = import('@deepseek-ai/dsh-experimental-client-ui-stats').Card\n")
  write(root, 'packages/bizsim-pack/src/bad-eq.ts', "import eq = require('@deepseek-ai/dsh-forge-gitlab')\nexport const ref = eq\n")
  write(root, 'packages/bizsim-pack/src/bad-resolve.mts', [
    "export const a = require.resolve('@deepseek-ai/dsh-tool-terminal')",
    "export const b = import.meta.resolve('@deepseek-ai/dsh-hook-protocol')",
  ].join('\n'))

  const res = checkHostBoundary(root)
  assert.equal(res.ok, false)
  const msg = res.errors.join('\n')
  assert.match(msg, /bad-static\.ts.*@deepseek-ai\/dsh-experimental-inspector-profile/)
  assert.match(msg, /bad-subpath\.ts.*@deepseek-ai\/dsh-tool-ralph\/subpath/)
  assert.match(msg, /bad-dynamic\.ts.*@deepseek-ai\/dsh-experimental-inspector/)
  assert.match(msg, /bad-req\.ts.*@deepseek-ai\/dsh-webhook/)
  assert.match(msg, /bad-type\.ts.*@deepseek-ai\/dsh-experimental-client-ui-stats/)
  assert.match(msg, /bad-eq\.ts.*@deepseek-ai\/dsh-forge-gitlab/)
  assert.match(msg, /bad-resolve\.mts.*@deepseek-ai\/dsh-tool-terminal/)
  assert.match(msg, /bad-resolve\.mts.*@deepseek-ai\/dsh-hook-protocol/)

  // Empty vendor/dsh/packages/experimental directory fails closed
  const emptyRoot = tempRoot()
  write(emptyRoot, 'packages/bizsim-pack/src/ok.ts', 'export const x = 1\n')
  fs.mkdirSync(path.join(emptyRoot, 'vendor/dsh/packages/experimental'), { recursive: true })
  expectError(checkHostBoundary(emptyRoot), /yielded 0 packages|empty experimental corpus/i, 'empty experimental corpus')
})

test('docs-links gate flags a probe KNOWN row for an archived bug', () => {
  const root = tempRoot()
  write(root, 'probes/e2e/journey.mjs', "known(result, 'x', false, 'BUG-192', null);\n")
  write(root, '_backlog/_archive/bugs/BUG-192-old.md', '# BUG-192\n')
  expectError(checkDocsLinks(root), /KNOWN BUG-192/, 'docs-links')
})

test('docs-links gate accepts a probe KNOWN row on a live bug', () => {
  const root = tempRoot()
  write(root, 'probes/e2e/journey.mjs', 'known(result, "x", false, "BUG-777", null);\n')
  write(root, '_backlog/bugs/BUG-777-live-example.md', '# BUG-777\n')
  write(root, 'docs/a.md', '# a\n')
  assert.deepEqual(checkDocsLinks(root).errors.filter(error => error.includes('KNOWN')), [])
})

test('docs-links gate discovers superseded requirements under nested domain/capability deltas', () => {
  const root = tempRoot()
  write(root, 'openspec/specs/cockpit/ui/spec.md', '## Requirements\n\n### Requirement: Old sidebar\n\nUses `docs/gone.md`.\n')
  expectError(checkDocsLinks(root), /inline path docs\/gone\.md/, 'unsuperseded nested spec')

  write(root, 'openspec/changes/ch1/specs/cockpit/ui/spec.md', '## REMOVED Requirements\n\n### Requirement: Old sidebar\n\nReason: retired.\n')
  assert.deepEqual(checkDocsLinks(root), { ok: true, errors: [] })
})

test('hygiene gate catches a run directory created at the repository root', () => {
  const root = tempRoot()
  fs.mkdirSync(path.join(root, 'case-null'))
  expectError(checkHygiene(root), /repository root contains run directories \(case-null\)/)
})

test('hygiene gate catches a run set created at the repository root', () => {
  const root = tempRoot()
  fs.mkdirSync(path.join(root, 'runs'))
  fs.writeFileSync(path.join(root, 'runs', '_run-settings.json'), '{}\n')
  expectError(checkHygiene(root), /repository root contains runs\//)
})

test('pack-install gate fails closed when its smoke entry is missing', () => {
  const root = tempRoot()
  const result = checkPackInstall(root)
  assert.equal(result.ok, false, 'a missing install-smoke producer must not read as a pass')
  assert.match(result.errors.join('\n'), /profile\/standalone smoke failed/)
})

test('host-boundary rejects side-effect, require, commented dynamic import, and resolve forms', () => {
  const root = tempRoot()
  write(root, 'vendor/dsh/packages/experimental/exp-pkg/package.json', '{"name":"exp-pkg"}\n')
  write(root, 'packages/bizsim-pack/src/bad1.ts', "import '../../../vendor/dsh/packages/foo/index.js'\n")
  write(root, 'packages/bizsim-pack/src/bad2.ts', "const m = require('../../../vendor/dsh/packages/foo/index.js'); export { m }\n")
  write(root, 'packages/bizsim-pack/src/bad3.ts', "import '../../scripts/bsim/args.ts'\n")
  write(root, 'packages/bizsim-pack/src/bad4.ts', "export const load = () => import(/* c */ '../../../vendor/dsh/packages/foo/index.js')\n")
  write(root, 'packages/bizsim-pack/src/bad5.ts', "export const r = import.meta.resolve('../../../vendor/dsh/packages/foo/index.js')\n")
  write(root, 'packages/bizsim-pack/src/bad6.ts', "export const load2 = () => import('../../scripts/bsim/args.ts')\n")
  const result = checkHostBoundary(root)
  assert.equal(result.ok, false)
  for (const name of ['bad1.ts', 'bad2.ts', 'bad3.ts', 'bad4.ts', 'bad5.ts', 'bad6.ts']) {
    assert.ok(result.errors.some(err => err.includes(name)), `expected violation for ${name}: ${result.errors.join('\n')}`)
  }
})

test('dev-isolation rejects braced HOME, homedir join, and alternate port 3080 spellings', () => {
  const root = tempRoot()
  write(root, 'tools/dev/env.sh', 'export DSH_HOME=runtime/harness-home\n')
  write(root, 'tools/dev/README.md', '# Isolation contract\n')
  write(root, 'docs/engineering/dev-environment.md', '# Guide\n')
  write(root, 'AGENTS.md', '# Isolated dev home\n')
  write(root, 'package.json', '{"scripts":{"dsh":"vendor/dsh/bin"}}\n')
  write(root, 'probes/ok.ts', 'export const ok = 1\n')
  write(root, 'checks/ok.ts', 'export const ok = 1\n')
  write(root, 'tools/bad-home.sh', ['export DSH_HOME="${HOME}/', '.dsh"\n'].join(''))
  write(root, 'tools/bad-port-eq.sh', ['dsh --port', '=3080\n'].join(''))
  write(root, 'tools/bad-port-sp.sh', ['dsh --port', '  3080\n'].join(''))
  write(root, 'tools/bad-homedir.ts', ['import os from "node:os"; export const p = os.homedir() + "/', '.dsh"\n'].join(''))
  const result = checkDevIsolation(root)
  assert.equal(result.ok, false)
  for (const file of ['bad-home.sh', 'bad-port-eq.sh', 'bad-port-sp.sh', 'bad-homedir.ts']) {
    assert.ok(result.errors.some(err => err.includes(file)), `expected violation for ${file}: ${result.errors.join('\n')}`)
  }
})

test('checks non-ASCII tracked files using git ls-files -z', () => {
  const root = tempRoot()
  const nonAscii = '_dist/安装手册.md'
  write(root, nonAscii, `leaked ${['/Users', 'alice', 'secret'].join('/')}\n`)
  gitIn(root, ['init', '-q'])
  gitIn(root, ['config', 'user.email', 'test@example.com'])
  gitIn(root, ['config', 'user.name', 'test'])
  gitIn(root, ['add', '-f', nonAscii])
  const result = checkHygiene(root)
  assert.equal(result.ok, false)
  assert.ok(result.errors.some(err => err.includes(nonAscii) && err.includes('absolute home path')), result.errors.join('\n'))
})

test('requires exact submodule URL equality in .gitmodules', () => {
  const root = tempRoot()
  const url = 'https://github.com/example/dsh.git'
  write(root, 'vendor/MANIFEST.json', JSON.stringify({
    mode: 'submodule',
    tag: 'dsh-v0.3.0-rc.4',
    commit: 'a'.repeat(40),
    url,
  }))
  write(root, '.gitmodules', `[submodule "vendor/dsh"]\n\tpath = vendor/dsh\n\turl = https://evil.example/fork.git?orig=${url}\n`)
  const result = checkVendor(root)
  assert.equal(result.ok, false)
  assert.ok(result.errors.some(err => err.includes('.gitmodules URL does not match')), result.errors.join('\n'))
})

test('rejects non-matching prefix-overlapping engines.dsh ranges in checkPack', () => {
  const root = tempRoot()
  write(root, 'vendor/MANIFEST.json', JSON.stringify({ tag: 'dsh-v0.3.0-rc.4' }))
  write(root, 'packages/bizsim-pack/package.json', JSON.stringify({
    name: 'dsh-bizsim-pack',
    version: '0.1.0',
    engines: { dsh: '>=0.3.0-rc.40 <1.0.0' },
    peerDependencies: {},
  }))
  const result = checkPack(root)
  assert.equal(result.ok, false)
  assert.ok(result.errors.some(err => err.includes('engines.dsh must include the pinned host 0.3.0-rc.4')), result.errors.join('\n'))
})

test('hygieneViolations rejects new roundN-* test files while keeping allowlisted legacy files green (R-063)', () => {
  const newRound = hygieneViolations(['tests/lib/cockpit/round99-layer.spec.ts'])
  assert.ok(newRound.some(err => err.includes('round99-layer.spec.ts') && err.includes('R-063')), newRound.join('\n'))
  const allowlisted = hygieneViolations(['tests/lib/cockpit/round7-cockpit-and-client.spec.ts'])
  assert.deepEqual(allowlisted, [])
  const retired = hygieneViolations(['tests/lib/cockpit/round2-projection-truth.spec.ts'])
  assert.ok(retired.some(err => err.includes('round2-projection-truth.spec.ts')), 'retired round2 file must stay banned')
  const retiredOld = hygieneViolations(['tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts'])
  assert.ok(retiredOld.some(err => err.includes('round1-cockpit-truth-boundaries.spec.ts')), 'retired round1 file must stay banned')
})
