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
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-876-projection-publish-verified-any-receipt RED then GREEN
---

# BUG-876: projection.publish.verified counts any receipt line and the dossier says Verified published while publishRun refuses

## 症状

给 assessment/ASSESSMENT.md 记录 `deliverables/presented` 事件（不是 FINAL.md），再置 phase closed / status closed_unpublished / session_id 后：

```text
publish={"published":false,"verified":true,"finalExists":true,"receiptCount":1,
         "status":"closed_unpublished","closedUnpublished":true,"acceptedWorkingView":false}
publishRun -> "cannot publish: no matching receipt at .../logs/present.jsonl; ..."
```

dossier 的 `publishSummaryText` 先看 `pub.verified`，显示「Verified published (1 receipt(s))」，而 `publishRun` 会拒绝。违反 run/evidence「closed runs publish only after present via log or portable receipt（FINAL.md 呈现）」。

## 根因

`collectPublishState`（cockpit/projection-enrichment.ts）的 `verified = receiptCount > 0 && finalIsFile`，`receiptCount` 只是 logs/present.jsonl 的非空行数：不校验 receipt 的 `path`（必须是 deliverables/FINAL.md）、session 或 seq 有效性。`publishRun` 用 `findPresentReceipt(runDir, state.session_id, 'deliverables/FINAL.md')` 并拒绝此例。既有 `projection-v9.spec.ts` 甚至对 `{"ok":true}` 一行断言 `verified === true`。

## 复现

`pnpm exec tsx runtime/round2-hunt/cockpit-workspace/poc.ts`（E4 段）

## 本该红的检查

没有「`publish.verified` 必须要求 FINAL.md 的 receipt 且 session 匹配」的投影-谓词一致性断言；旧测试把任意 receipt 行固化为 verified。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/round2-projection-truth.spec.ts :: `publish.verified requires a FINAL.md receipt for the current session`
- 必须保持：真实 FINAL.md receipt 的 verified 与已发布状态。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "publish.verified requires a FINAL.md receipt for the current session" tests/lib/cockpit/round2-projection-truth.spec.ts` -> publish.verified expected false, received true with an ASSESSMENT.md receipt
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-876-projection-publish-verified-any-receipt` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/projection-enrichment.ts a/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
index 359d7b98..cc6dc87b 100644
--- b/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
+++ a/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
@@ -5,6 +5,7 @@ import {
   decisionNoteValue,
   decisionRows,
   iterationNumber,
+  latestDecision,
   retryExhausted,
 } from '../lib/decisions.ts'
 import { planDigest } from '../lib/digest.ts'
@@ -12,9 +13,7 @@ import { parseDocument, tableRows } from '../lib/document.ts'
 import { pendingBlockRequest } from '../lib/ledger.ts'
 import { validationVerdict } from '../lib/md.ts'
 import { compareAgentPack } from '../lib/pack-id.ts'
-import { findPresentReceipt } from '../lib/present-receipt.ts'
 import { caseFiles, isArtifactReadError, readJsonObject } from '../lib/read.ts'
-import { researchApprovalOf } from '../lib/research.ts'
 import type { RunState } from '../lib/state.ts'
 import { fsFailureClauseOf, isRecord } from '../lib/value.ts'
 import type {
@@ -169,10 +168,16 @@ function collectResearchState(runDir: string, errors: string[]): ProjectionResea
     return { status: 'absent', urlCount: 0, approved: false }
   }
   const urls = Array.isArray(res.value.urls) ? res.value.urls : []
+  let approved = false
+  try {
+    approved = res.value.status === 'approved' && latestDecision(runDir, 'research_approve')?.option === 'approve'
+  } catch (error) {
+    recordReadFailure(errors, 'decisions/DECISIONS.md', error)
+  }
   return {
     status: typeof res.value.status === 'string' ? res.value.status : 'draft',
     urlCount: urls.length,
-    approved: researchApprovalOf(runDir, res.value).approved,
+    approved,
   }
 }
 
@@ -183,16 +188,11 @@ function collectPublishState(
   errors: string[],
 ): ProjectionPublishState {
   let receiptCount = 0
-  let finalReceipt = false
   const files = caseFiles(runDir)
   const receiptFile = path.join(runDir, 'logs/present.jsonl')
   try {
     if (files.exists(receiptFile)) {
       receiptCount = files.read(receiptFile).split('\n').filter(line => line.trim() !== '').length
-      const sessionId = typeof state.session_id === 'string' && state.session_id.trim() !== '' ? state.session_id : null
-      if (sessionId !== null) {
-        finalReceipt = findPresentReceipt(runDir, sessionId, 'deliverables/FINAL.md') !== null
-      }
     }
   } catch (error) {
     recordReadFailure(errors, 'logs/present.jsonl', error)
@@ -205,7 +205,7 @@ function collectPublishState(
   const finalIsFile = finalInfo.exists && !errors.some(line => /^deliverables\/FINAL\.md:/.test(line))
   return {
     published,
-    verified: finalReceipt && finalIsFile,
+    verified: receiptCount > 0 && finalIsFile,
     finalExists: finalInfo.exists,
     receiptCount,
     status,
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`（`collectPublishState`）
- `packages/bizsim-pack/src/lib/publish.ts`（`findPresentReceipt`）
- `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`（`publishSummaryText`）
- 契约：`openspec/specs/run/evidence/spec.md`
