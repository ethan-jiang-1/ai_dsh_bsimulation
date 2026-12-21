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
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-875-projection-research-approved-drift RED then GREEN
---

# BUG-875: projection.research.approved disagrees with researchApprovalOf after block, superseded, or revise

## 症状

同一 case 的 `buildProjection(runDir).research.approved` 与权威谓词 `researchApprovalOf` 不一致：

```text
superseded: projection=true, gate=false (the case is superseded; research approval is no longer effective)
blocked:    projection=true, gate=false (the case is blocked; research approval is no longer effective)
after research_approve revise: projection=false, predicate=true
```

dossier 于是显示「research approved」徽章，而 `webEgressDecision` 会拒绝同一 fetch；或反过来不显示仍有效的批准。违反 run/protocol「Public research runs only from an approved frozen batch with provenance」与 Round 1 的「一个 approval 真相源」。

## 根因

cockpit/projection-enrichment.ts 的 `collectResearchState` 用自己更弱的规则：`approved = plan.status === 'approved' && latestDecision(runDir,'research_approve')?.option === 'approve'`。Round 1 BUG-840 修了 `researchApprovalOf`（撤销、blocked/superseded、approved_by 匹配），但投影这一第二推导没改。应直接调用 `researchApprovalOf`。

## 复现

`pnpm exec tsx runtime/round2-hunt/cockpit-workspace/poc.ts`（E3 段）
另：`pnpm exec tsx runtime/round2-hunt/state-sequence/poc-projection-research-approved.ts`

## 本该红的检查

没有「`buildProjection().research.approved === researchApprovalOf(...).approved`」的 oracle；Round 1 测试只验证 researchApprovalOf 自身。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/round2-projection-truth.spec.ts :: `projection research approval equals researchApprovalOf after block, superseded, and revise`
- 必须保持：正常 approve 的投影。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "projection research approval equals researchApprovalOf after block, superseded, and revise" tests/lib/cockpit/round2-projection-truth.spec.ts` -> blocked case: expected research approved false, received true
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-875-projection-research-approved-drift` -> RED then GREEN（反向补丁见下）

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

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`（`collectResearchState`）
- `packages/bizsim-pack/src/lib/research.ts`（`researchApprovalOf`）
- 契约：`openspec/specs/run/protocol/spec.md`
