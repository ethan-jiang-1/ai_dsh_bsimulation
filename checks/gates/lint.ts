/**
 * Oxlint runs in a gate, not only in a script.
 *
 * `pnpm lint` was a standalone command: neither `verify`, `verify:fast`, nor CI
 * ran it, so a lint error could sit on `main` while every gate stayed green
 * (it did, in `tests/contracts/cockpit-state-honesty.spec.ts`). The gate invokes
 * the same Oxlint binary and invocation resolver so the two cannot disagree.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { oxlintCli, resolveOxlintInvocation } from '../verify/run-oxlint.ts'
import { spawnCommandAsync } from './lib.ts'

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

const LINT_TIMEOUT_MS = 300_000
const NATIVE_CONFIG_PREFIX = 'oxlint-native-'

interface OxlintOverrideLike {
  files?: unknown
  jsPlugins?: unknown
  [key: string]: unknown
}

interface OxlintConfigLike {
  $schema?: unknown
  ignorePatterns?: unknown
  overrides?: unknown
  [key: string]: unknown
}

function rebasePattern(pattern: string): string {
  const negated = pattern.startsWith('!')
  const body = (negated ? pattern.slice(1) : pattern).replace(/^\.\//, '')
  const rebased = body.startsWith('**/') ? body : `**/${body}`
  return negated ? `!${rebased}` : rebased
}

/**
 * Derive and cache a native-only Oxlint config (with `typeAware` and all Rust
 * overrides kept, minus slow JS plugins) under `runtime/cache/`.
 */
export function ensureNativeOxlintConfig(root: string): string {
  const sourcePath = path.join(root, '.oxlintrc.json')
  if (!fs.existsSync(sourcePath)) return sourcePath
  const raw = fs.readFileSync(sourcePath, 'utf8')
  const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 8)
  const cacheDir = path.join(root, 'runtime/cache')
  const fileName = `${NATIVE_CONFIG_PREFIX}${hash}.json`
  const targetPath = path.join(cacheDir, fileName)
  if (fs.existsSync(targetPath)) return targetPath

  let parsed: OxlintConfigLike
  try {
    parsed = JSON.parse(raw) as OxlintConfigLike
  } catch {
    return sourcePath
  }
  const ignorePatterns = Array.isArray(parsed.ignorePatterns)
    ? parsed.ignorePatterns.filter((entry): entry is string => typeof entry === 'string').map(rebasePattern)
    : undefined
  const pluginNamespaceOf = (plugin: string): string => {
    const base = plugin.trim().split('/').pop() ?? ''
    if (plugin.startsWith('@') && plugin.includes('/')) return plugin.split('/')[0] ?? ''
    return base.replace(/^eslint-plugin-/, '').replace(/\.[^.]+$/, '')
  }
  const overrides = Array.isArray(parsed.overrides)
    ? parsed.overrides
      .filter((entry): entry is OxlintOverrideLike => Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry))
      .map((entry) => {
        const files = Array.isArray(entry.files)
          ? entry.files.filter((item): item is string => typeof item === 'string').map(rebasePattern)
          : entry.files
        const jsPlugins = Array.isArray(entry.jsPlugins)
          ? entry.jsPlugins.filter((item): item is string => typeof item === 'string')
          : []
        if (jsPlugins.length === 0) {
          return { ...entry, ...(files !== undefined ? { files } : {}) }
        }
        const prefixes = jsPlugins.map(pluginNamespaceOf).filter(Boolean).map(ns => `${ns}/`)
        const { jsPlugins: _dropPlugins, rules: rawRules, ...entryRest } = entry
        const keptRules: Record<string, unknown> = {}
        if (rawRules && typeof rawRules === 'object' && !Array.isArray(rawRules)) {
          for (const [rule, level] of Object.entries(rawRules as Record<string, unknown>)) {
            if (prefixes.some(prefix => rule.startsWith(prefix))) continue
            keptRules[rule] = level
          }
        }
        return {
          ...entryRest,
          ...(files !== undefined ? { files } : {}),
          rules: keptRules,
        }
      })
      .filter((entry) => {
        const rules = (entry as OxlintOverrideLike).rules
        if (!rules || typeof rules !== 'object' || Array.isArray(rules)) return true
        return Object.keys(rules).length > 0
      })
    : undefined
  const { $schema: _dropSchema, ...rest } = parsed
  const nativeConfig: OxlintConfigLike = {
    ...rest,
    ...(ignorePatterns !== undefined ? { ignorePatterns } : {}),
    ...(overrides !== undefined ? { overrides } : {}),
  }

  fs.mkdirSync(cacheDir, { recursive: true })
  for (const entry of fs.readdirSync(cacheDir)) {
    if (entry.startsWith(NATIVE_CONFIG_PREFIX) && entry.endsWith('.json') && entry !== fileName) {
      fs.rmSync(path.join(cacheDir, entry), { force: true })
    }
  }
  fs.writeFileSync(targetPath, `${JSON.stringify(nativeConfig, null, 2)}\n`, 'utf8')
  return targetPath
}

function buildLintInvocation(
  root: string,
  targets: readonly string[],
  nativeOnly: boolean,
): { args: readonly string[]; env: NodeJS.ProcessEnv } {
  const configArgs = nativeOnly ? ['--config', ensureNativeOxlintConfig(root)] : []
  return resolveOxlintInvocation([...configArgs, ...targets], { ...process.env, NODE_V8_COVERAGE: '' })
}

function evaluateLintOutput(result: {
  readonly status: number | null
  readonly stdout: string
  readonly stderr: string
  readonly error?: Error | undefined
}): { ok: boolean; errors: string[] } {
  if (result.error) return { ok: false, errors: [`oxlint failed to start: ${result.error.message}`] }
  if (result.status === 0) return { ok: true, errors: [] }
  return { ok: false, errors: lintFailure(result.status, result.stderr || result.stdout) }
}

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
  const invocation = buildLintInvocation(root, targets, false)
  const result = spawnSync(process.execPath, [oxlintCli, ...invocation.args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: LINT_TIMEOUT_MS,
    env: invocation.env,
  })
  return evaluateLintOutput({
    status: result.status,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
    error: result.error,
  })
}

/** Asynchronous twin of {@link checkLint}; supports native-only mode for `verify:fast`. */
export async function checkLintAsync(
  root: string,
  { targets = LINT_TARGETS, nativeOnly = false }: { targets?: readonly string[]; nativeOnly?: boolean } = {},
): Promise<{ ok: boolean; errors: string[] }> {
  const invocation = buildLintInvocation(root, targets, nativeOnly)
  const result = await spawnCommandAsync(process.execPath, [oxlintCli, ...invocation.args], {
    cwd: root,
    env: invocation.env,
    timeoutMs: LINT_TIMEOUT_MS,
  })
  return evaluateLintOutput(result)
}
