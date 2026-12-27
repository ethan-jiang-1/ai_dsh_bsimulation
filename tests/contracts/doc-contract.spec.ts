import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GATES, phaseGates } from '../../packages/bizsim-pack/src/lib/check.ts'
import { FINAL_SECTIONS } from '../../packages/bizsim-pack/src/lib/gates/final.ts'
import { CANDIDATE_PEV_PATH } from '../../packages/bizsim-pack/src/lib/gates/pev.ts'
import { CASE_MAP_PATHS } from '../../packages/bizsim-pack/src/lib/navigation.ts'
import { FORMULAS } from '../../packages/bizsim-pack/src/lib/calc.ts'
import { RUN_SCHEMA_VERSION, SUPPORTED_SCHEMA_MIN } from '../../packages/bizsim-pack/src/lib/state.ts'
import { BIZSIM_CASE_ENTRY_TOOL_NAME, BIZSIM_TYPED_TOOL_NAMES } from '../../packages/bizsim-pack/src/host/typed-tools.ts'
import { loadRejectedCorpus, MAX_DOMAIN_BYTES } from '../../checks/gates/rejected.ts'

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), 'utf8')
}

function cells(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
}

function gateList(text: string): string[] {
  const match = text.match(/--gate <([^>]+)>/)
  assert.ok(match?.[1], 'documented --gate list is missing')
  return match[1].split('|').map(name => name.trim()).filter(Boolean)
}

function advanceMatrix(text: string): Record<string, Record<string, string[]>> {
  const lines = text.split('\n')
  const start = lines.findIndex(line => /^##\s+Advance gates/i.test(line.trim()))
  assert.ok(start >= 0, 'docs/architecture/run-state.md lost its Advance gates section')
  const table: string[] = []
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    if (/^##\s+/.test(line)) break
    if (line.trim().startsWith('|')) table.push(line)
  }
  const rows = table.filter(line => !/^\|[\s:|-]+\|$/.test(line.trim())).slice(1)
  const matrix: Record<string, Record<string, string[]>> = {}
  for (const row of rows) {
    const [target, quick, long] = cells(row)
    if (target === undefined || quick === undefined || long === undefined) continue
    const phases = target.replaceAll('`', '')
    const parse = (value: string): string[] => value.split('+').map(name => name.replaceAll('`', '').trim()).filter(Boolean)
    matrix[phases] = { quick_review: parse(quick), stress_test: parse(long), decision_review: parse(long) }
  }
  return matrix
}

test('every documented --gate list equals GATES', () => {
  for (const rel of ['packages/bizsim-pack/scaffold/AGENTS.md', 'docs/architecture/run-state.md']) {
    assert.deepEqual(gateList(read(rel)), GATES, `${rel} documents a different gate list`)
  }
})

test('the documented advance matrix equals phaseGates', () => {
  const matrix = advanceMatrix(read('docs/architecture/run-state.md'))
  assert.deepEqual(Object.keys(matrix).sort(), ['candidates', 'closed', 'framed', 'reviewed', 'simulated', 'validated'])
  for (const [target, typed] of Object.entries(matrix)) {
    for (const runType of ['quick_review', 'stress_test', 'decision_review']) {
      assert.deepEqual(
        typed[runType],
        phaseGates(runType, target),
        `${runType} -> ${target} differs between docs/architecture/run-state and phaseGates`,
      )
    }
  }
})

test('the case manual names the candidate lane the PEV gate scans', () => {
  const phases = read('packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md')
  assert.ok(phases.includes(CANDIDATE_PEV_PATH), `reference/PHASES.md must document ${CANDIDATE_PEV_PATH}`)
})

/**
 * The model-visible manuals: every Markdown under `scaffold/`, discovered
 * recursively because `bsim init` copies the whole tree (the router, the run
 * templates, NODES/question-patterns, and the reference shelf).
 */
function runManualFiles() {
  return fs.readdirSync(path.join(root, 'packages/bizsim-pack/scaffold'), { recursive: true })
    .map(rel => String(rel).split(path.sep).join('/'))
    .filter(rel => rel.endsWith('.md'))
    .sort()
    .map(rel => `packages/bizsim-pack/scaffold/${rel}`)
}

test('the run manual does not instruct the model to use _backlog cards or red tests', () => {
  for (const rel of runManualFiles()) {
    const text = read(rel)
    assert.doesNotMatch(text, /_backlog/, `${rel} tells the model to use _backlog`)
    assert.doesNotMatch(text, /\bred test\b/i, `${rel} tells the model to write a red test`)
  }
})

test('the run manual cites only case-local or pack-local references', () => {
  // A case has state.json, human/, logs/, journal.md, reference/, bin/ and the
  // installed pack; it has no repository docs/tests/tools tree.
  const repoOnly = /`(?:docs|tests|checks|tools|openspec|_backlog|vendor|packages|snapshots|probes|_dist|runtime)\//
  for (const rel of runManualFiles()) {
    const match = repoOnly.exec(read(rel))
    assert.equal(match, null, `${rel} cites a repository-only path: ${match?.[0]}`)
  }
})

test('the run manual names only installed or run-local bsim branches', () => {
  for (const rel of runManualFiles()) {
    assert.doesNotMatch(
      read(rel),
      /\brepo(?:sitory)? copy\b|REPO_FALLBACK/i,
      `${rel} advertises a repository-copy resolver branch`,
    )
  }
})

test('the case router stays inside the entry budget and keeps the invariants', () => {
  const text = read('packages/bizsim-pack/scaffold/AGENTS.md').trim()
  const lines = text.split('\n').length
  const words = text.split(/\s+/).filter(Boolean).length
  assert.ok(lines <= 60, `AGENTS.md has ${lines} lines (budget 60)`)
  assert.ok(words <= 500, `AGENTS.md has ${words} words (budget 500)`)
  for (const marker of [
    'CURRENT.md',
    'reference/PHASES.md',
    'state.json` is written only by `bsim',
    'H0/H1/H2',
    'publish takes the session log when readable',
    'cockpit is read-only',
    '`AGENTS.md` is development context',
  ]) {
    assert.ok(text.includes(marker), `AGENTS.md lost marker: ${marker}`)
  }
})

test('the static README map covers every top-level case path', () => {
  const lines = read('packages/bizsim-pack/scaffold/templates/run/README.md').split('\n')
  const rows = lines.filter(line => line.trim().startsWith('|')).map(cells)
  const header = rows.findIndex(row => (row[0] ?? '').toLowerCase() === 'path')
  assert.ok(header >= 0, 'README.md has no path table')
  const actual = new Set(
    rows.slice(header + 2).map(row => (row[0] ?? '').replaceAll('`', '').replace(/\/$/, '')),
  )
  const expected = new Set(CASE_MAP_PATHS.map(rel => rel.replace(/\/$/, '')))
  assert.deepEqual([...actual].sort(), [...expected].sort(), 'README.md map and CASE_MAP_PATHS differ')
})

test('the case data card names every persisted class and its commands', () => {
  const card = read('docs/architecture/data-and-storage.md')
  for (const token of [
    'state.json',
    'RUN_RECORD.md',
    'input/BP.md',
    'deliverables/FINAL.md',
    'logs/present.jsonl',
    'TRACE.md',
    'setup.json',
    '.credentials.yaml',
    '$DSH_HOME/sessions',
    'workspace-documents',
    'node_modules/dsh-bizsim-pack',
  ]) {
    assert.ok(card.includes(token), `data card lost ${token}`)
  }
  assert.match(card, /bsim doctor --data/)
  assert.match(card, /bsim clean/)
  assert.match(card, /never rewritten/)
})

test('the reference phase table names every entry skill', () => {
  const phases = read('packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md')
  for (const skill of ['intake', 'basis', 'simulate', 'synthesize', 'candidate', 'deliver']) {
    assert.ok(phases.includes(`\`${skill}\``), `reference/PHASES.md is missing ${skill}`)
  }
})

test('the design brief list matches the final gate sections', () => {
  const text = read('docs/architecture/simulation-method.md').toLowerCase().replace(/\s+/g, ' ')
  for (const section of FINAL_SECTIONS) {
    assert.ok(text.includes(section.toLowerCase().replace(/\s+/g, ' ')), `docs/architecture/simulation-method is missing FINAL section: ${section}`)
  }
})

test('openspec/rejected holds contiguous R-001..R-NNN ids within domain caps', () => {
  const corpus = loadRejectedCorpus(root)
  assert.ok(corpus.active.length > 0, 'openspec/rejected/ has no active R-NNN entries')
  const ids = corpus.all.map(item => item.num)
  assert.deepEqual(ids, ids.map((_, index) => index + 1), 'openspec/rejected/ ids must run R-001..R-NNN once')
  for (const [domain, vol] of corpus.volumes) {
    assert.ok(vol.bytes <= MAX_DOMAIN_BYTES, `openspec/rejected/${domain}.md exceeds ${MAX_DOMAIN_BYTES} bytes (${vol.bytes})`)
    const activeNums = vol.active.map(item => item.num)
    assert.deepEqual(activeNums, [...activeNums].sort((a, b) => a - b), `${domain}.md Active rows must ascend`)
  }
})

test('every documented dev-server command passes a non-3080 port', () => {
  const files = ['README.md', 'README.en.md', 'AGENTS.md', 'docs/distribution/run-playbook.md', 'docs/engineering/dev-environment.md', 'packages/bizsim-pack/README.md']
  let checked = 0
  for (const rel of files) {
    const blocks = read(rel).split('```').filter((_, index) => index % 2 === 1)
    for (const block of blocks) {
      if (!block.includes('--profile') || !/--no-open|--port/.test(block)) continue
      checked += 1
      assert.match(block, /--port \d+/, `${rel} starts a dev server without --port`)
      assert.doesNotMatch(block, /--port 3080/, `${rel} binds the global GUI port`)
    }
  }
  assert.ok(checked >= 3, `expected at least three documented dev-server commands, found ${checked}`)
})

test('the charter is routed and every policy is linked from it', () => {
  const charter = read('CHARTER.md')
  assert.match(read('AGENTS.md'), /\(CHARTER\.md\)/, 'AGENTS must route the charter')
  assert.match(read('docs/README.md'), /\(\.\.\/CHARTER\.md\)/, 'docs/README must route the charter')
  const policies = fs.readdirSync(path.join(root, 'openspec/policies')).filter(name => name.endsWith('.md'))
  assert.ok(policies.length > 0, 'no policies found')
  for (const name of policies) {
    assert.ok(charter.includes(`openspec/policies/${name}`), `CHARTER does not link policy ${name}`)
  }
  const firstRead = read('docs/README.md').split('## Layers')[0] ?? ''
  assert.doesNotMatch(firstRead, /_backlog\/research/, 'review snapshots are history, not first reads')
})

test('vendor/dsh iron law (read-only + explicit human instruction + upstream sync only) stays intact across core carriers', () => {
  const carriers = [
    'AGENTS.md',
    'CHARTER.md',
    'vendor/README.md',
    'openspec/rejected/platform.md',
    'openspec/policies/human-decision-boundaries.md',
  ]
  for (const rel of carriers) {
    const text = read(rel).replace(/\s+/g, ' ')
    assert.match(text, /vendor\/dsh/i, `${rel} must name vendor/dsh`)
    assert.match(text, /read-only|never edit|zero edits|strictly read-only/i, `${rel} must forbid editing/patching vendor/dsh`)
    assert.match(text, /explicit[^.]{0,40}human/i, `${rel} must require explicit human instruction to adjust vendor/dsh`)
    assert.match(text, /upstream sync/i, `${rel} must restrict vendor/dsh adjustments to upstream sync only`)
  }
})

test('the only status anchor resolves', () => {
  assert.match(read('README.md'), /^## (?:Status|<a id="status"><\/a>)/m, 'README.md must carry the status anchor')
  assert.match(read('README.en.md'), /^## Status$/m, 'README.en.md must carry the ## Status heading')
  assert.match(read('AGENTS.md'), /README\.md#status/, 'AGENTS must link the status anchor')
})

test('every dev dsh plugin example selects the isolated home', () => {
  // User-facing install docs address an installed `dsh`; repo/dev docs must
  // select the isolated home so a copy-paste cannot write ~/.dsh.
  const devFiles = ['AGENTS.md', 'docs/engineering/evaluation.md', 'docs/engineering/plugin-authoring.md', 'docs/engineering/dev-environment.md']
  for (const rel of devFiles) {
    const text = read(rel)
    if (!text.includes('dsh plugin')) continue
    assert.ok(/source tools\/dev\/env\.sh|DSH_HOME=/.test(text), `${rel} mentions dsh plugin without the dev-home bootstrap`)
    assert.doesNotMatch(text, /(^|\n)\s*dsh plugin\b/, `${rel} uses a bare dsh plugin; use pnpm dsh after source tools/dev/env.sh`)
  }
  assert.match(read('README.md'), /Plugins\*\*\s*页|Plugins\s*页|Plugins page|Plugins\*\* page/i, 'README.md must name the in-app install entry')
  for (const rel of ['README.en.md', 'packages/bizsim-pack/README.md']) {
    const text = read(rel)
    assert.match(text, /Plugins page|Plugins\*\* page/i, `${rel} must name the in-app install entry`)
  }
})

test('the README no-workspace row names only entrances that accept the flag', () => {
  // `bsim status` is run-local and takes no flags (scripts/bsim/args.mjs); the
  // row must point at entrances that really resolve a workspace. Every
  // `--workspace` shown must sit beside an entrance that accepts it, so a row
  // that regresses to "Pass `--workspace <dir>`" fails on the attachment check
  // even when it keeps a status mention.
  for (const rel of ['README.md', 'README.en.md']) {
    const row = read(rel).split('\n').find(line => line.includes('`no workspace resolved`'))
    assert.ok(row, `${rel} lost its no-workspace troubleshooting row`)
    assert.match(row, /bsim[ ](?:start|setup) --workspace/, `${rel} names no entrance that resolves a workspace`)
    assert.match(row, /\bstatus\b/, `${rel} should say that bsim status is run-local`)
    for (const match of row.matchAll(/--workspace/g)) {
      const before = row.slice(Math.max(0, match.index - 14), match.index)
      assert.match(before, /(?:start|setup|init|list|index) $/, `${rel}: a --workspace suggestion is not attached to an entrance that accepts it: ${row}`)
    }
  }
})

test('the entry chain keeps its disclosure budget', () => {
  const budgets = {
    // Root AGENTS.md stays slim (<=100 lines) for KV-cache and instruction hygiene;
    // matches checks/gates/process.ts. Compress before raising again.
    'AGENTS.md': 100,
    // Bilingual storefront READMEs (Style A+C+B) carry hero, preview, Why table,
    // governed-run diagram, install guardrails, status, and collapsed dev notes.
    'README.md': 360,
    'README.en.md': 360,
    // CHARTER grew by the test-lane invariant (§11, R-052), compressed to five
    // lines; compress before raising again.
    'CHARTER.md': 135,
    'CONTEXT-MAP.md': 80,
    'docs/README.md': 130,
  }
  for (const [rel, max] of Object.entries(budgets)) {
    const lines = read(rel).split('\n').length
    assert.ok(lines <= max, `${rel} has ${lines} lines (budget ${max})`)
  }
})

test('AGENTS.md is the single root instruction entry without a CLAUDE.md alias', () => {
  const alias = path.join(root, 'CLAUDE.md')
  assert.throws(
    () => fs.lstatSync(alias),
    { code: 'ENOENT' },
    'CLAUDE.md should not exist at repo root (even as a symlink); AGENTS.md is the single root entry',
  )
})

test('the conformance proof table names tests that exist', () => {
  const text = read('docs/distribution/pack-conformance.md')
  const cited = [...new Set([...text.matchAll(/`(tests\/[^`]+?\.(?:mjs|ts|tsx))`/g)].map(match => match[1] ?? '').filter(Boolean))]
  assert.ok(cited.length > 0, 'pack-conformance cites no tests')
  for (const rel of cited) {
    assert.ok(fs.existsSync(path.join(root, rel)), `pack-conformance names a missing test: ${rel}`)
  }
})

test('the pack CHANGELOG names tests that exist', () => {
  const text = read('packages/bizsim-pack/CHANGELOG.md')
  const tokens = [...text.matchAll(/`(tests\/[\w./-]+\.(?:spec|e2e|entry|test)\.(?:mjs|ts|tsx))`/g)]
    .map(match => match[1] ?? '')
    .filter(Boolean)
  assert.ok(tokens.length > 0, 'the changelog names at least one test path')
  // The CHANGELOG ships in the pack record and is not rewritten when a suite is
  // migrated `.mjs` -> `.ts`; a historical `.mjs` token resolves to its same-stem
  // TypeScript successor, and any other missing path still fails.
  const resolves = (token: string): boolean => fs.existsSync(path.join(root, token))
    || (token.endsWith('.mjs') && fs.existsSync(path.join(root, `${token.slice(0, -4)}.ts`)))
  for (const token of tokens) {
    assert.ok(resolves(token), `the changelog names ${token}, which does not exist`)
  }
})

test('canonical docs state no repository inventory as a number', () => {
  // This used to be a four-item blocklist, which meant it caught the four counts
  // someone had already got wrong and nothing else: "ten scripts" (nine),
  // "30 verbs" (31) and "~17.6k lines" all slipped through it. A count is a fact
  // that changes while the sentence stays the same, so the rule has to be a noun
  // class, not a list of instances: name the command that prints it.
  //
  // Excluded on purpose: `_backlog/` is intent/review material that says "re-run
  // before quoting". A range such as `2-4 requirements` is a bound, not a count.
  const INVENTORY = new RegExp(
    String.raw`(?<![0-9.,\u2013\u2014~-])(\d[\d,]*)\s+(tests?|suites?|specs?|scripts?|verbs?|presets?|skills?|gates?|requirements?)\b`,
    'g',
  )
  const CORPUS = /(?<![0-9.,\u2013\u2014~-])(\d[\d.,]*\s*k?)\s+lines?\b/gi
  const canonical = [
    'README.md', 'README.en.md', 'AGENTS.md', 'CHARTER.md', 'CONTEXT-MAP.md',
    'docs/README.md', 'docs/glossary.md', 'docs/engineering/evaluation.md',
    'docs/reference/spec-trace.md',
    ...fs.readdirSync(path.join(root, 'docs/architecture')).map(name => `docs/architecture/${name}`),
    ...fs.readdirSync(path.join(root, 'docs/distribution')).map(name => `docs/distribution/${name}`),
    ...fs.readdirSync(path.join(root, 'docs/engineering')).map(name => `docs/engineering/${name}`),
    'tests/README.md', 'checks/README.md', 'probes/README.md',
    'probes/e2e/README.md', 'probes/session/README.md',
    'packages/bizsim-pack/README.md', 'openspec/AGENTS.md',
  ].filter(rel => rel.endsWith('.md'))
  const hits = []
  for (const rel of canonical) {
    const text = read(rel)
    for (const pattern of [INVENTORY, CORPUS]) {
      for (const match of text.matchAll(pattern)) {
        hits.push(`${rel}: "${match[0].trim()}" — name the command instead`)
      }
    }
  }
  assert.deepEqual(hits, [], hits.join('\n'))
})

test('the root version mirrors the pack version', () => {
  const rootPkg = JSON.parse(read('package.json')) as { version: string }
  const packPkg = JSON.parse(read('packages/bizsim-pack/package.json')) as { version: string }
  assert.equal(rootPkg.version, packPkg.version)
})

test('the pack README and authoring guide state the real host Config and client inject contracts', () => {
  const packReadme = read('packages/bizsim-pack/README.md')
  assert.doesNotMatch(
    packReadme,
    /no row `Config` schema/,
    'the shipped README must not claim the host row has no Config schema',
  )
  for (const field of ['hostLog', 'credentials', 'defaultWorkspace']) {
    assert.ok(packReadme.includes(`\`${field}\``), `the shipped README lost the ${field} Config block`)
  }
  assert.match(
    packReadme,
    /Unknown keys and wrong leaf types fail the row at load and name\s+the key/,
    'the shipped README must state that Config rejects unknown keys and names them',
  )
  const authoring = read('docs/engineering/plugin-authoring.md')
  assert.doesNotMatch(
    authoring,
    /`dsh\.client\.inject` is informational/,
    'the authoring guide must not describe client composition edges as informational',
  )
  assert.match(authoring, /client composition edge/, 'the authoring guide must name the client composition edge')
  assert.match(authoring, /factories must arrive before this row materializes/, 'the guide must state factory arrival')
})

test('retired docs decision ledgers do not exist on disk', () => {
  for (const rel of ['docs/reference/decisions.md', 'docs/reference/decision-homes.md']) {
    assert.equal(fs.existsSync(path.join(root, rel)), false, `${rel} is retired and must not reappear`)
  }
})

function collectDocsFiles(): string[] {
  const docsFiles: string[] = []
  const walk = (rel: string): void => {
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = path.posix.join(rel, entry.name)
      if (entry.isDirectory()) walk(child)
      else if (entry.name.endsWith('.md')) docsFiles.push(child)
    }
  }
  walk('docs')
  return docsFiles
}

test('docs do not depend on _backlog links or retired _backlog methods/triggers', () => {
  const docsFiles = collectDocsFiles()
  const violations: string[] = []
  for (const rel of docsFiles) {
    const text = read(rel)
    for (const match of text.matchAll(/\]\(([^)]+)\)/g)) {
      if ((match[1] ?? '').includes('_backlog/')) {
        violations.push(`${rel}: markdown link targets _backlog (${match[1]})`)
      }
    }
    if (text.includes('_backlog/_archive/')) violations.push(`${rel}: cites _backlog/_archive/`)
    if (text.includes('_backlog/methods')) violations.push(`${rel}: cites retired _backlog/methods`)
    if (text.includes('_backlog/triggers')) violations.push(`${rel}: cites retired _backlog/triggers`)
  }
  assert.deepEqual(violations, [], violations.join('\n'))
})

test('the human checkpoint card contract agrees across carriers', () => {
  const carriers = [
    'packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md',
    'packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md',
    'packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md',
    'packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-HITL.md',
    'packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md',
    'packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-ZH.md',
    'packages/bizsim-pack/presets/lead/preset.patch.yml',
  ]
  for (const rel of carriers) {
    const text = read(rel).replace(/\s+/g, ' ')
    assert.doesNotMatch(text, /H1 and H2 (?:are )?\*{0,2}one\*{0,2}(?: human)? (?:decision )?card|H1\/H2 合成一张/, `${rel} still merges H1 and H2 into one card`)
    assert.match(text, /one card per checkpoint|each checkpoint is one card|每个检查点一张|各一张|separate H2|separate cards/i, `${rel} does not state the one-card-per-checkpoint rule`)
  }
})

test('the candidate route skills name their advance and gate', () => {
  const candidate = read('packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md')
  assert.match(candidate, /advance <run> --to candidates/)
  assert.match(candidate, /advance <run> --to validated/)
  assert.match(candidate, /check <run> --gate pev/)
  assert.match(read('packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md'), /candidates/)
})

test('docs do not advertise a repository-copy or repository-fallback bsim resolver', () => {
  for (const rel of collectDocsFiles()) {
    assert.doesNotMatch(
      read(rel),
      /\brepo(?:sitory)? (?:copy|fallback)\b|REPO_FALLBACK/i,
      `${rel} advertises a retired repository-copy/fallback bsim resolver`,
    )
  }
})

test('every requirement row in artifact-grammar §9 resolves to a live OpenSpec requirement', () => {
  const lines = read('docs/architecture/artifact-grammar.md').split('\n')
  const start = lines.findIndex(line => /^##\s+9\.\s+Rule\b/i.test(line.trim()))
  assert.ok(start >= 0, 'artifact-grammar.md lost its §9 Rule -> requirement map')
  const rows: string[][] = []
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    if (/^##\s+/.test(line)) break
    if (line.trim().startsWith('|') && !/^\|[\s:|-]+\|$/.test(line.trim())) rows.push(cells(line))
  }
  assert.ok(rows.length > 1, 'artifact-grammar.md §9 table has no rows')
  for (const row of rows.slice(1)) {
    const first = row[0] ?? ''
    const match = /^(.+?)\s+\(([a-z0-9-]+(?:\/[a-z0-9-]+)*)\)$/.exec(first)
    assert.ok(match, `malformed requirement row in artifact-grammar §9: ${first}`)
    const [, req, capability] = match
    assert.ok(req !== undefined && capability !== undefined, `malformed requirement row: ${first}`)
    const specRel = `openspec/specs/${capability}/spec.md`
    assert.ok(fs.existsSync(path.join(root, specRel)), `artifact-grammar §9 cites missing capability ${capability}`)
    const headings = new Set(
      [...read(specRel).matchAll(/^### Requirement:\s+(.+?)\s*$/gm)].map(hit => hit[1]),
    )
    assert.ok(headings.has(req), `artifact-grammar §9 cites unknown requirement "${req}" in ${specRel}`)
  }
})

test('every documented calculator formula registry list matches FORMULAS', () => {
  const expected = Object.keys(FORMULAS).sort()
  const carriers = ['docs/architecture/simulation-method.md', 'docs/distribution/run-playbook.md']
  for (const rel of carriers) {
    const found = [...new Set([...read(rel).matchAll(/`(calc\.[a-z0-9_]+\.v\d+)`/g)].map(hit => hit[1]))].sort()
    assert.deepEqual(found, expected, `${rel} documents a stale calculator formula registry`)
  }
})

test('backlog workflow defaults remain in the owner docs', () => {
  const markers: Array<[string, string[]]> = [
    ['AGENTS.md', ['## Work defaults', 'Backlog flow.', 'OpenSpec 落点', 'One active change at a time', 'contract family', '"收口 / 告一段落" = sweep']],
    ['_backlog/AGENTS.md', ['Research first when the answer is unknown', 'OpenSpec 落点', 'One active change at a time', '收口 / 告一段落']],
    ['_backlog/issues/README.md', ['## OpenSpec 落点', 'capability', '入口', '看到', '反例', '证据面', '明确不做']],
    ['_backlog/research/README.md', ['研究先行', '最后一个活跃消费者归档时']],
    ['openspec/AGENTS.md', ['one active change at a time', '收口就是做完']],
    ['openspec/methods/issues-to-openspec.md', ['**Research first:**', '**Sequence:**', '## OpenSpec 落点']],
    ['openspec/methods/bug-fix.md', ['**Default to clustering.**', 'skippedCarried']],
    ['docs/engineering/dev-loop.md', ['收口 / 告一段落', 'one active OpenSpec change at a time']],
  ]
  for (const [rel, needles] of markers) {
    const text = read(rel)
    for (const needle of needles) assert.ok(text.includes(needle), `${rel} lost the workflow default: ${needle}`)
  }
})

test('architecture schema docs match SUPPORTED_SCHEMA_MIN and RUN_SCHEMA_VERSION', () => {
  const range = `v${SUPPORTED_SCHEMA_MIN}..v${RUN_SCHEMA_VERSION}`
  const runState = read('docs/architecture/run-state.md')
  assert.ok(
    runState.includes(`\`RUN_SCHEMA_VERSION\` is now \`${RUN_SCHEMA_VERSION}\``),
    `docs/architecture/run-state.md must state RUN_SCHEMA_VERSION is now ${RUN_SCHEMA_VERSION}`,
  )
  assert.ok(
    runState.includes(`supports \`${range}\``),
    `docs/architecture/run-state.md must state supports ${range}`,
  )
  assert.doesNotMatch(
    runState,
    /`RUN_SCHEMA_VERSION` is now `12`|supports `v7\.\.v12`|"run_schema_version": "9 \| 10 \| 11 \| 12"/,
    'docs/architecture/run-state.md retains stale v12 schema claims',
  )

  const dataStorage = read('docs/architecture/data-and-storage.md')
  assert.ok(
    dataStorage.includes(`supports \`${range}\``),
    `docs/architecture/data-and-storage.md must state supports ${range}`,
  )
  assert.ok(
    dataStorage.includes(`RUN_SCHEMA_VERSION = ${RUN_SCHEMA_VERSION}`)
      && dataStorage.includes(`SUPPORTED_SCHEMA_MIN = ${SUPPORTED_SCHEMA_MIN}`),
    'docs/architecture/data-and-storage.md must state current RUN_SCHEMA_VERSION and SUPPORTED_SCHEMA_MIN constants',
  )
  assert.doesNotMatch(
    dataStorage,
    /supports `v7\.\.v12`/,
    'docs/architecture/data-and-storage.md retains stale v7..v12 claim',
  )
})

test('roles-and-pev Lead tool table lists every registered BizSim Lead tool', () => {
  const rolesDoc = read('docs/architecture/roles-and-pev.md')
  const leadRow = rolesDoc.split('\n').find(line => line.trim().startsWith('| `lead` |'))
  assert.ok(leadRow, 'docs/architecture/roles-and-pev.md missing lead roster row')
  const toolsCell = cells(leadRow)[3] ?? ''
  for (const toolName of [...BIZSIM_TYPED_TOOL_NAMES, BIZSIM_CASE_ENTRY_TOOL_NAME]) {
    assert.ok(toolsCell.includes(toolName), `docs/architecture/roles-and-pev.md lead Tools cell omits ${toolName}`)
  }
})
