import os from 'node:os'
import path from 'node:path'

const CACHE_DIR_NAME = 'node-compile-cache'

function safeHomedir(homedir: () => string): string {
  try {
    return homedir().trim()
  } catch {
    return ''
  }
}

/**
 * Compute the project-level default `NODE_COMPILE_CACHE` directory without writing anything.
 *
 * Uses `LOCALAPPDATA` on Windows and `XDG_CACHE_HOME` on POSIX, falling back to
 * `<homedir>/.cache/node-compile-cache`, and returns `null` when no base directory is resolvable.
 * @param env - Environment variables to inspect.
 * @param platform - Target platform (`process.platform` by default).
 * @param homedir - Home directory resolver (`os.homedir` by default).
 * @returns Resolved cache directory path, or `null` when unavailable.
 */
export function defaultCompileCacheDir(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  homedir: () => string = os.homedir,
): string | null {
  if (platform === 'win32') {
    const localAppData = env.LOCALAPPDATA?.trim() ?? ''
    if (localAppData) return path.win32.join(localAppData, CACHE_DIR_NAME)
    const home = safeHomedir(homedir)
    return home ? path.win32.join(home, '.cache', CACHE_DIR_NAME) : null
  }
  const xdg = env.XDG_CACHE_HOME?.trim() ?? ''
  if (xdg) return path.posix.join(xdg, CACHE_DIR_NAME)
  const home = safeHomedir(homedir)
  return home ? path.posix.join(home, '.cache', CACHE_DIR_NAME) : null
}

/** Options for {@link withDefaultCompileCache}. */
export interface CompileCacheEnvOptions {
  readonly platform?: NodeJS.Platform
  readonly homedir?: () => string
}

/**
 * Return a shallow copy of `env` with a default `NODE_COMPILE_CACHE` injected
 * only when unset locally. Preserves explicit overrides (including `""`),
 * `NODE_DISABLE_COMPILE_CACHE`, `CI`, and `GITHUB_ACTIONS` untouched.
 * @param env - Base environment variables.
 * @param opts - Optional platform/homedir overrides for deterministic testing.
 * @returns Environment object suitable for `spawnSync`.
 */
export function withDefaultCompileCache(
  env: NodeJS.ProcessEnv = process.env,
  opts: CompileCacheEnvOptions = {},
): NodeJS.ProcessEnv {
  if (
    env.NODE_COMPILE_CACHE !== undefined
    || Boolean(env.NODE_DISABLE_COMPILE_CACHE)
    || Boolean(env.CI)
    || Boolean(env.GITHUB_ACTIONS)
  ) {
    return { ...env }
  }
  const dir = defaultCompileCacheDir(env, opts.platform, opts.homedir)
  return dir ? { ...env, NODE_COMPILE_CACHE: dir } : { ...env }
}
