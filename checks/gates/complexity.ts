import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { errorMessage } from './lib.ts'
import { productFiles } from './product-files.ts'
import { parseTsSourceFile } from './ts-ast.ts'
import { OWNER_ID, exemptionLockErrors } from '../quality/coverage-gate.ts'

const BUDGET_FILE = path.join('checks', 'quality', 'complexity-budget.json')

export interface ComplexityRow {
  key: string
  file: string
  name: string
  line: number
  complexity: number
}

export interface ComplexityAllowEntry {
  limit: number
  reason: string
  owner: string
  approver: string
  expires: string
}

export interface ComplexityBudget {
  max: number
  allow?: Record<string, ComplexityAllowEntry> | undefined
  error?: string | undefined
}

type FunctionLikeNode =
  | ts.FunctionDeclaration
  | ts.FunctionExpression
  | ts.ArrowFunction
  | ts.MethodDeclaration
  | ts.ConstructorDeclaration
  | ts.GetAccessorDeclaration
  | ts.SetAccessorDeclaration

function isFunctionLike(node: ts.Node): node is FunctionLikeNode {
  return ts.isFunctionDeclaration(node)
    || ts.isFunctionExpression(node)
    || ts.isArrowFunction(node)
    || ts.isMethodDeclaration(node)
    || ts.isConstructorDeclaration(node)
    || ts.isGetAccessorDeclaration(node)
    || ts.isSetAccessorDeclaration(node)
}

function isDecision(node: ts.Node): boolean {
  if (ts.isIfStatement(node)
    || ts.isCaseClause(node)
    || ts.isCatchClause(node)
    || ts.isForStatement(node)
    || ts.isForInStatement(node)
    || ts.isForOfStatement(node)
    || ts.isWhileStatement(node)
    || ts.isDoStatement(node)
    || ts.isConditionalExpression(node)) return true
  return ts.isBinaryExpression(node)
    && (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
      || node.operatorToken.kind === ts.SyntaxKind.BarBarToken
      || node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
}

function explicitName(node: ts.Node): string | null {
  if (isFunctionLike(node)) {
    if ((ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) && node.name) {
      return node.name.getText(node.getSourceFile())
    }
    if (ts.isMethodDeclaration(node) || ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node)) {
      return node.name.getText(node.getSourceFile())
    }
  }
  const parent = node.parent
  if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) return parent.name.text
  if (ts.isPropertyAssignment(parent)) return parent.name.getText(node.getSourceFile())
  if (ts.isExportAssignment(parent)) return 'default'
  return null
}

function functionName(node: FunctionLikeNode, source: ts.SourceFile): string {
  const name = explicitName(node)
  if (name) return name
  const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
  return `anonymous@${line}`
}

function enclosingName(node: ts.Node): string | null {
  let parent = node.parent
  while (!ts.isSourceFile(parent)) {
    if (isFunctionLike(parent)) {
      const name = explicitName(parent)
      if (name) return name
    }
    parent = parent.parent
  }
  return null
}

function complexityOf(node: FunctionLikeNode): number {
  let complexity = 1
  const visit = (current: ts.Node): void => {
    if (current !== node && isFunctionLike(current) && current.body) return
    if (isDecision(current)) complexity += 1
    ts.forEachChild(current, visit)
  }
  visit(node)
  return complexity
}

function collectFunctions(node: ts.Node, out: FunctionLikeNode[]): void {
  if (isFunctionLike(node) && node.body) out.push(node)
  ts.forEachChild(node, (child) => {
    collectFunctions(child, out)
  })
}

/** Every function in the product files with its own-body cyclomatic complexity. */
export function analyzeComplexity(
  root: string,
  { files = productFiles(root) }: { files?: readonly string[] } = {},
): ComplexityRow[] {
  const rows: ComplexityRow[] = []
  for (const rel of files) {
    if (rel.endsWith('.d.ts')) continue
    const text = fs.readFileSync(path.join(root, rel), 'utf8')
    const source = parseTsSourceFile(rel, text)
    const nodes: FunctionLikeNode[] = []
    collectFunctions(source, nodes)
    const seen = new Map<string, number>()
    const anonymous = new Map<string, number>()
    for (const node of nodes) {
      const name = functionName(node, source)
      const explicit = explicitName(node)
      let base: string
      if (explicit) {
        base = `${rel}::${name}`
      } else {
        const owner = enclosingName(node)
        const scope = `${rel}|${owner ?? ''}`
        const count = (anonymous.get(scope) ?? 0) + 1
        anonymous.set(scope, count)
        base = owner
          ? `${rel}::${owner}/anonymous#${count}`
          : `${rel}::anonymous#${count}`
      }
      const count = seen.get(base) ?? 0
      seen.set(base, count + 1)
      rows.push({
        key: count === 0 ? base : `${base}#${count + 1}`,
        file: rel,
        name,
        line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
        complexity: complexityOf(node),
      })
    }
  }
  return rows
}

function readBudget(root: string): ComplexityBudget | { error: string } {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, BUDGET_FILE), 'utf8')) as ComplexityBudget
  } catch (error) {
    return { error: `complexity: cannot read ${BUDGET_FILE}: ${errorMessage(error)}` }
  }
}

/** Pure comparison of one row set against a budget; used by the gate and tests. */
export function complexityProblems(
  rows: readonly ComplexityRow[],
  budget: unknown,
  { now }: { now?: string } = {},
): string[] {
  const errors: string[] = []
  const b = budget as { max?: unknown; allow?: unknown } | null
  if (!b || typeof b.max !== 'number' || !Number.isInteger(b.max) || b.max < 1) {
    return ['complexity: budget.max must be a positive integer']
  }
  const allow = b.allow ?? {}
  if (typeof allow !== 'object' || Array.isArray(allow)) {
    return ['complexity: budget.allow must be an object']
  }
  const allowObj = allow as Record<string, unknown>
  const byKey = new Map(rows.map(row => [row.key, row]))
  for (const row of rows) {
    const entry = allowObj[row.key]
    if (entry === undefined) {
      if (row.complexity > b.max) {
        errors.push(`${row.key}: complexity ${row.complexity} exceeds max ${b.max}`)
      }
      continue
    }
    const allowed = entryLimit(entry)
    if (allowed === null) {
      errors.push(
        `${row.key}: allowlist entry must be { limit, reason, owner, approver, expires } — a bare number is an undated, unowned debt`,
      )
      continue
    }
    if (allowed < 1) {
      errors.push(`${row.key}: allowlist limit must be a positive integer`)
      continue
    }
    // The complexity gate owns the same shape as baseline-guard: a reason is mandatory.
    const reason = (entry as { reason?: unknown }).reason
    if (typeof reason !== 'string' || reason.trim() === '') {
      errors.push(`${row.key}: allowlist needs a reason`)
      continue
    }
    if (row.complexity > allowed) {
      errors.push(`${row.key}: complexity ${row.complexity} exceeds allowlist ${allowed}`)
    }
    if (row.complexity <= b.max) {
      errors.push(`${row.key}: complexity ${row.complexity} is within max ${b.max}; remove the allowlist entry`)
    }
    errors.push(...exemptionLockErrors(`${row.key}: allowlist`, entry as { owner?: string; expires?: string }, { now }))
    const approver = typeof (entry as { approver?: unknown }).approver === 'string'
      ? (entry as { approver: string }).approver.trim()
      : ''
    if (!approver) errors.push(`${row.key}: allowlist needs an approver (human:<name>)`)
    else if (!OWNER_ID.test(approver)) errors.push(`${row.key}: allowlist approver "${approver}" must be human:<name>`)
  }
  for (const key of Object.keys(allowObj)) {
    if (!byKey.has(key)) errors.push(`${key}: allowlist entry does not match a function`)
  }
  return errors.sort()
}

/** The integer limit of an allowlist entry, or null when it is not an object. */
function entryLimit(entry: unknown): number | null {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return null
  const limit = (entry as { limit?: unknown }).limit
  return typeof limit === 'number' && Number.isInteger(limit) ? limit : null
}

export function checkComplexity(
  root: string,
  { files = productFiles(root), budget = null }: { files?: readonly string[]; budget?: ComplexityBudget | null } = {},
): { ok: boolean; errors: string[] } {
  const resolved = budget ?? readBudget(root)
  if ('error' in resolved && typeof resolved.error === 'string') {
    return { ok: false, errors: [resolved.error] }
  }
  const errors = complexityProblems(analyzeComplexity(root, { files }), resolved)
  return { ok: errors.length === 0, errors }
}
