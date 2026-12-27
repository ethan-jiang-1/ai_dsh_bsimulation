/**
 * Repository domain invariant linter (CHARTER.md §12, docs/architecture/artifact-grammar.md).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { parseTsSourceFile } from './ts-ast.ts'

const PROD_SCAN_DIRS = ['packages/bizsim-pack/src', 'packages/bizsim-pack/scripts'] as const
const TEST_SCAN_DIR = 'tests'

export const CHANNEL_FILES = new Set([
  'packages/bizsim-pack/src/lib/document.ts',
  'packages/bizsim-pack/src/lib/md.ts',
])

export const CASE_IO_KERNEL_FILES = new Set([
  'packages/bizsim-pack/src/lib/paths.ts',
  'packages/bizsim-pack/src/lib/read.ts',
  'packages/bizsim-pack/src/lib/write.ts',
  'packages/bizsim-pack/src/lib/state.ts',
  'packages/bizsim-pack/src/lib/case-tar.ts',
  'packages/bizsim-pack/src/lib/case-ops.ts',
  'packages/bizsim-pack/src/lib/workspace.ts',
])

export const DSH_HOME_DEPLOY_FILES = new Set([
  'packages/bizsim-pack/src/host/credentials.ts',
  'packages/bizsim-pack/src/lib/session-log.ts',
  'packages/bizsim-pack/src/lib/setup-record.ts',
  'packages/bizsim-pack/scripts/bsim/cli.mjs',
  'packages/bizsim-pack/scripts/bsim/env.ts',
  'packages/bizsim-pack/scripts/bsim/commands/setup.ts',
  'packages/bizsim-pack/scripts/bsim/commands/doctor.ts',
  'packages/bizsim-pack/scripts/bsim/commands/clean.ts',
  'packages/bizsim-pack/scripts/bsim/commands/uninstall.ts',
  'packages/bizsim-pack/scripts/bsim/commands/start.ts',
])

export const PACK_META_FILES = new Set([
  'packages/bizsim-pack/src/lib/pack-id.ts',
])

export const ALLOW: Record<string, Array<{ id: string }>> = {}

export type ErrorSwallowKind =
  | 'emptyCatch'
  | 'catchContinue'
  | 'catchStringSentinel'
  | 'dotCatchSwallow'
  | 'uncheckedResponseJsonCast'

const ERROR_SWALLOW_KEYS: readonly ErrorSwallowKind[] = [
  'emptyCatch',
  'catchContinue',
  'catchStringSentinel',
  'dotCatchSwallow',
  'uncheckedResponseJsonCast',
]

const DOCUMENT_DEBT_BASELINE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../quality/document-debt.baseline.json',
)

interface DocumentDebtBaseline {
  readonly maxPackLintAllow: number
  readonly errorSwallowCeilings: Readonly<Record<ErrorSwallowKind, number>>
}

function loadDocumentDebtBaseline(filePath: string): DocumentDebtBaseline {
  let stat: fs.Stats
  try {
    stat = fs.lstatSync(filePath)
  } catch {
    throw new Error(`document-only: missing debt baseline ${filePath}`)
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error(`document-only: debt baseline ${filePath} must be a regular file (symlinks refused)`)
  }
  const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`document-only: ${filePath} must be a JSON object`)
  }
  const rec = parsed as Record<string, unknown>
  if (rec.format !== 1) {
    throw new Error(`document-only: ${filePath} must declare format: 1`)
  }
  if (typeof rec.maxPackLintAllow !== 'number' || !Number.isInteger(rec.maxPackLintAllow) || rec.maxPackLintAllow < 0) {
    throw new Error(`document-only: ${filePath} maxPackLintAllow must be a non-negative integer`)
  }
  const rawCeilings = rec.errorSwallowCeilings
  if (!rawCeilings || typeof rawCeilings !== 'object' || Array.isArray(rawCeilings)) {
    throw new Error(`document-only: ${filePath} errorSwallowCeilings must be an object`)
  }
  const ceilingsRec = rawCeilings as Record<string, unknown>
  const allowedKeys = new Set<string>(ERROR_SWALLOW_KEYS)
  for (const key of Object.keys(ceilingsRec).sort()) {
    if (!allowedKeys.has(key)) {
      throw new Error(`document-only: ${filePath} errorSwallowCeilings.${key} is not a recognized ceiling key`)
    }
  }
  const ceilings = {} as Record<ErrorSwallowKind, number>
  for (const key of ERROR_SWALLOW_KEYS) {
    const val = ceilingsRec[key]
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0) {
      throw new Error(`document-only: ${filePath} errorSwallowCeilings.${key} must be a non-negative integer`)
    }
    ceilings[key] = val
  }
  return {
    maxPackLintAllow: rec.maxPackLintAllow,
    errorSwallowCeilings: ceilings,
  }
}

const DOCUMENT_DEBT = loadDocumentDebtBaseline(DOCUMENT_DEBT_BASELINE_PATH)

export const MAX_PACK_LINT_ALLOW = DOCUMENT_DEBT.maxPackLintAllow

/** Downward-only ceilings for error-swallowing patterns in `packages/bizsim-pack/{src,scripts}` (from `document-debt.baseline.json`). */
export const ERROR_SWALLOW_CEILINGS: Readonly<Record<ErrorSwallowKind, number>> = DOCUMENT_DEBT.errorSwallowCeilings

const CATCH_SENTINEL_STRING_RE = /^(?:unknown|none|null|n\/a|na|error|unavailable|unreadable|missing|draft)$/i

function unwrapTypeAndParens(expr: ts.Expression | undefined): ts.Expression | undefined {
  let cur = expr
  while (
    cur
    && (ts.isParenthesizedExpression(cur)
      || ts.isAsExpression(cur)
      || ts.isTypeAssertionExpression(cur)
      || ts.isNonNullExpression(cur))
  ) {
    cur = cur.expression
  }
  return cur
}

function isSwallowReturnExpr(expr: ts.Expression | undefined): boolean {
  const inner = unwrapTypeAndParens(expr)
  if (!inner) return true
  return inner.kind === ts.SyntaxKind.NullKeyword
    || inner.kind === ts.SyntaxKind.FalseKeyword
    || (ts.isIdentifier(inner) && inner.text === 'undefined')
    || ts.isVoidExpression(inner)
    || ts.isObjectLiteralExpression(inner)
    || ts.isArrayLiteralExpression(inner)
    || ts.isStringLiteral(inner)
    || ts.isNoSubstitutionTemplateLiteral(inner)
}

function isResponseJsonCall(expr: ts.Expression): boolean {
  let cur: ts.Expression = expr
  while (
    ts.isParenthesizedExpression(cur)
    || ts.isAwaitExpression(cur)
    || ts.isAsExpression(cur)
    || ts.isTypeAssertionExpression(cur)
    || ts.isNonNullExpression(cur)
  ) {
    cur = cur.expression
  }
  return ts.isCallExpression(cur)
    && ts.isPropertyAccessExpression(cur.expression)
    && cur.expression.name.text === 'json'
}

/** Collect `file:line` hits for each ratcheted error-swallowing pattern in one product source file. */
export function collectErrorSwallowHits(
  sourceFile: ts.SourceFile,
  rel: string,
): Record<ErrorSwallowKind, string[]> {
  const hits: Record<ErrorSwallowKind, string[]> = {
    emptyCatch: [],
    catchContinue: [],
    catchStringSentinel: [],
    dotCatchSwallow: [],
    uncheckedResponseJsonCast: [],
  }
  const visit = (node: ts.Node): void => {
    if (ts.isCatchClause(node)) {
      const stmts = node.block.statements
      const firstStmt = stmts[0]
      if (stmts.length === 0) {
        hits.emptyCatch.push(`${rel}:${lineOf(sourceFile, node)}`)
      } else if (stmts.length === 1 && firstStmt !== undefined && ts.isContinueStatement(firstStmt)) {
        hits.catchContinue.push(`${rel}:${lineOf(sourceFile, node)}`)
      } else {
        const scanReturns = (cur: ts.Node): void => {
          if (ts.isFunctionLike(cur) || ts.isCatchClause(cur)) return
          if (ts.isReturnStatement(cur) && cur.expression) {
            const ret = unwrapTypeAndParens(cur.expression)
            if (ret && (ts.isStringLiteral(ret) || ts.isNoSubstitutionTemplateLiteral(ret))) {
              if (ret.text === '' || CATCH_SENTINEL_STRING_RE.test(ret.text)) {
                hits.catchStringSentinel.push(`${rel}:${lineOf(sourceFile, cur)}`)
              }
            }
          }
          ts.forEachChild(cur, scanReturns)
        }
        scanReturns(node.block)
      }
    }
    if (
      ts.isCallExpression(node)
      && ts.isPropertyAccessExpression(node.expression)
      && node.expression.name.text === 'catch'
    ) {
      const arg = node.arguments[0]
      if (arg && (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg))) {
        const body = arg.body
        const onlyStmt = ts.isBlock(body) && body.statements.length === 1 ? body.statements[0] : undefined
        const swallowed = ts.isBlock(body)
          ? (
            body.statements.length === 0
            || (onlyStmt !== undefined && ts.isReturnStatement(onlyStmt) && isSwallowReturnExpr(onlyStmt.expression))
          )
          : isSwallowReturnExpr(body)
        if (swallowed) hits.dotCatchSwallow.push(`${rel}:${lineOf(sourceFile, node)}`)
      }
    }
    if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
      let parent: ts.Node = node.parent
      while (ts.isParenthesizedExpression(parent)) parent = parent.parent
      const isOuterCast = !ts.isAsExpression(parent) && !ts.isTypeAssertionExpression(parent)
      if (isOuterCast && isResponseJsonCall(node.expression)) {
        hits.uncheckedResponseJsonCast.push(`${rel}:${lineOf(sourceFile, node)}`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return hits
}

const FS_METHODS = new Set([
  'access', 'accessSync', 'appendFile', 'appendFileSync', 'chmod', 'chmodSync',
  'copyFile', 'copyFileSync', 'cp', 'cpSync', 'createReadStream', 'createWriteStream',
  'existsSync', 'link', 'linkSync', 'lstat', 'lstatSync', 'mkdir', 'mkdirSync',
  'mkdtemp', 'mkdtempSync', 'open', 'openSync', 'readdir', 'readdirSync',
  'readFile', 'readFileSync', 'readlink', 'readlinkSync', 'readSync',
  'realpath', 'realpathSync', 'rename', 'renameSync', 'rm', 'rmdir', 'rmdirSync',
  'rmSync', 'stat', 'statSync', 'symlink', 'symlinkSync', 'unlink', 'unlinkSync',
  'writeFile', 'writeFileSync', 'writeSync',
])

const FS_WRITE_METHODS = new Set([
  'appendFile', 'appendFileSync', 'chmod', 'chmodSync', 'copyFile', 'copyFileSync',
  'cp', 'cpSync', 'createWriteStream', 'link', 'linkSync', 'mkdir', 'mkdirSync',
  'open', 'openSync', 'rename', 'renameSync', 'rm', 'rmdir', 'rmdirSync', 'rmSync',
  'symlink', 'symlinkSync', 'unlink', 'unlinkSync', 'writeFile', 'writeFileSync',
  'writeSync',
])

const DESTRUCTIVE_COMMANDS = new Set(['clean', 'uninstall', 'archive', 'restore', 'purge'])

const RE_TABLE = /\/\^(?:\\s\*)?\\\||^\|/
const RE_HEADING = /\/\^\(?(?: \{0,3\}|\\s\*)?#|^\s*\/\^#/
const RE_FENCE = /\/\^(?:\\s\*)?\(?[`~]/
const RE_KEY_LINE = /\/\^(?:\\s\*)?(?:-|\[-\*\])\??(?:\\s\*|\\s\+|\s+)(?:\([^)]+\)|[A-Za-z0-9_-]+):/
const RE_VERDICT = /validation_verdict:\\s\*/i

export const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function stripScriptExt(rel: string): string {
  return rel.replace(/\.(?:mjs|js|ts|tsx)$/, '')
}

const STEM_CASE_IO_KERNEL_FILES = new Set([...CASE_IO_KERNEL_FILES].map(stripScriptExt))
const STEM_DSH_HOME_DEPLOY_FILES = new Set([...DSH_HOME_DEPLOY_FILES].map(stripScriptExt))
const STEM_PACK_META_FILES = new Set([...PACK_META_FILES].map(stripScriptExt))
const STEM_CHANNEL_FILES = new Set([...CHANNEL_FILES].map(stripScriptExt))

function isProductFile(rel: string): boolean {
  return (rel.startsWith('packages/bizsim-pack/src/') || rel.startsWith('packages/bizsim-pack/scripts/'))
    && !rel.startsWith('packages/bizsim-pack/lib/')
    && !rel.endsWith('.d.ts')
}

function isCaseDomainFile(rel: string): boolean {
  const stem = stripScriptExt(rel)
  return isProductFile(rel)
    && !STEM_CASE_IO_KERNEL_FILES.has(stem)
    && !STEM_DSH_HOME_DEPLOY_FILES.has(stem)
    && !STEM_PACK_META_FILES.has(stem)
}

function isTestPortTarget(rel: string): boolean {
  return rel.startsWith('tests/')
    && !rel.startsWith('tests/contracts/')
    && !rel.startsWith('tests/checks/release/')
}

function collectJsFiles(dir: string, root: string): string[] {
  if (!fs.existsSync(dir)) return []
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...collectJsFiles(full, root))
    else if (entry.isFile() && /\.(mjs|js|ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(path.relative(root, full).split(path.sep).join('/'))
    }
  }
  return out.sort()
}

export function scannedFiles(root: string): string[] {
  const out: string[] = []
  for (const dir of PROD_SCAN_DIRS) {
    out.push(...collectJsFiles(path.join(root, dir), root))
  }
  return out
    .filter(rel => !rel.startsWith('packages/bizsim-pack/lib/') && !STEM_CHANNEL_FILES.has(stripScriptExt(rel)))
    .sort()
}

function scannedTestFiles(root: string): string[] {
  return collectJsFiles(path.join(root, TEST_SCAN_DIR), root)
}

function lineOf(sourceFile: ts.SourceFile, node: ts.Node): number {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
}

function stringValue(node: ts.Node | undefined): string | null {
  if (!node) return null
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text
  if (ts.isTemplateExpression(node)) return node.head.text
  return null
}

function collectSingleLineComments(sourceFile: ts.SourceFile, sourceText: string): Array<{ pos: number; text: string }> {
  const seen = new Set<number>()
  const comments: Array<{ pos: number; text: string }> = []
  const addRanges = (ranges: readonly ts.CommentRange[] | undefined): void => {
    if (!ranges) return
    for (const r of ranges) {
      if (r.kind !== ts.SyntaxKind.SingleLineCommentTrivia || seen.has(r.pos)) continue
      seen.add(r.pos)
      comments.push({ pos: r.pos, text: sourceText.slice(r.pos, r.end) })
    }
  }
  const visit = (node: ts.Node): void => {
    addRanges(ts.getLeadingCommentRanges(sourceText, node.pos))
    addRanges(ts.getTrailingCommentRanges(sourceText, node.end))
    ts.forEachChild(node, visit)
  }
  addRanges(ts.getLeadingCommentRanges(sourceText, 0))
  visit(sourceFile)
  addRanges(ts.getTrailingCommentRanges(sourceText, sourceFile.endOfFileToken.pos))
  return comments
}

interface LineAllow {
  ruleId: string
  reason: string
  line: number
  targetLine: number
  used: boolean
}

interface Violation {
  line: number
  ruleId: string
  message: string
}

function parseLineAllows(sourceFile: ts.SourceFile, sourceText: string, rel: string): { allows: LineAllow[]; errors: string[] } {
  const allows: LineAllow[] = []
  const errors: string[] = []
  const lines = sourceText.split('\n')
  for (const { pos, text: comment } of collectSingleLineComments(sourceFile, sourceText)) {
    const idx = comment.indexOf('bizsim-lint-allow')
    if (idx < 0) continue
    const lineNum = sourceText.slice(0, pos).split('\n').length
    const directive = comment.slice(idx)
    const match = directive.match(/^bizsim-lint-allow\s+([a-z0-9-]+)\s*:\s*(.+)$/)
    const reason = match?.[2]?.trim() ?? ''
    if (!match?.[1] || reason.length === 0) {
      errors.push(`${rel}:${lineNum}: malformed bizsim-lint-allow — require \`// bizsim-lint-allow <rule>: <reason>\``)
      continue
    }
    const lineText = lines[lineNum - 1] ?? ''
    const commentStart = lineText.indexOf(comment)
    const codeBefore = commentStart >= 0 ? lineText.slice(0, commentStart).trim() : ''
    let targetLine = lineNum
    if (codeBefore.length === 0) {
      targetLine = lineNum + 1
      while (targetLine <= lines.length && (lines[targetLine - 1] ?? '').trim().startsWith('//')) {
        targetLine += 1
      }
    }
    allows.push({
      ruleId: match[1],
      reason,
      line: lineNum,
      targetLine,
      used: false,
    })
  }
  return { allows, errors }
}

function checkMdCall(
  node: ts.CallExpression,
  push: (n: ts.Node, subkind: string, snippet: string) => void,
): void {
  const expr = node.expression
  if (ts.isPropertyAccessExpression(expr)) {
    const prop = expr.name.text
    const arg0 = node.arguments[0]
    const lit0 = stringValue(arg0)
    if (prop === 'startsWith' && lit0 !== null) {
      if (lit0 === '|') push(node, 'table-row scan', ".startsWith('|')")
      else if (/^#{1,6}\s*$/.test(lit0)) push(node, 'heading scan', `.startsWith('${lit0}')`)
      else if (lit0 === '```' || lit0 === '~~~') push(node, 'fence scan', `.startsWith('${lit0}')`)
    } else if (prop === 'split' && arg0) {
      if (lit0 === '|') push(node, 'table-row scan', ".split('|')")
      else if (ts.isRegularExpressionLiteral(arg0) && arg0.text === '/\\|/') push(node, 'table-row scan', '.split(/\\|/)')
    }
  } else if (ts.isIdentifier(expr) && expr.text === 'has' && node.arguments.length >= 2) {
    const lit1 = stringValue(node.arguments[1])
    if (lit1 && /^(##\s|-\s|\|\s)/.test(lit1)) push(node, 'structural has()', `has(..., '${lit1}')`)
  }
}

function checkMdStructureRederive(sourceFile: ts.SourceFile, rel: string, out: Violation[]): void {
  const push = (node: ts.Node, subkind: string, snippet: string): void => {
    out.push({
      line: lineOf(sourceFile, node),
      ruleId: 'no-md-structure-rederive',
      message: `${rel}:${lineOf(sourceFile, node)}: [no-md-structure-rederive: ${subkind}] — read it through document.mjs (${snippet})`,
    })
  }
  const visit = (node: ts.Node): void => {
    if (ts.isRegularExpressionLiteral(node)) {
      const text = node.text
      if (RE_TABLE.test(text)) push(node, 'table-row scan', text.slice(0, 40))
      else if (RE_HEADING.test(text) || /^\/\^\(\?#|^\/\^\(\?: \{0,3\}\)?#|^\/\^#/.test(text)) {
        push(node, 'heading scan', text.slice(0, 40))
      } else if (RE_FENCE.test(text)) push(node, 'fence scan', text.slice(0, 40))
      else if (RE_KEY_LINE.test(text)) push(node, 'key-line scan', text.slice(0, 40))
      else if (RE_VERDICT.test(text)) push(node, 'verdict regex', text.slice(0, 40))
    } else if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'RegExp') {
      const arg = stringValue(node.arguments?.[0])
      if (arg && /^\^\\\|/.test(arg)) push(node, 'table-row scan', arg.slice(0, 40))
      else if (arg && /^\^#+/.test(arg)) push(node, 'heading scan', arg.slice(0, 40))
    } else if (ts.isCallExpression(node)) {
      checkMdCall(node, push)
    } else if (
      ts.isBinaryExpression(node)
      && (node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken
        || node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsToken)
    ) {
      const right = stringValue(node.right)
      const leftText = node.left.getText(sourceFile)
      if (right === '|' && (leftText.endsWith('[0]') || leftText.endsWith('.charAt(0)'))) {
        push(node, 'table-row scan', node.getText(sourceFile).slice(0, 40))
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
}

interface FsBindings {
  aliases: Set<string>
  namedFns: Map<string, string>
}

function isFsModuleSpecifier(spec: string): boolean {
  return spec === 'node:fs' || spec === 'fs' || spec === 'node:fs/promises' || spec === 'fs/promises'
}

function isDynamicFsImport(expr: ts.Expression): boolean {
  let inner = unwrapParens(expr)
  if (!inner) return false
  if (ts.isAwaitExpression(inner)) inner = unwrapParens(inner.expression)
  if (!inner || !ts.isCallExpression(inner)) return false
  const isImportOrRequire = inner.expression.kind === ts.SyntaxKind.ImportKeyword
    || (ts.isIdentifier(inner.expression) && inner.expression.text === 'require')
  if (!isImportOrRequire) return false
  const arg = inner.arguments[0]
  const spec = arg ? stringValue(arg) : null
  return Boolean(spec && isFsModuleSpecifier(spec))
}

function collectFsBindings(sourceFile: ts.SourceFile): FsBindings {
  const aliases = new Set(['fs', 'fsp', 'fs.promises'])
  const namedFns = new Map<string, string>()
  for (const stmt of sourceFile.statements) {
    if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue
    if (!isFsModuleSpecifier(stmt.moduleSpecifier.text)) continue
    const clause = stmt.importClause
    if (!clause) continue
    if (clause.name) {
      aliases.add(clause.name.text)
      aliases.add(`${clause.name.text}.promises`)
    }
    if (clause.namedBindings) {
      if (ts.isNamespaceImport(clause.namedBindings)) {
        aliases.add(clause.namedBindings.name.text)
        aliases.add(`${clause.namedBindings.name.text}.promises`)
      } else if (ts.isNamedImports(clause.namedBindings)) {
        for (const el of clause.namedBindings.elements) {
          const imported = (el.propertyName ?? el.name).text
          const local = el.name.text
          if (imported === 'promises') aliases.add(local)
          else if (FS_METHODS.has(imported)) namedFns.set(local, imported)
        }
      }
    }
  }
  const decls: ts.VariableDeclaration[] = []
  const gatherDecls = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.initializer) decls.push(node)
    ts.forEachChild(node, gatherDecls)
  }
  gatherDecls(sourceFile)
  let changed = true
  while (changed) {
    changed = false
    for (const decl of decls) {
      if (!decl.initializer) continue
      const init = unwrapParens(decl.initializer)
      if (!init) continue
      const initText = init.getText(sourceFile)
      const isFsAliasInit = aliases.has(initText) || isDynamicFsImport(init)
      if (ts.isIdentifier(decl.name)) {
        const local = decl.name.text
        if (isFsAliasInit && !aliases.has(local)) {
          aliases.add(local)
          aliases.add(`${local}.promises`)
          changed = true
        } else if (ts.isPropertyAccessExpression(init) && aliases.has(init.expression.getText(sourceFile))) {
          if (init.name.text === 'promises' && !aliases.has(local)) {
            aliases.add(local)
            changed = true
          } else if (FS_METHODS.has(init.name.text) && !namedFns.has(local)) {
            namedFns.set(local, init.name.text)
            changed = true
          }
        }
      } else if (ts.isObjectBindingPattern(decl.name) && isFsAliasInit) {
        for (const el of decl.name.elements) {
          if (!ts.isIdentifier(el.name)) continue
          const imported = el.propertyName ? el.propertyName.getText(sourceFile) : el.name.text
          const local = el.name.text
          if (imported === 'promises' && !aliases.has(local)) {
            aliases.add(local)
            changed = true
          } else if (FS_METHODS.has(imported) && !namedFns.has(local)) {
            namedFns.set(local, imported)
            changed = true
          }
        }
      }
    }
  }
  return { aliases, namedFns }
}

function fsCallInfo(
  node: ts.Node,
  sourceFile: ts.SourceFile,
  bindings: FsBindings = { aliases: new Set(['fs', 'fsp', 'fs.promises']), namedFns: new Map() },
): { node: ts.CallExpression; method: string; text: string } | null {
  if (!ts.isCallExpression(node)) return null
  const expr = node.expression
  if (ts.isPropertyAccessExpression(expr)) {
    const method = expr.name.text
    if (!FS_METHODS.has(method)) return null
    const target = expr.expression.getText(sourceFile)
    if (bindings.aliases.has(target) || isDynamicFsImport(expr.expression)) {
      return { node, method, text: `${target}.${method}(` }
    }
    return null
  }
  if (ts.isElementAccessExpression(expr)) {
    const method = stringValue(expr.argumentExpression)
    if (!method || !FS_METHODS.has(method)) return null
    const target = expr.expression.getText(sourceFile)
    if (bindings.aliases.has(target) || isDynamicFsImport(expr.expression)) {
      return { node, method, text: `${target}[${JSON.stringify(method)}](` }
    }
    return null
  }
  if (ts.isIdentifier(expr)) {
    const method = bindings.namedFns.get(expr.text)
    if (method) return { node, method, text: `${expr.text}(` }
  }
  return null
}

function hasWxFlag(callNode: ts.CallExpression): boolean {
  return callNode.arguments.some((arg) => {
    if (!ts.isObjectLiteralExpression(arg)) return false
    return arg.properties.some(
      p => ts.isPropertyAssignment(p) && p.name.getText() === 'flag' && stringValue(p.initializer) === 'wx',
    )
  })
}

function checkRawCaseFs(sourceFile: ts.SourceFile, rel: string, out: Violation[], bindings: FsBindings): void {
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const mod = node.moduleSpecifier.text
      if (mod === 'node:fs' || mod === 'fs' || mod === 'node:fs/promises' || mod === 'fs/promises') {
        const clause = node.importClause
        if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) {
          const names = clause.namedBindings.elements
            .map(e => (e.propertyName ?? e.name).text)
            .filter(n => FS_METHODS.has(n))
          if (names.length > 0) {
            out.push({
              line: lineOf(sourceFile, node),
              ruleId: 'no-raw-case-fs',
              message:
                `${rel}:${lineOf(sourceFile, node)}: [no-raw-case-fs: raw file write] — `
                + `use caseFiles/writeAtomic instead of importing ${names.join(', ')}`,
            })
          }
        }
      }
    }
    const info = fsCallInfo(node, sourceFile, bindings)
    if (info) {
      const subkind = FS_WRITE_METHODS.has(info.method) ? 'raw file write' : 'raw case read'
      const hint = subkind === 'raw file write'
        ? 'route through writeAtomic/appendContained/assertRealPath'
        : 'read through caseFiles/finalFile'
      out.push({
        line: lineOf(sourceFile, node),
        ruleId: 'no-raw-case-fs',
        message: `${rel}:${lineOf(sourceFile, node)}: [no-raw-case-fs: ${subkind}] — ${hint} (${info.text})`,
      })
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
}

function isFunctionNode(node: ts.Node): boolean {
  return ts.isFunctionDeclaration(node)
    || ts.isFunctionExpression(node)
    || ts.isArrowFunction(node)
    || ts.isMethodDeclaration(node)
}

function toctouTargetArg(method: string, callNode: ts.CallExpression): ts.Expression | null {
  if (['writeFileSync', 'appendFileSync', 'rmSync', 'rmdirSync', 'unlinkSync', 'chmodSync', 'openSync', 'createWriteStream'].includes(method)) {
    return callNode.arguments[0] ?? null
  }
  if (['renameSync', 'copyFileSync', 'cpSync'].includes(method)) {
    return callNode.arguments[1] ?? null
  }
  return null
}

function checkExistsBeforeWriteToctou(sourceFile: ts.SourceFile, rel: string, out: Violation[], bindings: FsBindings): void {
  const scanScope = (scopeNode: ts.Node): void => {
    const existsArgs = new Map<string, number>()
    const walk = (node: ts.Node): void => {
      if (node !== scopeNode && isFunctionNode(node)) {
        scanScope(node)
        return
      }
      const info = fsCallInfo(node, sourceFile, bindings)
      if (info) {
        if (info.method === 'existsSync' && info.node.arguments[0]) {
          const key = info.node.arguments[0].getText(sourceFile)
          if (!existsArgs.has(key)) existsArgs.set(key, lineOf(sourceFile, node))
        } else if (!hasWxFlag(info.node)) {
          const targetArg = toctouTargetArg(info.method, info.node)
          if (targetArg) {
            const key = targetArg.getText(sourceFile)
            const firstLine = existsArgs.get(key)
            if (firstLine !== undefined) {
              out.push({
                line: lineOf(sourceFile, node),
                ruleId: 'no-exists-before-write-toctou',
                message:
                  `${rel}:${lineOf(sourceFile, node)}: [no-exists-before-write-toctou] — `
                  + `existsSync(${key}) at line ${firstLine} before ${info.method}; use lstatSync, O_NOFOLLOW, or flag:'wx'`,
              })
            }
          }
        }
      }
      ts.forEachChild(node, walk)
    }
    walk(scopeNode)
  }
  scanScope(sourceFile)
}

const FORBIDDEN_DESTRUCTIVE_ENV_KEYS = new Set(['DSH_HOME', 'BSIM_HOME', 'BSIM_WORKSPACE'])
const DESTRUCTIVE_CMD_ALIAS_RE = /^(?:clean|uninstall|archive|restore|purge)(?:Command|Cmd)$/

function collectAmbientCallAliases(sourceFile: ts.SourceFile): Set<string> {
  const names = new Set<string>()
  for (const stmt of sourceFile.statements) {
    if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue
    const mod = stmt.moduleSpecifier.text
    const clause = stmt.importClause?.namedBindings
    if (!clause || !ts.isNamedImports(clause)) continue
    for (const el of clause.elements) {
      const imported = (el.propertyName ?? el.name).text
      if ((mod === 'node:os' || mod === 'os') && imported === 'homedir') names.add(el.name.text)
      if ((mod === 'node:process' || mod === 'process') && imported === 'cwd') names.add(el.name.text)
    }
  }
  return names
}

function checkAmbientDefaultInDestructiveCli(sourceFile: ts.SourceFile, rel: string, out: Violation[]): void {
  if (!rel.startsWith('packages/bizsim-pack/scripts/bsim/')) return
  const ambientFns = collectAmbientCallAliases(sourceFile)
  const checkCommandObject = (obj: ts.ObjectLiteralExpression, varName: string | null = null): void => {
    const hasDestructiveFlag = obj.properties.some(
      p => ts.isPropertyAssignment(p) && p.name.getText(sourceFile) === 'destructive' && p.initializer.kind === ts.SyntaxKind.TrueKeyword,
    )
    const isListedDestructive = varName !== null
      && (DESTRUCTIVE_COMMANDS.has(varName) || DESTRUCTIVE_CMD_ALIAS_RE.test(varName))
    if (isListedDestructive && !hasDestructiveFlag) {
      out.push({
        line: lineOf(sourceFile, obj),
        ruleId: 'no-ambient-default-in-destructive-cli',
        message:
          `${rel}:${lineOf(sourceFile, obj)}: [no-ambient-default-in-destructive-cli] — `
          + `destructive command \`${varName}\` must declare destructive: true`,
      })
    }
    if (!hasDestructiveFlag && !isListedDestructive) return
    const visit = (node: ts.Node): void => {
      if (ts.isPropertyAccessExpression(node)) {
        const text = node.getText(sourceFile)
        if (text === 'process.env.DSH_HOME' || text === 'process.env.BSIM_HOME' || text === 'process.env.BSIM_WORKSPACE') {
          out.push({
            line: lineOf(sourceFile, node),
            ruleId: 'no-ambient-default-in-destructive-cli',
            message:
              `${rel}:${lineOf(sourceFile, node)}: [no-ambient-default-in-destructive-cli] — `
              + `destructive command cannot fall back to ${text}`,
          })
        }
      } else if (ts.isElementAccessExpression(node) && node.expression.getText(sourceFile) === 'process.env') {
        const key = stringValue(node.argumentExpression)
        if (key && FORBIDDEN_DESTRUCTIVE_ENV_KEYS.has(key)) {
          out.push({
            line: lineOf(sourceFile, node),
            ruleId: 'no-ambient-default-in-destructive-cli',
            message:
              `${rel}:${lineOf(sourceFile, node)}: [no-ambient-default-in-destructive-cli] — `
              + `destructive command cannot fall back to process.env['${key}']`,
          })
        }
      } else if (
        ts.isVariableDeclaration(node)
        && node.initializer
        && node.initializer.getText(sourceFile) === 'process.env'
        && ts.isObjectBindingPattern(node.name)
      ) {
        for (const el of node.name.elements) {
          const key = el.propertyName ? el.propertyName.getText(sourceFile) : el.name.getText(sourceFile)
          if (FORBIDDEN_DESTRUCTIVE_ENV_KEYS.has(key)) {
            out.push({
              line: lineOf(sourceFile, el),
              ruleId: 'no-ambient-default-in-destructive-cli',
              message:
                `${rel}:${lineOf(sourceFile, el)}: [no-ambient-default-in-destructive-cli] — `
                + `destructive command cannot fall back to process.env.${key}`,
            })
          }
        }
      } else if (ts.isCallExpression(node)) {
        const callee = node.expression.getText(sourceFile)
        if (callee === 'os.homedir' || callee === 'process.cwd' || ambientFns.has(callee)) {
          out.push({
            line: lineOf(sourceFile, node),
            ruleId: 'no-ambient-default-in-destructive-cli',
            message:
              `${rel}:${lineOf(sourceFile, node)}: [no-ambient-default-in-destructive-cli] — `
              + `destructive command cannot fall back to ${callee}()`,
          })
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(obj)
  }
  const walk = (node: ts.Node): void => {
    if (ts.isObjectLiteralExpression(node)) {
      const varName = ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)
        ? node.parent.name.text
        : null
      checkCommandObject(node, varName)
    }
    ts.forEachChild(node, walk)
  }
  walk(sourceFile)
}

function checkHardcodedDevPortInTests(sourceFile: ts.SourceFile, rel: string, out: Violation[]): void {
  if (!isTestPortTarget(rel)) return
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const callee = ts.isPropertyAccessExpression(node.expression)
        ? node.expression.name.text
        : node.expression.getText(sourceFile)
      const first = node.arguments[0]
      if (
        (callee === 'listen' || callee === 'withPortBusy' || callee === 'probe')
        && first
        && ts.isNumericLiteral(first)
        && (first.text === '3132' || first.text === '3080')
      ) {
        out.push({
          line: lineOf(sourceFile, node),
          ruleId: 'no-hardcoded-dev-port-in-tests',
          message:
            `${rel}:${lineOf(sourceFile, node)}: [no-hardcoded-dev-port-in-tests] — `
            + `bind port 0 instead of hardcoded dev port ${first.text}`,
        })
      }
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      if (/(?:--port\s+|(?:127\.0\.0\.1|localhost):)(?:3132|3080)\b/.test(node.text)) {
        out.push({
          line: lineOf(sourceFile, node),
          ruleId: 'no-hardcoded-dev-port-in-tests',
          message: `${rel}:${lineOf(sourceFile, node)}: [no-hardcoded-dev-port-in-tests] — avoid binding dev GUI port 3132/3080 in tests`,
        })
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
}

interface PredicateLocation {
  rel: string
  line: number
}

function collectExportedPredicates(sourceFile: ts.SourceFile, rel: string, map: Map<string, PredicateLocation[]>): void {
  const record = (name: string, node: ts.Node): void => {
    if (!/^(?:is|has)[A-Z]/.test(name)) return
    let list = map.get(name)
    if (!list) {
      list = []
      map.set(name, list)
    }
    list.push({ rel, line: lineOf(sourceFile, node) })
  }
  for (const stmt of sourceFile.statements) {
    const mods = ts.canHaveModifiers(stmt) ? ts.getModifiers(stmt) : undefined
    const isExported = mods?.some(m => m.kind === ts.SyntaxKind.ExportKeyword) ?? false
    if (!isExported) continue
    if (ts.isFunctionDeclaration(stmt) && stmt.name) {
      record(stmt.name.text, stmt)
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) record(decl.name.text, decl)
      }
    }
  }
}

function applyAllows(
  rawViolations: readonly Violation[],
  allows: LineAllow[],
  malformErrors: readonly string[],
  rel: string,
  allowMap: Record<string, Array<{ id: string }>>,
): string[] {
  const stem = stripScriptExt(rel)
  const legacyEntries = allowMap[rel]
    ?? allowMap[`${stem}.mjs`]
    ?? allowMap[`${stem}.ts`]
    ?? allowMap[`${stem}.tsx`]
    ?? []
  const legacyAllowed = new Set(legacyEntries.map(entry => entry.id))
  const kept = [...malformErrors]
  for (const v of rawViolations) {
    if (legacyAllowed.has(v.ruleId)) continue
    const hit = allows.find(a => a.ruleId === v.ruleId && a.targetLine === v.line)
    if (hit) {
      hit.used = true
      continue
    }
    kept.push(v.message)
  }
  for (const a of allows) {
    if (!a.used) {
      kept.push(`${rel}:${a.line}: stale bizsim-lint-allow (${a.ruleId}) — remove unused exemption`)
    }
  }
  return kept
}

function unwrapParens(expr: ts.Expression | undefined): ts.Expression | undefined {
  let cur = expr
  while (cur && ts.isParenthesizedExpression(cur)) cur = cur.expression
  return cur
}

function isSentinelReturn(expr: ts.Expression | undefined): boolean {
  if (!expr) return false
  if (expr.kind === ts.SyntaxKind.NullKeyword) return true
  if (expr.kind === ts.SyntaxKind.FalseKeyword) return true
  if (ts.isIdentifier(expr) && expr.text === 'undefined') return true
  if (ts.isArrayLiteralExpression(expr) && expr.elements.length === 0) return true
  if (ts.isObjectLiteralExpression(expr) && expr.properties.length === 0) return true
  if (
    ts.isNewExpression(expr)
    && (!expr.arguments || expr.arguments.length === 0)
    && ts.isIdentifier(expr.expression)
    && (expr.expression.text === 'Map' || expr.expression.text === 'Set')
  ) {
    return true
  }
  return false
}

function isFallbackValue(expr: ts.Expression | undefined): boolean {
  if (!expr) return false
  return ts.isNumericLiteral(expr)
}

function isSentinelAssign(stmt: ts.Node): boolean {
  if (!ts.isExpressionStatement(stmt)) return false
  const expr = stmt.expression
  return ts.isBinaryExpression(expr)
    && expr.operatorToken.kind === ts.SyntaxKind.EqualsToken
    && isFallbackValue(unwrapParens(expr.right))
}

const ERROR_REPORT_METHODS = new Set([
  'push',
  'warn',
  'error',
  'reject',
  'send',
  'logHost',
  'emitHostTrace',
  'reportClientWarn',
  'noteArtifactError',
  'recordReadFailure',
  'pushUniqueError',
])

function referencesIdentifier(node: ts.Node, name: string): boolean {
  let found = false
  const visit = (cur: ts.Node): void => {
    if (found) return
    if (ts.isIdentifier(cur)) {
      const parent = cur.parent
      if (ts.isPropertyAccessExpression(parent) && parent.name === cur) return
      if (ts.isPropertyAssignment(parent) && parent.name === cur) return
      if (cur.text === name) {
        found = true
        return
      }
    }
    ts.forEachChild(cur, visit)
  }
  visit(node)
  return found
}

function catchReportsError(block: ts.Block, errName: string | null): boolean {
  const errNames = new Set<string>(errName ? [errName] : [])
  if (errName) {
    const collectDerived = (node: ts.Node): void => {
      if (ts.isFunctionLike(node)) return
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        const initializer = node.initializer
        if ([...errNames].some(name => referencesIdentifier(initializer, name))) {
          errNames.add(node.name.text)
        }
      }
      ts.forEachChild(node, collectDerived)
    }
    collectDerived(block)
  }
  let reported = false
  const check = (node: ts.Node): void => {
    if (reported || ts.isFunctionLike(node)) return
    if (ts.isThrowStatement(node)) { reported = true; return }
    if (errNames.size > 0 && ts.isCallExpression(node)) {
      const callee = node.expression
      const methodName = ts.isPropertyAccessExpression(callee)
        ? callee.name.text
        : (ts.isIdentifier(callee) ? callee.text : '')
      if (
        ERROR_REPORT_METHODS.has(methodName)
        && node.arguments.some(arg => [...errNames].some(name => referencesIdentifier(arg, name)))
      ) {
        reported = true
        return
      }
    }
    ts.forEachChild(node, check)
  }
  check(block)
  return reported
}

function catchInspectsError(block: ts.Block, errName: string | null): boolean {
  let inspected = false
  const check = (node: ts.Node): void => {
    if (inspected || ts.isFunctionLike(node)) return
    if (errName) {
      if (ts.isPropertyAccessExpression(node) && node.expression.getText() === errName) {
        if (['code', 'name', 'status'].includes(node.name.text)) { inspected = true; return }
      }
      if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword) {
        if (node.left.getText() === errName) { inspected = true; return }
      }
      if (
        ts.isCallExpression(node)
        && ts.isIdentifier(node.expression)
        && node.expression.text === 'errorCodeOf'
        && node.arguments.some(arg => referencesIdentifier(arg, errName))
      ) {
        inspected = true
        return
      }
    }
    ts.forEachChild(node, check)
  }
  check(block)
  return inspected
}

function catchThrowsUnknown(block: ts.Block): boolean {
  let throws = false
  const walk = (node: ts.Node): void => {
    if (throws || ts.isFunctionLike(node)) return
    if (ts.isThrowStatement(node)) { throws = true; return }
    ts.forEachChild(node, walk)
  }
  walk(block)
  return throws
}

function reportSilentCollapse(sourceFile: ts.SourceFile, rel: string, node: ts.Node, reason: string, out: Violation[]): void {
  const line = lineOf(sourceFile, node)
  out.push({
    line,
    ruleId: 'no-silent-error-collapse',
    message: `${rel}:${line}: [no-silent-error-collapse] — ${reason}`,
  })
}

function checkSilentErrorCollapse(sourceFile: ts.SourceFile, rel: string, out: Violation[]): void {
  const scan = (node: ts.Node): void => {
    if (ts.isTryStatement(node) && node.catchClause) {
      const errName = node.catchClause.variableDeclaration && ts.isIdentifier(node.catchClause.variableDeclaration.name)
        ? node.catchClause.variableDeclaration.name.text
        : null
      const block = node.catchClause.block
      if (!catchReportsError(block, errName)) {
        if (!catchInspectsError(block, errName)) {
          const findFallbacks = (cur: ts.Node): void => {
            if (ts.isFunctionLike(cur)) return
            if (ts.isReturnStatement(cur) && isSentinelReturn(cur.expression)) {
              reportSilentCollapse(sourceFile, rel, cur, 'catch returns sentinel without checking error.code/GrammarError or reporting error', out)
              return
            }
            if (isSentinelAssign(cur)) {
              reportSilentCollapse(sourceFile, rel, cur, 'catch assigns default fallback without checking error.code/GrammarError or reporting error', out)
              return
            }
            ts.forEachChild(cur, findFallbacks)
          }
          findFallbacks(block)
        } else if (!catchThrowsUnknown(block)) {
          const sentinelVars = new Set<string>()
          const checkPartialStmt = (stmt: ts.Statement): void => {
            if (ts.isVariableStatement(stmt)) {
              for (const decl of stmt.declarationList.declarations) {
                if (ts.isIdentifier(decl.name) && isSentinelReturn(decl.initializer)) {
                  sentinelVars.add(decl.name.text)
                }
              }
              return
            }
            if (ts.isReturnStatement(stmt)) {
              const expr = stmt.expression ? unwrapParens(stmt.expression) : undefined
              if (isSentinelReturn(expr) || (expr && ts.isIdentifier(expr) && sentinelVars.has(expr.text))) {
                reportSilentCollapse(
                  sourceFile,
                  rel,
                  stmt,
                  'catch tail returns sentinel unconditionally after partial error check without rethrowing unknown errors',
                  out,
                )
              }
              return
            }
            if (ts.isIfStatement(stmt) && unwrapParens(stmt.expression)?.kind === ts.SyntaxKind.TrueKeyword) {
              if (ts.isBlock(stmt.thenStatement)) stmt.thenStatement.statements.forEach(checkPartialStmt)
              else checkPartialStmt(stmt.thenStatement)
            }
          }
          for (const stmt of block.statements) {
            checkPartialStmt(stmt)
          }
        }
      }
    }
    ts.forEachChild(node, scan)
  }
  scan(sourceFile)
}

function isJsonParseCall(expr: ts.Expression | undefined, sourceFile: ts.SourceFile): boolean {
  const base = unwrapParens(expr)
  return Boolean(base && ts.isCallExpression(base) && base.expression.getText(sourceFile) === 'JSON.parse')
}

function hasObjectGuardInNode(node: ts.Node, varName: string, sourceFile: ts.SourceFile): boolean {
  let guarded = false
  const walk = (cur: ts.Node): void => {
    if (guarded || ts.isFunctionLike(cur)) return
    if (ts.isPrefixUnaryExpression(cur) && cur.operator === ts.SyntaxKind.ExclamationToken) {
      const inner = unwrapParens(cur.operand)
      if (inner && ts.isIdentifier(inner) && inner.text === varName) { guarded = true; return }
    }
    if (ts.isTypeOfExpression(cur)) {
      const inner = unwrapParens(cur.expression)
      if (inner && ts.isIdentifier(inner) && inner.text === varName) { guarded = true; return }
    }
    if (ts.isCallExpression(cur) && cur.arguments.some((arg) => {
      const a = unwrapParens(arg)
      return Boolean(a && ts.isIdentifier(a) && a.text === varName)
    })) {
      const callee = cur.expression.getText(sourceFile)
      if (/^(?:isRecord|Array\.isArray|validate\w+)$/.test(callee)) { guarded = true; return }
    }
    if (ts.isBinaryExpression(cur)) {
      const l = unwrapParens(cur.left)
      const r = unwrapParens(cur.right)
      const isNullishCmp = (n: ts.Expression | undefined): boolean =>
        Boolean(n && (n.kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(n) && n.text === 'undefined')))
      if ((l && ts.isIdentifier(l) && l.text === varName && isNullishCmp(r))
        || (r && ts.isIdentifier(r) && r.text === varName && isNullishCmp(l))) {
        guarded = true
        return
      }
    }
    ts.forEachChild(cur, walk)
  }
  walk(node)
  return guarded
}

function checkUncheckedJsonDeref(sourceFile: ts.SourceFile, rel: string, out: Violation[]): void {
  const seen = new Set<string>()
  const report = (node: ts.Node): void => {
    const line = lineOf(sourceFile, node)
    const key = `${line}`
    if (seen.has(key)) return
    seen.add(key)
    out.push({
      line,
      ruleId: 'no-unchecked-json-deref',
      message: `${rel}:${line}: [no-unchecked-json-deref] — check parsed JSON object via readJsonObject/parseJsonObject before dereferencing`,
    })
  }
  const scanInline = (node: ts.Node): void => {
    if ((ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) && !node.questionDotToken) {
      if (isJsonParseCall(node.expression, sourceFile)) report(node)
    }
    ts.forEachChild(node, scanInline)
  }
  scanInline(sourceFile)

  const scanBlock = (stmts: readonly ts.Statement[]): void => {
    const unchecked = new Set<string>()
    const visitExpr = (cur: ts.Node): void => {
      if (ts.isFunctionLike(cur)) {
        if ('body' in cur && cur.body && ts.isBlock(cur.body)) scanBlock(cur.body.statements)
        return
      }
      const matchedName = [...unchecked].find(name => cur.getText(sourceFile).includes(name)) ?? ''
      if (matchedName && hasObjectGuardInNode(cur, matchedName, sourceFile)) {
        for (const name of [...unchecked]) {
          if (hasObjectGuardInNode(cur, name, sourceFile)) unchecked.delete(name)
        }
      }
      if ((ts.isPropertyAccessExpression(cur) || ts.isElementAccessExpression(cur)) && !cur.questionDotToken) {
        const base = unwrapParens(cur.expression)
        if (base && ts.isIdentifier(base) && unchecked.has(base.text)) {
          report(cur)
        }
      }
      ts.forEachChild(cur, visitExpr)
    }
    for (const stmt of stmts) {
      if (ts.isVariableStatement(stmt)) {
        for (const decl of stmt.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && decl.initializer && isJsonParseCall(decl.initializer, sourceFile)) {
            unchecked.add(decl.name.text)
          } else if (decl.initializer) {
            visitExpr(decl.initializer)
          }
        }
        continue
      }
      if (ts.isIfStatement(stmt)) {
        for (const name of [...unchecked]) {
          if (hasObjectGuardInNode(stmt.expression, name, sourceFile)) unchecked.delete(name)
        }
      }
      if (ts.isBlock(stmt)) {
        scanBlock(stmt.statements)
        continue
      }
      if (ts.isTryStatement(stmt)) {
        scanBlock(stmt.tryBlock.statements)
        if (stmt.catchClause) scanBlock(stmt.catchClause.block.statements)
        if (stmt.finallyBlock) scanBlock(stmt.finallyBlock.statements)
        continue
      }
      visitExpr(stmt)
    }
  }
  scanBlock(sourceFile.statements)
}

/** Structural and domain invariant violations in one module source, excluding reviewed line exemptions. */
export function violationsIn(
  source: string,
  rel: string,
  allow: Record<string, Array<{ id: string }>> = ALLOW,
  options: { extraSources?: ReadonlyArray<{ source: string; rel: string }>; sourceFile?: ts.SourceFile } = {},
): string[] {
  const sourceFile = options.sourceFile ?? parseTsSourceFile(rel, source)
  const { allows, errors: malformErrors } = parseLineAllows(sourceFile, source, rel)
  const raw: Violation[] = []

  if (isProductFile(rel)) {
    const bindings = collectFsBindings(sourceFile)
    if (!STEM_CHANNEL_FILES.has(stripScriptExt(rel))) checkMdStructureRederive(sourceFile, rel, raw)
    if (isCaseDomainFile(rel)) checkRawCaseFs(sourceFile, rel, raw, bindings)
    checkExistsBeforeWriteToctou(sourceFile, rel, raw, bindings)
    checkAmbientDefaultInDestructiveCli(sourceFile, rel, raw)
    checkSilentErrorCollapse(sourceFile, rel, raw)
    checkUncheckedJsonDeref(sourceFile, rel, raw)
  }
  if (isTestPortTarget(rel)) {
    checkHardcodedDevPortInTests(sourceFile, rel, raw)
  }

  if (options.extraSources && options.extraSources.length > 0) {
    const preds = new Map<string, PredicateLocation[]>()
    if (isProductFile(rel)) collectExportedPredicates(sourceFile, rel, preds)
    for (const extra of options.extraSources) {
      collectExportedPredicates(parseTsSourceFile(extra.rel, extra.source), extra.rel, preds)
    }
    for (const [name, locs] of preds) {
      const files = new Set(locs.map(l => l.rel))
      if (files.size > 1 && locs[0]) {
        const where = locs.map(l => `${l.rel}:${l.line}`).join(', ')
        raw.push({
          line: locs[0].line,
          ruleId: 'no-duplicate-exported-predicate',
          message: `${locs[0].rel}:${locs[0].line}: [no-duplicate-exported-predicate] — \`${name}\` exported by multiple modules (${where})`,
        })
      }
    }
  }

  return applyAllows(raw, allows, malformErrors, rel, allow)
}

export function checkDocumentOnly(
  root: string,
  {
    maxPackLintAllow = MAX_PACK_LINT_ALLOW,
    errorSwallowCeilings = ERROR_SWALLOW_CEILINGS,
  }: {
    maxPackLintAllow?: number
    errorSwallowCeilings?: Readonly<Record<ErrorSwallowKind, number>>
  } = {},
): { ok: boolean; errors: string[] } {
  const errors: string[] = []
  const predicates = new Map<string, PredicateLocation[]>()
  const swallowHits: Record<ErrorSwallowKind, string[]> = {
    emptyCatch: [],
    catchContinue: [],
    catchStringSentinel: [],
    dotCatchSwallow: [],
    uncheckedResponseJsonCast: [],
  }
  const prodFiles: string[] = []
  let packLintAllowCount = 0
  for (const dir of PROD_SCAN_DIRS) {
    prodFiles.push(...collectJsFiles(path.join(root, dir), root))
  }
  for (const rel of prodFiles) {
    if (rel.startsWith('packages/bizsim-pack/lib/')) continue
    const source = fs.readFileSync(path.join(root, rel), 'utf8')
    const sourceFile = parseTsSourceFile(rel, source)
    packLintAllowCount += parseLineAllows(sourceFile, source, rel).allows.length
    const fileSwallows = collectErrorSwallowHits(sourceFile, rel)
    for (const kind of Object.keys(swallowHits) as ErrorSwallowKind[]) {
      swallowHits[kind].push(...fileSwallows[kind])
    }
    errors.push(...violationsIn(source, rel, ALLOW, { sourceFile }))
    collectExportedPredicates(sourceFile, rel, predicates)
  }
  if (Number.isInteger(maxPackLintAllow) && packLintAllowCount > maxPackLintAllow) {
    errors.push(
      `packages/bizsim-pack: bizsim-lint-allow count (${packLintAllowCount}) exceeds ceiling ${maxPackLintAllow}; `
      + 'remove dead exemptions or settle the ceiling explicitly',
    )
  }
  for (const kind of Object.keys(swallowHits) as ErrorSwallowKind[]) {
    const ceiling = errorSwallowCeilings[kind]
    const locs = swallowHits[kind]
    if (Number.isInteger(ceiling) && locs.length > ceiling) {
      errors.push(
        `packages/bizsim-pack: [error-swallow-ratchet:${kind}] count (${locs.length}) exceeds ceiling ${ceiling}; `
        + `handle or narrow the error explicitly — ${locs.join(', ')}`,
      )
    }
  }
  for (const [name, locs] of predicates) {
    const files = new Set(locs.map(l => l.rel))
    if (files.size > 1 && locs[0]) {
      const where = locs.map(l => `${l.rel}:${l.line}`).join(', ')
      errors.push(
        `${locs[0].rel}:${locs[0].line}: [no-duplicate-exported-predicate] — \`${name}\` exported by multiple modules (${where})`,
      )
    }
  }
  for (const rel of scannedTestFiles(root)) {
    if (!isTestPortTarget(rel)) continue
    const source = fs.readFileSync(path.join(root, rel), 'utf8')
    errors.push(...violationsIn(source, rel))
  }
  return { ok: errors.length === 0, errors }
}
