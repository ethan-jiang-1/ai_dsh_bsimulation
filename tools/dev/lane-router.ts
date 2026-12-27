/**
 * Single path-routing authority for local verification tiers.
 *
 * Consumed by both `tools/dev/pre-push.ts` (push-time proof) and
 * `tools/dev/verify-closeout.ts` (change-closeout proof) so the two entries
 * never drift into conflicting contracts.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { withDefaultCompileCache } from './lib/compile-cache.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

/** The lane the router selected. */
export type PrePushProfile = 'empty' | 'docs' | 'checks' | 'tests' | 'release' | 'pack' | 'full'

/** One routing decision: what to run and why. */
export interface PrePushPlan {
  readonly profile: PrePushProfile
  readonly commands: readonly (readonly string[])[]
  readonly page: boolean
  readonly reasons: readonly string[]
}

export interface PrePushRouteOptions {
  page?: boolean
  packageJsonScriptsOnly?: boolean
  fullMatrix?: boolean
}

export interface CloseoutRouteOptions {
  page?: boolean
  packageJsonScriptsOnly?: boolean
  full?: boolean
}

export interface RunPlanCallbacks {
  cwd?: string
  skipCommand?: (command: readonly string[]) => boolean
  onCommandSkipped?: (command: readonly string[]) => void
  onCommandPassed?: (command: readonly string[]) => void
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

export const CI_MATRIX_COMMANDS: readonly (readonly string[])[] = [
  ['verify', '--strict-warnings'],
  ['test'],
  ['test:mutants'],
  ['test:client:whole'],
  ['test:page'],
]

const CLOSEOUT_FULL_COMMANDS: readonly (readonly string[])[] = [
  ['verify', '--strict-warnings'],
  ['test'],
]

/**
 * The release lane: the full gate matrix plus the checks-lane suites, and
 * nothing else.
 *
 * `test:coverage` and `test:mutants` measure `packages/bizsim-pack/**` only
 * (`vitest.config.ts` sets the coverage `include` to the pack; `checks/mutants/run.ts`
 * targets pack sources plus one `checks/release/boot-workspace.ts`), and
 * `test:client:whole` assembles the client bundle. None of the three observes a
 * change under `checks/`, `tools/`, or `.github/`.
 */
const RELEASE_COMMANDS: readonly (readonly string[])[] = [
  ['verify', '--strict-warnings'],
  ['test:checks'],
]

const FAST = ['verify:fast'] as const
const DOCS = ['test:docs'] as const
const CHECKS = ['test:checks'] as const
const ALL_TESTS = ['test'] as const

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

const RELEASE_PATHS = [
  /^\.github\//,
  /^checks\/release\//,
  /^checks\/quality\//,
  /^checks\/mutants\//,
  /^tools\/release\//,
]

const PACK_PATH = /^packages\/bizsim-pack\//
const SCAFFOLD_PATH = /^packages\/bizsim-pack\/scaffold\//
const EVIDENCE_PATH = /^tests\/evidence\//
const TEST_PATH = /^(?:tests\/(?!checks\/)|snapshots\/)/
const CHECK_PATH = /^(?:checks\/|tools\/(?!build\/|release\/)|probes\/|tests\/checks\/|_backlog\/|openspec\/)/
const DOC_PATH = /^(?:docs\/|AGENTS\.md$|README\.md$|CHARTER\.md$|CONTEXT-MAP\.md$|_backlog\/|openspec\/|.*\.md$)/
const UI_PATH = /^packages\/bizsim-pack\/(?:src\/client\/|src\/cockpit\/|client\/)/

export function normalizePaths(paths: readonly string[]): string[] {
  return [...new Set(paths
    .map(raw => raw.trim().replaceAll('\\', '/').replace(/^\.\//, ''))
    .filter(rel => rel !== '' && rel !== '.DS_Store' && !rel.startsWith('runtime/')))]
    .sort((a, b) => a.localeCompare(b))
}

export function makePlan(
  reasons: readonly string[],
  page: boolean,
  profile: PrePushProfile,
  commands: readonly (readonly string[])[],
): PrePushPlan {
  return { profile, commands, page, reasons }
}

interface RouteContext {
  readonly paths: string[]
  readonly has: (re: RegExp) => boolean
  readonly hasAny: (res: readonly RegExp[]) => boolean
  readonly page: boolean
  readonly packageJson: boolean
  readonly scriptsOnly: boolean
}

function buildRouteContext(
  pathsInput: readonly string[],
  options: { page?: boolean; packageJsonScriptsOnly?: boolean },
): RouteContext {
  const paths = normalizePaths(pathsInput)
  const packageJson = paths.includes('package.json')
  return {
    paths,
    has: (re: RegExp) => paths.some(rel => re.test(rel)),
    hasAny: (res: readonly RegExp[]) => paths.some(rel => res.some(re => re.test(rel))),
    page: options.page ?? paths.some(rel => UI_PATH.test(rel)),
    packageJson,
    scriptsOnly: packageJson && options.packageJsonScriptsOnly === true,
  }
}

function routeNonPackTail(
  ctx: RouteContext,
  fullCommands: readonly (readonly string[])[],
  releasePage: boolean,
  fullPage: boolean,
): PrePushPlan {
  if (ctx.hasAny(RELEASE_PATHS)) {
    return makePlan(
      ['release/quality judge surface or CI wiring moved; coverage and mutants do not observe these paths'],
      releasePage,
      'release',
      RELEASE_COMMANDS,
    )
  }
  if (ctx.has(TEST_PATH)) {
    return makePlan(['test or snapshot moved'], false, 'tests', [FAST, ALL_TESTS])
  }
  if (ctx.has(CHECK_PATH) || ctx.scriptsOnly) {
    const commands: (readonly string[])[] = [FAST, CHECKS]
    if (ctx.has(DOC_PATH)) commands.push(DOCS)
    return makePlan(
      [ctx.scriptsOnly ? 'root package.json scripts only' : 'checks/tools/probes moved'],
      false,
      'checks',
      commands,
    )
  }
  if (ctx.has(DOC_PATH)) {
    return makePlan(['docs/contract prose moved'], false, 'docs', [FAST, DOCS])
  }
  return makePlan(['unrecognized path; fail safe'], fullPage, 'full', fullCommands)
}

/**
 * Select the pre-push lane for a set of changed repository paths.
 */
export function selectPrePushPlan(
  pathsInput: readonly string[],
  options: PrePushRouteOptions = {},
): PrePushPlan {
  const ctx = buildRouteContext(pathsInput, options)
  if (options.fullMatrix) {
    return makePlan(['--full CI matrix requested'], false, 'full', CI_MATRIX_COMMANDS)
  }
  if (ctx.paths.length === 0) {
    return makePlan(['no changed paths'], false, 'empty', [FAST])
  }
  if (ctx.hasAny(FULL_PATHS) || (ctx.packageJson && !ctx.scriptsOnly)) {
    return makePlan(['build, vendor, lock, coverage-input, or non-script package.json input moved'], ctx.page, 'full', FULL_LOCAL_COMMANDS)
  }
  if (ctx.has(PACK_PATH)) {
    if (ctx.has(SCAFFOLD_PATH)) {
      return makePlan(
        ['scaffold shell moved; recorded-session oracles are byte copies of it, so the evidence lane replays them'],
        ctx.page,
        'pack',
        PACK_SCAFFOLD_COMMANDS,
      )
    }
    return makePlan(
      ['pack source moved (fast local proof; full test & mutants run in CI or pnpm verify:ci)'],
      ctx.page,
      'pack',
      PACK_COMMANDS,
    )
  }
  return routeNonPackTail(ctx, FULL_LOCAL_COMMANDS, ctx.page, ctx.page)
}

/**
 * Select the change-closeout lane for a set of changed repository paths.
 *
 * Unlike the old hardcoded `verify && test:coverage`, daily closeout charges
 * only for the surfaces that moved:
 * - `empty` / `docs` -> `verify:fast` + `test:docs`
 * - `checks` -> `verify:fast` + `test:checks` (+ `test:docs` when prose moved)
 * - `tests` -> `verify:fast` + `test`
 * - `release` -> `verify --strict-warnings` + `test:checks`
 * - `pack` -> `verify --strict-warnings` + `test:spec` + `test:e2e`
 *   (no duplicate `test:entry` tarball install; `pack-install` inside `verify`
 *   owns install proof during closeout, while `test` / `test:coverage` keep it)
 * - `full` (`--full` or build/vendor/lock/vitest/tsconfig/non-script package.json/unknown)
 *   -> `verify --strict-warnings` + `test`.
 */
export function selectCloseoutPlan(
  pathsInput: readonly string[],
  options: CloseoutRouteOptions = {},
): PrePushPlan {
  const ctx = buildRouteContext(pathsInput, options)
  if (options.full) {
    return makePlan(['--full closeout matrix requested'], false, 'full', CLOSEOUT_FULL_COMMANDS)
  }
  if (ctx.paths.length === 0) {
    return makePlan(['no changed paths'], false, 'empty', [FAST, DOCS])
  }
  if (ctx.hasAny(FULL_PATHS) || (ctx.packageJson && !ctx.scriptsOnly)) {
    return makePlan(
      ['build, vendor, lock, coverage-input, or non-script package.json input moved'],
      false,
      'full',
      CLOSEOUT_FULL_COMMANDS,
    )
  }
  if (ctx.has(PACK_PATH)) {
    const commands: (readonly string[])[] = [
      ['verify', '--strict-warnings'],
      ['test:spec'],
      ['test:e2e'],
    ]
    const reasons = ['pack source moved (verify covers pack-install; no duplicate test:entry tarball install)']
    if (ctx.has(SCAFFOLD_PATH) || ctx.has(EVIDENCE_PATH)) {
      commands.push(['test:evidence'])
      reasons.push('scaffold/evidence moved; replay recorded-session oracles')
    }
    if (ctx.has(CHECK_PATH) || ctx.hasAny(RELEASE_PATHS) || ctx.scriptsOnly) {
      commands.push(CHECKS)
      reasons.push('checks/tools/release surface also moved')
    }
    if (ctx.page) {
      commands.push(['test:client:whole'])
      reasons.push('UI surface moved; add whole-client and DOM geometry check')
    }
    return makePlan(reasons, ctx.page, 'pack', commands)
  }
  return routeNonPackTail(ctx, CLOSEOUT_FULL_COMMANDS, false, false)
}

/** Format one concise summary line for a routed verification plan. */
export function printPlanLine(prefix: string, plan: PrePushPlan, count: number): void {
  const commands = [...plan.commands.map(command => command.join(' ')), ...(plan.page ? ['test:page'] : [])]
  process.stdout.write(
    `${prefix}: ${plan.profile} profile (${count} changed path(s)); `
    + `${plan.reasons.join('; ')}; commands: ${commands.join(' + ')}\n`,
  )
}

function gitOutRaw(cwd: string, args: readonly string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function gitOut(cwd: string, args: readonly string[]): string {
  return gitOutRaw(cwd, args).trim()
}

/** Resolve the merge base with the upstream (or a local fallback). */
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
    const diff = base
      ? gitOut(cwd, ['diff', '--no-renames', '--name-only', `${base}..HEAD`])
      : (() => {
        try {
          return gitOut(cwd, ['diff', '--no-renames', '--name-only', 'HEAD~1'])
        } catch {
          return gitOut(cwd, ['show', '--no-renames', '--name-only', '--pretty=format:', 'HEAD'])
        }
      })()
    const status = gitOutRaw(cwd, ['status', '--porcelain', '--no-renames'])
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

/** Run the selected commands in order; stop at the first failure. */
export function runPlan(plan: PrePushPlan, opts: RunPlanCallbacks | string = ROOT): number {
  const callbacks: RunPlanCallbacks = typeof opts === 'string' ? { cwd: opts } : opts
  const cwd = callbacks.cwd ?? ROOT
  const commands = [...plan.commands, ...(plan.page ? [['test:page']] : [])]
  const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  const env = withDefaultCompileCache(process.env)
  for (const command of commands) {
    if (callbacks.skipCommand?.(command)) {
      callbacks.onCommandSkipped?.(command)
      continue
    }
    const result = spawnSync(pnpm, [...command], { cwd, stdio: 'inherit', env })
    if (result.status !== 0) return result.status ?? 1
    callbacks.onCommandPassed?.(command)
  }
  return 0
}
