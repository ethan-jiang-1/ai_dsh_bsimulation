#!/usr/bin/env node
/**
 * Path-scoped local pre-push router.
 *
 * The full matrix is the release proof, not the cost of every text edit. The
 * hook selects the narrowest lane that can catch a regression for the paths
 * that actually moved; CI still runs the full `verify` + coverage + mutants
 * matrix, and pack/release/build/vendor changes keep the full local proof.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertSupportedNode } from './require-node.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

/** The lane the router selected. */
export type PrePushProfile = 'empty' | 'docs' | 'checks' | 'tests' | 'pack' | 'full'

/** One pre-push decision: what to run and why. */
export interface PrePushPlan {
  readonly profile: PrePushProfile
  readonly commands: readonly (readonly string[])[]
  readonly page: boolean
  readonly reasons: readonly string[]
}

const FULL_COMMANDS: readonly (readonly string[])[] = [
  ['verify', '--strict-warnings'],
  ['test:coverage'],
  ['test:mutants'],
  ['test:client:whole'],
]

const FAST = ['verify:fast'] as const
const DOCS = ['test:docs'] as const
const CHECKS = ['test:checks'] as const
const ALL_TESTS = ['test'] as const

const FULL_PATHS = [
  /^package\.json$/,
  /^pnpm-lock\.yaml$/,
  /^pnpm-workspace\.yaml$/,
  /^\.npmrc$/,
  /^\.gitmodules$/,
  /^\.gitattributes$/,
  /^tsconfig[^/]*\.json$/,
  /^vitest\.config\.ts$/,
  /^\.github\//,
  /^vendor\//,
  /^_dist\//,
  /^checks\/release\//,
  /^checks\/quality\//,
  /^checks\/mutants\//,
  /^tools\/build\//,
  /^tools\/release\//,
]
const PACK_PATH = /^packages\/bizsim-pack\//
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

function fullPlan(reasons: readonly string[], page: boolean, profile: 'full' | 'pack' = 'full'): PrePushPlan {
  return { profile, commands: FULL_COMMANDS, page, reasons }
}

/**
 * Select the pre-push lane for a set of changed repository paths.
 *
 * @param changedPaths - repository-relative paths (normalized or not)
 * @param options - `page` forces the DOM geometry check (for a synthetic UI test)
 */
export function selectPrePushPlan(
  changedPaths: readonly string[],
  options: { page?: boolean } = {},
): PrePushPlan {
  const paths = normalizePaths(changedPaths)
  if (paths.length === 0) {
    return { profile: 'empty', commands: [FAST], page: false, reasons: ['no changed paths'] }
  }
  const has = (re: RegExp): boolean => paths.some(rel => re.test(rel))
  const hasAny = (res: readonly RegExp[]): boolean => paths.some(rel => res.some(re => re.test(rel)))
  const page = options.page ?? paths.some(rel => UI_PATH.test(rel))

  if (hasAny(FULL_PATHS)) {
    return fullPlan(['build, release, vendor, lock, or quality input moved'], page)
  }
  if (has(PACK_PATH)) {
    return fullPlan(['pack source moved'], page, 'pack')
  }
  if (has(TEST_PATH)) {
    return { profile: 'tests', commands: [FAST, ALL_TESTS], page: false, reasons: ['test or snapshot moved'] }
  }
  if (has(CHECK_PATH)) {
    const commands: (readonly string[])[] = [FAST, CHECKS]
    if (has(DOC_PATH)) commands.push(DOCS)
    return { profile: 'checks', commands, page: false, reasons: ['checks/tools/probes moved'] }
  }
  if (has(DOC_PATH)) {
    return { profile: 'docs', commands: [FAST, DOCS], page: false, reasons: ['docs/contract prose moved'] }
  }
  return fullPlan(['unrecognized path; fail safe'], page)
}

/** Read the changed paths from git, or null when git cannot answer (fail safe). */
export function changedPaths(cwd: string = ROOT): string[] | null {
  const git = (args: readonly string[]): string => execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
  try {
    let base: string | null = null
    for (const candidate of ['@{u}', 'origin/main', 'main']) {
      try {
        git(['rev-parse', '--verify', '--quiet', candidate])
        base = candidate
        break
      } catch {
        /* try the next base */
      }
    }
    const diff = base
      ? git(['diff', '--name-only', `${base}...HEAD`])
      : (() => {
        try {
          return git(['diff', '--name-only', 'HEAD~1'])
        } catch {
          return git(['show', '--name-only', '--pretty=format:', 'HEAD'])
        }
      })()
    const status = git(['status', '--porcelain']).split('\n').filter(Boolean).map((line) => {
      const raw = line.slice(3).trim()
      return raw.includes(' -> ') ? raw.split(' -> ').pop() ?? raw : raw
    })
    return [...diff.split('\n').filter(Boolean), ...status]
  } catch {
    return null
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
  const changed = forceFull ? null : changedPaths()
  const plan = changed === null
    ? fullPlan(['--full or no git answer'], false)
    : selectPrePushPlan(changed)
  printPlan(plan, changed?.length ?? 0)
  if (print) return
  const status = runPlan(plan)
  if (status !== 0) process.exit(status)
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
