import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

/**
 * Resolve an installed `dsh` binary from `PATH`, skipping directories,
 * non-executables, and any path inside `excludeRoot` (the checkout itself).
 * Shell functions never enter `process.env.PATH`, so this works identically
 * under bash, zsh, CI, and Windows without shell-specific `type -P` lookups.
 */
export function resolveInstalledDshBin(
  env: NodeJS.ProcessEnv = process.env,
  excludeRoot: string | null = null,
): string | null {
  const rawPath = env.PATH ?? env.Path ?? ''
  if (!rawPath) return null
  const names = process.platform === 'win32' ? ['dsh.cmd', 'dsh.exe', 'dsh'] : ['dsh']
  let realExclude: string | null = null
  if (excludeRoot) {
    try {
      realExclude = fs.realpathSync(excludeRoot)
    } catch {
      realExclude = path.resolve(excludeRoot)
    }
  }
  const insideExclude = (target: string): boolean => {
    if (!realExclude) return false
    let realTarget: string
    try {
      realTarget = fs.realpathSync(target)
    } catch {
      realTarget = path.resolve(target)
    }
    return realTarget === realExclude || realTarget.startsWith(`${realExclude}${path.sep}`)
  }

  for (const dir of rawPath.split(path.delimiter)) {
    if (!dir) continue
    for (const name of names) {
      const candidate = path.resolve(dir, name)
      try {
        const stat = fs.statSync(candidate)
        if (!stat.isFile()) continue
        if (process.platform !== 'win32') fs.accessSync(candidate, fs.constants.X_OK)
        if (insideExclude(candidate)) continue
        return candidate
      } catch {
        // try next PATH entry
      }
    }
  }
  return null
}

/**
 * Create a self-contained Node ESM shim forwarding to `vendor/dsh/apps/cli/src/bin.ts` via `tsx/esm`.
 */
export function createVendorDshWrapper(root: string, tmpDir: string, fileName = 'dsh.mjs'): string {
  const wrapper = path.join(tmpDir, fileName)
  const cli = path.join(root, 'vendor/dsh/apps/cli/src/bin.ts')
  fs.writeFileSync(
    wrapper,
    '#!/usr/bin/env node\n'
    + "import { spawnSync } from 'node:child_process';\n"
    + `const result = spawnSync(process.execPath, ['--import', 'tsx/esm', ${JSON.stringify(cli)}, ...process.argv.slice(2)], { stdio: 'inherit' });\n`
    + 'process.exit(result.status ?? 1);\n',
    'utf8',
  )
  return wrapper
}

/**
 * The release smoke scripts share one child-process runner: cwd defaults to the
 * repository root, output is UTF-8, and the child's V8 coverage is disabled so it
 * cannot merge into the parent's coverage report.
 */
export function makeRunner(root: string): (file: string, args: readonly string[], env?: NodeJS.ProcessEnv, cwd?: string) => string {
  return (file, args, env = {}, cwd = root) => execFileSync(file, [...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 300000,
    env: { ...process.env, NODE_V8_COVERAGE: '', ...env },
  })
}
