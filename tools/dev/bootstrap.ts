#!/usr/bin/env node
/**
 * Fresh-clone bootstrap: one command for the first trustworthy green.
 *
 * It never replaces a missing tool with a silent skip: Node 22 exits, a missing
 * dependency tree installs, a missing pack artifact builds, and a missing
 * vendored Web build builds. `--check` prints the plan without writing.
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { assertSupportedNode } from './require-node.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

/** A labelled command the bootstrap would run. */
export interface BootstrapStep {
  readonly label: string
  readonly command: readonly string[]
}

/** Inputs the bootstrap probes before choosing steps. */
export interface BootstrapState {
  readonly nodeModules: boolean
  readonly packLib: boolean
  readonly vendorWeb: boolean
}

/**
 * Select the ordered bootstrap steps from the current tree state.
 * @param state - existence probes for node_modules, the pack lib, and the vendor Web build
 */
export function selectBootstrapSteps(state: BootstrapState): BootstrapStep[] {
  const steps: BootstrapStep[] = []
  if (!state.nodeModules) steps.push({ label: 'install dependencies', command: ['install', '--frozen-lockfile', '--store-dir=.pnpm-store'] })
  if (!state.packLib) steps.push({ label: 'build the pack', command: ['build:pack'] })
  if (!state.vendorWeb) steps.push({ label: 'build the vendored DSH', command: ['vendor:build'] })
  steps.push({ label: 'fast repository gates', command: ['verify:fast'] })
  return steps
}

/** Probe the three build inputs the bootstrap repairs. */
export function readBootstrapState(root: string = ROOT): BootstrapState {
  return {
    nodeModules: fs.existsSync(path.join(root, 'node_modules')),
    packLib: fs.existsSync(path.join(root, 'packages/bizsim-pack/lib/index.js')),
    vendorWeb: fs.existsSync(path.join(root, 'vendor/dsh/apps/web/dist/index.html')),
  }
}

function main(): void {
  assertSupportedNode()
  const argv = process.argv.slice(2)
  const check = argv.includes('--check')
  const state = readBootstrapState()
  const steps = selectBootstrapSteps(state)
  for (const step of steps) {
    process.stdout.write(`bootstrap: ${check ? 'would ' : ''}${step.label} (\`pnpm ${step.command.join(' ')}\`)\n`)
  }
  if (check) return
  const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  for (const step of steps) {
    const result = spawnSync(pnpm, [...step.command], { cwd: ROOT, stdio: 'inherit', env: process.env })
    if (result.status !== 0) process.exit(result.status ?? 1)
  }
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
