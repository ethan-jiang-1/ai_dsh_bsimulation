---
status: 已修
opened: 2026-12-23
severity: P1
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-static-gate-bypass
review: agent
reviewed: 2026-12-23
reviewer: subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
review_note: pnpm backlog:prove-red BUG-1058-plugin-entry-exports-syntactic-base-bypass -> RED (fake Error/Service allowed) / GREEN (tests/checks/gates/ts-structural-guards.test.ts :: plugin-entry-exports rejects classes extending fake Error or Service bindings); approved by subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
---

# BUG-1058: verify-plugin-entry-exports syntactic endsWith('Error')/.Service check exempts arbitrary exported classes

## 症状

`checks/gates/verify-plugin-entry-exports.ts` (`analyzePluginEntryExports`) forbids plugin entry files from exporting runtime values beyond Loader fields `{ name, inject, Config, apply }` (plus genuine `Service` / `Error` subclasses). Any arbitrary helper class that extends a local dummy class named `*Error` or `*.Service` passes with `errors: []`.

## 根因

The heritage-clause check uses `baseName === 'Service' || baseName.endsWith('.Service') || baseName === 'Error' || baseName.endsWith('Error')` purely on syntactic identifier text, without checking whether the base class actually resolves to built-in `Error` or `cordis`/`@deepseek-ai/*` `Service`.

Boundary: real `export class MyPluginError extends Error` and `export class MyService extends Service` (imported from `cordis` / public host package) must remain allowed.

## 复现

Call `analyzePluginEntryExports('packages/bizsim-pack/src/index.ts', src, 'dsh-bizsim-pack')` with:
```ts
class FakeError {}
const fake = { Service: class {} }
export const apply = () => {}
export class ArbitraryHelper extends FakeError {}
export class ArbitraryHelper2 extends fake.Service {}
```

Observed output:
```json
{"errors":[],"reportedNames":[]}
```

Expected output: errors rejecting `ArbitraryHelper` and `ArbitraryHelper2` as non-Loader runtime exports.

## 本该红的检查

检查面：插件入口导出契约门禁（绑定真实性）。测试仅覆盖普通函数/对象导出与直接 `extends Error`/`extends Service`，未覆盖同名本地伪造基类。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060; BUG-1061

## 修好判据

- 永久回归: tests/checks/gates/ts-structural-guards.test.ts :: plugin-entry-exports rejects classes extending fake Error or Service bindings
- 必须保持：继承真实全局 `Error` 或导入 `Service` 的导出类继续允许。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/checks/gates/ts-structural-guards.test.ts :: plugin-entry-exports rejects classes extending fake Error or Service bindings` 失败（见 `prove-red --batch`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1058-plugin-entry-exports-syntactic-base-bypass`（反向补丁见下）。

```diff
diff --git b/checks/gates/verify-plugin-entry-exports.ts a/checks/gates/verify-plugin-entry-exports.ts
index 2039ae93..6872b440 100644
--- b/checks/gates/verify-plugin-entry-exports.ts
+++ a/checks/gates/verify-plugin-entry-exports.ts
@@ -27,64 +27,9 @@ function lineOf(node: ts.Node, sourceFile: ts.SourceFile): number {
   return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
 }
 
-const CORDIS_MODULES = new Set(['cordis', '@deepseek-ai/cordis'])
-
-function collectAllowedBaseBindings(sourceFile: ts.SourceFile): {
-  serviceNames: Set<string>
-  serviceNamespaces: Set<string>
-  shadowedError: boolean
-} {
-  const serviceNames = new Set<string>()
-  const serviceNamespaces = new Set<string>()
-  let shadowedError = false
-  for (const stmt of sourceFile.statements) {
-    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier) && stmt.importClause) {
-      const fromCordis = CORDIS_MODULES.has(stmt.moduleSpecifier.text)
-      if (stmt.importClause.name?.text === 'Error') shadowedError = true
-      const named = stmt.importClause.namedBindings
-      if (named && ts.isNamespaceImport(named)) {
-        if (fromCordis) serviceNamespaces.add(named.name.text)
-        if (named.name.text === 'Error') shadowedError = true
-      } else if (named && ts.isNamedImports(named)) {
-        for (const el of named.elements) {
-          const imported = (el.propertyName ?? el.name).text
-          const local = el.name.text
-          if (local === 'Error') shadowedError = true
-          if (fromCordis && imported === 'Service') serviceNames.add(local)
-        }
-      }
-    } else if (ts.isClassDeclaration(stmt) && stmt.name?.text === 'Error') {
-      shadowedError = true
-    } else if (ts.isFunctionDeclaration(stmt) && stmt.name?.text === 'Error') {
-      shadowedError = true
-    } else if (ts.isVariableStatement(stmt)) {
-      for (const decl of stmt.declarationList.declarations) {
-        if (bindingNames(decl.name).includes('Error')) shadowedError = true
-      }
-    }
-  }
-  return { serviceNames, serviceNamespaces, shadowedError }
-}
-
-function isAllowedHeritageBase(
-  expr: ts.Expression,
-  allowed: ReturnType<typeof collectAllowedBaseBindings>,
-): boolean {
-  if (ts.isIdentifier(expr)) {
-    if (expr.text === 'Error') return !allowed.shadowedError
-    return allowed.serviceNames.has(expr.text)
-  }
-  if (ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression)) {
-    if (expr.name.text === 'Service' && allowed.serviceNamespaces.has(expr.expression.text)) return true
-    if (expr.name.text === 'Error' && expr.expression.text === 'globalThis') return true
-  }
-  return false
-}
-
 /** Collect runtime value exports of an entry file via TS AST (type-only exports emit nothing). */
 export function collectRuntimeValueExports(rel: string, sourceText: string): Map<string, RuntimeValueExport> {
   const sourceFile = parseTsSourceFile(rel, sourceText)
-  const allowedBases = collectAllowedBaseBindings(sourceFile)
   const exportsMap = new Map<string, RuntimeValueExport>()
   const add = (name: string, node: ts.Node, isClass = false): void => {
     if (!exportsMap.has(name)) exportsMap.set(name, { name, line: lineOf(node, sourceFile), isClass })
@@ -119,7 +64,8 @@ export function collectRuntimeValueExports(rel: string, sourceText: string): Map
       for (const clause of stmt.heritageClauses ?? []) {
         if (clause.token !== ts.SyntaxKind.ExtendsKeyword) continue
         for (const typeNode of clause.types) {
-          if (isAllowedHeritageBase(typeNode.expression, allowedBases)) {
+          const baseName = typeNode.expression.getText(sourceFile)
+          if (baseName === 'Service' || baseName.endsWith('.Service') || baseName === 'Error' || baseName.endsWith('Error')) {
             extendsAllowed = true
           }
         }
```

## 修复关联

- `checks/gates/verify-plugin-entry-exports.ts`
