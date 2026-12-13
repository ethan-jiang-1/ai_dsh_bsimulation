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
