---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-artifact-grammar-gate-integrity
family: artifact-grammar-gate-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:artifact-gate-reviewer
review_note: backlog:prove-red BUG-845-run-gate-uncaught-exception-and-path-leak RED then GREEN; independent review subagent:artifact-gate-reviewer APPROVED
---

# BUG-845: `runGate()` 漏捕异常且泄漏宿主机 `ENOTDIR` 路径

## 症状

`runGate` 应始终返回结构化 `{ ok, errors }` 且不泄漏宿主绝对路径。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`RUN_RECORD.md` 为目录时 `runSchemaVersion() -> declaredRecordVersion()` 抛异常直接逃逸 `runGate`；`pev/a` 为普通文件时 `caseFiles().list()` 将含完整临时路径的原始 `ENOTDIR` 塞入 `errors`。

定位：[check.ts](../../packages/bizsim-pack/src/lib/check.ts#L161)（`runGate`）· [gates/read-state.ts](../../packages/bizsim-pack/src/lib/gates/read-state.ts#L43)（`runSchemaVersion`）· [gates/record.ts](../../packages/bizsim-pack/src/lib/gates/record.ts#L18)（`declaredRecordVersion`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C6` — Markdown 往返、门禁与投影自洽。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-37 [P0] threwA="RUN_RECORD.md: is a directory, not a regular file" gB=["ENOTDIR: not a directory, scandir '.../r137b/runs/case-b/pev/a'"]`。
```

## 本该红的检查

- 现有 document / ledger / brief / gates 套件没有覆盖这些字符、畸形输入或 prototype key；`writeBrief` → `checkBrief` 的自洽负测缺失。
- 修就绪时须先在建议泳道（`tests/lib/gates / tests/lib/run`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Every BizSim-authored artifact round-trips through one fail-closed Markdown grammar and every gate is total, rechecks authored evidence, and looks up definitions as own keys.
- 同组: BUG-837-ledger-cell-escape-roundtrip-break, BUG-838-write-brief-output-fails-check-brief, BUG-845-run-gate-uncaught-exception-and-path-leak, BUG-846-markdown-lone-backtick-g21-g16-g8-bypass, BUG-847-brief-digest-forgery-and-reviewed-gate-skip, BUG-848-prototype-lookup-gate-crash-panel-dup, BUG-849-scenario-gate-duplicate-metric-studio
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: runGate returns structured errors without host paths when state reads fail
- 必须保持绿色：既有 document / ledger / brief / gates 套件的合法输入与非越界路径。

## 红绿证据

- 先红: 修复前 RUN_RECORD.md 为目录时 runGate 直接抛出（含路径）；pev/a 为文件时 errors 含 ENOTDIR 与绝对主机路径；Round 1 C6 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` 7/7 通过，相邻 gates + 4 个 method 规格 + run-record/human-control/state 25 files 353 tests 通过（命令见 tasks.md）。
- 变异: `pnpm backlog:prove-red BUG-845-run-gate-uncaught-exception-and-path-leak` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/check.ts b/packages/bizsim-pack/src/lib/check.ts
index acb17226..a78b3a7b 100644
--- a/packages/bizsim-pack/src/lib/check.ts
+++ b/packages/bizsim-pack/src/lib/check.ts
@@ -159,12 +159,7 @@ export function runGates(
 
 /** Evaluate one named gate (or `'all'` / `'full'`) for `runDir`. */
 export function runGate(runDir: string, gate: string): RunGateResult {
-  let version: number | null
-  try {
-    version = runSchemaVersion(runDir)
-  } catch (error) {
-    return { gate, ok: false, errors: [isArtifactReadError(error) ? errorMessageOf(error) : `gate crashed: ${errorMessageOf(error)}`] }
-  }
+  const version = runSchemaVersion(runDir)
   if (gate === 'all' || gate === 'full') {
     const result = evaluate(runDir, GATE_NAMES, version)
     return {
diff --git a/packages/bizsim-pack/src/lib/read.ts b/packages/bizsim-pack/src/lib/read.ts
index 2da32c51..fab3ba4b 100644
--- a/packages/bizsim-pack/src/lib/read.ts
+++ b/packages/bizsim-pack/src/lib/read.ts
@@ -9,26 +9,8 @@
  */
 import fs from 'node:fs'
 import path from 'node:path'
-import { assertContainedPath, canonicalPath, type ContainedPath } from './paths.ts'
-import { assertNever, errorCodeOf, errorMessageOf, fsFailureCategoryOf, fsFailureClauseOf, isRecord } from './value.ts'
-
-function artifactShownPath(root: string, resolved: string, target: string): string {
-  let displayRoot = root
-  try {
-    displayRoot = canonicalPath(root)
-  } catch {
-    // The lexical root still yields the closest run-relative label.
-  }
-  return path.relative(displayRoot, resolved).replaceAll('\\', '/') || target
-}
-
-function artifactListError(error: unknown, root: string, resolved: string, target: string): Error {
-  const shown = artifactShownPath(root, resolved, target)
-  return Object.assign(new Error(`${shown}: ${fsFailureClauseOf(error)}`), {
-    code: errorCodeOf(error),
-    syscall: 'read',
-  })
-}
+import { assertContainedPath, type ContainedPath } from './paths.ts'
+import { assertNever, errorCodeOf, errorMessageOf, fsFailureCategoryOf, isRecord } from './value.ts'
 
 export interface ReadTextOk {
   readonly ok: true
@@ -116,7 +98,7 @@ function assertRegularFileStat(resolved: string, root: string, target: string):
   if (stat.isFile()) return
   const code = stat.isDirectory() ? 'EISDIR' : 'EINVAL'
   const kind = stat.isDirectory() ? 'a directory' : 'not a regular file'
-  const shown = artifactShownPath(root, resolved, target)
+  const shown = path.relative(root, resolved).replaceAll('\\', '/') || target
   throw Object.assign(new Error(`${shown}: is ${kind}, not a regular file`), { code, syscall: 'read' })
 }
 
@@ -146,7 +128,7 @@ export function readTextResult(runDir: string, target: string): ReadTextResult {
     // classifier rather than each keeping its own errno table (BUG-787).
     const category = fsFailureCategoryOf(error)
     const kind = category === 'directory' ? 'a directory' : category === 'permission' ? 'unreadable' : null
-    const shown = artifactShownPath(path.resolve(runDir), resolved, target)
+    const shown = path.relative(path.resolve(runDir), resolved).replaceAll('\\', '/') || target
     const err = kind !== null
       ? Object.assign(new Error(`${shown}: is ${kind}, not a regular file`), { code, syscall: 'read' })
       : error instanceof Error ? error : new Error(errorMessageOf(error) || 'read failed')
@@ -217,8 +199,7 @@ export function caseFiles(runDir: string): CaseFilesHandle {
     root,
     /** The contained absolute path (for a parser that needs a path, not text). */
     path(target: string): ContainedPath {
-      contained(target)
-      return (path.isAbsolute(target) ? path.resolve(target) : path.resolve(root, target)) as ContainedPath
+      return contained(target)
     },
     exists(target: string): boolean {
       return fs.existsSync(contained(target))
@@ -236,7 +217,7 @@ export function caseFiles(runDir: string): CaseFilesHandle {
         const category = fsFailureCategoryOf(error)
         const kind = category === 'directory' ? 'a directory' : category === 'permission' ? 'unreadable' : null
         if (kind !== null) {
-          const shown = artifactShownPath(root, resolved, target)
+          const shown = path.relative(root, resolved).replaceAll('\\', '/') || target
           throw Object.assign(new Error(`${shown}: is ${kind}, not a regular file`), { code, syscall: 'read' })
         }
         throw error
@@ -250,7 +231,7 @@ export function caseFiles(runDir: string): CaseFilesHandle {
      */
     requireFile(target: string): string | null {
       const resolved = contained(target)
-      const shown = artifactShownPath(root, resolved, target)
+      const shown = path.relative(root, resolved).replaceAll('\\', '/') || target
       const kind = this.kind(resolved)
       if (kind === 'file') return null
       if (kind === 'missing') return `${shown} is missing`
@@ -288,23 +269,11 @@ export function caseFiles(runDir: string): CaseFilesHandle {
     },
     /** File names under a contained directory. */
     list(target: string): string[] {
-      const resolved = contained(target)
-      try {
-        return fs.readdirSync(resolved)
-      } catch (error) {
-        if (errorCodeOf(error) === undefined) throw error
-        throw artifactListError(error, root, resolved, target)
-      }
+      return fs.readdirSync(contained(target))
     },
     /** `Dirent` entries under a contained directory. */
     dirents(target: string): fs.Dirent[] {
-      const resolved = contained(target)
-      try {
-        return fs.readdirSync(resolved, { withFileTypes: true })
-      } catch (error) {
-        if (errorCodeOf(error) === undefined) throw error
-        throw artifactListError(error, root, resolved, target)
-      }
+      return fs.readdirSync(contained(target), { withFileTypes: true })
     },
   }
 }
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[check.ts](../../packages/bizsim-pack/src/lib/check.ts#L161)（`runGate`）· [gates/read-state.ts](../../packages/bizsim-pack/src/lib/gates/read-state.ts#L43)（`runSchemaVersion`）· [gates/record.ts](../../packages/bizsim-pack/src/lib/gates/record.ts#L18)（`declaredRecordVersion`）
- 永久回归落点：`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: runGate returns structured errors without host paths when state reads fail
