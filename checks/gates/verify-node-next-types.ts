import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { spawnCommandAsync } from './lib.ts'

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const require = createRequire(import.meta.url)

const PACK_REL = 'packages/bizsim-pack'
const HAS_EXTENSION = /\.[^/.]+$/
const NON_SHIPPED_DECL_EXT = /\.(?:mjs|mts|d\.mts)$/

interface ExportTarget {
  readonly types?: string
  readonly default?: string
}

interface PackageManifest {
  readonly name?: string
  readonly types?: string
  readonly exports?: Readonly<Record<string, ExportTarget | string | null | undefined>>
}

/**
 * Structured result returned by {@link checkNodeNextTypes}.
 */
export interface NodeNextTypesResult {
  readonly ok: boolean
  readonly errors: string[]
}

function isRelativeSpecifier(specifier: string): boolean {
  return specifier === '.' || specifier === '..' || specifier.startsWith('./') || specifier.startsWith('../')
}

function collectDeclarationFiles(dir: string, relBase: string, out: string[]): void {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    const rel = path.posix.join(relBase, entry.name)
    if (entry.isDirectory()) {
      collectDeclarationFiles(full, rel, out)
    } else if (entry.isFile() && /\.(?:d\.ts|d\.mts|d\.cts)$/.test(entry.name)) {
      out.push(rel)
    }
  }
}

/**
 * Scan emitted declaration files under `packages/bizsim-pack/lib/types/` for
 * relative module specifiers missing explicit file extensions (illegal under
 * `moduleResolution: NodeNext`).
 * @param root - Repository root directory to inspect.
 * @returns Human-readable violation lines naming `file:line: specifier`.
 */
export function findExtensionlessDeclarationSpecifiers(root: string = DEFAULT_ROOT): string[] {
  const typesDir = path.join(root, PACK_REL, 'lib/types')
  const files: string[] = []
  collectDeclarationFiles(typesDir, `${PACK_REL}/lib/types`, files)
  files.sort()

  const errors: string[] = []
  for (const rel of files) {
    const abs = path.join(root, rel)
    const sourceText = fs.readFileSync(abs, 'utf8')
    const sf = ts.createSourceFile(abs, sourceText, ts.ScriptTarget.ES2024, true, ts.ScriptKind.TS)

    const checkSpecifier = (specifier: string, node: ts.Node): void => {
      if (!isRelativeSpecifier(specifier)) return
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf))
      if (!HAS_EXTENSION.test(specifier)) {
        errors.push(`${rel}:${line + 1}: extensionless relative declaration specifier ${JSON.stringify(specifier)}`)
        return
      }
      if (rel.endsWith('.d.ts') && NON_SHIPPED_DECL_EXT.test(specifier)) {
        errors.push(`${rel}:${line + 1}: shipped .d.ts references non-shipped declaration specifier ${JSON.stringify(specifier)}`)
      }
    }

    const visit = (node: ts.Node): void => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
        && node.moduleSpecifier
        && ts.isStringLiteral(node.moduleSpecifier)) {
        checkSpecifier(node.moduleSpecifier.text, node.moduleSpecifier)
      } else if (ts.isImportTypeNode(node)
        && ts.isLiteralTypeNode(node.argument)
        && ts.isStringLiteral(node.argument.literal)) {
        checkSpecifier(node.argument.literal.text, node.argument)
      } else if (ts.isModuleDeclaration(node) && ts.isStringLiteral(node.name)) {
        checkSpecifier(node.name.text, node.name)
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }
  return errors
}

function publicTypeSpecifiers(manifest: PackageManifest): string[] {
  if (!manifest.name) return []
  const specifiers = new Set<string>()
  if (manifest.types) specifiers.add(manifest.name)
  for (const [key, target] of Object.entries(manifest.exports ?? {})) {
    if (key.includes('*') || key === './package.json') continue
    if (typeof target !== 'object' || target === null || !target.types) continue
    specifiers.add(key === '.' ? manifest.name : `${manifest.name}/${key.slice(2)}`)
  }
  return [...specifiers].sort()
}

function declarationTargets(manifest: PackageManifest): string[] {
  const targets = new Set<string>()
  if (typeof manifest.types === 'string' && manifest.types.trim() !== '') {
    targets.add(manifest.types)
  }
  for (const [key, target] of Object.entries(manifest.exports ?? {})) {
    if (key.includes('*') || key === './package.json') continue
    if (typeof target === 'object' && target !== null && typeof target.types === 'string' && target.types.trim() !== '') {
      targets.add(target.types)
    }
  }
  return [...targets].sort()
}

function resolveTscBin(): string | null {
  try {
    const tsc = require.resolve('typescript/bin/tsc')
    return fs.existsSync(tsc) ? tsc : null
  } catch {
    return null
  }
}

function linkPackIntoConsumer(packDir: string, pkgName: string, nodeModules: string, root: string): void {
  const linkPath = path.join(nodeModules, ...pkgName.split('/'))
  fs.mkdirSync(path.dirname(linkPath), { recursive: true })
  fs.symlinkSync(packDir, linkPath, 'dir')

  const rootNodeTypes = path.join(root, 'node_modules/@types/node')
  const fallbackNodeTypes = path.join(DEFAULT_ROOT, 'node_modules/@types/node')
  const nodeTypes = fs.existsSync(rootNodeTypes) ? rootNodeTypes : fallbackNodeTypes
  if (fs.existsSync(nodeTypes)) {
    const typesDir = path.join(nodeModules, '@types')
    fs.mkdirSync(typesDir, { recursive: true })
    fs.symlinkSync(nodeTypes, path.join(typesDir, 'node'), 'dir')
    const pnpmScopeModules = path.dirname(path.dirname(fs.realpathSync(nodeTypes)))
    for (const entry of fs.readdirSync(pnpmScopeModules, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue
      const dest = path.join(nodeModules, entry.name)
      if (!fs.existsSync(dest) && (entry.isDirectory() || entry.isSymbolicLink())) {
        fs.symlinkSync(fs.realpathSync(path.join(pnpmScopeModules, entry.name)), dest, 'dir')
      }
    }
  }
}

type PreparedNodeNextTypes =
  | { readonly done: true; readonly result: NodeNextTypesResult }
  | { readonly done: false; readonly tmp: string; readonly tsconfigPath: string; readonly tsc: string; readonly errors: string[] }

function prepareNodeNextTypesConsumer(root: string): PreparedNodeNextTypes {
  const errors: string[] = []
  const packDir = path.join(root, PACK_REL)
  const manifestPath = path.join(packDir, 'package.json')
  if (!fs.existsSync(manifestPath)) {
    return { done: true, result: { ok: false, errors: [`node-next-types: missing ${PACK_REL}/package.json`] } }
  }

  let manifest: PackageManifest
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as PackageManifest
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error)
    return { done: true, result: { ok: false, errors: [`node-next-types: cannot parse ${PACK_REL}/package.json: ${msg}`] } }
  }

  if (!manifest.name) {
    return { done: true, result: { ok: false, errors: [`node-next-types: ${PACK_REL}/package.json missing name`] } }
  }

  const targets = declarationTargets(manifest)
  if (targets.length === 0) {
    return { done: true, result: { ok: false, errors: [`node-next-types: ${PACK_REL}/package.json declares no types output`] } }
  }

  const missingTargets = targets.filter(rel => !fs.existsSync(path.join(packDir, rel)))
  if (missingTargets.length > 0) {
    for (const rel of missingTargets) {
      errors.push(`node-next-types: missing ${PACK_REL}/${rel.replace(/^\.\//, '')}; run pnpm build:pack`)
    }
    return { done: true, result: { ok: false, errors } }
  }

  const extensionErrors = findExtensionlessDeclarationSpecifiers(root)
  if (extensionErrors.length > 0) {
    return { done: true, result: { ok: false, errors: extensionErrors } }
  }

  const specifiers = publicTypeSpecifiers(manifest)
  if (specifiers.length === 0) {
    return { done: true, result: { ok: false, errors: [`node-next-types: ${PACK_REL}/package.json exposes zero public type specifiers`] } }
  }

  const tsc = resolveTscBin()
  if (!tsc) {
    return { done: true, result: { ok: false, errors: ['node-next-types: cannot resolve typescript/bin/tsc'] } }
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-node-next-types-'))
  try {
    const nodeModules = path.join(tmp, 'node_modules')
    fs.mkdirSync(nodeModules, { recursive: true })
    linkPackIntoConsumer(packDir, manifest.name, nodeModules, root)

    fs.writeFileSync(path.join(tmp, 'package.json'), `${JSON.stringify({ type: 'module', private: true }, null, 2)}\n`)
    const tsconfigPath = path.join(tmp, 'tsconfig.json')
    fs.writeFileSync(tsconfigPath, `${JSON.stringify({
      compilerOptions: {
        target: 'es2024',
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        strict: true,
        skipLibCheck: false,
        preserveSymlinks: true,
        noEmit: true,
        types: ['node'],
      },
      include: ['index.ts'],
    }, null, 2)}\n`)

    const importLines = specifiers
      .map((spec, index) => `import * as mod${index} from ${JSON.stringify(spec)};\nvoid mod${index};`)
    if (manifest.name === 'dsh-bizsim-pack') {
      const rootExport = manifest.exports?.['.']
      const rootExportTypes = typeof rootExport === 'object' && rootExport !== null
        && typeof rootExport.types === 'string' && rootExport.types.trim() !== ''
        ? rootExport.types
        : undefined
      const mainTypesRel = rootExportTypes
        ?? (typeof manifest.types === 'string' && manifest.types.trim() !== '' ? manifest.types : undefined)
        ?? targets[0]
        ?? 'lib/types/src/index.d.ts'
      const mainTypesAbs = path.join(packDir, mainTypesRel)
      const mainDts = fs.existsSync(mainTypesAbs) ? fs.readFileSync(mainTypesAbs, 'utf8') : ''
      if (mainDts.includes('BizSimHostConfig') && mainDts.includes('HostContext')) {
        importLines.push(
          'import { name, Config, apply, type BizSimHostConfig, type HostContext } from \'dsh-bizsim-pack\';',
          'void name; void Config; void apply;',
          'const _cfg: BizSimHostConfig = {}; void _cfg;',
          'type _CheckCtx = HostContext;',
          'const _hasCtx = (_c: _CheckCtx | null): boolean => _c !== null; void _hasCtx;',
        )
      }
    }
    fs.writeFileSync(path.join(tmp, 'index.ts'), `${importLines.join('\n')}\n`)
    return { done: false, tmp, tsconfigPath, tsc, errors }
  } catch (error) {
    fs.rmSync(tmp, { recursive: true, force: true })
    throw error
  }
}

function consumerFailureMessage(stdout: string, stderr: string, fallback: string): string {
  const detail = `${stdout}\n${stderr}`.trim() || fallback
  return `node-next-types: NodeNext consumer typecheck failed:\n${detail}`
}

/**
 * Verify that `packages/bizsim-pack` declaration outputs exist, contain zero
 * extensionless relative specifiers, and typecheck cleanly inside a temporary
 * external ESM consumer project configured with `module: NodeNext` and
 * `moduleResolution: NodeNext`.
 * @param root - Repository root directory to inspect.
 * @returns Gate pass/fail status with diagnostic errors.
 */
export function checkNodeNextTypes(root: string = DEFAULT_ROOT): NodeNextTypesResult {
  const prep = prepareNodeNextTypesConsumer(root)
  if (prep.done) return prep.result
  try {
    try {
      execFileSync(process.execPath, [prep.tsc, '-p', prep.tsconfigPath, '--pretty', 'false'], {
        cwd: prep.tmp,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        maxBuffer: 16 * 1024 * 1024,
      })
    } catch (error: unknown) {
      const out = error as { stdout?: string; stderr?: string; message?: string }
      prep.errors.push(consumerFailureMessage(out.stdout ?? '', out.stderr ?? '', out.message ?? 'tsc failed'))
    }
  } finally {
    fs.rmSync(prep.tmp, { recursive: true, force: true })
  }
  return { ok: prep.errors.length === 0, errors: prep.errors }
}

/** Asynchronous twin of {@link checkNodeNextTypes} so `tsc` overlaps with other gates. */
export async function checkNodeNextTypesAsync(root: string = DEFAULT_ROOT): Promise<NodeNextTypesResult> {
  const prep = prepareNodeNextTypesConsumer(root)
  if (prep.done) return prep.result
  try {
    const res = await spawnCommandAsync(
      process.execPath,
      [prep.tsc, '-p', prep.tsconfigPath, '--pretty', 'false'],
      { cwd: prep.tmp },
    )
    if (res.error || res.status !== 0) {
      prep.errors.push(consumerFailureMessage(res.stdout, res.stderr, res.error?.message ?? 'tsc failed'))
    }
  } finally {
    fs.rmSync(prep.tmp, { recursive: true, force: true })
  }
  return { ok: prep.errors.length === 0, errors: prep.errors }
}
