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
review_note: pnpm backlog:prove-red BUG-1052-destructive-cli-ambient-default-bypasses -> RED (no-ambient-default missed bracket env) / GREEN (tests/checks/gates/document-only.test.ts :: no-ambient-default-in-destructive-cli catches bracket env, destructuring, named homedir/cwd, and alias names); approved by subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
---

# BUG-1052: document-only no-ambient-default-in-destructive-cli bypassed by bracket env, destructuring, named homedir/cwd, and renamed variable

## 症状

`checks/gates/document-only.ts` (`violationsIn`, rule `no-ambient-default-in-destructive-cli`) forbids destructive CLI commands under `packages/bizsim-pack/scripts/bsim/` from falling back to `DSH_HOME`, `BSIM_HOME`, `BSIM_WORKSPACE`, `os.homedir()`, or `process.cwd()`, and requires listed destructive commands to declare `destructive: true`. All 4 equivalent spellings return `[]` (0 violations).

## 根因

`checkAmbientDefaultInDestructiveCli()` compares `node.getText(sourceFile)` literally against `'process.env.DSH_HOME'`, `'process.env.BSIM_HOME'`, `'process.env.BSIM_WORKSPACE'`, `'os.homedir'`, and `'process.cwd'`, and checks `DESTRUCTIVE_COMMANDS.has(varName)` only against the exact variable identifier (`clean`, `uninstall`, `archive`, `restore`, `purge`). Bracket access (`process.env['DSH_HOME']`), destructuring (`const { DSH_HOME } = process.env`), named imports (`homedir()`, `cwd()`), and renamed bindings (`cleanCommand`) all evade detection.

Boundary: non-destructive CLI commands and explicit caller-supplied `--workspace`/`--home` flags must remain unaffected; avoid flagging ordinary property names unrelated to `process.env` or `node:os`/`node:process`.

## 复现

Call `violationsIn(src, 'packages/bizsim-pack/scripts/bsim/commands/clean.ts')` on each snippet:
1. `export const clean = { destructive: true, run() { return process.env['DSH_HOME'] } }\n`
2. `export const clean = { destructive: true, run() { const { DSH_HOME, BSIM_HOME } = process.env; return DSH_HOME ?? BSIM_HOME } }\n`
3. `import { homedir } from 'node:os'\nimport { cwd } from 'node:process'\nexport const clean = { destructive: true, run() { return homedir() + cwd() } }\n`
4. `export const cleanCommand = { run() { return process.env.DSH_HOME } }\n`

Observed output:
```text
bracketEnv => []
destructuredEnv => []
namedHomedir => []
renamedVar => []
```

Expected output: snippets 1–3 report forbidden ambient default fallback; snippet 4 reports missing `destructive: true` and ambient fallback.

## 本该红的检查

检查面：破坏性 CLI 安全门禁（语法/语义覆盖）。既有测试仅验证 `export const clean = { destructive: true, ... process.env.DSH_HOME }` 字面形态，未覆盖下标读取、解构、具名导入 `homedir`/`cwd` 或非字面变量名。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060; BUG-1061

## 修好判据

- 永久回归: tests/checks/gates/document-only.test.ts :: no-ambient-default-in-destructive-cli catches bracket env, destructuring, named homedir/cwd, and alias names
- 必须保持：非破坏性命令与显式参数路径不受影响。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/checks/gates/document-only.test.ts :: no-ambient-default-in-destructive-cli catches bracket env, destructuring, named homedir/cwd, and alias names` 失败（见 `prove-red --batch`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1052-destructive-cli-ambient-default-bypasses`（反向补丁见下）。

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
- `packages/bizsim-pack/scripts/bsim/commands/clean.ts`
- `packages/bizsim-pack/scripts/bsim/commands/uninstall.ts`
- `packages/bizsim-pack/scripts/bsim/commands/archive.ts`
