import ts from 'typescript'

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
  return ts.createSourceFile(rel, sourceText, ts.ScriptTarget.ES2024, true, scriptKindForPath(rel))
}
