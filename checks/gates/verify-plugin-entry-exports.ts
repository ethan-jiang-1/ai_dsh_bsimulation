import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { errorMessage, repoRoot } from './lib.ts'
import { parseTsSourceFile } from './ts-ast.ts'

export const PLUGIN_ENTRY_EXISTING_BASELINE = 'checks/quality/plugin-entry-exports.baseline.json'

const LOADER_FIELDS = new Set(['name', 'inject', 'Config', 'apply'])

export interface RuntimeValueExport {
  name: string
  line: number
  isClass: boolean
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node)?.some(m => m.kind === kind) ?? false)
}

function bindingNames(name: ts.BindingName): string[] {
  if (ts.isIdentifier(name)) return [name.text]
  return name.elements.flatMap(el => (ts.isOmittedExpression(el) ? [] : bindingNames(el.name)))
}

function lineOf(node: ts.Node, sourceFile: ts.SourceFile): number {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
}

const CORDIS_MODULES = new Set(['cordis', '@deepseek-ai/cordis'])

function collectAllowedBaseBindings(sourceFile: ts.SourceFile): {
  serviceNames: Set<string>
  serviceNamespaces: Set<string>
  shadowedError: boolean
} {
  const serviceNames = new Set<string>()
  const serviceNamespaces = new Set<string>()
  let shadowedError = false
  for (const stmt of sourceFile.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier) && stmt.importClause) {
      const fromCordis = CORDIS_MODULES.has(stmt.moduleSpecifier.text)
      if (stmt.importClause.name?.text === 'Error') shadowedError = true
      const named = stmt.importClause.namedBindings
      if (named && ts.isNamespaceImport(named)) {
        if (fromCordis) serviceNamespaces.add(named.name.text)
        if (named.name.text === 'Error') shadowedError = true
      } else if (named && ts.isNamedImports(named)) {
        for (const el of named.elements) {
          const imported = (el.propertyName ?? el.name).text
          const local = el.name.text
          if (local === 'Error') shadowedError = true
          if (fromCordis && imported === 'Service') serviceNames.add(local)
        }
      }
    } else if (ts.isClassDeclaration(stmt) && stmt.name?.text === 'Error') {
      shadowedError = true
    } else if (ts.isFunctionDeclaration(stmt) && stmt.name?.text === 'Error') {
      shadowedError = true
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (bindingNames(decl.name).includes('Error')) shadowedError = true
      }
    }
  }
  return { serviceNames, serviceNamespaces, shadowedError }
}

function isAllowedHeritageBase(
  expr: ts.Expression,
  allowed: ReturnType<typeof collectAllowedBaseBindings>,
): boolean {
  if (ts.isIdentifier(expr)) {
    if (expr.text === 'Error') return !allowed.shadowedError
    return allowed.serviceNames.has(expr.text)
  }
  if (ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression)) {
    if (expr.name.text === 'Service' && allowed.serviceNamespaces.has(expr.expression.text)) return true
    if (expr.name.text === 'Error' && expr.expression.text === 'globalThis') return true
  }
  return false
}

/** Collect runtime value exports of an entry file via TS AST (type-only exports emit nothing). */
export function collectRuntimeValueExports(rel: string, sourceText: string): Map<string, RuntimeValueExport> {
  const sourceFile = parseTsSourceFile(rel, sourceText)
  const allowedBases = collectAllowedBaseBindings(sourceFile)
  const exportsMap = new Map<string, RuntimeValueExport>()
  const add = (name: string, node: ts.Node, isClass = false): void => {
    if (!exportsMap.has(name)) exportsMap.set(name, { name, line: lineOf(node, sourceFile), isClass })
  }

  for (const stmt of sourceFile.statements) {
    if (ts.isExportDeclaration(stmt)) {
      if (stmt.isTypeOnly) continue
      const clause = stmt.exportClause
      if (!clause) {
        add('*', stmt)
      } else if (ts.isNamespaceExport(clause)) {
        add(clause.name.text, clause)
      } else {
        for (const el of clause.elements) {
          if (!el.isTypeOnly) add(el.name.text, el)
        }
      }
      continue
    }
    if (ts.isExportAssignment(stmt)) {
      if (stmt.isExportEquals !== true) add('default', stmt)
      continue
    }
    if (!hasModifier(stmt, ts.SyntaxKind.ExportKeyword) || hasModifier(stmt, ts.SyntaxKind.DeclareKeyword)) continue
    const isDefault = hasModifier(stmt, ts.SyntaxKind.DefaultKeyword)
    if (ts.isFunctionDeclaration(stmt)) {
      add(isDefault ? 'default' : (stmt.name?.text ?? 'default'), stmt)
    } else if (ts.isClassDeclaration(stmt)) {
      const name = isDefault ? 'default' : (stmt.name?.text ?? 'default')
      let extendsAllowed = false
      for (const clause of stmt.heritageClauses ?? []) {
        if (clause.token !== ts.SyntaxKind.ExtendsKeyword) continue
        for (const typeNode of clause.types) {
          if (isAllowedHeritageBase(typeNode.expression, allowedBases)) {
            extendsAllowed = true
          }
        }
      }
      add(name, stmt, extendsAllowed)
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        for (const name of bindingNames(decl.name)) add(name, decl)
      }
    } else if (ts.isEnumDeclaration(stmt)) {
      if (!hasModifier(stmt, ts.SyntaxKind.ConstKeyword)) add(stmt.name.text, stmt)
    } else if (ts.isModuleDeclaration(stmt) && ts.isIdentifier(stmt.name)) {
      add(stmt.name.text, stmt)
    }
  }
  return exportsMap
}

export function resolvePackEntryFile(root: string): string | null {
  const candidates = [
    'packages/bizsim-pack/src/index.ts',
    'packages/bizsim-pack/src/index.tsx',
    'packages/bizsim-pack/src/index.js',
    'packages/bizsim-pack/src/index.mjs',
  ]
  return candidates.find(rel => fs.existsSync(path.join(root, rel))) ?? null
}

export function analyzePluginEntryExports(
  rel: string,
  sourceText: string,
  packageName: string,
  existing: Record<string, unknown> = {},
): { errors: string[]; reportedNames: string[] } {
  const runtimeExports = collectRuntimeValueExports(rel, sourceText)
  const errors: string[] = []
  if (!runtimeExports.has('apply')) {
    errors.push(`${rel}: function plugin entry must export \`apply\``)
    return { errors, reportedNames: [] }
  }
  const reported: Array<{ exportName: string; line: number }> = []
  for (const [exportName, info] of runtimeExports) {
    if (LOADER_FIELDS.has(exportName)) continue
    if (exportName !== 'default' && info.isClass) continue
    reported.push({ exportName, line: info.line })
  }
  const rawAllowed = existing[packageName] ?? []
  if (!Array.isArray(rawAllowed)) {
    errors.push(`${PLUGIN_ENTRY_EXISTING_BASELINE}: ${packageName} must be an array`)
    return { errors, reportedNames: reported.map(r => r.exportName) }
  }
  const allowed = rawAllowed.map(v => String(v))
  const allowedSet = new Set(allowed)
  if (allowedSet.size !== allowed.length) {
    errors.push(`${PLUGIN_ENTRY_EXISTING_BASELINE}: ${packageName} contains duplicate export names`)
  }
  if (allowedSet.has('default')) {
    errors.push(`${PLUGIN_ENTRY_EXISTING_BASELINE}: default export cannot be exempted (R-008)`)
  }
  for (const { exportName, line } of reported) {
    if (exportName === 'default' || !allowedSet.has(exportName)) {
      errors.push(`${rel}:${line} ${packageName} exports \`${exportName}\` beyond Loader fields {name, inject, Config, apply}`)
    }
  }
  const reportedSet = new Set(reported.map(r => r.exportName))
  for (const listed of allowedSet) {
    if (!reportedSet.has(listed)) {
      errors.push(`${PLUGIN_ENTRY_EXISTING_BASELINE}: ${packageName} lists \`${listed}\`, which ${rel} no longer exports; remove it`)
    }
  }
  return { errors, reportedNames: reported.map(r => r.exportName) }
}

export function checkPluginEntryExports(root: string = repoRoot()): { ok: boolean; errors: string[] } {
  const entryRel = resolvePackEntryFile(root)
  if (!entryRel) {
    return { ok: false, errors: ['verify-plugin-entry-exports: missing packages/bizsim-pack/src/index.{ts,js,mjs}'] }
  }
  const manifestPath = path.join(root, 'packages/bizsim-pack/package.json')
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, errors: ['verify-plugin-entry-exports: missing packages/bizsim-pack/package.json'] }
  }
  let packageName: unknown
  try {
    packageName = (JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { name?: unknown }).name
  } catch (error) {
    return { ok: false, errors: [`verify-plugin-entry-exports: invalid manifest: ${errorMessage(error)}`] }
  }
  if (typeof packageName !== 'string' || !packageName) {
    return { ok: false, errors: ['verify-plugin-entry-exports: package.json missing string name'] }
  }
  const baselinePath = path.join(root, PLUGIN_ENTRY_EXISTING_BASELINE)
  if (fs.existsSync(baselinePath)) {
    return { ok: false, errors: [`verify-plugin-entry-exports: retired zero-debt baseline ${PLUGIN_ENTRY_EXISTING_BASELINE} must not be recreated`] }
  }
  const sourceText = fs.readFileSync(path.join(root, entryRel), 'utf8')
  const analyzed = analyzePluginEntryExports(entryRel, sourceText, packageName, {})
  return { ok: analyzed.errors.length === 0, errors: analyzed.errors }
}
