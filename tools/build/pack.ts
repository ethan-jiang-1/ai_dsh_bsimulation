#!/usr/bin/env node
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { createRequire, isBuiltin } from 'node:module'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build, type InlineConfig } from 'tsdown'
import { buildClient } from './client.ts'
import { assertSupportedNode } from '../dev/require-node.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DEFAULT_PACK = path.join(ROOT, 'packages/bizsim-pack')
const require = createRequire(path.join(ROOT, 'package.json'))
const DSH_EXTERNAL = /^@deepseek-ai\//
const EXPECTED_LIB_JS = new Set(['index.js', 'bsim-cli.js', 'client.js'])
/** Local build freshness manifest stored inside `lib/`; excluded from npm tarballs. */
export const BUILD_MANIFEST_FILE = '.build-manifest.json'

export interface PackBuildManifest {
  readonly version: 1
  readonly inputsDigest: string
  readonly outputsDigest: string
}

function lstatSafe(filePath: string): fs.Stats | null {
  try {
    return fs.lstatSync(filePath)
  } catch {
    return null
  }
}

function walkRelFiles(
  baseDir: string,
  relPrefix: string,
  predicate: (rel: string) => boolean,
  out: string[],
  symlinks: string[],
): void {
  const dir = relPrefix === '' ? baseDir : path.join(baseDir, relPrefix)
  const dirStat = lstatSafe(dir)
  if (!dirStat) return
  if (dirStat.isSymbolicLink()) {
    symlinks.push(relPrefix)
    return
  }
  if (!dirStat.isDirectory()) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.DS_Store') continue
    const rel = relPrefix === '' ? entry.name : `${relPrefix}/${entry.name}`
    if (entry.isSymbolicLink()) {
      symlinks.push(rel)
    } else if (entry.isDirectory()) {
      walkRelFiles(baseDir, rel, predicate, out, symlinks)
    } else if (entry.isFile() && predicate(rel)) {
      out.push(rel)
    }
  }
}

function digestRelFiles(packDir: string, rels: readonly string[]): string {
  const hash = createHash('sha256')
  for (const rel of [...rels].sort((a, b) => a.localeCompare(b))) {
    hash.update(rel)
    hash.update('\0')
    hash.update(createHash('sha256').update(fs.readFileSync(path.join(packDir, rel))).digest('hex'))
    hash.update('\n')
  }
  return hash.digest('hex')
}

function collectPackInputFiles(packDir: string): { files: string[]; symlinks: string[] } {
  const files: string[] = []
  const symlinks: string[] = []
  walkRelFiles(
    packDir,
    'src',
    rel => (rel.endsWith('.ts') && !rel.startsWith('src/client/')) || rel.endsWith('/ENGINE.md'),
    files,
    symlinks,
  )
  walkRelFiles(packDir, 'scripts', rel => rel.endsWith('.ts') || rel === 'scripts/bsim/cli.mjs', files, symlinks)
  // Exclude package.json so manifest-only edits (checked separately by checkPack) do not falsely invalidate built JS/d.ts.
  for (const single of ['tsconfig.host.json', 'host-env.d.ts']) {
    const stat = lstatSafe(path.join(packDir, single))
    if (!stat) continue
    if (stat.isSymbolicLink()) symlinks.push(single)
    else if (stat.isFile()) files.push(single)
  }
  return { files, symlinks }
}

function collectPackOutputFiles(packDir: string): { files: string[]; symlinks: string[] } {
  const files: string[] = []
  const symlinks: string[] = []
  for (const rel of ['lib/index.js', 'lib/bsim-cli.js', 'lib/client.js']) {
    const stat = lstatSafe(path.join(packDir, rel))
    if (!stat) continue
    if (stat.isSymbolicLink()) symlinks.push(rel)
    else if (stat.isFile()) files.push(rel)
  }
  walkRelFiles(packDir, 'lib/types', rel => rel.endsWith('.d.ts'), files, symlinks)
  return { files, symlinks }
}

/**
 * Compute deterministic SHA-256 digests over host/CLI/dts build inputs and outputs.
 * Rejects symlinked build inputs or outputs instead of skipping or dereferencing them.
 * @param packDir - Path to `packages/bizsim-pack`.
 */
export function computePackBuildManifest(packDir: string): PackBuildManifest {
  const inputs = collectPackInputFiles(packDir)
  const outputs = collectPackOutputFiles(packDir)
  const symlinks = [...inputs.symlinks, ...outputs.symlinks]
  if (symlinks.length > 0) {
    throw new Error(`pack: symlinked build input/output refused (${symlinks.join(', ')})`)
  }
  return {
    version: 1,
    inputsDigest: digestRelFiles(packDir, inputs.files),
    outputsDigest: digestRelFiles(packDir, outputs.files),
  }
}

/**
 * Verify that `lib/.build-manifest.json` exists, is a regular file, and matches live host/CLI/dts inputs and outputs.
 * @param packDir - Path to `packages/bizsim-pack`.
 */
export function verifyPackFreshness(packDir: string): string[] {
  const manifestPath = path.join(packDir, 'lib', BUILD_MANIFEST_FILE)
  const stat = lstatSafe(manifestPath)
  if (!stat) {
    return [`pack: missing lib/${BUILD_MANIFEST_FILE}; run pnpm build:pack`]
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    return [`pack: lib/${BUILD_MANIFEST_FILE} must be a regular file (symlinks refused); run pnpm build:pack`]
  }
  let saved: unknown
  try {
    saved = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    return [`pack: invalid lib/${BUILD_MANIFEST_FILE} (${msg}); run pnpm build:pack`]
  }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
    return [`pack: lib/${BUILD_MANIFEST_FILE} must be a JSON object; run pnpm build:pack`]
  }
  const rec = saved as { version?: unknown; inputsDigest?: unknown; outputsDigest?: unknown }
  if (rec.version !== 1 || typeof rec.inputsDigest !== 'string' || typeof rec.outputsDigest !== 'string') {
    return [`pack: lib/${BUILD_MANIFEST_FILE} has unsupported schema; run pnpm build:pack`]
  }
  let live: PackBuildManifest
  try {
    live = computePackBuildManifest(packDir)
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)]
  }
  const errors: string[] = []
  if (live.inputsDigest !== rec.inputsDigest) {
    errors.push('pack: lib/{index.js,bsim-cli.js,types/**} is stale against host/CLI inputs; run pnpm build:pack')
  }
  if (live.outputsDigest !== rec.outputsDigest) {
    errors.push(`pack: lib/{index.js,bsim-cli.js,client.js,types/**} outputs differ from lib/${BUILD_MANIFEST_FILE}; run pnpm build:pack`)
  }
  return errors
}

interface PackBuildOptions {
  readonly packDir: string
  readonly check: boolean
  /** Suppress the success summary so a lifecycle hook (`prepack --json`) keeps stdout parseable. */
  readonly quiet: boolean
}

function parseArgs(argv: readonly string[]): PackBuildOptions {
  let packDir = DEFAULT_PACK
  let check = false
  let quiet = false
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--') continue
    if (arg === '--check') {
      check = true
      continue
    }
    if (arg === '--quiet') {
      quiet = true
      continue
    }
    if (arg === '--pack-dir') {
      const next = argv[i + 1]
      if (!next || next.startsWith('--')) {
        throw new Error('pack: --pack-dir requires a directory path')
      }
      packDir = path.resolve(next)
      i += 1
      continue
    }
    throw new Error(`pack: unknown argument ${arg}`)
  }
  return { packDir, check, quiet }
}

function cleanBuildOutputs(libDir: string): void {
  // A clean output tree, declarations included: with the declaration build
  // always --force there is no incremental state to keep, and a stale .d.ts
  // from a previous source tree (e.g. a retired engine) would otherwise leak
  // into the tarball and break clean-tree reproducibility.
  fs.mkdirSync(libDir, { recursive: true })
  for (const entry of fs.readdirSync(libDir, { withFileTypes: true })) {
    fs.rmSync(path.join(libDir, entry.name), { recursive: true, force: true })
  }
}

const execFileAsync = promisify(execFile)

async function runTscAsync(args: readonly string[], cwd: string): Promise<void> {
  const tsc = require.resolve('typescript/bin/tsc')
  try {
    await execFileAsync(process.execPath, [tsc, ...args], {
      cwd,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    })
  } catch (error) {
    const detail = error as { stdout?: string; stderr?: string; code?: unknown; message?: string }
    const msg = (detail.stderr || detail.stdout || detail.message || `tsc exited ${String(detail.code)}`).trim()
    throw new Error(msg, { cause: error })
  }
}

function createPackTsconfig(packDir: string): {
  tsconfigPath: string
  isStandalone: boolean
  cleanup: () => void
} {
  const vendorBase = path.resolve(packDir, '../../vendor/dsh/tsconfig.base.json')
  const tsconfigHost = path.join(packDir, 'tsconfig.host.json')
  if (fs.existsSync(vendorBase) && fs.existsSync(tsconfigHost)) {
    return { tsconfigPath: tsconfigHost, isStandalone: false, cleanup: () => {} }
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-pack-dts-'))
  const tmpConfig = path.join(tmpDir, 'tsconfig.host.json')
  fs.writeFileSync(tmpConfig, `${JSON.stringify({
    extends: path.join(ROOT, 'vendor/dsh/tsconfig.base.json'),
    compilerOptions: {
      allowJs: false,
      composite: false,
      incremental: false,
      declarationMap: false,
      emitDeclarationOnly: true,
      rootDir: packDir,
      outDir: path.join(packDir, 'lib/types'),
      typeRoots: [path.join(ROOT, 'node_modules/@types')],
      paths: {},
      types: ['node'],
    },
    include: [
      path.join(packDir, 'host-env.d.ts'),
      path.join(packDir, 'src/**/*.ts'),
      path.join(packDir, 'scripts/**/*.ts'),
    ],
    exclude: [path.join(packDir, 'src/client/**'), path.join(packDir, 'lib/**')],
  }, null, 2)}\n`, 'utf8')
  return {
    tsconfigPath: tmpConfig,
    isStandalone: true,
    cleanup: () => { fs.rmSync(tmpDir, { recursive: true, force: true }) },
  }
}

async function emitDeclarationsAsync(
  packDir: string,
  tsconfigPath: string,
  isStandalone: boolean,
): Promise<void> {
  if (!isStandalone) {
    // Always a fresh declaration program. `tsc -b` incremental emit reuses
    // type objects from the previous program and prints union members in a
    // different order (`2 | 0` vs `0 | 2`), so an incremental build and a
    // clean build of the same tree produce different .d.ts bytes and a
    // different tarball. Reproducible artifacts need the clean answer.
    await runTscAsync(['-b', tsconfigPath, '--force'], packDir)
    return
  }
  await runTscAsync(['-p', tsconfigPath], packDir)
}

function nodeBundleConfig(
  packDir: string,
  name: string,
  entryRel: string,
  tsconfigPath: string,
): InlineConfig {
  return {
    name,
    cwd: packDir,
    config: false,
    tsconfig: tsconfigPath,
    entry: { [name]: path.join(packDir, entryRel) },
    outDir: path.join(packDir, 'lib'),
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    fixedExtension: false,
    dts: false,
    clean: false,
    logLevel: 'warn',
    deps: {
      neverBundle: [DSH_EXTERNAL],
      alwaysBundle: (specifier: string) => !isBuiltin(specifier) && !DSH_EXTERNAL.test(specifier),
    },
  }
}

async function verifyPackOutputs(
  packDir: string,
  { expectedClient }: { expectedClient?: string } = {},
): Promise<void> {
  const libDir = path.join(packDir, 'lib')
  const required = [
    path.join(libDir, 'index.js'),
    path.join(libDir, 'bsim-cli.js'),
    path.join(libDir, 'client.js'),
    path.join(libDir, 'types/src/index.d.ts'),
  ]
  for (const file of required) {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      throw new Error(`pack: missing built artifact ${path.relative(packDir, file)}; run pnpm build:pack`)
    }
  }
  for (const entry of fs.readdirSync(libDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.js') && !EXPECTED_LIB_JS.has(entry.name)) {
      throw new Error(`pack: unexpected JS chunk in lib/: ${entry.name}`)
    }
  }
  const indexText = fs.readFileSync(path.join(libDir, 'index.js'), 'utf8')
  if (/\bexport\s+default\b/.test(indexText)) {
    throw new Error('pack: lib/index.js must not contain a default export (R-008)')
  }
  const resolvedClient = expectedClient ?? await buildClient({ entryFile: path.join(packDir, 'src/client/index.ts') })
  const actualClient = fs.readFileSync(path.join(libDir, 'client.js'), 'utf8')
  if (actualClient !== resolvedClient) {
    throw new Error('pack: lib/client.js is stale against src/client/**; run pnpm build:pack')
  }
  const freshnessErrors = verifyPackFreshness(packDir)
  if (freshnessErrors.length > 0) {
    throw new Error(freshnessErrors.join('; '))
  }
}

/**
 * Compile declaration types (`tsc -b tsconfig.host.json`), single-entry
 * Node ESM bundles (`lib/index.js`, `lib/bsim-cli.js`), and the browser client
 * bundle (`lib/client.js`) for a pack directory.
 * @param options - Optional target pack directory and `--check` verification mode.
 */
export async function buildPack(options: { packDir?: string; check?: boolean } = {}): Promise<void> {
  const packDir = path.resolve(options.packDir ?? DEFAULT_PACK)
  const libDir = path.join(packDir, 'lib')
  if (options.check) {
    await verifyPackOutputs(packDir)
    return
  }
  cleanBuildOutputs(libDir)
  const { tsconfigPath, isStandalone, cleanup } = createPackTsconfig(packDir)
  let clientCode: string
  try {
    [, , , clientCode] = await Promise.all([
      emitDeclarationsAsync(packDir, tsconfigPath, isStandalone),
      build(nodeBundleConfig(packDir, 'index', 'src/index.ts', tsconfigPath)),
      build(nodeBundleConfig(packDir, 'bsim-cli', 'scripts/bsim/cli-main.ts', tsconfigPath)),
      buildClient({ entryFile: path.join(packDir, 'src/client/index.ts') }),
    ])
  } finally {
    cleanup()
  }
  fs.writeFileSync(path.join(libDir, 'client.js'), clientCode, 'utf8')
  const manifest = computePackBuildManifest(packDir)
  fs.writeFileSync(path.join(libDir, BUILD_MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  await verifyPackOutputs(packDir, { expectedClient: clientCode })
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
if (isMain) {
  try {
    assertSupportedNode()
    const opts = parseArgs(process.argv.slice(2))
    await buildPack(opts)
    if (!opts.quiet) {
      process.stdout.write(
        opts.check
          ? `pack: fresh (${path.relative(ROOT, opts.packDir) || '.'}/lib)\n`
          : `pack: built lib/{index.js,bsim-cli.js,client.js,types/**} in ${path.relative(ROOT, opts.packDir) || '.'}\n`,
      )
    }
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error)
    process.stderr.write(`${detail}\n`)
    process.exitCode = 1
  }
}
