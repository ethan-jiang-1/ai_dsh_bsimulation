#!/usr/bin/env node
/**
 * Release preflight for macOS/Linux. Runs the keyless faces and the two
 * simulations in order, fail-fast.
 *
 * Usage:
 *   tsx checks/release/preflight.ts --previous-ref <ref>
 *     [--skip-coverage] [--with-windows] [--with-dist] [--allow-dirty]
 *     [--require-previous-ref] [--list]
 */
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const args = process.argv.slice(2)
const has = (name: string): boolean => args.includes(name)

function flag(name: string): string | null {
  const index = args.indexOf(name)
  return index >= 0 ? (args[index + 1] ?? null) : null
}

const previousRef = flag('--previous-ref')
if (has('--list')) {
  process.stdout.write(
    'preflight steps: page-evidence, verify, test (or coverage), openspec:check, openspec:audit, '
    + 'release:smoke, release:home-canary, release:upgrade-smoke, historical upgrade, '
    + 'optional windows canary, optional export-dist\n',
  )
  process.exit(0)
}
if (has('--require-previous-ref') && !previousRef) {
  throw new Error('--require-previous-ref needs --previous-ref <git-ref>')
}
if (previousRef && !/^[A-Za-z0-9._/-]+$/.test(previousRef)) {
  throw new Error(`invalid --previous-ref: ${previousRef}`)
}

const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
function run(label: string, command: string, commandArgs: readonly string[]): void {
  process.stdout.write(`\n== ${label} ==\n`)
  execFileSync(command, [...commandArgs], {
    cwd: root,
    stdio: 'inherit',
    timeout: 900000,
    env: { ...process.env },
  })
}
function runPnpm(label: string, pnpmArgs: readonly string[]): void {
  run(label, pnpm, pnpmArgs)
}
function git(commandArgs: readonly string[]): string {
  return execFileSync('git', [...commandArgs], { cwd: root, encoding: 'utf8' }).trim()
}

const dirty = git(['status', '--porcelain'])
if (dirty && !has('--allow-dirty')) {
  throw new Error(`working tree is dirty; commit or pass --allow-dirty:\n${dirty}`)
}
if (previousRef) {
  try {
    git(['rev-parse', '--verify', `${previousRef}^{commit}`])
  } catch {
    throw new Error(`--previous-ref does not resolve: ${previousRef}`)
  }
}

const steps: Array<[string, string[]]> = [
  // Page evidence is the L1 face a release claims; refuse to start the long
  // matrix when the recorded observation is missing or stale.
  ['page-evidence', ['release:page-evidence']],
  ['verify', has('--with-dist') ? ['verify', '--strict-warnings'] : ['verify', '--strict-warnings', '--strict-release']],
  ...(has('--skip-coverage') ? [['test', ['test']] as [string, string[]]] : [['test:coverage', ['test:coverage']] as [string, string[]]]),
  ['openspec:check', ['openspec:check']],
  ['openspec:audit', ['openspec:audit']],
  ['release:smoke', ['run', 'release:smoke']],
  ['release:home-canary', ['run', 'release:home-canary']],
  ['release:upgrade-smoke (mechanic)', ['run', 'release:upgrade-smoke']],
]
if (previousRef) {
  steps.push([`release:upgrade-smoke (${previousRef})`, ['run', 'release:upgrade-smoke', '--', '--ref', previousRef]])
} else {
  process.stdout.write('preflight: WARN no --previous-ref; historical upgrade not run\n')
}
if (has('--with-windows')) steps.push(['release:windows-canary (optional)', ['run', 'release:windows-canary']])
if (has('--with-dist')) steps.push(['export-dist', ['export-dist']])

for (const [label, stepArgs] of steps) runPnpm(label, stepArgs)
process.stdout.write(`\npreflight: PASS (${steps.length} steps${previousRef ? `; historical ${previousRef}` : '; no historical ref'})\n`)
if (has('--with-dist')) process.stdout.write('preflight: review _dist/ and commit the generated manual before tagging\n')
