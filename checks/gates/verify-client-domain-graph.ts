import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { repoRoot } from './lib.ts'
import { parseTsSourceFile } from './ts-ast.ts'

export const CLIENT_DOMAIN_BASELINE_PATH = 'checks/quality/client-domain-graph.baseline.json'

const CLIENT_DIR = 'packages/bizsim-pack/src/client'
const CONTRACT_DIRS = new Set(['contract'])
const ASSEMBLY_FILES = new Set([
  'apply.ts',
  'apply.tsx',
  'apply.mjs',
  'index.ts',
  'index.tsx',
  'index.mjs',
  'registration.ts',
  'registration.tsx',
  'registration.mjs',
])

export interface DomainGraphViolation {
  edge: string
  reason: string
}

export interface ClientDomainGraphAnalysis {
  files: string[]
  violations: DomainGraphViolation[]
  cycles: string[]
  empty: boolean
}

function listClientSources(clientDir: string): string[] {
  if (!fs.existsSync(clientDir)) return []
  const out: string[] = []
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile() && /\.(?:ts|tsx|mjs|js)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
        out.push(path.relative(clientDir, full).split(path.sep).join('/'))
      }
    }
  }
  walk(clientDir)
  return out.sort()
}

function stripExt(rel: string): string {
  return rel.replace(/\.(?:ts|tsx|mjs|js)$/, '')
}

function domainOf(rel: string): string {
  const idx = rel.indexOf('/')
  return idx === -1 ? '' : rel.slice(0, idx)
}

function domainUnitOf(rel: string): string {
  const top = domainOf(rel)
  if (top === '') return ''
  if (CONTRACT_DIRS.has(top)) return 'contract'
  if (top === 'surfaces') {
    const rest = rel.slice('surfaces/'.length)
    const sub = domainOf(rest)
    return sub ? `surfaces/${sub}` : `surfaces/${stripExt(rest)}`
  }
  return top
}

function stringArgText(expr: ts.Expression | undefined): string | null {
  if (!expr) return null
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return expr.text
  return null
}

function isModuleResolutionCall(callee: ts.LeftHandSideExpression): boolean {
  if (callee.kind === ts.SyntaxKind.ImportKeyword) return true
  if (ts.isIdentifier(callee) && callee.text === 'require') return true
  if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== 'resolve') return false
  if (ts.isIdentifier(callee.expression) && callee.expression.text === 'require') return true
  return ts.isMetaProperty(callee.expression)
    && callee.expression.keywordToken === ts.SyntaxKind.ImportKeyword
    && callee.expression.name.text === 'meta'
}

function collectRelativeImports(rel: string, sourceText: string): string[] {
  const sourceFile = parseTsSourceFile(rel, sourceText)
  const specs: string[] = []
  const push = (spec: string | null): void => {
    if (spec && spec.startsWith('.')) specs.push(spec)
  }
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
      && node.moduleSpecifier
      && ts.isStringLiteral(node.moduleSpecifier)) {
      push(node.moduleSpecifier.text)
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      push(stringArgText(node.moduleReference.expression))
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      push(node.argument.literal.text)
    } else if (ts.isCallExpression(node) && isModuleResolutionCall(node.expression)) {
      push(stringArgText(node.arguments[0]))
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return specs
}

function resolveImport(rel: string, spec: string, availableSet: Set<string>): string | null {
  let raw = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec))
  if (raw === '..' || raw.startsWith('../')) {
    const fromRepo = path.posix.normalize(path.posix.join(CLIENT_DIR, path.posix.dirname(rel), spec))
    if (!fromRepo.startsWith(`${CLIENT_DIR}/`)) return null
    raw = fromRepo.slice(`${CLIENT_DIR}/`.length)
  }
  if (availableSet.has(raw)) return raw
  for (const ext of ['.ts', '.tsx', '.mjs', '.js', '/index.ts', '/index.tsx', '/index.mjs']) {
    if (availableSet.has(`${raw}${ext}`)) return `${raw}${ext}`
  }
  const stem = stripExt(raw)
  for (const ext of ['.ts', '.tsx', '.mjs', '.js']) {
    if (availableSet.has(`${stem}${ext}`)) return `${stem}${ext}`
  }
  return raw
}

function detectCycles(adjacency: Map<string, string[]>): string[] {
  const state = new Map<string, number>()
  const stack: string[] = []
  const cycles = new Set<string>()
  const dfs = (node: string): void => {
    state.set(node, 1)
    stack.push(node)
    for (const next of adjacency.get(node) ?? []) {
      const st = state.get(next) ?? 0
      if (st === 1) {
        const idx = stack.indexOf(next)
        const loop = stack.slice(idx)
        const minNode = [...loop].sort()[0] ?? ''
        const minIdx = loop.indexOf(minNode)
        const rotated = [...loop.slice(minIdx), ...loop.slice(0, minIdx), minNode]
        cycles.add(rotated.join(' -> '))
      } else if (st === 0 && adjacency.has(next)) {
        dfs(next)
      }
    }
    stack.pop()
    state.set(node, 2)
  }
  for (const node of [...adjacency.keys()].sort()) {
    if ((state.get(node) ?? 0) === 0) dfs(node)
  }
  return [...cycles].sort()
}

/** Analyze `src/client/` layering violations and import cycles. */
export function analyzeClientDomainGraph(root: string): ClientDomainGraphAnalysis {
  const clientDir = path.join(root, CLIENT_DIR)
  const files = listClientSources(clientDir)
  if (files.length === 0) {
    return { files: [], violations: [], cycles: [], empty: true }
  }
  const fileSet = new Set(files)
  const adjacency = new Map<string, string[]>(files.map(f => [f, []]))
  const violations: DomainGraphViolation[] = []

  for (const rel of files) {
    const fromDomain = domainOf(rel)
    const fromUnit = domainUnitOf(rel)
    const isAssembly = fromDomain === '' && ASSEMBLY_FILES.has(rel)
    const sourceText = fs.readFileSync(path.join(clientDir, rel), 'utf8')
    const specs = collectRelativeImports(rel, sourceText)

    for (const spec of specs) {
      const resolved = resolveImport(rel, spec, fileSet)
      if (!resolved) continue
      if (fileSet.has(resolved)) adjacency.get(rel)?.push(resolved)
      if (isAssembly) continue

      const toDomain = domainOf(resolved)
      const toUnit = domainUnitOf(resolved)
      if (CONTRACT_DIRS.has(fromDomain)) {
        if (toDomain !== '' && !CONTRACT_DIRS.has(toDomain)) {
          violations.push({
            edge: `${rel} -> ${resolved}`,
            reason: `contract/ imports domain "${toUnit}" (layer 0 cannot depend on layer 1)`,
          })
        }
        continue
      }
      if (toDomain === '' || CONTRACT_DIRS.has(toDomain)) continue
      if (fromUnit === toUnit) continue
      violations.push({
        edge: `${rel} -> ${resolved}`,
        reason: fromDomain === ''
          ? `top-level non-assembly file imports domain "${toUnit}" (only apply/index may assemble)`
          : `domain "${fromUnit}" imports sibling domain "${toUnit}" (route shared API through contract/)`,
      })
    }
  }

  return {
    files,
    violations: violations.sort((a, b) => a.edge.localeCompare(b.edge)),
    cycles: detectCycles(adjacency),
    empty: false,
  }
}

export function clientDomainGraphProblems(analysis: ClientDomainGraphAnalysis, baseline: unknown): string[] {
  if (analysis.empty) {
    return [`verify-client-domain-graph: no files found under ${CLIENT_DIR}`]
  }
  const b = baseline as { format?: unknown; legacyEdges?: unknown; legacyCycles?: unknown } | null
  if (!b || typeof b !== 'object' || b.format !== 1) {
    return [`${CLIENT_DOMAIN_BASELINE_PATH}: expected format 1 baseline`]
  }
  const legacyEdges = Array.isArray(b.legacyEdges) ? b.legacyEdges.map(v => String(v)) : null
  const legacyCycles = Array.isArray(b.legacyCycles) ? b.legacyCycles.map(v => String(v)) : null
  if (!legacyEdges || !legacyCycles) {
    return [`${CLIENT_DOMAIN_BASELINE_PATH}: legacyEdges and legacyCycles arrays are required`]
  }
  const edgeAllow = new Set(legacyEdges)
  const cycleAllow = new Set(legacyCycles)
  const errors: string[] = []
  const liveEdges = new Set(analysis.violations.map(v => v.edge))
  const liveCycles = new Set(analysis.cycles)

  for (const v of analysis.violations) {
    if (!edgeAllow.has(v.edge)) {
      errors.push(`verify-client-domain-graph: new layering violation ${v.edge} — ${v.reason}`)
    }
  }
  for (const edge of edgeAllow) {
    if (!liveEdges.has(edge)) {
      errors.push(`${CLIENT_DOMAIN_BASELINE_PATH}: stale legacyEdge ${edge} is resolved; remove it`)
    }
  }
  for (const cycle of analysis.cycles) {
    if (!cycleAllow.has(cycle)) {
      errors.push(`verify-client-domain-graph: new import cycle detected: ${cycle}`)
    }
  }
  for (const cycle of cycleAllow) {
    if (!liveCycles.has(cycle)) {
      errors.push(`${CLIENT_DOMAIN_BASELINE_PATH}: stale legacyCycle ${cycle} is resolved; remove it`)
    }
  }
  return errors.sort()
}

export function checkClientDomainGraph(root: string = repoRoot()): { ok: boolean; errors: string[] } {
  const baselinePath = path.join(root, CLIENT_DOMAIN_BASELINE_PATH)
  if (fs.existsSync(baselinePath)) {
    return { ok: false, errors: [`verify-client-domain-graph: retired zero-debt baseline ${CLIENT_DOMAIN_BASELINE_PATH} must not be recreated`] }
  }
  const analysis = analyzeClientDomainGraph(root)
  const errors = clientDomainGraphProblems(analysis, { format: 1, legacyEdges: [], legacyCycles: [] })
  return { ok: errors.length === 0, errors }
}
