import ts from 'typescript'
import { isVerifyCacheActive, registerVerifyCacheReset } from './lib.ts'

export interface VerifyAstEntry {
  readonly text: string
  readonly sf: ts.SourceFile
}

let activeAstCache = new Map<string, VerifyAstEntry>()
registerVerifyCacheReset(() => {
  activeAstCache = new Map()
})

/** Map a file path extension to its TypeScript AST `ScriptKind`. */
export function scriptKindForPath(rel: string): ts.ScriptKind {
  const lower = rel.toLowerCase()
  if (lower.endsWith('.tsx')) return ts.ScriptKind.TSX
  if (lower.endsWith('.ts') || lower.endsWith('.mts') || lower.endsWith('.cts')) return ts.ScriptKind.TS
  if (lower.endsWith('.jsx')) return ts.ScriptKind.JSX
  return ts.ScriptKind.JS
}

/** Parse one JS/TS/JSX/TSX source string into a TypeScript `SourceFile` with parent pointers. */
export function parseTsSourceFile(rel: string, sourceText: string): ts.SourceFile {
  const normalized = rel.replaceAll('\\', '/')
  const caching = isVerifyCacheActive()
  if (caching) {
    const cached = activeAstCache.get(normalized)
    if (cached?.text === sourceText) return cached.sf
  }
  const sf = ts.createSourceFile(normalized, sourceText, ts.ScriptTarget.ES2024, true, scriptKindForPath(normalized))
  if (caching) {
    activeAstCache.set(normalized, { text: sourceText, sf })
  }
  return sf
}

/** Extract static string literal text from a call argument expression, if any. */
export function stringArgText(expr: ts.Expression | undefined): string | null {
  if (!expr) return null
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return expr.text
  return null
}

/** True when a callee performs dynamic `import()`, `require()`, `require.resolve()`, or `import.meta.resolve()`. */
export function isModuleResolutionCall(callee: ts.LeftHandSideExpression): boolean {
  if (callee.kind === ts.SyntaxKind.ImportKeyword) return true
  if (ts.isIdentifier(callee) && callee.text === 'require') return true
  if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== 'resolve') return false
  if (ts.isIdentifier(callee.expression) && callee.expression.text === 'require') return true
  return ts.isMetaProperty(callee.expression)
    && callee.expression.keywordToken === ts.SyntaxKind.ImportKeyword
    && callee.expression.name.text === 'meta'
}
