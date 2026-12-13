/**
 * Duplicate-code gate (`jscpd`) aligned with `pnpm dup` and `.jscpd.json`.
 *
 * `CHARTER.md` §15 and `docs/engineering/code-discipline.md` cite `pnpm dup` as
 * a structural guard, so the check runs inside `GATE_LIST` rather than staying
 * a standalone script that CI and hooks skip.
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { spawnCommandAsync } from './lib.ts'

/** Directories scanned by `pnpm dup` and the `dup` gate. */
export const DUP_TARGETS = [
  'packages/bizsim-pack/src',
  'packages/bizsim-pack/scripts',
  'checks',
  'tools',
  'probes',
] as const

const JSCPD_CLI = fileURLToPath(new URL('../../node_modules/jscpd/run-jscpd.js', import.meta.url))
const DUP_TIMEOUT_MS = 120_000

interface DupInvocation {
  readonly config: string
  readonly args: readonly string[]
  readonly env: NodeJS.ProcessEnv
}

function buildDupInvocation(root: string, targets: readonly string[], configPath?: string): DupInvocation {
  const config = configPath ?? path.join(root, '.jscpd.json')
  return {
    config,
    args: ['--config', config, ...targets],
    env: { ...process.env, NODE_V8_COVERAGE: '' },
  }
}

/** Convert a raw `jscpd` process outcome into a structured gate output. */
export function formatDupResult(result: {
  readonly status: number | null
  readonly stdout: string
  readonly stderr: string
  readonly error?: Error | undefined
}): { ok: boolean; errors: string[] } {
  if (result.error) return { ok: false, errors: [`jscpd failed to start: ${result.error.message}`] }
  if (result.status === 0) return { ok: true, errors: [] }
  const detail = `${result.stdout}\n${result.stderr}`.trim().split('\n').slice(0, 40).join('\n')
  const exit = result.status === null ? 'signal' : String(result.status)
  return { ok: false, errors: [`jscpd failed (exit ${exit})${detail ? `:\n${detail}` : ''}`] }
}

function missingInputs(targets: readonly string[], config: string): string[] {
  if (!fs.existsSync(config)) return [`missing jscpd config: ${config}`]
  if (targets.length === 0) return ['dup: no target directories supplied']
  return []
}

/** Run `jscpd` synchronously across `targets` using `.jscpd.json`. */
export function checkDup(
  root: string,
  targets: readonly string[] = DUP_TARGETS,
  { configPath }: { configPath?: string } = {},
): { ok: boolean; errors: string[] } {
  const inv = buildDupInvocation(root, targets, configPath)
  const missing = missingInputs(targets, inv.config)
  if (missing.length > 0) return { ok: false, errors: missing }
  const res = spawnSync(process.execPath, [JSCPD_CLI, ...inv.args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: DUP_TIMEOUT_MS,
    env: inv.env,
  })
  return formatDupResult({
    status: res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    error: res.error,
  })
}

/** Asynchronous twin of {@link checkDup} for concurrent `pnpm verify` execution. */
export async function checkDupAsync(
  root: string,
  targets: readonly string[] = DUP_TARGETS,
  { configPath }: { configPath?: string } = {},
): Promise<{ ok: boolean; errors: string[] }> {
  const inv = buildDupInvocation(root, targets, configPath)
  const missing = missingInputs(targets, inv.config)
  if (missing.length > 0) return { ok: false, errors: missing }
  const res = await spawnCommandAsync(process.execPath, [JSCPD_CLI, ...inv.args], {
    cwd: root,
    env: inv.env,
    timeoutMs: DUP_TIMEOUT_MS,
  })
  return formatDupResult(res)
}
