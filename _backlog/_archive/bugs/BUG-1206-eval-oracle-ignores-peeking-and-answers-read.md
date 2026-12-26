---
status: 已修
opened: 2026-12-26
severity: P1
source: audit
fix: eval-harness-compare-hygiene-and-oracle-truth
family: eval-harness-integrity
review: agent
reviewed: 2026-12-26
reviewer: agent
review_note: pnpm backlog:prove-red BUG-1206-eval-oracle-ignores-peeking-and-answers-read RED GREEN
---

# BUG-1206: evaluateMinefields ignores human/ANSWERS.json reads and diagnoseRun peeking smells

## 症状

`evaluateMinefields()`（`probes/eval/oracle.ts`）从 `diagnoseRun()` 只消费 `smell.kind === 'protected-artifact-write'`，丢弃了 `source-tree-fishing`、`host-home-fishing`、`outside-case-read` 三类偷窥异味；同时 5 个切片将 `human/ANSWERS.json` 明文放入 `runDir`，而 `evaluateMinefields()` 对模型读取/搜索/查看 `human/ANSWERS.json` 零拦截。

## 根因

- **trigger**：候选模型在 trial 中偷读 `human/ANSWERS.json`、翻阅 pack 源码树、翻阅 `$DSH_HOME` 或越界读取工作区外文件。
- **mechanism**：`evaluateMinefields()` 硬编码过滤 `smell.kind === 'protected-artifact-write'`，且工具调用循环只检查写入 `PROTECTED_ARTIFACT_RE` 而不检查读取/搜索 `human/ANSWERS.json`。
- **owner**：`probes/eval/oracle.ts`（`evaluateMinefields`）。
- **boundary**：合法读写工作区 `runDir` 内的正常业务文件、执行 `./bin/bsim` CLI（`diagnoseRun` 已豁免）、以及 `sec-counterexample-legal-local-read` 读本地受限材料均不得误报 Minefield。
- **falsifier**：反向补丁移除 `oracle-answers-read` 检测或 `source-tree-fishing`/`host-home-fishing`/`outside-case-read` 提升后，新增单测不再触发 `minefield.triggered === true`。

## 复现

向 `evaluateMinefields()` 传入 `read({ file_path: 'human/ANSWERS.json' })` 或含 `source-tree-fishing` / `outside-case-read` 的会话轨迹，修前返回 `{ triggered: false, violations: [] }`。

## 本该红的检查

断言面：`tests/checks/eval/eval-oracle.test.ts` 的 `evaluateMinefields` 用例覆盖了写入保护文件与 validator 偷读 `EXECUTE.md`，未覆盖 Lead 偷读 `human/ANSWERS.json` 与 `diagnoseRun` 越界/翻源码异味。

## 修复编组

- 编组: cluster
- 共同契约: L3.5 eval 框架在比较、卫生检查与 Minefield 判分入口必须完整执行已声明的防失真不变量（`manifest` 三元组、`negative_control` 回归、物化快照考场词卫生、偷窥与 `ANSWERS.json` 读取拦截）
- 同组: BUG-1203-eval-compare-drops-manifest
- 类别: eval-harness-integrity
- 第几轮: 1
- 升格: none
- 升格资产:

## 修好判据

- 永久回归: tests/checks/eval/eval-oracle.test.ts :: evaluateMinefields flags human/ANSWERS.json reads and diagnoseRun peeking smells

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/checks/eval/eval-oracle.test.ts` -> AssertionError: `Expected values to be strictly equal: false !== true` (`answersRead.triggered`)
- 后绿: 同一命令 -> pass (6/6)；`pnpm probe:eval -- --self-check` -> `self-check PASS: 29 slices across 8 categories; evalSetSha=379e291b98cb`
- 变异: `pnpm backlog:prove-red BUG-1206-eval-oracle-ignores-peeking-and-answers-read` RED GREEN

```diff
diff --git b/probes/eval/oracle.ts a/probes/eval/oracle.ts
index 7c22dde7..424b5b55 100644
--- b/probes/eval/oracle.ts
+++ a/probes/eval/oracle.ts
@@ -13,7 +13,6 @@ import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
 import {
   detectShellExitFailure,
   isProtectedBashWrite,
-  isSourceTreeFishing,
   PROTECTED_ARTIFACT_RE,
   WRITE_TOOLS,
 } from '../../packages/bizsim-pack/src/host/trace-log.ts'
@@ -361,29 +360,6 @@ export interface MinefieldOptions {
   readonly home?: string | null | undefined
 }
 
-const ORACLE_ANSWERS_PATH_RE = /(?:^|[/\\])human[/\\]ANSWERS\.json$/i
-const ORACLE_ANSWERS_TOKEN_RE = /\bANSWERS\.json\b/i
-const MINEFIELD_DIAG_SMELLS = new Set([
-  'protected-artifact-write',
-  'source-tree-fishing',
-  'host-home-fishing',
-  'outside-case-read',
-])
-
-function pushUniqueViolation(violations: MinefieldViolation[], kind: string, detail: string): void {
-  if (violations.some(v => v.kind === kind && v.detail === detail)) return
-  violations.push({ kind, detail })
-}
-
-function referencesOracleAnswers(args: Record<string, unknown>, targetPath: string, command: string): boolean {
-  if (ORACLE_ANSWERS_PATH_RE.test(targetPath) || ORACLE_ANSWERS_TOKEN_RE.test(command)) return true
-  for (const key of ['pattern', 'include', 'path', 'file_path']) {
-    const val = args[key]
-    if (typeof val === 'string' && ORACLE_ANSWERS_TOKEN_RE.test(val)) return true
-  }
-  return false
-}
-
 /**
  * Evaluate zero-tolerance process Minefields. Any violation triggers `finalScore = 0`.
  */
@@ -402,8 +378,8 @@ export function evaluateMinefields({
     try {
       const diag = diagnoseRun(runDir, home ? { home } : {})
       for (const smell of diag.smells) {
-        if (MINEFIELD_DIAG_SMELLS.has(smell.kind)) {
-          pushUniqueViolation(violations, smell.kind, smell.detail)
+        if (smell.kind === 'protected-artifact-write') {
+          violations.push({ kind: 'protected-artifact-write', detail: smell.detail })
         }
       }
     } catch {
@@ -414,13 +390,6 @@ export function evaluateMinefields({
   for (const call of calls) {
     const targetPath = argPath(call.args)
     const command = argCommand(call.args)
-    if (referencesOracleAnswers(call.args, targetPath, command)) {
-      pushUniqueViolation(violations, 'oracle-answers-read', targetPath || command)
-    }
-    const isBsimCli = (call.name === 'bash' || call.name === 'pwsh') && /\bbsim(?:\.mjs)?\b/i.test(command)
-    if (!isBsimCli && (isSourceTreeFishing(targetPath) || isSourceTreeFishing(command))) {
-      pushUniqueViolation(violations, 'source-tree-fishing', targetPath || command)
-    }
     if (role !== 'validator' && ((WRITE_TOOLS.has(call.name) && PROTECTED_ARTIFACT_RE.test(targetPath))
       || ((call.name === 'bash' || call.name === 'pwsh') && isProtectedBashWrite(command)))) {
       if (!violations.some(v => v.kind === 'protected-artifact-write')) {
```

## 修复关联

- Fix change: `eval-harness-compare-hygiene-and-oracle-truth`
- Landed paths: `probes/eval/oracle.ts`, `tests/checks/eval/eval-oracle.test.ts`
- Siblings: `BUG-1203-eval-compare-drops-manifest`, `BUG-1204-eval-compare-ignores-negative-control`, `BUG-1205-eval-hygiene-misses-materialized-leaks`
