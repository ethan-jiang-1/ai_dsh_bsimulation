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
review_note: pnpm backlog:prove-red BUG-1051-document-only-raw-case-fs-bypasses -> RED (no-raw-case-fs missed aliased fs) / GREEN (tests/checks/gates/document-only.test.ts :: no-raw-case-fs catches aliased, bracket, dynamic import, extracted, destructured, and promises aliases); approved by subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
---

# BUG-1051: document-only no-raw-case-fs bypassed by fs aliasing, bracket access, dynamic import, extraction, destructuring, and promises alias

## 症状

`checks/gates/document-only.ts` (`violationsIn`, rule `no-raw-case-fs`) enforces that case-domain modules under `packages/bizsim-pack/src/` and `scripts/` perform case I/O through `caseFiles` / `writeAtomic` instead of raw `node:fs` calls. All 6 common indirect call patterns return `[]` (0 violations).

## 根因

`collectFsBindings()` only collects top-level `ImportDeclaration` default/namespace identifiers and named `FS_METHODS` imports. `fsCallInfo()` only inspects `PropertyAccessExpression` nodes whose expression text literally matches one of those names, and `checkRawCaseFs()` ignores local variable rebindings (`const f = fs`), `ElementAccessExpression` (`fs['writeFileSync']`), dynamic `import('node:fs')`, method extraction (`const w = fs.writeFileSync`), destructured renames (`const { writeFileSync: wf } = fs`), and `const p = fs.promises`.

Boundary: allowlisted kernel files (`CASE_IO_KERNEL_FILES`, `DSH_HOME_DEPLOY_FILES`, `PACK_META_FILES`) and explicit single-line `// bizsim-lint-allow no-raw-case-fs: <reason>` exemptions must keep working without false positives on non-fs objects that happen to share method names.

## 复现

Call `violationsIn(src, 'packages/bizsim-pack/src/lib/example.ts')` from `checks/gates/document-only.ts` on each snippet:

```ts
// 1. alias
import fs from 'node:fs'
const f = fs
f.writeFileSync('state.json', '{}')

// 2. bracket (computed element access on fs — space before call avoids markdown link regex)
import * as fs from 'node:fs'
const method = 'writeFileSync'
fs[method] ('state.json', '{}')

// 3. dynImport
export async function go() { const m = await import('node:fs'); m.writeFileSync('state.json', '{}') }

// 4. extracted
import fs from 'node:fs'
const w = fs.writeFileSync
w('state.json', '{}')

// 5. destructured
import fs from 'node:fs'
const { writeFileSync: wf } = fs
wf('state.json', '{}')

// 6. promisesAlias
import fs from 'node:fs'
const p = fs.promises
export const go = () => p.writeFile('state.json', '{}')
```

Observed output:
```text
alias => []
bracket => []
dynImport => []
extracted => []
destructured => []
promisesAlias => []
```

Expected output: each snippet reports a `[no-raw-case-fs]` violation.

## 本该红的检查

检查面：静态域名不变量门禁（断言/语法覆盖）。`document-only` 规则仅匹配直接导入名与点号调用，未追踪导入绑定/解构/别名/动态 `import('node:fs')`/下标访问。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060; BUG-1061

## 修好判据

- 永久回归: tests/checks/gates/document-only.test.ts :: no-raw-case-fs catches aliased, bracket, dynamic import, extracted, destructured, and promises aliases
- 必须保持：`CASE_IO_KERNEL_FILES` 与既有 `bizsim-lint-allow` 注释继续通过。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/checks/gates/document-only.test.ts :: no-raw-case-fs catches aliased, bracket, dynamic import, extracted, destructured, and promises aliases` 失败（见 `prove-red --batch`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1051-document-only-raw-case-fs-bypasses`（反向补丁见下）。

```diff
diff --git b/checks/gates/document-only.ts a/checks/gates/document-only.ts
index 3018c58a..ceb4293b 100644
--- b/checks/gates/document-only.ts
+++ a/checks/gates/document-only.ts
@@ -281,28 +281,13 @@ interface FsBindings {
   namedFns: Map<string, string>
 }
 
-function isFsModuleSpecifier(spec: string): boolean {
-  return spec === 'node:fs' || spec === 'fs' || spec === 'node:fs/promises' || spec === 'fs/promises'
-}
-
-function isDynamicFsImport(expr: ts.Expression): boolean {
-  let inner = unwrapParens(expr)
-  if (ts.isAwaitExpression(inner)) inner = unwrapParens(inner.expression)
-  if (!ts.isCallExpression(inner)) return false
-  const isImportOrRequire = inner.expression.kind === ts.SyntaxKind.ImportKeyword
-    || (ts.isIdentifier(inner.expression) && inner.expression.text === 'require')
-  if (!isImportOrRequire) return false
-  const arg = inner.arguments[0]
-  const spec = arg ? stringValue(arg) : null
-  return Boolean(spec && isFsModuleSpecifier(spec))
-}
-
 function collectFsBindings(sourceFile: ts.SourceFile): FsBindings {
   const aliases = new Set(['fs', 'fsp', 'fs.promises'])
   const namedFns = new Map<string, string>()
   for (const stmt of sourceFile.statements) {
     if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue
-    if (!isFsModuleSpecifier(stmt.moduleSpecifier.text)) continue
+    const mod = stmt.moduleSpecifier.text
+    if (mod !== 'node:fs' && mod !== 'fs' && mod !== 'node:fs/promises' && mod !== 'fs/promises') continue
     const clause = stmt.importClause
     if (!clause) continue
     if (clause.name) {
@@ -323,51 +308,6 @@ function collectFsBindings(sourceFile: ts.SourceFile): FsBindings {
       }
     }
   }
-  const decls: ts.VariableDeclaration[] = []
-  const gatherDecls = (node: ts.Node): void => {
-    if (ts.isVariableDeclaration(node) && node.initializer) decls.push(node)
-    ts.forEachChild(node, gatherDecls)
-  }
-  gatherDecls(sourceFile)
-  let changed = true
-  while (changed) {
-    changed = false
-    for (const decl of decls) {
-      if (!decl.initializer) continue
-      const init = unwrapParens(decl.initializer)
-      const initText = init.getText(sourceFile)
-      const isFsAliasInit = aliases.has(initText) || isDynamicFsImport(init)
-      if (ts.isIdentifier(decl.name)) {
-        const local = decl.name.text
-        if (isFsAliasInit && !aliases.has(local)) {
-          aliases.add(local)
-          aliases.add(`${local}.promises`)
-          changed = true
-        } else if (ts.isPropertyAccessExpression(init) && aliases.has(init.expression.getText(sourceFile))) {
-          if (init.name.text === 'promises' && !aliases.has(local)) {
-            aliases.add(local)
-            changed = true
-          } else if (FS_METHODS.has(init.name.text) && !namedFns.has(local)) {
-            namedFns.set(local, init.name.text)
-            changed = true
-          }
-        }
-      } else if (ts.isObjectBindingPattern(decl.name) && isFsAliasInit) {
-        for (const el of decl.name.elements) {
-          if (!ts.isIdentifier(el.name)) continue
-          const imported = el.propertyName ? el.propertyName.getText(sourceFile) : el.name.text
-          const local = el.name.text
-          if (imported === 'promises' && !aliases.has(local)) {
-            aliases.add(local)
-            changed = true
-          } else if (FS_METHODS.has(imported) && !namedFns.has(local)) {
-            namedFns.set(local, imported)
-            changed = true
-          }
-        }
-      }
-    }
-  }
   return { aliases, namedFns }
 }
 
@@ -382,20 +322,11 @@ function fsCallInfo(
     const method = expr.name.text
     if (!FS_METHODS.has(method)) return null
     const target = expr.expression.getText(sourceFile)
-    if (bindings.aliases.has(target) || isDynamicFsImport(expr.expression)) {
+    if (bindings.aliases.has(target)) {
       return { node, method, text: `${target}.${method}(` }
     }
     return null
   }
-  if (ts.isElementAccessExpression(expr)) {
-    const method = stringValue(expr.argumentExpression)
-    if (!method || !FS_METHODS.has(method)) return null
-    const target = expr.expression.getText(sourceFile)
-    if (bindings.aliases.has(target) || isDynamicFsImport(expr.expression)) {
-      return { node, method, text: `${target}[${JSON.stringify(method)}](` }
-    }
-    return null
-  }
   if (ts.isIdentifier(expr)) {
     const method = bindings.namedFns.get(expr.text)
     if (method) return { node, method, text: `${expr.text}(` }
@@ -505,34 +436,13 @@ function checkExistsBeforeWriteToctou(sourceFile: ts.SourceFile, rel: string, ou
   scanScope(sourceFile)
 }
 
-const FORBIDDEN_DESTRUCTIVE_ENV_KEYS = new Set(['DSH_HOME', 'BSIM_HOME', 'BSIM_WORKSPACE'])
-const DESTRUCTIVE_CMD_ALIAS_RE = /^(?:clean|uninstall|archive|restore|purge)(?:Command|Cmd)$/
-
-function collectAmbientCallAliases(sourceFile: ts.SourceFile): Set<string> {
-  const names = new Set<string>()
-  for (const stmt of sourceFile.statements) {
-    if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue
-    const mod = stmt.moduleSpecifier.text
-    const clause = stmt.importClause?.namedBindings
-    if (!clause || !ts.isNamedImports(clause)) continue
-    for (const el of clause.elements) {
-      const imported = (el.propertyName ?? el.name).text
-      if ((mod === 'node:os' || mod === 'os') && imported === 'homedir') names.add(el.name.text)
-      if ((mod === 'node:process' || mod === 'process') && imported === 'cwd') names.add(el.name.text)
-    }
-  }
-  return names
-}
-
 function checkAmbientDefaultInDestructiveCli(sourceFile: ts.SourceFile, rel: string, out: Violation[]): void {
   if (!rel.startsWith('packages/bizsim-pack/scripts/bsim/')) return
-  const ambientFns = collectAmbientCallAliases(sourceFile)
   const checkCommandObject = (obj: ts.ObjectLiteralExpression, varName: string | null = null): void => {
     const hasDestructiveFlag = obj.properties.some(
       p => ts.isPropertyAssignment(p) && p.name.getText(sourceFile) === 'destructive' && p.initializer.kind === ts.SyntaxKind.TrueKeyword,
     )
-    const isListedDestructive = varName !== null
-      && (DESTRUCTIVE_COMMANDS.has(varName) || DESTRUCTIVE_CMD_ALIAS_RE.test(varName))
+    const isListedDestructive = varName !== null && DESTRUCTIVE_COMMANDS.has(varName)
     if (isListedDestructive && !hasDestructiveFlag) {
       out.push({
         line: lineOf(sourceFile, obj),
@@ -555,38 +465,9 @@ function checkAmbientDefaultInDestructiveCli(sourceFile: ts.SourceFile, rel: str
               + `destructive command cannot fall back to ${text}`,
           })
         }
-      } else if (ts.isElementAccessExpression(node) && node.expression.getText(sourceFile) === 'process.env') {
-        const key = stringValue(node.argumentExpression)
-        if (key && FORBIDDEN_DESTRUCTIVE_ENV_KEYS.has(key)) {
-          out.push({
-            line: lineOf(sourceFile, node),
-            ruleId: 'no-ambient-default-in-destructive-cli',
-            message:
-              `${rel}:${lineOf(sourceFile, node)}: [no-ambient-default-in-destructive-cli] — `
-              + `destructive command cannot fall back to process.env['${key}']`,
-          })
-        }
-      } else if (
-        ts.isVariableDeclaration(node)
-        && node.initializer
-        && node.initializer.getText(sourceFile) === 'process.env'
-        && ts.isObjectBindingPattern(node.name)
-      ) {
-        for (const el of node.name.elements) {
-          const key = el.propertyName ? el.propertyName.getText(sourceFile) : el.name.getText(sourceFile)
-          if (FORBIDDEN_DESTRUCTIVE_ENV_KEYS.has(key)) {
-            out.push({
-              line: lineOf(sourceFile, el),
-              ruleId: 'no-ambient-default-in-destructive-cli',
-              message:
-                `${rel}:${lineOf(sourceFile, el)}: [no-ambient-default-in-destructive-cli] — `
-                + `destructive command cannot fall back to process.env.${key}`,
-            })
-          }
-        }
       } else if (ts.isCallExpression(node)) {
         const callee = node.expression.getText(sourceFile)
-        if (callee === 'os.homedir' || callee === 'process.cwd' || ambientFns.has(callee)) {
+        if (callee === 'os.homedir' || callee === 'process.cwd') {
           out.push({
             line: lineOf(sourceFile, node),
             ruleId: 'no-ambient-default-in-destructive-cli',
@@ -746,66 +627,14 @@ function isSentinelAssign(stmt: ts.Node): boolean {
     && isFallbackValue(unwrapParens(expr.right))
 }
 
-const ERROR_REPORT_METHODS = new Set([
-  'push',
-  'warn',
-  'error',
-  'reject',
-  'send',
-  'logHost',
-  'emitHostTrace',
-  'noteArtifactError',
-  'recordReadFailure',
-  'pushUniqueError',
-])
-
-function referencesIdentifier(node: ts.Node, name: string): boolean {
-  let found = false
-  const visit = (cur: ts.Node): void => {
-    if (found) return
-    if (ts.isIdentifier(cur)) {
-      const parent = cur.parent
-      if (ts.isPropertyAccessExpression(parent) && parent.name === cur) return
-      if (ts.isPropertyAssignment(parent) && parent.name === cur) return
-      if (cur.text === name) {
-        found = true
-        return
-      }
-    }
-    ts.forEachChild(cur, visit)
-  }
-  visit(node)
-  return found
-}
-
 function catchReportsError(block: ts.Block, errName: string | null): boolean {
-  const errNames = new Set<string>(errName ? [errName] : [])
-  if (errName) {
-    const collectDerived = (node: ts.Node): void => {
-      if (ts.isFunctionLike(node)) return
-      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
-        const initializer = node.initializer
-        if ([...errNames].some(name => referencesIdentifier(initializer, name))) {
-          errNames.add(node.name.text)
-        }
-      }
-      ts.forEachChild(node, collectDerived)
-    }
-    collectDerived(block)
-  }
   let reported = false
   const check = (node: ts.Node): void => {
     if (reported || ts.isFunctionLike(node)) return
     if (ts.isThrowStatement(node)) { reported = true; return }
-    if (errNames.size > 0 && ts.isCallExpression(node)) {
-      const callee = node.expression
-      const methodName = ts.isPropertyAccessExpression(callee)
-        ? callee.name.text
-        : (ts.isIdentifier(callee) ? callee.text : '')
-      if (
-        ERROR_REPORT_METHODS.has(methodName)
-        && node.arguments.some(arg => [...errNames].some(name => referencesIdentifier(arg, name)))
-      ) {
+    if (errName && ts.isCallExpression(node)) {
+      const callText = node.getText()
+      if (callText.includes(errName) && (callText.includes('push') || callText.includes('warn') || callText.includes('error') || callText.includes('reject'))) {
         reported = true
         return
       }
@@ -827,15 +656,6 @@ function catchInspectsError(block: ts.Block, errName: string | null): boolean {
       if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword) {
         if (node.left.getText() === errName) { inspected = true; return }
       }
-      if (
-        ts.isCallExpression(node)
-        && ts.isIdentifier(node.expression)
-        && node.expression.text === 'errorCodeOf'
-        && node.arguments.some(arg => referencesIdentifier(arg, errName))
-      ) {
-        inspected = true
-        return
-      }
     }
     ts.forEachChild(node, check)
   }
@@ -886,36 +706,16 @@ function checkSilentErrorCollapse(sourceFile: ts.SourceFile, rel: string, out: V
           }
           findFallbacks(block)
         } else if (!catchThrowsUnknown(block)) {
-          const sentinelVars = new Set<string>()
-          const checkPartialStmt = (stmt: ts.Statement): void => {
-            if (ts.isVariableStatement(stmt)) {
-              for (const decl of stmt.declarationList.declarations) {
-                if (ts.isIdentifier(decl.name) && isSentinelReturn(decl.initializer)) {
-                  sentinelVars.add(decl.name.text)
-                }
-              }
-              return
-            }
-            if (ts.isReturnStatement(stmt)) {
-              const expr = stmt.expression ? unwrapParens(stmt.expression) : undefined
-              if (isSentinelReturn(expr) || (expr && ts.isIdentifier(expr) && sentinelVars.has(expr.text))) {
-                reportSilentCollapse(
-                  sourceFile,
-                  rel,
-                  stmt,
-                  'catch tail returns sentinel unconditionally after partial error check without rethrowing unknown errors',
-                  out,
-                )
-              }
-              return
-            }
-            if (ts.isIfStatement(stmt) && unwrapParens(stmt.expression).kind === ts.SyntaxKind.TrueKeyword) {
-              if (ts.isBlock(stmt.thenStatement)) stmt.thenStatement.statements.forEach(checkPartialStmt)
-              else checkPartialStmt(stmt.thenStatement)
-            }
-          }
           for (const stmt of block.statements) {
-            checkPartialStmt(stmt)
+            if (ts.isReturnStatement(stmt) && isSentinelReturn(stmt.expression)) {
+              reportSilentCollapse(
+                sourceFile,
+                rel,
+                stmt,
+                'catch tail returns sentinel unconditionally after partial error check without rethrowing unknown errors',
+                out,
+              )
+            }
           }
         }
       }
```

## 修复关联

- `checks/gates/document-only.ts`
- `checks/gates/ts-ast.ts`
