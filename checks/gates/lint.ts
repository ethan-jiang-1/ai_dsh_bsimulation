/**
 * Oxlint runs in a gate, not only in a script.
 *
 * `pnpm lint` was a standalone command: neither `verify`, `verify:fast`, nor CI
 * ran it, so a lint error could sit on `main` while every gate stayed green
 * (it did, in `tests/contracts/cockpit-state-honesty.spec.ts`). The gate spawns
 * the same wrapper the command uses, so the two cannot disagree.
 */
import path from 'node:path'
import { spawnSync } from 'node:child_process'

/** The directories `pnpm lint` owns; the wrapper's own defaults, kept in one place. */
export const LINT_TARGETS = [
  'packages/bizsim-pack/src',
  'packages/bizsim-pack/scripts',
  'checks',
  'tools',
  'probes',
  'snapshots',
  'tests',
] as const

/** One error string from a failed run; exported so the red path is testable. */
export function lintFailure(status: number | null, output: string): string[] {
  const detail = output.trim().split('\n').slice(0, 40).join('\n')
  const exit = status === null ? 'signal' : String(status)
  return [`oxlint failed (exit ${exit})${detail ? `:\n${detail}` : ''}`]
}

export function checkLint(
  root: string,
  targets: readonly string[] = LINT_TARGETS,
): { ok: boolean; errors: string[] } {
  const runner = path.join(root, 'checks/verify/run-oxlint.ts')
  const result = spawnSync(process.execPath, ['--import', 'tsx/esm', runner, ...targets], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 300000,
    env: { ...process.env, NODE_V8_COVERAGE: '' },
  })
  if (result.error) return { ok: false, errors: [`oxlint runner failed to start: ${result.error.message}`] }
  if (result.status === 0) return { ok: true, errors: [] }
  return { ok: false, errors: lintFailure(result.status, result.stderr || result.stdout || '') }
}
