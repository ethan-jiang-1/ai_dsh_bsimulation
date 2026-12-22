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
review_note: pnpm backlog:prove-red BUG-1041-accepted-working-view-reported-published: RED->GREEN; approved by subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
---

# BUG-1041: `collectPublishState()` reports `published: true` (and `situation.stage: 'published'`) for `accepted_working_view` and `closed` + `blocked`

## 症状

1. 当 `state.json` 为 `phase: 'closed', status: 'accepted_working_view'` 时，`buildProjection()` 返回 `publish.published: true` 且 `publish.acceptedWorkingView: true`，同时 `deriveCaseSituation()` 返回 `stage: 'published'`。这与同一份 dossier 中 Delivery 分区显示的 `dossier.publishStatus.acceptedWorkingView`（“已接受工作视图（未正式发布）”）正面矛盾。
2. 当 `state.json` 为 `phase: 'closed', status: 'blocked'` 时，`buildProjection()` 同样返回 `publish.published: true`，`deriveCaseSituation()` 返回 `{ stage: 'published', owner: 'none', fault: 'blocked', canAct: true }`。

违反 `openspec/specs/cockpit/projection/spec.md`（生命周期中间态忠实投影）与 `openspec/specs/cockpit/ui/spec.md`（统一三轴状态）。

## 根因

`collectPublishState`（`packages/bizsim-pack/src/cockpit/projection-enrichment.ts`）使用否定排除式 `const published = state.phase === 'closed' && !closedUnpublished && !superseded`，未排除 `accepted_working_view` 与 `blocked` 等非发布状态。下游 `resolveStage`（`packages/bizsim-pack/src/client/contract/situation.ts`）直接信任 `if (p.publish?.published) return 'published'`。

Boundary: 真正已收口且已发布的闭案状态（以及 `publish.verified` 回执核验逻辑）须继续保持 `published: true` / `stage: 'published'`；`superseded` 与 `closed_unpublished` 保持 `published: false`。

## 复现

动态复现脚本（`pnpm exec tsx`）：

1. 初始化 case，将 `state.json` 改为 `{"phase":"closed","status":"accepted_working_view",...}`，调用 `buildProjection(runDir)` 与 `deriveCaseSituation({ projection })`。
2. 将 `state.json` 改为 `{"phase":"closed","status":"blocked",...}`，再次调用。

**Observed**:
- (1) `publish: { published: true, verified: false, finalExists: false, receiptCount: 0, status: 'accepted_working_view', closedUnpublished: false, acceptedWorkingView: true }`, `situation.stage: 'published'`
- (2) `publish: { published: true, verified: false, finalExists: false, receiptCount: 0, status: 'blocked', closedUnpublished: false, acceptedWorkingView: false }`, `situation: { stage: 'published', owner: 'none', fault: 'blocked', canAct: true }`

**Expected**:
- (1)(2) `publish.published === false`；`situation.stage === 'closed'`（而非 `'published'`）。

## 本该红的检查

**缺失检查面：状态组合断言**。`BUG-876` 只测了 `publish.verified`（`FINAL.md` 回执），未覆盖 `accepted_working_view` 与 `closed`+`blocked` 的 `publish.published` 和 `situation.stage` 一致性。

## 修复编组

- 编组: cluster
- 同组: BUG-1037
- 不并组: BUG-876（仅覆盖 `publish.verified` 回执，已归档）

## 修好判据

- 永久回归: `tests/lib/cockpit/round2-projection-truth.spec.ts` :: `accepted_working_view and closed blocked runs are not reported as published`

## 红绿证据

fix commit: `477abd70` (base `953f22d7`, change `round6-cockpit-and-client-truth`)

- 先红: `pnpm exec vitest run tests/lib/cockpit/round2-projection-truth.spec.ts -t "accepted_working_view and closed blocked runs are not reported as published"` -> fail before `477abd70` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/cockpit/round2-projection-truth.spec.ts -t "accepted_working_view and closed blocked runs are not reported as published"` -> pass at `477abd70`
- 变异: `pnpm backlog:prove-red BUG-1041-accepted-working-view-reported-published` (reverse patch embedded below)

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
- `packages/bizsim-pack/src/client/contract/situation.ts` (`resolveStage`)
- `openspec/specs/cockpit/projection/spec.md`
