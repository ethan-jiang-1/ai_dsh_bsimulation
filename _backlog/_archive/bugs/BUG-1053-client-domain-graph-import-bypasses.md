---
status: 已修
opened: 2026-12-23
severity: P0
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-static-gate-bypass
review: agent
reviewed: 2026-12-23
reviewer: subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
review_note: pnpm backlog:prove-red BUG-1053-client-domain-graph-import-bypasses -> RED (Expected values to be strictly equal) / GREEN (tests/checks/gates/ts-structural-guards.test.ts :: client-domain-graph catches dynamic imports, import types, and repo re-entry paths); approved by subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
---

# BUG-1053: verify-client-domain-graph ignores dynamic import(), ImportTypeNode, and escaping re-entry paths

## 症状

`checks/gates/verify-client-domain-graph.ts` (`checkClientDomainGraph`) enforces zero sibling-domain imports and zero import cycles under `packages/bizsim-pack/src/client/`. When two sibling domains cross-import and form a cycle via dynamic `import()`, `ImportTypeNode` (`import('...').B`), or `../../../src/client/<sibling>/...`, the gate returns `{"ok":true,"errors":[]}`.

## 根因

1. `collectRelativeImports()` inspects only static `ts.isImportDeclaration` and `ts.isExportDeclaration` nodes, ignoring dynamic `import(...)`, `require(...)`, `import.meta.resolve(...)`, `import x = require(...)`, and `ts.isImportTypeNode`.
2. `resolveImport()` returns `null` whenever the normalized path starts with `../`, even when the relative path escapes `client/` and re-enters `packages/bizsim-pack/src/client/<other-domain>/...`.

Boundary: imports from `contract/`, top-level assembly files (`index.ts`, `registration.ts`, `apply.ts`), and genuine non-client relative imports (e.g. `../../shared/...`) must continue to be allowed.

## 复现

Run `checkClientDomainGraph(tmp)` on a temp root containing:
- `<tmp>/packages/bizsim-pack/src/client/cases/a.ts`: `export const load = () => import('../decision/b.ts')`
- `<tmp>/packages/bizsim-pack/src/client/cases/c.ts`: `export type T = import('../decision/b.ts').B`
- `<tmp>/packages/bizsim-pack/src/client/cases/d.ts`: `import { B } from '../../../src/client/decision/b.ts'\nexport { B }`
- `<tmp>/packages/bizsim-pack/src/client/decision/b.ts`: `export const B = 1\nexport const back = () => import('../cases/a.ts')`

Observed output:
```json
{"ok":true,"errors":[]}
```

Expected output: `ok: false` reporting sibling-domain layering violations (`cases -> decision` and `decision -> cases`) and the import cycle.

## 本该红的检查

检查面：客户端分层架构门禁（AST 覆盖）。`collectRelativeImports` 仅遍历静态 `import`/`export` 声明且 `resolveImport` 未将逃逸后重新进入 `src/client/` 的路径归一化解析回来。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060; BUG-1061

## 修好判据

- 永久回归: tests/checks/gates/ts-structural-guards.test.ts :: client-domain-graph catches dynamic imports, import types, and repo re-entry paths
- 必须保持：`contract/`、`src/shared/` 与顶层装配文件边继续合法。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/checks/gates/ts-structural-guards.test.ts :: client-domain-graph catches dynamic imports, import types, and repo re-entry paths` 失败（见 `prove-red --batch`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1053-client-domain-graph-import-bypasses`（反向补丁见下）。

```diff
diff --git b/checks/gates/verify-client-domain-graph.ts a/checks/gates/verify-client-domain-graph.ts
index 329b6828..e7a4423f 100644
--- b/checks/gates/verify-client-domain-graph.ts
+++ a/checks/gates/verify-client-domain-graph.ts
@@ -69,39 +69,15 @@ function domainUnitOf(rel: string): string {
   return top
 }
 
-function stringArgText(expr: ts.Expression | undefined): string | null {
-  if (!expr) return null
-  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return expr.text
-  return null
-}
-
-function isModuleResolutionCall(callee: ts.LeftHandSideExpression): boolean {
-  if (callee.kind === ts.SyntaxKind.ImportKeyword) return true
-  if (ts.isIdentifier(callee) && callee.text === 'require') return true
-  if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== 'resolve') return false
-  if (ts.isIdentifier(callee.expression) && callee.expression.text === 'require') return true
-  return ts.isMetaProperty(callee.expression)
-    && callee.expression.keywordToken === ts.SyntaxKind.ImportKeyword
-    && callee.expression.name.text === 'meta'
-}
-
 function collectRelativeImports(rel: string, sourceText: string): string[] {
   const sourceFile = parseTsSourceFile(rel, sourceText)
   const specs: string[] = []
-  const push = (spec: string | null): void => {
-    if (spec && spec.startsWith('.')) specs.push(spec)
-  }
   const visit = (node: ts.Node): void => {
     if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
       && node.moduleSpecifier
       && ts.isStringLiteral(node.moduleSpecifier)) {
-      push(node.moduleSpecifier.text)
-    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
-      push(stringArgText(node.moduleReference.expression))
-    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
-      push(node.argument.literal.text)
-    } else if (ts.isCallExpression(node) && isModuleResolutionCall(node.expression)) {
-      push(stringArgText(node.arguments[0]))
+      const spec = node.moduleSpecifier.text
+      if (spec.startsWith('.')) specs.push(spec)
     }
     ts.forEachChild(node, visit)
   }
@@ -110,12 +86,8 @@ function collectRelativeImports(rel: string, sourceText: string): string[] {
 }
 
 function resolveImport(rel: string, spec: string, availableSet: Set<string>): string | null {
-  let raw = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec))
-  if (raw === '..' || raw.startsWith('../')) {
-    const fromRepo = path.posix.normalize(path.posix.join(CLIENT_DIR, path.posix.dirname(rel), spec))
-    if (!fromRepo.startsWith(`${CLIENT_DIR}/`)) return null
-    raw = fromRepo.slice(`${CLIENT_DIR}/`.length)
-  }
+  const raw = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec))
+  if (raw === '..' || raw.startsWith('../')) return null
   if (availableSet.has(raw)) return raw
   for (const ext of ['.ts', '.tsx', '.mjs', '.js', '/index.ts', '/index.tsx', '/index.mjs']) {
     if (availableSet.has(`${raw}${ext}`)) return `${raw}${ext}`
```

## 修复关联

- `checks/gates/verify-client-domain-graph.ts`
- `checks/gates/host-boundary.ts`
- `checks/gates/ts-ast.ts`
