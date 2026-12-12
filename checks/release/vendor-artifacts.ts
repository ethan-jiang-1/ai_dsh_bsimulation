import fs from 'node:fs'
import path from 'node:path'
import { errorMessage, repoRoot } from '../gates/lib.ts'

/**
 * Vendor build-artifact precheck.
 *
 * The vendored DSH tree ships no build output. CI restores those directories
 * from `actions/cache`, and a hand-maintained path list is the only thing
 * keeping the restored tree complete. When that list drifts, a cache hit
 * restores a tree that is missing an entry and the job fails somewhere far
 * downstream.
 *
 * That failure mode is expensive to read because it disguises itself as a
 * quality regression: suites crash on module resolution, coverage is never
 * collected, and the run reports `combined line coverage 7.00% is below 90%`
 * (run 48720831164). An environment gap is reported as a coverage verdict.
 *
 * This check runs before verify/coverage and names the missing entries, so the
 * same gap reads as what it is.
 *
 * The assertion covers all three entry shapes a vendored package can declare,
 * because two past incidents each fell through a gap that only checked one:
 *
 * - BUG-718 — a platform package's `bin/system.node` was absent from the cache.
 * - BUG-720 — `native/system/packages/entry/lib/flock.js` was absent, and
 *   `tools/dev/vendor-build.sh`'s own post-build assertion did not catch it:
 *   that script walks only `packages`, `apps`, and `vendor`, and resolves only
 *   `main` / `exports["."]`, while this package has neither — it exposes
 *   subpath exports (`./flock`, `./landlock-run`).
 */

/** One declared vendored entry that did not land on disk. */
export interface MissingVendorEntry {
  readonly name: string
  readonly dir: string
  readonly entry: string
  /** Why this entry is asserted: a manifest entry, or a platform binary. */
  readonly kind: 'main' | 'subpath' | 'platform-binary'
}

export interface VendorArtifactReport {
  readonly ok: boolean
  readonly missing: readonly MissingVendorEntry[]
  readonly checked: number
  readonly errors: readonly string[]
}

/** Directory names that never hold a workspace package worth asserting. */
const SKIP_DIRS = new Set(['node_modules', 'tests', 'dist', 'lib', 'src', 'docs', 'scripts', 'test'])

/** Packages whose entry is produced by a later, separately gated step. */
const SKIP_PACKAGES = new Set(['@deepseek-ai/dsh-desktop'])

/** Roots walked for workspace packages. `native` is included deliberately. */
const WALK_ROOTS = ['packages', 'apps', 'vendor', 'native'] as const

/**
 * Every `lib/`- or `bin/`-prefixed file a manifest promises.
 *
 * Returns `[entry, kind]` pairs for `main`, `exports["."]`, and every subpath
 * export whose target is a string or has a string `default`. `package.json`
 * itself is not a build output and is skipped.
 */
export function declaredBuildEntries(pkg: unknown): Array<{ entry: string; kind: 'main' | 'subpath' }> {
  if (!pkg || typeof pkg !== 'object') return []
  const rec = pkg as { main?: unknown; exports?: unknown }
  const out: Array<{ entry: string; kind: 'main' | 'subpath' }> = []

  const target = (value: unknown): string | null => {
    if (typeof value === 'string') return value
    if (value && typeof value === 'object') {
      const def = (value as { default?: unknown }).default
      if (typeof def === 'string') return def
    }
    return null
  }
  const buildOutput = (rel: string | null): boolean => {
    if (rel === null) return false
    // Manifest targets may carry a leading `./`; the vendored tree writes both
    // `lib/flock.js` and `./lib/flock.js`, and only the first matched before.
    const normalized = rel.startsWith('./') ? rel.slice(2) : rel
    // A wildcard mapping (`"./lib/*": "./lib/*"`) names no single file, so there
    // is nothing to assert; its presence is the build's business, not this check's.
    if (normalized.includes('*')) return false
    return normalized.startsWith('lib/') || normalized.startsWith('bin/')
  }
  const normalized = (rel: string): string => (rel.startsWith('./') ? rel.slice(2) : rel)

  const main = target(rec.main)
  if (buildOutput(main) && main !== null) out.push({ entry: normalized(main), kind: 'main' })

  if (rec.exports && typeof rec.exports === 'object') {
    for (const [key, value] of Object.entries(rec.exports as Record<string, unknown>)) {
      if (key === './package.json' || key === '.') continue
      const resolved = target(value)
      if (buildOutput(resolved) && resolved !== null) out.push({ entry: normalized(resolved), kind: 'subpath' })
    }
    const dot = target((rec.exports as Record<string, unknown>)['.'])
    if (buildOutput(dot) && dot !== null && !out.some(item => item.entry === normalized(dot))) {
      out.push({ entry: normalized(dot), kind: 'main' })
    }
  }
  return out
}

/**
 * Whether a package is a platform binary package: it ships `bin/` and declares
 * an `os`/`cpu` pair, so its output is a prebuilt `.node` rather than a `lib/`
 * entry the manifest names.
 */
export function isPlatformBinaryPackage(pkg: unknown): boolean {
  if (!pkg || typeof pkg !== 'object') return false
  const rec = pkg as { os?: unknown; cpu?: unknown; files?: unknown }
  if (!Array.isArray(rec.os) || !Array.isArray(rec.cpu)) return false
  return Array.isArray(rec.files) && rec.files.some(item => typeof item === 'string' && item.startsWith('bin/'))
}

/**
 * Whether a platform package targets the machine running the check.
 *
 * A vendored tree carries one binary package per platform and only the matching
 * one is ever built or cached, so asserting the others would report three
 * permanent false reds. An unconstrained package (`os`/`cpu` absent) applies.
 */
export function targetsThisPlatform(
  pkg: unknown,
  { os = process.platform, cpu = process.arch }: { os?: string; cpu?: string } = {},
): boolean {
  if (!pkg || typeof pkg !== 'object') return true
  const rec = pkg as { os?: unknown; cpu?: unknown }
  const matches = (declared: unknown, actual: string): boolean => {
    if (!Array.isArray(declared) || declared.length === 0) return true
    return declared.some(value => typeof value === 'string' && (value === actual || value === 'any'))
  }
  return matches(rec.os, os) && matches(rec.cpu, cpu)
}

/**
 * Every declared vendored entry that is absent from disk.
 *
 * Pure enough to test: it takes a `root` and returns the missing entries rather
 * than printing them.
 */
export function missingVendorEntries(
  root: string = repoRoot(),
  platform: { os?: string; cpu?: string } = {},
): { missing: MissingVendorEntry[]; checked: number } {
  const vendor = path.join(root, 'vendor/dsh')
  const missing: MissingVendorEntry[] = []
  let checked = 0

  const walk = (dir: string): void => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) continue
      const pkgDir = path.join(dir, entry.name)
      const manifest = path.join(pkgDir, 'package.json')
      if (fs.existsSync(manifest)) {
        let pkg: unknown = null
        try {
          pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'))
        } catch {
          pkg = null
        }
        const name = (pkg as { name?: unknown } | null)?.name
        if (typeof name === 'string' && !SKIP_PACKAGES.has(name)) {
          for (const declared of declaredBuildEntries(pkg)) {
            checked += 1
            if (!fs.existsSync(path.join(pkgDir, declared.entry))) {
              missing.push({ name, dir: path.relative(vendor, pkgDir), entry: declared.entry, kind: declared.kind })
            }
          }
          if (isPlatformBinaryPackage(pkg) && targetsThisPlatform(pkg, platform)) {
            // The binary's file name is not declared; assert the directory holds one.
            const binDir = path.join(pkgDir, 'bin')
            const binaries = fs.existsSync(binDir)
              ? fs.readdirSync(binDir).filter(file => file.endsWith('.node'))
              : []
            checked += 1
            if (binaries.length === 0) {
              missing.push({ name, dir: path.relative(vendor, pkgDir), entry: 'bin/*.node', kind: 'platform-binary' })
            }
          }
        }
      }
      walk(pkgDir)
    }
  }

  for (const top of WALK_ROOTS) walk(path.join(vendor, top))
  return { missing, checked }
}

/**
 * The precheck verdict.
 *
 * An empty walk is a failure, not a pass: a vendored tree that yields no
 * assertable entry means the check found nothing to prove.
 */
export function checkVendorArtifacts(root: string = repoRoot()): VendorArtifactReport {
  const vendor = path.join(root, 'vendor/dsh')
  if (!fs.existsSync(vendor)) {
    return {
      ok: false,
      missing: [],
      checked: 0,
      errors: ['vendor/dsh is absent; run `git submodule update --init --recursive`'],
    }
  }

  let missing: MissingVendorEntry[] = []
  let checked = 0
  try {
    ;({ missing, checked } = missingVendorEntries(root))
  } catch (error) {
    return { ok: false, missing: [], checked: 0, errors: [`vendor artifact scan failed: ${errorMessage(error)}`] }
  }

  const errors: string[] = []
  if (checked === 0) {
    errors.push('vendor artifact precheck found no assertable package entry; an empty scan proves nothing')
  }
  for (const entry of missing) {
    errors.push(`vendored build output is missing [${entry.kind}]: ${entry.name} (${entry.dir} -> ${entry.entry})`)
  }
  if (missing.length > 0) {
    errors.push(
      `${missing.length} vendored entry(s) absent — this is an environment gap, not a code regression. `
      + 'Rebuild with `bash tools/dev/vendor-build.sh`, or fix the CI cache path list that restored an incomplete tree.',
    )
  }

  return { ok: errors.length === 0, missing, checked, errors }
}

/** CLI entry: `node checks/release/vendor-artifacts.ts`. */
function main(): number {
  const report = checkVendorArtifacts()
  for (const error of report.errors) process.stderr.write(`FAIL ${error}\n`)
  if (report.ok) {
    process.stdout.write(`vendor-artifacts: PASS (${report.checked} vendored entries present)\n`)
  } else {
    process.stdout.write(`vendor-artifacts: FAIL (${report.missing.length} of ${report.checked} entries missing)\n`)
  }
  return report.ok ? 0 : 1
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(repoRoot(), 'checks/release/vendor-artifacts.ts')) {
  process.exitCode = main()
}
