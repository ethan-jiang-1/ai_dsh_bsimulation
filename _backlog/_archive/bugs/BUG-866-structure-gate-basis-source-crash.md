---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-866-structure-gate-basis-source-crash RED then GREEN
---

# BUG-866: structure gate returns gate crashed: for corrupt or unreadable Basis sources

## 症状

干净 reviewed case 上破坏 Basis 输入后 `runGate(runDir, 'structure')`（以及 `all` / `full` / 含 structure 的组合）返回 `gate crashed:`：

```text
basis/sources.json empty          -> gate crashed: basis/sources.json is empty
basis/sources.json malformed JSON -> gate crashed: Expected property name or '}' in JSON at position 1 (line 1 column 2)
basis/sources.json null / []      -> gate crashed: basis/sources.json must be a JSON object
basis/sources.json {"sources":"x"}-> gate crashed: basis/sources.json sources must be an array
chmod 000 basis/BASIS.md          -> gate crashed: basis/BASIS.md is not a regular file
```

违反 `openspec/specs/run/gates/spec.md` "Case artifact reads stay contained and fail closed on wrong file kinds"：gate 必须返回数据，不得出现 `gate crashed:` 前缀，也不得漏掉 artifact 名。

## 根因

`checkStructure` 调 `basisDigest(runDir)` 未设防；`digest.ts` 的 `basisDigest` 把读/解析失败包成普通 `Error`（`describeArtifactProblem` / `canonicalLedger` 的 `new Error`），丢掉 ArtifactReadError 的 code/syscall。`evaluateGate`（`check.ts`）只把 `GrammarError` 与 `isArtifactReadError` 分类，其余落进 `gate crashed: ${errorMessageOf(error)}`。hostile-artifact 矩阵只喂 brief/final/pev/all，从未把 basis/sources.json 或 basis 文件喂给 structure。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F1 段，干净 seed）

## 本该红的检查

共享 hostile-artifact 矩阵没有 structure 的 basis 形状；没有「任何 gate 的 errors 都不含 `gate crashed:` / 绝对路径」的断言。新加的 direct-gate sweep 也只覆盖两个目录形状。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/round2-gate-totality.spec.ts` :: `structure returns data for corrupt or unreadable Basis sources`
- 必须保持：合法 basis 的 digest 校验与所有 gate 结果。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "structure returns data for corrupt or unreadable Basis sources" tests/lib/gates/round2-gate-totality.spec.ts` -> checkStructure must not throw on a corrupt Basis source: basis/sources.json is empty
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-866-structure-gate-basis-source-crash` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/digest.ts a/packages/bizsim-pack/src/lib/digest.ts
index 8c07a2f6..eeafc5a3 100644
--- b/packages/bizsim-pack/src/lib/digest.ts
+++ a/packages/bizsim-pack/src/lib/digest.ts
@@ -11,11 +11,6 @@ import {
 } from './read.ts'
 import { isRecord } from './value.ts'
 
-/** A malformed or unreadable Basis digest input is gate data, not a crash. */
-function digestDataError(message: string): Error {
-  return Object.assign(new Error(message), { code: 'EINVAL', syscall: 'read' })
-}
-
 /** The digest of one candidate PLAN, used by PEV-C binding. */
 export function planDigest(runDir: string, candidateId: string): string {
   const file = path.join(runDir, 'candidates', candidateId, 'PLAN.md')
@@ -25,15 +20,15 @@ export function planDigest(runDir: string, candidateId: string): string {
 /** The ledger identity for the digest: readiness/review are review state, not material identity. */
 function canonicalLedger(text: string): string {
   const parsed = parseJsonObject(text, 'basis/sources.json')
-  if (!parsed.ok) throw digestDataError(parsed.error.message)
+  if (!parsed.ok) throw new Error(parsed.error.message)
   const data = parsed.value
   if (data.sources !== undefined && !Array.isArray(data.sources)) {
-    throw digestDataError('basis/sources.json sources must be an array')
+    throw new Error('basis/sources.json sources must be an array')
   }
   const rawSources = Array.isArray(data.sources) ? data.sources : []
   const sources = rawSources.map((source) => {
     if (!isRecord(source)) {
-      throw digestDataError('basis/sources.json source entry must be a JSON object')
+      throw new Error('basis/sources.json source entry must be a JSON object')
     }
     const identity = { ...source }
     delete identity.readiness
@@ -82,20 +77,20 @@ export function basisDigest(runDir: string): string {
   const stateRes = readJsonObject(runDir, 'state.json')
   if (stateRes.status !== 'absent') {
     if (!stateRes.ok) {
-      throw digestDataError(describeReadFailure(stateRes))
+      throw new Error(describeReadFailure(stateRes))
     }
     version = readState(runDir).basis_digest_version ?? 1
   }
   const files = caseFiles(runDir)
   const basisRes = readTextResult(runDir, 'basis/BASIS.md')
   if (!basisRes.ok) {
-    throw digestDataError(basisRes.status === 'absent'
+    throw new Error(basisRes.status === 'absent'
       ? 'basis/BASIS.md is missing; this run has not reached the basis phase'
       : describeArtifactProblem('basis/BASIS.md', basisRes))
   }
   const jsonRes = readTextResult(runDir, 'basis/basis.json')
   if (!jsonRes.ok) {
-    throw digestDataError(jsonRes.status === 'absent'
+    throw new Error(jsonRes.status === 'absent'
       ? 'basis/basis.json is missing; this run has not reached the basis phase'
       : describeArtifactProblem('basis/basis.json', jsonRes))
   }
diff --git b/packages/bizsim-pack/src/lib/gates/structure.ts a/packages/bizsim-pack/src/lib/gates/structure.ts
index ac1af1b7..ddf74c48 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.ts
+++ a/packages/bizsim-pack/src/lib/gates/structure.ts
@@ -13,7 +13,6 @@ import { readQuestionSafe } from '../run-question.ts'
 import { errorMessageOf } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
 import { checkRecord } from './record.ts'
-import { gateData } from './gate-data.ts'
 
 const LEGACY_REQUIRED = [
   'state.json',
@@ -113,9 +112,6 @@ function reviewedGateText(state: RunState, runDir: string): string {
 function expectedGateLine(state: RunState, runDir: string): string | null {
   if (state.status === 'blocked' || state.status === 'superseded') return 'none (decision step; see `reference/PHASES.md`)'
   if (state.phase === 'reviewed') return reviewedGateText(state, runDir)
-  // The closed phase has no advance target, but deriveCompass still writes the
-  // decision-step line; a missing check let an edited Gate line pass (BUG-885).
-  if (state.phase === 'closed') return 'none (decision step; see `reference/PHASES.md`)'
   let target: string | null = null
   if (state.phase === 'intake') target = 'framed'
   else if (state.phase === 'framed') target = 'basis'
@@ -284,7 +280,7 @@ function v8Required(state: RunState | null, runDir: string, errors: string[]): s
 }
 
 /** Validate run-bundle structural completeness, CURRENT.md parity, and basis freeze. */
-function checkStructureInner(runDir: string): GateCheckResult {
+export function checkStructure(runDir: string): GateCheckResult {
   const files = caseFiles(runDir)
   const errors: string[] = []
   let state: RunState | null = null
@@ -345,7 +341,3 @@ function checkStructureInner(runDir: string): GateCheckResult {
   }
   return { ok: errors.length === 0, errors }
 }
-
-export function checkStructure(runDir: string): GateCheckResult {
-  return gateData(() => checkStructureInner(runDir))
-}
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/structure.ts`（`checkStructure` 调 `basisDigest`）
- `packages/bizsim-pack/src/lib/digest.ts`（`basisDigest` 错误分类）
- `packages/bizsim-pack/src/lib/check.ts`（`evaluateGate`）
- 契约：`openspec/specs/run/gates/spec.md` · `CHARTER §3`
