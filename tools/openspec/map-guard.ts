#!/usr/bin/env node
/**
 * The archive's doc-map guard (L2 诊断 D5).
 *
 * `openspec:archive` renames a change into `openspec/changes/archive/` and
 * closes its card. The doc maps — `packages/bizsim-pack/src/README.md` and
 * `docs/reference/spec-trace.md` — are the index
 * that makes a new module or requirement findable, and a closeout that adds one
 * without the other leaves the tree red **after** the change is already
 * archived (observed at 7b21e394: four spec failures for three minutes).
 *
 * The guard runs the two map suites before the rename. It is a guard, not a
 * gate: the suites are the detector; this only moves them to the moment the
 * fact is created, where the author still has the context to fix it.
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const DEFAULT_VITEST = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../node_modules/.bin',
  process.platform === 'win32' ? 'vitest.cmd' : 'vitest',
)

/** The two suites that own "every source module and requirement is mapped". */
export const MAP_SUITES: readonly string[] = [
  'tests/contracts/doc-structure.spec.ts',
  'tests/contracts/spec-trace.spec.ts',
]

/** The exact command a plan runs; a test injects a stub with the same shape. */
export interface MapGuardPlan {
  command: string
  args: string[]
  suites: readonly string[]
}

/** What a guard run reports back; the child's own status plus its captured streams. */
export interface MapGuardRunResult {
  status: number | null
  stdout?: string | Buffer | undefined
  stderr?: string | Buffer | undefined
}

/** A child runner (injectable so the refusal path needs no stale repo). */
export type MapGuardRun = (
  command: string,
  args: readonly string[],
  options: { cwd: string; encoding: 'utf8'; shell: boolean; stdio: ['ignore', 'pipe', 'pipe'] },
) => MapGuardRunResult

/** The exact command the guard runs; exported so a test can hold it still. */
export function mapGuardPlan({ vitest = DEFAULT_VITEST, suites = MAP_SUITES }: {
  vitest?: string
  suites?: readonly string[]
} = {}): MapGuardPlan {
  return { command: vitest, args: ['run', '--config', 'vitest.config.ts', '--project', 'node', ...suites], suites }
}

/**
 * Run the map suites against `root` and throw with the failing lines when they
 * are red. `run` is injectable so the refusal path is testable without a repo
 * whose maps are actually stale.
 */
export function assertDocMapsGreen({
  root,
  plan = mapGuardPlan(),
  run = spawnSync,
}: {
  root: string
  plan?: MapGuardPlan
  run?: MapGuardRun
}): MapGuardRunResult {
  if (!root) throw new Error('map guard needs a repository root')
  for (const suite of plan.suites) {
    if (!fs.existsSync(path.join(root, suite))) {
      throw new Error(`cannot archive: the doc-map suite ${suite} is missing; restore it before closing a change`)
    }
  }
  const result = run(plan.command, [...plan.args], {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  if (result.status !== 0) {
    const tail = `${String(result.stdout ?? '')}\n${String(result.stderr ?? '')}`.trim().split('\n').slice(-20).join('\n')
    throw new Error(
      'cannot archive: the doc maps are stale — every new source module and requirement '
      + 'needs its map row in packages/bizsim-pack/src/README.md or docs/reference/spec-trace.md '
      + `(pnpm test:spec)\n${tail}`,
    )
  }
  return result
}
