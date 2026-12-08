import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { ROOT, BP } from '../paths.ts'

export { ROOT, BP }
export const CLI = path.join(ROOT, 'packages/bizsim-pack/scripts/bsim/cli.mjs')

/**
 * Fresh run bundle in a temp dir, shaped like a real project workspace:
 * `<root>/project/runs/case-run`. The caller may leave it behind.
 * @param {{ type?: 'quick_review' | 'decision_review' | 'validation' }} [opts]
 * @returns {string}
 */
export function freshRun({ type = 'quick_review' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-fixture-'))
  const workspace = path.join(root, 'project')
  fs.mkdirSync(path.join(workspace, 'runs'), { recursive: true })
  const runDir = path.join(workspace, 'runs', 'case-run')
  initRun({ runDir, bpPath: BP, runType: type })
  return runDir
}

/**
 * The project workspace a run directory belongs to (`runs/case-<slug>`).
 * @param {string} runDir
 * @returns {string}
 */
export function workspaceOf(runDir: string): string {
  const resolved = path.resolve(runDir)
  const parent = path.dirname(resolved)
  return path.basename(parent) === 'runs' ? path.dirname(parent) : parent
}

/**
 * Run the product CLI; never throws, and keeps stderr on success too.
 * @param {string[]} args
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ status: number; stdout: string; stderr: string }}
 */
export function bsim(args: string[], env: Record<string, string | undefined> = {}) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  return {
    status: result.status ?? -1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  }
}

/**
 * Swap DSH_HOME for one call; `undefined` unsets it.
 * @template T
 * @param {string | undefined} home
 * @param {() => T} fn
 * @returns {T}
 */
export function withHome<T>(home: string | undefined, fn: () => T): T {
  const previous = process.env.DSH_HOME
  if (home === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = home
  try {
    return fn()
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
}
