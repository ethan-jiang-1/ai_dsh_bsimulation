import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../../helpers/run.ts'

/**
 * Durable guard for the two canary wiring defects fixed in `ci-canary-determinism`:
 *
 * - BUG-714: a job whose command loads vendored `lib/` entries must build them first.
 * - BUG-715: the root workspace install must come last, because that install is what
 *   links the vendored packages at the root store. Reverse the order and the test
 *   tree carries a second React, where `use-sync-external-store`'s `require('react')`
 *   lands on the other copy and hooks read a null dispatcher.
 *
 * The workflow is parsed with a line scan rather than a YAML dependency: the shape
 * under test is "which `run:` lines a job declares, in order", and every step here
 * is a plain `run:` on a single line.
 */
const WORKFLOW = path.join(ROOT, '.github/workflows/release-canary.yml')

interface Step { readonly line: number; readonly run: string }

function jobRuns(source: string): Map<string, Step[]> {
  const jobs = new Map<string, Step[]>()
  let current: Step[] | null = null
  const lines = source.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    const job = /^ {2}([A-Za-z][A-Za-z0-9-]*):$/.exec(line)
    if (job) {
      current = []
      jobs.set(job[1] as string, current)
      continue
    }
    if (!current) continue
    const inline = /^ {6}- run: (.+)$/.exec(line)
    const keyed = /^ {8}run: (.+)$/.exec(line)
    const command = inline?.[1] ?? keyed?.[1]
    if (command) current.push({ line: i + 1, run: command.trim() })
  }
  return jobs
}

const source = fs.readFileSync(WORKFLOW, 'utf8')
const jobs = jobRuns(source)

/** The raw lines of each job, so a check can assert non-`run:` keys such as `with: fetch-depth`. */
function jobBlocks(input: string): Map<string, string> {
  const blocks = new Map<string, string>()
  let name: string | null = null
  let lines: string[] = []
  for (const line of input.split('\n')) {
    const job = /^ {2}([A-Za-z][A-Za-z0-9-]*):$/.exec(line)
    if (job) {
      if (name) blocks.set(name, lines.join('\n'))
      name = job[1] as string
      lines = [line]
      continue
    }
    if (name) lines.push(line)
  }
  if (name) blocks.set(name, lines.join('\n'))
  return blocks
}

const blocks = jobBlocks(source)

/** Comments are not configuration: a `# fetch-depth: 0` line must not satisfy a check. */
const withoutComments = (block: string): string =>
  block.split('\n').filter(line => !line.trim().startsWith('#')).join('\n')

const needsVendoredArtifacts: ReadonlyArray<{ job: string; command: RegExp }> = [
  { job: 'keyless', command: /pnpm verify --strict-warnings/ },
  { job: 'keyless', command: /pnpm test\b/ },
  { job: 'client-and-mutants', command: /dom-replay\.ts/ },
  { job: 'client-and-mutants', command: /pnpm test:client:whole/ },
  { job: 'client-and-mutants', command: /pnpm test:mutants/ },
]

const indexOf = (steps: readonly Step[], pattern: RegExp): number =>
  steps.findIndex(step => pattern.test(step.run))

const VENDORED_ARTIFACT_JOBS = [...new Set(needsVendoredArtifacts.map(item => item.job))]

test('BUG-714: every canary job that needs vendored artifacts builds them before its command', () => {
  for (const { job, command } of needsVendoredArtifacts) {
    const steps = jobs.get(job)
    assert.ok(steps, `the workflow has no \`${job}\` job`)
    const commandAt = indexOf(steps, command)
    assert.ok(commandAt >= 0, `\`${job}\` no longer runs its command (${command})`)
    const installAt = indexOf(steps, /--dir vendor\/dsh install/)
    assert.ok(installAt >= 0, `\`${job}\` must install the vendored DSH dependencies (BUG-714)`)
    const buildAt = indexOf(steps, /tools\/dev\/vendor-build\.sh/)
    assert.ok(buildAt >= 0, `\`${job}\` must build the vendored DSH artifacts (BUG-714)`)
    assert.doesNotMatch(withoutComments(blocks.get(job) ?? ''), /^\s+if:\s*false\b/m, `\`${job}\` disables a step; a disabled prerequisite proves nothing`)
    assert.ok(installAt < commandAt, `\`${job}\` installs the vendored tree after its command`)
    assert.ok(buildAt < commandAt, `\`${job}\` builds the vendored tree after its command`)
  }
})

test('BUG-715: the canary installs the root workspace after the vendored tree', () => {
  for (const job of VENDORED_ARTIFACT_JOBS) {
    const steps = jobs.get(job)
    assert.ok(steps, `the workflow has no \`${job}\` job`)
    const rootAt = indexOf(steps, /^pnpm install --frozen-lockfile$/)
    const installAt = indexOf(steps, /--dir vendor\/dsh install/)
    const buildAt = indexOf(steps, /tools\/dev\/vendor-build\.sh/)
    assert.ok(rootAt >= 0, `\`${job}\` must install the root workspace`)
    assert.ok(installAt < rootAt, `\`${job}\` must install the vendored tree before the root workspace (BUG-715)`)
    assert.ok(buildAt < rootAt, `\`${job}\` must build the vendored tree before the root install (BUG-715)`)
  }
})

test('BUG-716: every canary job that runs verify checks out full history', () => {
  // Both `surface` (everTracked() assumes "tracked" on a shallow repo) and the
  // change-impact resolution (`git log --diff-filter=A`) read history; on a shallow
  // clone they silently reach the wrong verdict instead of failing loudly.
  const verifyJobs = [...jobs].filter(([, steps]) => steps.some(step => /pnpm verify/.test(step.run)))
  assert.ok(verifyJobs.length > 0, 'no canary job runs `pnpm verify`')
  for (const [job] of verifyJobs) {
    const block = blocks.get(job)
    assert.ok(block, `the workflow has no \`${job}\` job`)
    assert.match(withoutComments(block), /fetch-depth:\s*0/, `\`${job}\` runs verify on a shallow clone (BUG-716)`)
  }
})

/**
 * The `actions/cache@v4` bodies in the workflow, one per cache block.
 *
 * The workflow carries two unrelated caches: the vendored build artifacts
 * (`vendor-build-vN-…`) and the pnpm store (`pnpm-store-vN-…`). Callers select
 * by key prefix, so adding a third kind of cache does not silently weaken a
 * guard that used to count blocks.
 */
function cacheBodies(input: string): string[] {
  const stripped = withoutComments(input)
  return [...stripped.matchAll(/uses: actions\/cache@v4(?<body>[\s\S]*?)(?=\n {6}- |\n {2}[a-z])/g)]
    .map(match => match.groups?.body ?? '')
}

const vendoredBuildCaches = (input: string): string[] =>
  cacheBodies(input).filter(body => /key: vendor-build-v/.test(body))

const pnpmStoreCaches = (input: string): string[] =>
  cacheBodies(input).filter(body => /key: pnpm-store-v/.test(body))

test('BUG-718: the vendored build cache carries the native addon binary', () => {
  // `vendor/dsh/native/system/packages/*/bin/` is gitignored build output. A cache
  // hit skips the build, so that path must be inside the cache block or every
  // host-spawning test dies on a missing `system.node` (22 failures, coverage collapse).
  const blocks = vendoredBuildCaches(source)
  assert.equal(blocks.length, 2, 'expected two vendored-build caches (keyless and client-and-mutants)')
  for (const body of blocks) {
    assert.match(body, /vendor\/dsh\/native\/system\/packages\/\*\/bin/, 'each cache must carry the addon bin directory')
    assert.match(body, /vendor\/dsh\/vendor\/im\/\*\/lib/, 'each cache must carry the vendor/im build outputs')
    assert.match(body, /key: vendor-build-v5-/, 'each cache key must be the bumped version, so a stale cache is not served')
    assert.doesNotMatch(body, /vendor\/dsh\/native\/system\/prebuilds/, 'dead empty prebuilds glob must stay removed')
  }
  // A restore-keys fallback on the *build* cache would let a v3 entry restore the
  // incomplete tree the v4 bump exists to retire. The pnpm store cache is a
  // different matter and is allowed one.
  for (const body of blocks) {
    assert.doesNotMatch(body, /restore-keys/, 'a restore-keys fallback would defeat the vendored-build key bump')
  }
})

test('the vendored build cache key covers every input that changes its output', () => {
  // A key that omits an input serves a stale tree. `runner.arch` and the Node
  // version decide which native binary is built; the vendored lockfile decides
  // which dependency versions land in `lib/`. `vendor/MANIFEST.json` alone does
  // not move when the submodule's own lockfile changes.
  for (const body of vendoredBuildCaches(source)) {
    assert.match(body, /runner\.arch/, 'the key must include the architecture')
    assert.match(body, /vendor\/dsh\/pnpm-lock\.yaml/, 'the key must include the vendored lockfile')
    assert.match(body, /node24/, 'the key must include the Node version')
  }
})

test('every job that installs dependencies caches the shared pnpm store', () => {
  // `.npmrc` pins `store-dir=.pnpm-store`, so the vendored and root installs
  // share one content-addressed store. Without caching it each job re-downloads
  // the whole graph: ~55-73 s vendored plus ~39-52 s root, per job, per run.
  const blocks = pnpmStoreCaches(source)
  assert.equal(blocks.length, 3, 'expected three pnpm store caches, one per installing job')
  for (const body of blocks) {
    assert.match(body, /path: \.pnpm-store/, 'the cache must cover the repo-local store')
    assert.match(body, /runner\.arch/, 'the key must include the architecture')
    assert.match(body, /vendor\/dsh\/pnpm-lock\.yaml/, 'the key must include the vendored lockfile')
    assert.match(body, /pnpm-lock\.yaml/, 'the key must include the root lockfile')
  }
})

test('duplicate runs on one ref are cancelled rather than paid for twice', () => {
  // Measured on the last 60 runs: sha 33011828 ran three times, and 47630516542
  // and 47630516552 started in the same second on the same sha. Each duplicate
  // paid the full preamble. Every job here is a verdict on the tree, never a
  // deployment, so a newer run on the same ref supersedes an older one.
  const top = source.slice(0, source.indexOf('\njobs:'))
  assert.match(top, /^concurrency:/m, 'the workflow must declare a concurrency group')
  assert.match(top, /group: \$\{\{ github\.workflow \}\}-\$\{\{ github\.ref \}\}/, 'the group must be per workflow and ref')
  assert.match(top, /cancel-in-progress: true/, 'a superseded run must be cancelled')
})

test('BUG-719: the verify job provisions the host binary and a committer identity', () => {
  // CLI fixtures and `pack-install` resolve `dsh` via DSH_BIN. That binary is the
  // vendored build: installing @deepseek-ai/dsh from the registry, even off PATH,
  // is a stock host and the eval replay then drops `bash`. The wrapper stays off
  // PATH. `prove-red` also commits inside a throwaway worktree, so the runner
  // needs a committer identity.
  const block = withoutComments(blocks.get('keyless') ?? '')
  assert.match(block, /vendor\/dsh\/apps\/cli\/lib\/bin\.js/, '`keyless` must run the vendored CLI (BUG-719)')
  assert.match(block, /DSH_BIN=\$RUNNER_TEMP\/dsh-vendored\/dsh/, '`keyless` must publish that wrapper as DSH_BIN (BUG-719)')
  assert.doesNotMatch(block, /npm install -g/, '`keyless` must not install a stock dsh (BUG-719)')
  assert.doesNotMatch(block, /GITHUB_PATH/, '`keyless` must not put the vendored dsh on PATH (BUG-719)')
  assert.match(block, /git config --global user\.email/, '`keyless` must give the runner a committer identity (BUG-719)')
})

test('the clean-clone digest check runs on tagged cuts/dispatches after build, before verify', () => {
  const steps = jobs.get('keyless')
  assert.ok(steps, 'the workflow has no `keyless` job')
  const buildAt = indexOf(steps, /pnpm build:pack/)
  const checkAt = indexOf(steps, /pnpm export-dist -- --check/)
  const verifyAt = indexOf(steps, /pnpm verify --strict-warnings/)
  assert.ok(buildAt >= 0, '`keyless` must build the pack before reproducing it')
  assert.ok(checkAt >= 0, '`keyless` must reproduce the cut tarball (export-dist --check)')
  assert.ok(verifyAt >= 0, '`keyless` must still run the strict verify gate')
  assert.ok(buildAt < checkAt, '`export-dist --check` needs the built pack')
  assert.ok(checkAt < verifyAt, 'reproduction should fail before the long verify matrix')
  const keylessBlock = withoutComments(blocks.get('keyless') ?? '')
  assert.match(keylessBlock, /if:\s*startsWith\(github\.ref,\s*'refs\/tags\/'\).*workflow_dispatch[\s\S]*pnpm export-dist -- --check/,
    'cut-digest check should stay scoped to tagged releases and dispatches')
})

test('the real page job validates and uploads the same evidence handoff reads', () => {
  const steps = jobs.get('dsh-page')
  assert.ok(steps, 'the workflow has no `dsh-page` job')
  const probeAt = indexOf(steps, /pnpm test:page:dsh/)
  const checkAt = indexOf(steps, /pnpm release:page-evidence/)
  assert.ok(probeAt >= 0, '`dsh-page` must run the page probe')
  assert.ok(checkAt >= 0, '`dsh-page` must validate the evidence it produced')
  assert.ok(probeAt < checkAt, 'the evidence must exist before it is validated')
  assert.match(blocks.get('dsh-page') ?? '', /runtime\/reports\/e2e\/page-evidence\.json/, 'the evidence artifact must be uploaded')
})

test('BUG-720: every vendored-build cache carries the native addon JS output', () => {
  // `@deepseek-ai/node-addon-system` is a workspace link to `native/system/packages/entry`.
  // Its `lib/` is a tsc artifact: a cache that carries only `bin/` restores a tree whose
  // host rows cannot import, and `pack-install` then fails with `sessionPersistence` pending.
  const blocks = vendoredBuildCaches(source)
  assert.equal(blocks.length, 2, 'expected two vendored-build caches')
  for (const body of blocks) {
    assert.match(body, /vendor\/dsh\/native\/system\/packages\/\*\/lib/, 'each cache must carry the native addon JS output')
    assert.match(body, /key: vendor-build-v5-/, 'the key must be bumped so a v3 cache cannot restore the incomplete tree')
  }
})

test('every job that consumes vendored artifacts asserts them first', () => {
  // BUG-718 and BUG-720 were the same failure twice: a cache hit restored a tree
  // missing one build directory, and the gap surfaced downstream as
  // `combined line coverage 7.00% is below 90%` (run 48720831164) rather than as
  // the environment fault it was. Both were fixed by adding a path to a
  // hand-maintained cache list, so the list can drift again. The precheck is what
  // makes the next drift read as an environment gap instead of a quality verdict,
  // and it must run whether or not the cache hit — a hit is exactly when the
  // build was skipped.
  for (const { job } of needsVendoredArtifacts) {
    const steps = jobs.get(job)
    assert.ok(steps, `the workflow has no \`${job}\` job`)
    const precheckAt = indexOf(steps, /checks\/release\/vendor-artifacts\.ts/)
    assert.ok(precheckAt >= 0, `\`${job}\` must assert the vendored build artifacts landed`)
    const buildAt = indexOf(steps, /tools\/dev\/vendor-build\.sh/)
    const commandAt = indexOf(steps, needsVendoredArtifacts.find(item => item.job === job)?.command ?? /$^/)
    assert.ok(precheckAt > buildAt, `\`${job}\` must assert after the build-or-cache decision`)
    assert.ok(precheckAt < commandAt, `\`${job}\` must assert before the command that consumes the artifacts`)
  }
  // The precheck itself must not be conditional: skipping it on a cache hit is
  // precisely the case it exists for.
  for (const job of VENDORED_ARTIFACT_JOBS) {
    const block = withoutComments(blocks.get(job) ?? '')
    const step = /- name: Assert the vendored build artifacts landed\n(?<rest>[^\n]*\n){0,3}/.exec(block)
    assert.ok(step, `\`${job}\` must keep the named precheck step`)
    assert.doesNotMatch(step[0], /^\s+if:/m, `\`${job}\` must not condition the precheck on the cache result`)
  }
})

test('the precheck runs after the root install that provides tsx', () => {
  // The check is a TypeScript module run with `node --import tsx/esm`, and `tsx`
  // is a root devDependency. Placed before the root install it died with
  // `Cannot find package 'tsx'` (run 49026088065, whole-client) — the assertion
  // is fine but its own dependency is not installed yet.
  for (const job of VENDORED_ARTIFACT_JOBS) {
    const steps = jobs.get(job)
    assert.ok(steps, `the workflow has no \`${job}\` job`)
    const precheckAt = indexOf(steps, /checks\/release\/vendor-artifacts\.ts/)
    const rootAt = indexOf(steps, /^pnpm install --frozen-lockfile$/)
    assert.ok(precheckAt >= 0, `\`${job}\` must run the precheck`)
    assert.ok(rootAt >= 0, `\`${job}\` must install the root workspace`)
    assert.ok(
      rootAt < precheckAt,
      `\`${job}\` must install the root workspace before the precheck, which needs tsx from it`,
    )
  }
})

test('workflow routes docs-only changes to a fast path, checks out vendor/dsh shallowly, and runs mutants parallel to coverage', () => {
  const changesBlock = withoutComments(blocks.get('changes') ?? '')
  assert.match(changesBlock, /runs-on:\s*ubuntu-latest/)
  assert.match(changesBlock, /fetch-depth:\s*0/)
  assert.match(changesBlock, /submodules:\s*false/)
  for (const output of ['docs_only:', 'run_dsh_page:', 'run_windows:']) {
    assert.match(changesBlock, new RegExp(output), `changes router must expose ${output.slice(0, -1)}`)
  }

  const keylessBlock = withoutComments(blocks.get('keyless') ?? '')
  assert.match(keylessBlock, /needs:\s*changes/)
  assert.match(keylessBlock, /submodules:\s*false/)
  assert.match(keylessBlock, /git submodule update --init --recursive --depth 1/)
  assert.match(keylessBlock, /pnpm verify:fast -- --strict-warnings/)
  assert.match(keylessBlock, /pnpm test:docs/)
  assert.doesNotMatch(keylessBlock, /pnpm test:mutants/, 'keyless must not serialize test:mutants behind coverage')

  const clientBlock = withoutComments(blocks.get('client-and-mutants') ?? '')
  assert.match(clientBlock, /needs:\s*changes/)
  assert.match(clientBlock, /if:\s*needs\.changes\.outputs\.docs_only\s*!=\s*'true'/)
  assert.match(clientBlock, /submodules:\s*false/)
  assert.match(clientBlock, /git submodule update --init --recursive --depth 1/)
  assert.match(clientBlock, /probes\/e2e\/dom-replay\.ts/)
  assert.match(clientBlock, /pnpm test:client:whole/)
  assert.match(clientBlock, /pnpm test:mutants/)

  const pageBlock = withoutComments(blocks.get('dsh-page') ?? '')
  assert.match(pageBlock, /needs:\s*changes/)
  assert.match(pageBlock, /if:\s*needs\.changes\.outputs\.run_dsh_page\s*==\s*'true'/)
  assert.match(pageBlock, /submodules:\s*false/)

  const winBlock = withoutComments(blocks.get('windows') ?? '')
  assert.match(winBlock, /needs:\s*changes/)
  assert.match(winBlock, /if:\s*needs\.changes\.outputs\.run_windows\s*==\s*'true'/)
  assert.match(winBlock, /submodules:\s*false/)
})

test('the dsh-page host install is derived from vendor/MANIFEST.json, not a hand-copied floor', () => {
  const pageBlock = withoutComments(blocks.get('dsh-page') ?? '')
  const install = pageBlock.split('\n').find(line => line.includes('npm install -g') && line.includes('@deepseek-ai/dsh'))
  assert.ok(install, 'dsh-page must install a DSH host')
  assert.match(install, /vendor\/MANIFEST\.json/, 'the installed host must come from the single manifest source')
  assert.match(install, /tag\.replace\(\/\^dsh-v\/, ''\)/, 'the manifest tag becomes the npm version')
  assert.doesNotMatch(install, /@deepseek-ai\/dsh@\d+\./, 'a literal version is a second source that drifts')
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor/MANIFEST.json'), 'utf8')) as { tag: string }
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/package.json'), 'utf8')) as { engines: { dsh: string } }
  const pinned = manifest.tag.replace(/^dsh-v/, '')
  assert.ok(pkg.engines.dsh.includes(pinned), 'the manifest pin must satisfy the pack engines range')
})

test('the change router re-runs the real page job for every dsh-page input', () => {
  const match = /UI_RE='([^']+)'/.exec(source)
  assert.ok(match?.[1], 'the workflow still names its UI path regex')
  const ui = new RegExp(match[1])
  for (const rel of [
    'probes/e2e/dsh-page.ts',
    'probes/e2e/page-replay.ts',
    'probes/e2e/shared.ts',
    'checks/release/page-evidence.ts',
    'checks/release/smoke-run.ts',
    'tests/fixtures/page/session-cache.json',
    'tests/fixtures/page/session.v4.jsonl.zstd',
    'tests/helpers/run.ts',
    'vendor/MANIFEST.json',
  ]) {
    assert.ok(ui.test(rel), `${rel} must trigger the dsh-page job, not silently skip the real-page evidence`)
  }
})

test('every Node canary job redirects NODE_COMPILE_CACHE to runner temp before its first Node tool call', () => {
  const firstNodeToolRe = /^(?:corepack\b|pnpm\b|npm\b|node\b)/
  for (const job of ['keyless', 'client-and-mutants', 'dsh-page']) {
    const steps = jobs.get(job)
    assert.ok(steps, `the workflow has no \`${job}\` job`)
    const redirectAt = indexOf(steps, /^echo "NODE_COMPILE_CACHE=\$\{\{ runner\.temp \}\}\/node-compile-cache" >> "\$GITHUB_ENV"$/)
    const firstNodeAt = indexOf(steps, firstNodeToolRe)
    assert.ok(redirectAt >= 0, `\`${job}\` must inject NODE_COMPILE_CACHE into GITHUB_ENV`)
    assert.ok(firstNodeAt >= 0, `\`${job}\` must run a Node tool step`)
    assert.ok(redirectAt < firstNodeAt, `\`${job}\` must redirect NODE_COMPILE_CACHE before its first corepack/pnpm/npm/node call`)
  }

  const winSteps = jobs.get('windows')
  assert.ok(winSteps, 'the workflow has no `windows` job')
  const winBlock = withoutComments(blocks.get('windows') ?? '')
  const winPwshPattern = new RegExp([
    String.raw`shell:\s*pwsh\n\s+run:\s*`,
    String.raw`Add-Content -Path \$env:GITHUB_ENV `,
    String.raw`-Value "NODE_COMPILE_CACHE=\$\(Join-Path \$env:RUNNER_TEMP 'node-compile-cache'\)"`,
  ].join(''))
  assert.match(
    winBlock,
    winPwshPattern,
    '`windows` must inject NODE_COMPILE_CACHE with pwsh into $env:GITHUB_ENV',
  )
  const winRedirectAt = indexOf(winSteps, /Add-Content -Path \$env:GITHUB_ENV -Value "NODE_COMPILE_CACHE=/)
  const winNodeAt = indexOf(winSteps, /^node checks\/release\/windows-canary\.ts$/)
  assert.ok(winRedirectAt >= 0 && winNodeAt > winRedirectAt, '`windows` must redirect NODE_COMPILE_CACHE before windows-canary.ts')

  const changesBlock = withoutComments(blocks.get('changes') ?? '')
  assert.doesNotMatch(changesBlock, /NODE_COMPILE_CACHE/, '`changes` is pure bash and does not need NODE_COMPILE_CACHE')
  assert.doesNotMatch(changesBlock, /\b(?:corepack|pnpm|npm|node)\b/, '`changes` is expected to stay Node-free')

  for (const body of cacheBodies(source)) {
    assert.doesNotMatch(body, /node-compile-cache|NODE_COMPILE_CACHE/, 'compile cache must not be persisted via actions/cache')
  }

  const stripped = withoutComments(source)
  for (const line of stripped.split('\n').filter(item => item.includes('NODE_COMPILE_CACHE='))) {
    assert.doesNotMatch(line, /NODE_COMPILE_CACHE=(?:\/tmp|\.\.?\/|\$GITHUB_WORKSPACE|\$\{\{ github\.workspace \}\})/,
      `NODE_COMPILE_CACHE must not target /tmp or checkout: ${line.trim()}`)
  }
})

test('tag pushes restore the annotated tag object before verify (checkout makes a lightweight ref)', () => {
  for (const job of ['keyless', 'client-and-mutants', 'dsh-page']) {
    const steps = jobs.get(job)
    assert.ok(steps, `the workflow has no \`${job}\` job`)
    assert.ok(
      indexOf(steps, /git fetch --force origin "refs\/tags\//) >= 0,
      `${job} must fetch the annotated tag object on tag pushes; actions/checkout fetches the sha and makes a lightweight ref`,
    )
  }
})
