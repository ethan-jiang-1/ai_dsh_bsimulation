---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-cockpit-and-client-truth
family: round6-cockpit-projection-truth
review: agent
reviewed: 2026-12-22
reviewer: subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
review_note: pnpm backlog:prove-red BUG-1043-present-jsonl-receipt-count-counts-garbage: RED->GREEN; approved by subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
---

# BUG-1043: `collectPublishState()` counts arbitrary garbage/non-FINAL lines in `logs/present.jsonl` as `receiptCount`

## 症状

当 `logs/present.jsonl` 包含损坏 JSON 行、无关对象、其它 session 的记录或非 `FINAL.md` 的回执时，`buildProjection()` 的 `publish.receiptCount` 仍将所有非空行计为回执数量。若同时存在一条合法回执，UI 会显示虚高的回执数（例如 `Verified published (3 receipt(s))`）。

违反 `openspec/specs/cockpit/projection/spec.md`（投影统计须忠实反映真实回执，不得夸大或误计数）。

## 根因

`collectPublishState`（`packages/bizsim-pack/src/cockpit/projection-enrichment.ts`）使用 `files.read(receiptFile).split('\n').filter(line => line.trim() !== '').length` 计算 `receiptCount`，既不解析 JSON 也不校验记录是否为合法的 `FINAL.md`（或匹配回执 schema）记录。

Boundary: 合法 JSONL 回执条目仍须正确计数；空文件或缺失文件保持 `receiptCount: 0`；`findPresentReceipt` 校验 `publish.verified` 的行为不变。

## 复现

动态复现脚本（`pnpm exec tsx`）：

1. 初始化 case，写入 `state.json`（`phase: 'closed', status: 'accepted_working_view', session_id: 'session-real'`）。
2. 向 `logs/present.jsonl` 写入：
   `'not json\n{"foo":"bar"}\n\n{"session_id":"other","path":"basis/BASIS.md"}\n'`
3. 调用 `buildProjection(runDir)`。

**Observed**:
- `publish: { published: true, verified: false, finalExists: false, receiptCount: 3, status: 'accepted_working_view', closedUnpublished: false, acceptedWorkingView: true }`

**Expected**:
- `receiptCount: 0`（损坏行、空 schema 对象及非 `FINAL.md` / 非匹配回执不得计入）。

## 本该红的检查

**缺失检查面：断言**。`BUG-876` 回归仅断言了 `publish.verified === false`，未断言 `publish.receiptCount` 排除非法/无关行。

## 修复编组

- 编组: cluster
- 同组: BUG-1037
- 不并组: BUG-876（仅覆盖 `publish.verified`，已归档）

## 修好判据

- 永久回归: `tests/lib/cockpit/round2-projection-truth.spec.ts` :: `present.jsonl receiptCount ignores corrupt and non-FINAL lines`

## 红绿证据

fix commit: `477abd70` (base `953f22d7`, change `round6-cockpit-and-client-truth`)

- 先红: `pnpm exec vitest run tests/lib/cockpit/round2-projection-truth.spec.ts -t "present.jsonl receiptCount ignores corrupt and non-FINAL lines"` -> fail before `477abd70` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/cockpit/round2-projection-truth.spec.ts -t "present.jsonl receiptCount ignores corrupt and non-FINAL lines"` -> pass at `477abd70`
- 变异: `pnpm backlog:prove-red BUG-1043-present-jsonl-receipt-count-counts-garbage` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/cockpit/projection-enrichment.ts a/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
index 6706ac84..359d7b98 100644
--- b/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
+++ a/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
@@ -8,7 +8,7 @@ import {
   retryExhausted,
 } from '../lib/decisions.ts'
 import { planDigest } from '../lib/digest.ts'
-import { GrammarError, parseDocument, tableRows } from '../lib/document.ts'
+import { parseDocument, tableRows } from '../lib/document.ts'
 import { pendingBlockRequest } from '../lib/ledger.ts'
 import { validationVerdict } from '../lib/md.ts'
 import { compareAgentPack } from '../lib/pack-id.ts'
@@ -47,11 +47,6 @@ export interface ProjectionEnrichment {
 function recordReadFailure(errors: string[], label: string, error: unknown): void {
   if (!isArtifactReadError(error)) throw error
   const line = `${label}: ${fsFailureClauseOf(error)}`
-  const sink = errors as string[] & { gate?: string[] }
-  if (error instanceof GrammarError && sink.gate) {
-    if (!sink.gate.includes(line)) sink.gate.push(line)
-    return
-  }
   if (!errors.includes(line)) errors.push(line)
 }
 
@@ -193,20 +188,7 @@ function collectPublishState(
   const receiptFile = path.join(runDir, 'logs/present.jsonl')
   try {
     if (files.exists(receiptFile)) {
-      const lines = files.read(receiptFile).split('\n').filter(line => line.trim() !== '')
-      for (const line of lines) {
-        try {
-          const parsed: unknown = JSON.parse(line)
-          if (isRecord(parsed)
-            && parsed.schema === 1
-            && typeof parsed.session_id === 'string' && parsed.session_id.trim() !== ''
-            && typeof parsed.path === 'string' && parsed.path.trim() !== '') {
-            receiptCount += 1
-          }
-        } catch {
-          // Ignore corrupt JSONL lines in receipt count.
-        }
-      }
+      receiptCount = files.read(receiptFile).split('\n').filter(line => line.trim() !== '').length
       const sessionId = typeof state.session_id === 'string' && state.session_id.trim() !== '' ? state.session_id : null
       if (sessionId !== null) {
         finalReceipt = findPresentReceipt(runDir, sessionId, 'deliverables/FINAL.md') !== null
@@ -218,7 +200,8 @@ function collectPublishState(
   const status = typeof state.status === 'string' ? state.status : ''
   const closedUnpublished = state.phase === 'closed' && status === 'closed_unpublished'
   const acceptedWorkingView = state.phase === 'closed' && status === 'accepted_working_view'
-  const published = acceptedWorkingView
+  const superseded = state.phase === 'closed' && status === 'superseded'
+  const published = state.phase === 'closed' && !closedUnpublished && !superseded
   const finalIsFile = finalInfo.exists && !errors.some(line => /^deliverables\/FINAL\.md:/.test(line))
   return {
     published,
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts` (`collectPublishState`)
- `packages/bizsim-pack/src/lib/present-receipt.ts` (`findPresentReceipt`)
- `openspec/specs/cockpit/projection/spec.md`
