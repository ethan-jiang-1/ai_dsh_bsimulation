#!/usr/bin/env node
/**
 * Reproduce a bug card's red→green proof.
 *
 *   node tools/backlog/prove-red.ts <card-id> [--json] [--keep]
 *   node tools/backlog/prove-red.ts --batch <card-id>... [--json] [--keep] [--write-cards]
 *   node tools/backlog/prove-red.ts --cards-from <file> [--json] [--keep] [--write-cards]
 *
 * The card's `## 红绿证据` carries a reverse `diff` of the fix and its
 * `- 永久回归: <file> :: <title>` names the test. This command:
 *   1. requires the touched code paths to be clean and committed at HEAD;
 *   2. creates a throwaway worktree at HEAD;
 *   3. applies the reverse patch and runs the named test — it MUST fail;
 *   4. removes the worktree and runs the same test on the clean tree — it MUST pass.
 *
 * Default is the reviewer's check: nothing in the main tree changes.
 * `--write-cards` is the opt-in writer for live cards' mutation lines.
 *
 * `--batch` feeds every card through ONE worktree and ONE Vitest instance
 * (watch mode, driven programmatically): the clean tree is every card's GREEN,
 * then identical reverse patches share one apply while each card still runs
 * its own named test for RED. Different patches stay serial and reset between
 * buckets. `--write-cards` writes a per-card mutation line with RED and GREEN.
 * Per-card proof is unchanged; the per-card process and worktree cost is not paid.
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { Writable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { startVitest, type RunnerTask, type Vitest } from 'vitest/node'
import { formatScalar, repoRoot } from '../../checks/gates/lib.ts'
import { errorMessageOf } from '../lib/errors.ts'
import { field, permanentRegression, readCard, redGreenEvidence, section } from './card.ts'

/** One child process: its exit status (-1 when it never started) and merged output. */
export interface RunResult {
  status: number
  out: string
}

/** The test process that owns a `file :: title` regression. */
export interface RunnerSpec {
  kind: 'vitest' | 'dom-replay'
  command: string
  args: string[]
  needsVendorSymlink: boolean
  /** The probe renders the built client bundle, which git does not carry. */
  needsClientBundle?: boolean
}

export interface TestRun extends RunResult {
  kind: RunnerSpec['kind']
}

export interface ProveRedResult {
  ok: true
  card: string
  test: { file: string; title: string }
  red: { status: number; first: string }
  green: { status: number }
  worktree?: string | undefined
}

/** Same per-card result as the single-card proof, produced by the batch entry. */
export interface ProveRedBatchResult {
  ok: true
  cards: ProveRedResult[]
  /** Card ids that shared one reverse-patch apply, in first-seen order. */
  buckets: string[][]
  worktree?: string | undefined
}

/** One card's proof inputs, after validation and before a worktree exists. */
interface ProofTarget {
  id: string
  file: string
  title: string
  patch: string
  touched: string[]
  runner: RunnerSpec
}

function run(command: string, args: readonly string[], cwd: string): RunResult {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: process.env,
    shell: process.platform === 'win32' && /\.cmd$/i.test(command),
  })
  const errorNote = result.error ? `${result.error.message}\n` : ''
  return {
    status: result.status ?? -1,
    out: `${errorNote}${result.stdout}${result.stderr}`.trim(),
  }
}

function normalizeRel(file: unknown): string {
  return formatScalar(file).replaceAll('\\', '/').replace(/^\.\//, '')
}

export function escapeRegex(text: unknown): string {
  return formatScalar(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Resolve which test runner executes `file :: title` so `prove-red` supports
 * Vitest lane suites and single-Chrome `dom-replay.ts --only <view>`
 * regressions without forcing UI fixes back into fake-stub suites.
 *
 * Every lane suite is Vitest since the node:test fork was retired; a `.mjs`
 * target is unsupported rather than silently routed to a runner that no
 * longer exists.
 */
export function selectRunner(root: string, file: string, title: string): RunnerSpec {
  const normalized = normalizeRel(file)
  const pattern = escapeRegex(title)
  if (/\.(?:vitest|spec|e2e|entry|test)\.(?:ts|tsx)$/i.test(normalized)) {
    const binName = process.platform === 'win32' ? 'vitest.cmd' : 'vitest'
    const vitestBin = path.join(root, 'node_modules/.bin', binName)
    const configPath = path.join(root, 'vitest.config.ts')
    return {
      kind: 'vitest',
      command: vitestBin,
      // Pass the repo-relative path: Vitest compares filters textually after
      // realpath'ing its root, so an absolute path through a symlinked tmpdir
      // (macOS `/var` -> `/private/var`) would silently match nothing.
      // `--name=value` is one argv token: a title that starts with `--` must
      // not be parsed as a Vitest option (`-t --title` did that; BUG-924/925).
      args: ['run', '--config', configPath, `--testNamePattern=${pattern}`, normalized],
      needsVendorSymlink: true,
    }
  }
  if (normalized === 'probes/e2e/dom-replay.ts') {
    return {
      kind: 'dom-replay',
      // `tsx`, not bare node: the probe imports types from its geometry module with
      // ordinary import syntax, which Node's type stripping does not erase here.
      command: path.join(root, 'node_modules/.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx'),
      args: [normalized, '--only', title],
      needsVendorSymlink: false,
      needsClientBundle: true,
    }
  }
  throw new Error(`unsupported permanent regression runner for ${file}`)
}

function runTest(root: string, file: string, title: string): TestRun {
  const spec = selectRunner(root, file, title)
  return { ...run(spec.command, spec.args, root), kind: spec.kind }
}

const ANSI_SGR_RE = /\x1b\[[0-9;]*m/g

export function vitestCounts(out: unknown): { passed: number; failed: number; skipped: number } {
  const clean = formatScalar(out).replace(ANSI_SGR_RE, '')
  const line = clean.split('\n').find(row => /^\s*Tests\s+/.test(row)) ?? ''
  const readCount = (label: string): number => {
    const match = line.match(new RegExp(`(\\d+)\\s+${label}\\b`))
    return match ? Number(match[1] ?? 0) : 0
  }
  return {
    passed: readCount('passed'),
    failed: readCount('failed'),
    skipped: readCount('skipped'),
  }
}

export function matchesFailure(red: { kind: RunnerSpec['kind']; out: string }, title: string): boolean {
  const clean = red.out.replace(ANSI_SGR_RE, '')
  const lines = clean.split(/\r?\n/)
  if (red.kind === 'dom-replay') {
    return lines.some(line => line.includes(title) && /\b(?:fail(?:ed|ure)?|error|mismatch|overflow|overlap|assert)\b/i.test(line))
  }
  const counts = vitestCounts(clean)
  if (counts.failed <= 0) return false
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const failedLineRe = new RegExp(`^[ \\t]*(?:×|✖|FAIL\\b).*${escaped}`)
  return lines.some(line => failedLineRe.test(line))
}

export function touchesClientBundle(touched: readonly string[]): boolean {
  return touched.some((file) => {
    const norm = normalizeRel(file)
    return norm.startsWith('packages/bizsim-pack/src/') || norm === 'tools/build/client.ts'
  })
}

function rebuildWorktreeClient(root: string, worktree: string): void {
  const binName = process.platform === 'win32' ? 'tsx.cmd' : 'tsx'
  const worktreeTsx = path.join(worktree, 'node_modules/.bin', binName)
  const rootTsx = path.join(root, 'node_modules/.bin', binName)
  const tsxBin = fs.existsSync(worktreeTsx) ? worktreeTsx : rootTsx
  const worktreeScript = path.join(worktree, 'tools/build/client.ts')
  const rootScript = path.join(root, 'tools/build/client.ts')
  const script = fs.existsSync(worktreeScript) ? worktreeScript : rootScript
  const built = run(tsxBin, [script, '--root', worktree], worktree)
  if (built.status !== 0) {
    throw new Error(`client bundle rebuild failed in proof worktree: ${built.out}`)
  }
}

function linkWorktreeSupport(
  root: string,
  worktree: string,
  needsVendorSymlink: boolean,
  needsClientBundle = false,
  rebuildClientBundle = false,
): void {
  const modules = path.join(root, 'node_modules')
  if (fs.existsSync(modules) && !fs.existsSync(path.join(worktree, 'node_modules'))) {
    fs.symlinkSync(modules, path.join(worktree, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
  }
  if (needsClientBundle) {
    // The page probe boots the built client. `lib/` is generated and gitignored, so
    // a fresh worktree has none. Copy `lib/` when rebuilding client source so sibling
    // artifacts survive and writes stay isolated to the worktree; otherwise symlink read-only.
    const built = path.join(root, 'packages/bizsim-pack/lib')
    const target = path.join(worktree, 'packages/bizsim-pack/lib')
    if (rebuildClientBundle) {
      fs.rmSync(target, { recursive: true, force: true })
      if (fs.existsSync(built)) {
        fs.mkdirSync(path.dirname(target), { recursive: true })
        fs.cpSync(built, target, { recursive: true })
      } else {
        fs.mkdirSync(target, { recursive: true })
      }
    } else if (fs.existsSync(built) && !fs.existsSync(target)) {
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.symlinkSync(built, target, process.platform === 'win32' ? 'junction' : 'dir')
    }
  }
  if (!needsVendorSymlink) return
  const srcVendor = path.join(root, 'vendor/dsh')
  const dstVendor = path.join(worktree, 'vendor/dsh')
  if (!fs.existsSync(srcVendor)) return
  fs.mkdirSync(path.dirname(dstVendor), { recursive: true })
  // `git worktree add` leaves an empty submodule mount dir at `vendor/dsh`; replace
  // only an empty dir in the throwaway worktree so Vitest resolves `vendor/dsh` read-only.
  if (fs.existsSync(dstVendor)) {
    const stat = fs.lstatSync(dstVendor)
    if (stat.isDirectory() && fs.readdirSync(dstVendor).length === 0) {
      fs.rmdirSync(dstVendor)
    } else {
      return
    }
  }
  fs.symlinkSync(srcVendor, dstVendor, process.platform === 'win32' ? 'junction' : 'dir')
}

export function patchPaths(patch: string): string[] {
  const paths = new Set<string>()
  // Only the file-header lines before a hunk are paths. Hunk content can itself
  // start with `-- ` (`--- note` after a removal) and must not become a path.
  let inHunk = false
  for (const line of patch.split('\n')) {
    if (line.startsWith('diff --git ')) { inHunk = false; continue }
    if (line.startsWith('@@')) { inHunk = true; continue }
    if (inHunk) continue
    const match = line.match(/^(?:---|\+\+\+)\s+(?:[ab]\/)?(.+?)\s*$/)
    if (!match) continue
    const value = (match[1] ?? '').trim()
    if (value === '/dev/null' || value === '') continue
    paths.add(value)
  }
  return [...paths]
}

export function firstFailure(out: string): string {
  // GitHub Actions colors the default reporter even when stdout is a pipe, so the
  // failure marker arrives as `\x1b[31m×\x1b[31m`. Strip SGR before the line-start check;
  // `vitestCounts` already does this for the summary line.
  const clean = out.replace(ANSI_SGR_RE, '')
  return clean.split('\n').find(line => /^(?:not ok\b|[✖×]\s)/.test(line.trim()))?.trim() ?? ''
}

/** Validate one card and return its proof inputs; no worktree is touched yet. */
function proofTarget(root: string, id: string): ProofTarget {
  const card = readCard(root, id)
  if (!card) throw new Error(`card not found: ${id}`)
  if (card.pool !== 'bugs') throw new Error(`${id} is not a bug card`)
  const status = card.header.status ?? ''
  if (!['已落修', '已修'].includes(status)) {
    throw new Error(`${id} is ${status}; prove-red runs on 已落修/已修`)
  }
  const regression = permanentRegression(card.text)
  if (!regression) throw new Error(`${id}: 修好判据 needs - 永久回归: <file> :: <title>`)
  if (regression.direct) throw new Error(`${id}: 永久回归 must name a test, not direct:`)
  if (!fs.existsSync(path.join(root, regression.file))) {
    throw new Error(`${id}: permanent regression file does not exist: ${regression.file}`)
  }
  const evidence = redGreenEvidence(card.text)
  if (!evidence) throw new Error(`${id}: missing ## 红绿证据`)
  if (!evidence.patch) throw new Error(`${id}: 红绿证据 needs a fenced diff reverse patch`)
  if (!/^---\s/m.test(evidence.patch) || !/^\+\+\+\s/m.test(evidence.patch)) {
    throw new Error(`${id}: the reverse patch needs ---/+++ headers`)
  }

  const touched = patchPaths(evidence.patch)
  if (touched.length === 0) throw new Error(`${id}: the reverse patch names no files`)
  for (const file of touched) {
    const status = run('git', ['status', '--porcelain', '--untracked-files=no', '--', file], root)
    if (status.status !== 0) throw new Error(`${id}: git status failed for ${file}: ${status.out}`)
    if (status.out.trim() !== '') {
      throw new Error(`${id}: ${file} has uncommitted changes; commit the fix before prove-red`)
    }
  }
  return {
    id,
    file: regression.file,
    title: regression.title,
    patch: evidence.patch,
    touched,
    runner: selectRunner(root, regression.file, regression.title),
  }
}

interface ProofWorktree {
  worktree: string
  tmpRoot: string
}

function addProofWorktree(root: string): ProofWorktree {
  const tmpRoot = path.join(root, 'runtime', 'tmp')
  fs.mkdirSync(tmpRoot, { recursive: true })
  const worktree = fs.mkdtempSync(path.join(tmpRoot, 'prove-red-'))
  fs.rmSync(worktree, { recursive: true, force: true })
  const added = run('git', ['worktree', 'add', '--detach', worktree, 'HEAD'], root)
  if (added.status !== 0) throw new Error(`git worktree add failed: ${added.out}`)
  return { worktree, tmpRoot }
}

function dropProofWorktree(root: string, worktree: string): void {
  run('git', ['worktree', 'remove', '--force', worktree], root)
  fs.rmSync(worktree, { recursive: true, force: true })
  run('git', ['worktree', 'prune'], root)
}

function writePatch(tmpRoot: string, name: string, patch: string): string {
  const file = path.join(tmpRoot, name)
  fs.writeFileSync(file, `${patch}\n`, 'utf8')
  return file
}

/** Group cards whose reverse-patch text is identical; different patches stay separate. */
export function bucketIdenticalPatches(targets: readonly { id: string; patch: string }[]): string[][] {
  const buckets: string[][] = []
  const indexByPatch = new Map<string, number>()
  for (const target of targets) {
    const existing = indexByPatch.get(target.patch)
    if (existing === undefined) {
      indexByPatch.set(target.patch, buckets.length)
      buckets.push([target.id])
    } else {
      buckets[existing]?.push(target.id)
    }
  }
  return buckets
}

function liveCardPath(root: string, id: string): string {
  const card = readCard(root, id)
  if (!card) throw new Error(`card not found: ${id}`)
  if (card.file.includes(`${path.sep}_archive${path.sep}`)) {
    throw new Error(`${id}: --write-cards refuses archived cards`)
  }
  return card.file
}

/** Write an extractBugProveRedNote-valid mutation line onto a live card. */
export function writeProveRedMutation(root: string, id: string): void {
  const file = liveCardPath(root, id)
  const text = fs.readFileSync(file, 'utf8')
  const body = section(text, '红绿证据')
  if (body === null || field(body, '变异') === null) throw new Error(`${id}: ## 红绿证据 needs 变异`)
  // The note validator rejects negative words; an id can contain one (e.g.
  // `...-pending-...`). Use the short BUG-NNN form in that case.
  const candidate = `\`pnpm backlog:prove-red ${id}\` RED GREEN`
  const negative = /\b(pending|failed|todo|tbd|not run|not collected|unverified)\b|未采集|未跑/i
  const mutation = negative.test(candidate)
    ? `\`pnpm backlog:prove-red ${id.split('-').slice(0, 2).join('-')}\` RED GREEN`
    : candidate
  const lines = text.split('\n')
  let inSection = false
  let replaced = false
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? ''
    if (/^##\s+红绿证据\s*$/i.test(line.trim())) { inSection = true; continue }
    if (inSection && /^##\s+/.test(line)) break
    if (inSection && /^[-*][ \t]*变异:/.test(line)) {
      lines[index] = `- 变异: ${mutation}`
      replaced = true
      break
    }
  }
  if (!replaced) throw new Error(`${id}: ## 红绿证据 needs 变异`)
  fs.writeFileSync(file, lines.join('\n'), 'utf8')
}

export function proveRed(root: string, id: string, { keep = false }: { keep?: boolean } = {}): ProveRedResult {
  const target = proofTarget(root, id)
  const { worktree, tmpRoot } = addProofWorktree(root)
  const patchFile = writePatch(tmpRoot, `prove-red-${process.pid}.patch`, target.patch)
  let red: TestRun | null = null
  try {
    const runner = selectRunner(worktree, target.file, target.title)
    const rebuildClient = runner.needsClientBundle === true && touchesClientBundle(target.touched)
    linkWorktreeSupport(root, worktree, runner.needsVendorSymlink || rebuildClient, runner.needsClientBundle === true, rebuildClient)
    const checked = run('git', ['apply', '--check', patchFile], worktree)
    if (checked.status !== 0) {
      throw new Error(`${id}: the reverse patch does not apply to HEAD: ${checked.out}`)
    }
    const applied = run('git', ['apply', patchFile], worktree)
    if (applied.status !== 0) throw new Error(`${id}: git apply failed: ${applied.out}`)
    if (rebuildClient) rebuildWorktreeClient(root, worktree)
    red = runTest(worktree, target.file, target.title)
    if (red.status === 0) {
      throw new Error(`${id}: the named test passed with the reverse patch applied; it does not bite`)
    }
    if (!matchesFailure(red, target.title)) {
      throw new Error(`${id}: the failure does not name the permanent regression "${target.title}": ${red.out}`)
    }
  } finally {
    if (!keep) {
      dropProofWorktree(root, worktree)
      fs.rmSync(patchFile, { force: true })
    }
  }

  const green = runTest(root, target.file, target.title)
  if (green.status !== 0) {
    throw new Error(`${id}: the named test is not green on the clean tree: ${green.out}`)
  }
  if (green.kind === 'vitest') {
    const counts = vitestCounts(green.out)
    if (counts.passed === 0) {
      throw new Error(`${id}: vitest executed 0 passing tests for "${target.title}": ${green.out}`)
    }
  }
  return {
    ok: true,
    card: id,
    test: { file: target.file, title: target.title },
    red: { status: red.status, first: firstFailure(red.out) },
    green: { status: green.status },
    worktree: keep ? worktree : undefined,
  }
}

interface CardTestState {
  name: string
  state: string | undefined
  first: string
}

interface CardState {
  passed: number
  failed: CardTestState[]
}

/** Flatten a file's tasks to `suite suite title` names plus their result state. */
function stateTests(tasks: readonly RunnerTask[], suites: readonly string[] = []): CardTestState[] {
  const found: CardTestState[] = []
  for (const task of tasks) {
    if (task.type === 'test') {
      const message = (task.result?.errors?.[0]?.message ?? '').split('\n')[0]?.trim() ?? ''
      found.push({
        name: [...suites, task.name].join(' '),
        state: task.result?.state,
        first: message ? `× ${task.name} — ${message}` : `× ${task.name}`,
      })
      continue
    }
    found.push(...stateTests(task.tasks, [...suites, task.name]))
  }
  return found
}

function titleState(vitest: Vitest, root: string, target: ProofTarget): CardState {
  const file = vitest.state.getFiles().find((candidate) => {
    const name = candidate.name.replaceAll('\\', '/')
    const rel = path.isAbsolute(name) ? path.relative(root, name).replaceAll('\\', '/') : name
    return normalizeRel(rel) === normalizeRel(target.file)
  })
  if (!file) throw new Error(`vitest reported no results for ${target.file}`)
  const pattern = new RegExp(escapeRegex(target.title))
  const matching = stateTests(file.tasks).filter(test => pattern.test(test.name))
  return {
    passed: matching.filter(test => test.state === 'pass').length,
    failed: matching.filter(test => test.state === 'fail'),
  }
}

interface CleanStateProblem {
  id: string
  problem: string
}

function cleanStateProblems(vitest: Vitest, root: string, targets: readonly ProofTarget[]): CleanStateProblem[] {
  const problems: CleanStateProblem[] = []
  for (const target of targets) {
    const state = titleState(vitest, root, target)
    if (state.failed.length > 0) {
      problems.push({
        id: target.id,
        problem: `the named test is not green on the clean tree: ${state.failed[0]?.first ?? ''}`,
      })
    } else if (state.passed === 0) {
      problems.push({
        id: target.id,
        problem: `vitest executed 0 passing tests for "${target.title}" on the clean tree`,
      })
    }
  }
  return problems
}

function invalidateTouched(vitest: Vitest, worktree: string, touched: readonly string[]): void {
  for (const file of touched) vitest.invalidateFile(path.resolve(worktree, file))
}

/** Return the touched paths to HEAD, including files a reverse patch created. */
function resetTouched(worktree: string, touched: readonly string[]): void {
  run('git', ['checkout', '--', ...touched], worktree)
  // `git checkout --` cannot remove a path the index does not know; a reverse
  // patch of a fix that deleted a file creates one, so clean only these paths.
  run('git', ['clean', '-fdq', '--', ...touched], worktree)
}

/** Collect Vitest's logger output; errors are rethrown from state, not parsed from text. */
function sink(): Writable {
  return new Writable({ write: (_chunk, _encoding, callback) => { callback() } })
}

/**
 * Prove many cards with ONE throwaway worktree and ONE Vitest instance.
 * The clean tree is the GREEN baseline; identical reverse patches share one
 * apply while each card still runs its own named test for RED. Different
 * patches stay serial, reset between buckets, and the clean state is re-checked
 * at the end.
 */
export async function proveRedBatch(
  root: string,
  ids: readonly string[],
  { keep = false, writeCards = false }: { keep?: boolean; writeCards?: boolean } = {},
): Promise<ProveRedBatchResult> {
  if (ids.length === 0) throw new Error('batch prove-red needs at least one card id')
  const targets = [...new Set(ids)].map(id => proofTarget(root, id))
  for (const target of targets) {
    if (target.runner.kind !== 'vitest') {
      throw new Error(`${target.id}: batch prove-red supports Vitest regressions only; run this card singly`)
    }
  }

  const { worktree, tmpRoot } = addProofWorktree(root)
  const patchDir = fs.mkdtempSync(path.join(tmpRoot, 'prove-red-batch-'))
  const buckets = bucketIdenticalPatches(targets)
  const byId = new Map(targets.map(target => [target.id, target]))
  const patchFiles = buckets.map((bucket, index) => {
    const target = byId.get(bucket[0] ?? '')
    if (!target) throw new Error('batch prove-red bucket is empty')
    return writePatch(patchDir, `${index}.patch`, target.patch)
  })
  const failures: string[] = []
  const reds = new Map<string, CardTestState>()
  let vitest: Vitest | undefined
  const previousCwd = process.cwd()
  try {
    linkWorktreeSupport(root, worktree, true, false)
    const files = [...new Set(targets.map(target => target.file))]
    const allTitles = targets.map(target => escapeRegex(target.title)).join('|')
    const quiet = sink()
    // Single-card spawns Vitest with cwd=worktree; the programmatic batch must
    // do the same so tests that read `process.cwd()` observe the reverted tree.
    process.chdir(worktree)
    vitest = await startVitest(
      'test',
      files,
      { root: worktree, watch: true, testNamePattern: allTitles },
      undefined,
      { stdout: quiet, stderr: quiet },
    )
    // Runs are driven explicitly below; Vitest must not add watcher-triggered reruns.
    vitest.watcher.unregisterWatcher()

    const clean = cleanStateProblems(vitest, worktree, targets)
    for (const item of clean) failures.push(`${item.id}: ${item.problem}`)
    const blocked = new Set(clean.map(item => item.id))

    for (const [index, bucket] of buckets.entries()) {
      const runnable = bucket.filter(id => !blocked.has(id))
      if (runnable.length === 0) continue
      const members = runnable.map(id => byId.get(id)).filter((target): target is ProofTarget => Boolean(target))
      const touched = [...new Set(members.flatMap(target => target.touched))]
      try {
        const checked = run('git', ['apply', '--check', patchFiles[index] ?? ''], worktree)
        if (checked.status !== 0) {
          throw new Error(`the reverse patch does not apply to HEAD: ${checked.out}`)
        }
        const applied = run('git', ['apply', patchFiles[index] ?? ''], worktree)
        if (applied.status !== 0) throw new Error(`git apply failed: ${applied.out}`)
        invalidateTouched(vitest, worktree, touched)
        for (const target of members) {
          try {
            vitest.setGlobalTestNamePattern(escapeRegex(target.title))
            await vitest.runTestFiles([target.file], false)
            const state = titleState(vitest, worktree, target)
            if (state.failed.length === 0) {
              throw new Error(state.passed > 0
                ? 'the named test passed with the reverse patch applied; it does not bite'
                : `vitest executed 0 tests for the permanent regression "${target.title}"`)
            }
            reds.set(target.id, state.failed[0] as CardTestState)
          } catch (error) {
            failures.push(`${target.id}: ${errorMessageOf(error)}`)
          }
        }
      } catch (error) {
        for (const id of runnable) failures.push(`${id}: ${errorMessageOf(error)}`)
      } finally {
        // A reset (not `git apply -R`) leaves the worktree at HEAD after any failure.
        resetTouched(worktree, touched)
        invalidateTouched(vitest, worktree, touched)
      }
    }

    vitest.setGlobalTestNamePattern(allTitles)
    await vitest.runTestFiles(files, false)
    for (const item of cleanStateProblems(vitest, worktree, targets)) {
      // One failure per card: a card already blocked at the clean baseline or
      // without a RED result keeps its first problem instead of a duplicate.
      if (blocked.has(item.id) || !reds.has(item.id)) continue
      failures.push(`${item.id}: ${item.problem}`)
    }

    if (failures.length > 0) {
      throw new Error(`prove-red --batch: ${failures.length} of ${targets.length} cards failed:\n${failures.join('\n')}`)
    }
    const cards: ProveRedResult[] = targets.map(target => ({
      ok: true,
      card: target.id,
      test: { file: target.file, title: target.title },
      red: { status: 1, first: reds.get(target.id)?.first ?? 'named test failed' },
      green: { status: 0 },
    }))
    if (writeCards) {
      for (const target of targets) writeProveRedMutation(root, target.id)
    }
    return { ok: true, cards, buckets, worktree: keep ? worktree : undefined }
  } finally {
    if (vitest) await vitest.close()
    process.chdir(previousCwd)
    if (!keep) {
      dropProofWorktree(root, worktree)
      fs.rmSync(patchDir, { recursive: true, force: true })
    }
  }
}

export interface ProveRedCliArgs {
  ids: string[]
  json: boolean
  keep: boolean
  batch: boolean
  writeCards: boolean
}

/** Parse the single and batch forms; `--cards-from` reads one id per line (or whitespace-separated). */
export function parseProveRedArgs(argv: readonly string[]): ProveRedCliArgs {
  const ids: string[] = []
  let json = false
  let keep = false
  let batch = false
  let writeCards = false
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? ''
    if (arg === '--json') json = true
    else if (arg === '--keep') keep = true
    else if (arg === '--batch') batch = true
    else if (arg === '--write-cards') writeCards = true
    else if (arg === '--cards-from') {
      const file = argv[index + 1]
      if (!file) throw new Error('--cards-from needs a file path')
      index += 1
      const text = fs.readFileSync(file, 'utf8')
      for (const line of text.split(/\r?\n/)) {
        const clean = line.replace(/#.*$/, '').trim()
        if (clean) ids.push(...clean.split(/\s+/))
      }
      batch = true
    } else if (arg.startsWith('--')) throw new Error(`unknown option: ${arg}`)
    else ids.push(arg)
  }
  return { ids, json, keep, batch, writeCards }
}

const USAGE = [
  'usage: node tools/backlog/prove-red.ts <card-id> [--json] [--keep] [--write-cards]',
  '       node tools/backlog/prove-red.ts --batch <card-id>... [--json] [--keep] [--write-cards]',
  '       node tools/backlog/prove-red.ts --cards-from <file> [--json] [--keep] [--write-cards]',
].join('\n')

function printCard(result: ProveRedResult): void {
  process.stdout.write(`prove-red ${result.card}: RED (${result.red.first || 'named test failed'})\n`)
  process.stdout.write(`prove-red ${result.card}: GREEN (${result.test.file} :: ${result.test.title})\n`)
  if (result.worktree) process.stdout.write(`prove-red ${result.card}: worktree ${result.worktree}\n`)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  void (async () => {
    try {
      const options = parseProveRedArgs(process.argv.slice(2))
      if (options.ids.length === 0) {
        process.stderr.write(`${USAGE}\n`)
        process.exitCode = 2
        return
      }
      if (options.batch || options.ids.length > 1) {
        const result = await proveRedBatch(repoRoot(), options.ids, {
          keep: options.keep,
          writeCards: options.writeCards,
        })
        // Vitest's reporter sets process.exitCode=1 on each RED run and never
        // resets it when the later clean run passes; the batch outcome is ours.
        process.exitCode = 0
        if (options.json) {
          process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
        } else {
          for (const card of result.cards) printCard(card)
          if (result.worktree) process.stdout.write(`prove-red --batch: worktree ${result.worktree}\n`)
        }
      } else {
        const id = options.ids[0] as string
        const result = proveRed(repoRoot(), id, { keep: options.keep })
        if (options.writeCards) writeProveRedMutation(repoRoot(), id)
        if (options.json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
        else printCard(result)
      }
    } catch (error) {
      process.stderr.write(`prove-red: ${errorMessageOf(error)}\n`)
      process.exitCode = 2
    }
  })()
}
