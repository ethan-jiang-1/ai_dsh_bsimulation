#!/usr/bin/env node
/**
 * Fresh-clone bootstrap: one command for the first trustworthy green.
 *
 * It never replaces a missing tool with a silent skip: Node 22 exits, a missing
 * `vendor/dsh` submodule is initialized, vendored dependencies install before the
 * root workspace (so the test tree keeps one React copy), a missing dependency
 * tree installs, a missing pack artifact builds, and a missing vendored Web build
 * builds. `--check` prints the plan without writing.
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { assertSupportedNode } from './require-node.ts'
import { withDefaultCompileCache } from './lib/compile-cache.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

/** A labelled command the bootstrap would run: `command[0]` is the program. */
export interface BootstrapStep {
  readonly label: string
  readonly command: readonly string[]
  /** Extra environment for this step (the vendored install is a CI install). */
  readonly env?: Readonly<Record<string, string>> | undefined
}

/** Inputs the bootstrap probes before choosing steps. */
export interface BootstrapState {
  /** `vendor/dsh` holds the pinned host checkout, not just an empty submodule slot. */
  readonly submodule: boolean
  /** `vendor/dsh/node_modules` exists, so the vendored workspace can build. */
  readonly vendorDeps: boolean
  readonly nodeModules: boolean
  readonly packLib: boolean
  readonly vendorWeb: boolean
}

/**
 * Select the ordered bootstrap steps from the current tree state.
 * @param state - existence probes for the submodule, vendored deps, root deps, the pack lib, and the vendor Web build
 */
export function selectBootstrapSteps(state: BootstrapState): BootstrapStep[] {
  const steps: BootstrapStep[] = []
  // The submodule comes first: the root workspace declares its packages as
  // `workspace:*`, so an install before this step fails on unresolved packages.
  if (!state.submodule) {
    steps.push({ label: 'init the DSH submodule', command: ['git', 'submodule', 'update', '--init', '--recursive'] })
  }
  // Vendored install before the root install: the root install links the vendored
  // packages at the root store, and the reverse order leaves two React copies
  // (BUG-715). A build without this step would repeat the same install inside
  // `tools/dev/vendor-build.sh`.
  if (!state.vendorDeps) {
    steps.push({
      label: 'install vendored DSH dependencies',
      command: ['pnpm', '--dir', 'vendor/dsh', 'install', '--frozen-lockfile', '--pm-on-fail=ignore'],
      env: { CI: 'true' },
    })
  }
  if (!state.nodeModules) {
    steps.push({
      label: 'install dependencies',
      command: ['pnpm', 'install', '--frozen-lockfile', '--store-dir=.pnpm-store'],
    })
  }
  if (!state.packLib) steps.push({ label: 'build the pack', command: ['pnpm', 'build:pack'] })
  if (!state.vendorWeb) steps.push({ label: 'build the vendored DSH', command: ['pnpm', 'vendor:build'] })
  steps.push({ label: 'fast repository gates', command: ['pnpm', 'verify:fast'] })
  return steps
}

/** Probe the build inputs the bootstrap repairs. */
export function readBootstrapState(root: string = ROOT): BootstrapState {
  return {
    submodule: fs.existsSync(path.join(root, 'vendor/dsh/packages')),
    vendorDeps: fs.existsSync(path.join(root, 'vendor/dsh/node_modules')),
    nodeModules: fs.existsSync(path.join(root, 'node_modules')),
    packLib: fs.existsSync(path.join(root, 'packages/bizsim-pack/lib/index.js')),
    vendorWeb: fs.existsSync(path.join(root, 'vendor/dsh/apps/web/dist/index.html')),
  }
}

/** Render the plan the runner would execute; `--check` prints the same lines. */
export function formatBootstrapPlan(steps: readonly BootstrapStep[], { check = false }: { check?: boolean } = {}): string[] {
  return steps.map((step) => {
    const env = step.env ? `${Object.entries(step.env).map(([key, value]) => `${key}=${value}`).join(' ')} ` : ''
    return `bootstrap: ${check ? 'would ' : ''}${step.label} (\`${env}${step.command.join(' ')}\`)`
  })
}

/** Windows runs `pnpm.cmd`; every other program name resolves as-is. */
function executableOf(program: string): string {
  return process.platform === 'win32' && program === 'pnpm' ? 'pnpm.cmd' : program
}

function main(): void {
  assertSupportedNode()
  const argv = process.argv.slice(2)
  const check = argv.includes('--check')
  const state = readBootstrapState()
  const steps = selectBootstrapSteps(state)
  for (const line of formatBootstrapPlan(steps, { check })) process.stdout.write(`${line}\n`)
  if (check) return
  const baseEnv = withDefaultCompileCache(process.env)
  for (const step of steps) {
    const [program, ...args] = step.command
    if (program === undefined) continue
    const result = spawnSync(executableOf(program), args, { cwd: ROOT, stdio: 'inherit', env: { ...baseEnv, ...step.env } })
    if (result.status !== 0) process.exit(result.status ?? 1)
  }
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
