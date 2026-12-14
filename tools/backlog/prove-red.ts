#!/usr/bin/env node
/**
 * Reproduce a bug card's red→green proof.
 *
 *   node tools/backlog/prove-red.ts <card-id> [--json] [--keep]
 *
 * The card's `## 红绿证据` carries a reverse `diff` of the fix and its
 * `- 永久回归: <file> :: <title>` names the test. This command:
 *   1. requires the touched code paths to be clean and committed at HEAD;
 *   2. creates a throwaway worktree at HEAD;
 *   3. applies the reverse patch and runs the named test — it MUST fail;
 *   4. removes the worktree and runs the same test on the clean tree — it MUST pass.
 *
 * It is the reviewer's check, not a writer: nothing in the main tree changes.
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { formatScalar, repoRoot } from '../../checks/gates/lib.ts'
import { errorMessageOf } from '../lib/errors.ts'
import { permanentRegression, readCard, redGreenEvidence } from './card.ts'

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
      args: ['run', '--config', configPath, '-t', pattern, normalized],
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
  if (red.kind === 'dom-replay') {
    return red.out.includes(title) || /failed|Error/i.test(red.out)
  }
  const counts = vitestCounts(red.out)
  return (counts.failed > 0 || red.out.includes('FAIL') || red.out.includes('×') || red.out.includes('AssertionError'))
    && red.out.includes(title)
}

function linkWorktreeSupport(root: string, worktree: string, needsVendorSymlink: boolean, needsClientBundle = false): void {
  const modules = path.join(root, 'node_modules')
  if (fs.existsSync(modules) && !fs.existsSync(path.join(worktree, 'node_modules'))) {
    fs.symlinkSync(modules, path.join(worktree, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
  }
  if (needsClientBundle) {
    // The page probe boots the built client. `lib/` is generated and gitignored, so
    // a fresh worktree has none; link the built copy rather than rebuilding in it,
    // which keeps the experiment read-only against the main tree.
    const built = path.join(root, 'packages/bizsim-pack/lib')
    const target = path.join(worktree, 'packages/bizsim-pack/lib')
    if (fs.existsSync(built) && !fs.existsSync(target)) {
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

function patchPaths(patch: string): string[] {
  const paths = new Set<string>()
  for (const line of patch.split('\n')) {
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

export function proveRed(root: string, id: string, { keep = false }: { keep?: boolean } = {}): ProveRedResult {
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

  const tmpRoot = path.join(root, 'runtime', 'tmp')
  fs.mkdirSync(tmpRoot, { recursive: true })
  const worktree = fs.mkdtempSync(path.join(tmpRoot, 'prove-red-'))
  fs.rmSync(worktree, { recursive: true, force: true })
  const patchFile = path.join(tmpRoot, `prove-red-${process.pid}.patch`)
  fs.writeFileSync(patchFile, `${evidence.patch}\n`, 'utf8')
  let red: TestRun | null = null
  try {
    const added = run('git', ['worktree', 'add', '--detach', worktree, 'HEAD'], root)
    if (added.status !== 0) throw new Error(`${id}: git worktree add failed: ${added.out}`)
    const runner = selectRunner(worktree, regression.file, regression.title)
    linkWorktreeSupport(root, worktree, runner.needsVendorSymlink, runner.needsClientBundle === true)
    const checked = run('git', ['apply', '--check', patchFile], worktree)
    if (checked.status !== 0) {
      throw new Error(`${id}: the reverse patch does not apply to HEAD: ${checked.out}`)
    }
    const applied = run('git', ['apply', patchFile], worktree)
    if (applied.status !== 0) throw new Error(`${id}: git apply failed: ${applied.out}`)
    red = runTest(worktree, regression.file, regression.title)
    if (red.status === 0) {
      throw new Error(`${id}: the named test passed with the reverse patch applied; it does not bite`)
    }
    if (!matchesFailure(red, regression.title)) {
      throw new Error(`${id}: the failure does not name the permanent regression "${regression.title}": ${red.out}`)
    }
  } finally {
    if (!keep) {
      run('git', ['worktree', 'remove', '--force', worktree], root)
      fs.rmSync(worktree, { recursive: true, force: true })
      run('git', ['worktree', 'prune'], root)
      fs.rmSync(patchFile, { force: true })
    }
  }

  const green = runTest(root, regression.file, regression.title)
  if (green.status !== 0) {
    throw new Error(`${id}: the named test is not green on the clean tree: ${green.out}`)
  }
  if (green.kind === 'vitest') {
    const counts = vitestCounts(green.out)
    if (counts.passed === 0) {
      throw new Error(`${id}: vitest executed 0 passing tests for "${regression.title}": ${green.out}`)
    }
  }
  return {
    ok: true,
    card: id,
    test: { file: regression.file, title: regression.title },
    red: { status: red.status, first: firstFailure(red.out) },
    green: { status: green.status },
    worktree: keep ? worktree : undefined,
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const args = process.argv.slice(2)
  const id = args.find(arg => !arg.startsWith('--'))
  if (!id) {
    process.stderr.write('usage: node tools/backlog/prove-red.ts <card-id> [--json] [--keep]\n')
    process.exit(2)
  }
  try {
    const result = proveRed(repoRoot(), id, {
      keep: args.includes('--keep'),
    })
    if (args.includes('--json')) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    } else {
      process.stdout.write(`prove-red ${id}: RED (${result.red.first || 'named test failed'})\n`)
      process.stdout.write(`prove-red ${id}: GREEN (${result.test.file} :: ${result.test.title})\n`)
      if (result.worktree) process.stdout.write(`prove-red ${id}: worktree ${result.worktree}\n`)
    }
  } catch (error) {
    process.stderr.write(`prove-red: ${errorMessageOf(error)}\n`)
    process.exitCode = 2
  }
}
