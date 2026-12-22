#!/usr/bin/env node
/**
 * Path-scoped local pre-push router.
 *
 * The full coverage/mutants matrix is the CI and release proof, not the cost of
 * every daily push. The hook selects the narrowest path-scoped local proof for the
 * paths that moved; CI owns the full `verify` + coverage + mutants matrix, and
 * `pnpm verify:ci` (`--full`) opts in locally on demand.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertSupportedNode } from './require-node.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

/** The lane the router selected. */
export type PrePushProfile = 'empty' | 'docs' | 'checks' | 'tests' | 'release' | 'pack' | 'full'

/** One pre-push decision: what to run and why. */
export interface PrePushPlan {
  readonly profile: PrePushProfile
  readonly commands: readonly (readonly string[])[]
  readonly page: boolean
  readonly reasons: readonly string[]
}

const PACK_COMMANDS: readonly (readonly string[])[] = [
  ['verify', '--strict-warnings'],
  ['test:spec'],
  ['test:client:whole'],
]

/**
 * The scaffold shell is copied into every case and, for the recorded-session
 * scenarios, into the committed `workspace.expected/` oracles byte for byte.
 * A template edit therefore invalidates an oracle it does not name, so the pack
 * lane adds the evidence lane that replays those oracles.
 */
const PACK_SCAFFOLD_COMMANDS: readonly (readonly string[])[] = [
  ['verify', '--strict-warnings'],
  ['test:spec'],
  ['test:evidence'],
  ['test:client:whole'],
]

const FULL_LOCAL_COMMANDS: readonly (readonly string[])[] = [
  ['verify', '--strict-warnings'],
  ['test:spec'],
  ['test:checks'],
  ['test:client:whole'],
]

const CI_MATRIX_COMMANDS: readonly (readonly string[])[] = [
  ['verify', '--strict-warnings'],
  ['test:coverage'],
  ['test:mutants'],
  ['test:client:whole'],
  ['test:page'],
]

/**
 * The release lane: the full gate matrix plus the checks-lane suites, and
 * nothing else.
 *
 * `test:coverage` and `test:mutants` measure `packages/bizsim-pack/**` only
 * (`vitest.config.ts` sets the coverage `include` to the pack; `checks/mutants/run.ts`
 * targets pack sources plus one `checks/release/boot-workspace.ts`), and
 * `test:client:whole` assembles the client bundle. None of the three observes a
 * change under `checks/`, `tools/`, or `.github/`, so running them for such a
 * change spends the long tail of the matrix on a path it cannot see.
 *
 * What the release lane keeps is what does observe those paths: `verify
 * --strict-warnings` runs every gate including `pack-artifact` and
 * `pack-install`, and `test:checks` runs the `tests/checks/**` policy suites
 * that cover the judge surface itself.
 */
const RELEASE_COMMANDS: readonly (readonly string[])[] = [
  ['verify', '--strict-warnings'],
  ['test:checks'],
]

const FAST = ['verify:fast'] as const
const DOCS = ['test:docs'] as const
const CHECKS = ['test:checks'] as const
const ALL_TESTS = ['test'] as const

/**
 * Paths whose change can move what a gate, build, or install proof concludes.
 *
 * These keep the whole matrix: they decide which code runs, which dependencies
 * resolve, or which artifact the release claims.
 */
const FULL_PATHS = [
  /^pnpm-lock\.yaml$/,
  /^pnpm-workspace\.yaml$/,
  /^\.npmrc$/,
  /^\.gitmodules$/,
  /^\.gitattributes$/,
  /^tsconfig[^/]*\.json$/,
  /^vitest\.config\.ts$/,
  /^vendor\//,
  /^_dist\//,
  /^tools\/build\//,
  /^checks\/mutants\/run\.ts$/,
  /^checks\/quality\/coverage-gate\.ts$/,
]

/**
 * Paths that decide a release or quality verdict without being measured by the
 * matrix.
 *
 * A change here can move a gate's verdict — that is why the full `verify` and the
 * checks lane still run — but coverage and mutation testing do not observe
 * `checks/`, `tools/`, or `.github/`, so those two steps would only add their
 * fixed cost. `.github/` is here rather than in `FULL_PATHS` for a second
 * reason: a workflow edit used to cost a full local matrix, which priced fixing
 * CI at the same level as shipping a pack change.
 */
const RELEASE_PATHS = [
  /^\.github\//,
  /^checks\/release\//,
  /^checks\/quality\//,
  /^checks\/mutants\//,
  /^tools\/release\//,
]

const PACK_PATH = /^packages\/bizsim-pack\//
const SCAFFOLD_PATH = /^packages\/bizsim-pack\/scaffold\//
const TEST_PATH = /^(?:tests\/(?!checks\/)|snapshots\/)/
const CHECK_PATH = /^(?:checks\/|tools\/(?!build\/|release\/)|probes\/|tests\/checks\/|_backlog\/|openspec\/)/
const DOC_PATH = /^(?:docs\/|AGENTS\.md$|README\.md$|CHARTER\.md$|CONTEXT-MAP\.md$|_backlog\/|openspec\/|.*\.md$)/
const UI_PATH = /^packages\/bizsim-pack\/(?:src\/client\/|src\/cockpit\/|client\/)/

function normalizePaths(paths: readonly string[]): string[] {
  return [...new Set(paths
    .map(raw => raw.trim().replaceAll('\\', '/').replace(/^\.\//, ''))
    .filter(rel => rel !== '' && rel !== '.DS_Store' && !rel.startsWith('runtime/')))]
    .sort((a, b) => a.localeCompare(b))
}

function fullPlan(reasons: readonly string[], page: boolean, profile: 'full' | 'pack' = 'full', commands: readonly (readonly string[])[] = FULL_LOCAL_COMMANDS): PrePushPlan {
  return { profile, commands, page, reasons }
}

/**
 * Select the pre-push lane for a set of changed repository paths.
 *
 * @param changedPaths - repository-relative paths (normalized or not)
 * @param options - `page` forces the DOM geometry check (for a synthetic UI test); `fullMatrix` selects the full CI coverage+mutants matrix
 */
export function selectPrePushPlan(
  changedPaths: readonly string[],
  options: { page?: boolean; packageJsonScriptsOnly?: boolean; fullMatrix?: boolean } = {},
): PrePushPlan {
  const paths = normalizePaths(changedPaths)
  const has = (re: RegExp): boolean => paths.some(rel => re.test(rel))
  const hasAny = (res: readonly RegExp[]): boolean => paths.some(rel => res.some(re => re.test(rel)))
  const page = options.page ?? paths.some(rel => UI_PATH.test(rel))
  if (options.fullMatrix) {
    return fullPlan(['--full CI matrix requested'], false, 'full', CI_MATRIX_COMMANDS)
  }
  if (paths.length === 0) {
    return { profile: 'empty', commands: [FAST], page: false, reasons: ['no changed paths'] }
  }
  const packageJson = paths.includes('package.json')
  const scriptsOnly = packageJson && options.packageJsonScriptsOnly === true

  if (hasAny(FULL_PATHS) || (packageJson && !scriptsOnly)) {
    return fullPlan(['build, vendor, lock, coverage-input, or non-script package.json input moved'], page)
  }
  if (has(PACK_PATH)) {
    if (has(SCAFFOLD_PATH)) {
      return fullPlan(
        ['scaffold shell moved; recorded-session oracles are byte copies of it, so the evidence lane replays them'],
        page,
        'pack',
        PACK_SCAFFOLD_COMMANDS,
      )
    }
    return fullPlan(
      ['pack source moved (fast local proof; coverage & mutants run in CI or pnpm verify:ci)'],
      page,
      'pack',
      PACK_COMMANDS,
    )
  }
  if (hasAny(RELEASE_PATHS)) {
    return {
      profile: 'release',
      commands: RELEASE_COMMANDS,
      page,
      reasons: ['release/quality judge surface or CI wiring moved; coverage and mutants do not observe these paths'],
    }
  }
  if (has(TEST_PATH)) {
    return { profile: 'tests', commands: [FAST, ALL_TESTS], page: false, reasons: ['test or snapshot moved'] }
  }
  if (has(CHECK_PATH) || scriptsOnly) {
    const commands: (readonly string[])[] = [FAST, CHECKS]
    if (has(DOC_PATH)) commands.push(DOCS)
    return {
      profile: 'checks',
      commands,
      page: false,
      reasons: [scriptsOnly ? 'root package.json scripts only' : 'checks/tools/probes moved'],
    }
  }
  if (has(DOC_PATH)) {
    return { profile: 'docs', commands: [FAST, DOCS], page: false, reasons: ['docs/contract prose moved'] }
  }
  return fullPlan(['unrecognized path; fail safe'], page)
}

function gitOut(cwd: string, args: readonly string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

/** Resolve the merge base with the upstream (or a local fallback) for this push. */
export function changedBase(cwd: string = ROOT): string | null {
  try {
    for (const candidate of ['@{u}', 'origin/main', 'main']) {
      try {
        gitOut(cwd, ['rev-parse', '--verify', '--quiet', candidate])
        return gitOut(cwd, ['merge-base', candidate, 'HEAD'])
      } catch {
        /* try the next base */
      }
    }
    gitOut(cwd, ['rev-parse', '--verify', '--quiet', 'HEAD~1'])
    return gitOut(cwd, ['rev-parse', 'HEAD~1'])
  } catch {
    return null
  }
}

/** Read the changed paths from git, or null when git cannot answer (fail safe). */
export function changedPaths(cwd: string = ROOT, base: string | null = changedBase(cwd)): string[] | null {
  try {
    // Rename detection reports only the destination for `--name-only`. Disable
    // it so a rename contributes both its old and its new path to the router.
    const diff = base
      ? gitOut(cwd, ['diff', '--no-renames', '--name-only', `${base}..HEAD`])
      : (() => {
        try {
          return gitOut(cwd, ['diff', '--no-renames', '--name-only', 'HEAD~1'])
        } catch {
          return gitOut(cwd, ['show', '--no-renames', '--name-only', '--pretty=format:', 'HEAD'])
        }
      })()
    // `git status --porcelain --no-renames` likewise prints a renamed file as
    // a deleted old path and an added new path on separate rows.
    const status = gitOut(cwd, ['status', '--porcelain', '--no-renames'])
      .split('\n')
      .filter(Boolean)
      .map(line => line.slice(3).trim())
    return [...diff.split('\n').filter(Boolean), ...status]
  } catch {
    return null
  }
}

/**
 * True only when the root package.json diff is confined to `scripts`.
 * Any dependency/version/engine or pack-contract field keeps the full matrix.
 */
export function packageJsonScriptsOnly(base: string | null, cwd: string = ROOT): boolean {
  if (!base) return false
  try {
    if (gitOut(cwd, ['status', '--porcelain', '--', 'package.json']) !== '') return false
    const read = (ref: string): Record<string, unknown> => JSON.parse(gitOut(cwd, ['show', `${ref}:package.json`])) as Record<string, unknown>
    const strip = (pkg: Record<string, unknown>): Record<string, unknown> => {
      const copy = { ...pkg }
      delete copy.scripts
      return copy
    }
    return isDeepStrictEqual(strip(read(base)), strip(read('HEAD')))
  } catch {
    return false
  }
}

function printPlan(plan: PrePushPlan, count: number): void {
  const commands = [...plan.commands.map(command => command.join(' ')), ...(plan.page ? ['test:page'] : [])]
  process.stdout.write(
    `pre-push: ${plan.profile} profile (${count} changed path(s)); `
    + `${plan.reasons.join('; ')}; commands: ${commands.join(' + ')}\n`,
  )
}

/**
 * Run the selected commands in order; stop at the first failure.
 * @param plan - the selected lane
 * @param cwd - repository root
 */
export function runPlan(plan: PrePushPlan, cwd: string = ROOT): number {
  const commands = [...plan.commands, ...(plan.page ? [['test:page']] : [])]
  for (const command of commands) {
    const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
    const result = spawnSync(pnpm, [...command], { cwd, stdio: 'inherit', env: process.env })
    if (result.status !== 0) return result.status ?? 1
  }
  return 0
}

function main(): void {
  assertSupportedNode()
  const argv = process.argv.slice(2)
  const print = argv.includes('--print') || argv.includes('--dry-run')
  const forceFull = argv.includes('--full')
  const base = forceFull ? null : changedBase()
  const changed = forceFull ? null : changedPaths(ROOT, base)
  const scriptsOnly = changed !== null && changed.includes('package.json') ? packageJsonScriptsOnly(base) : false
  const plan = forceFull || changed === null
    ? fullPlan([forceFull ? '--full CI matrix requested' : 'no git diff answer; fail safe'], false, 'full', CI_MATRIX_COMMANDS)
    : selectPrePushPlan(changed, { packageJsonScriptsOnly: scriptsOnly })
  printPlan(plan, changed?.length ?? 0)
  if (print) return
  const status = runPlan(plan)
  if (status !== 0) process.exit(status)
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
