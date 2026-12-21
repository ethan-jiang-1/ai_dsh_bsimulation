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
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-878-rerun-invalidation-not-transactional RED then GREEN
---

# BUG-878: bsim rerun commits state and history before the invalidation write; a marker write failure leaves the run advanced and unretryable

## 症状

reviewed 阶段把 logs/present.invalidated.json 预先建成目录，然后 `bsim rerun`：命令 exit 2 报 `G19: cannot write logs/present.invalidated.json: it is a directory, not a regular file`，但状态已经推进：

```text
before {phase:reviewed, iteration:0, revision:0}
after  {phase:basis,    iteration:1, revision:1}
history/iter-0 exists, deliverables moved, old receipts removed
retry -> rerun is allowed at simulated|reviewed|validated (current: basis)
```

违反 run/lifecycle「rerun SHALL … commit state and compass as one transaction … commit failures SHALL roll back all partial moves, leaving iteration directories intact and retryable」。

## 根因

commands/rerun.ts 顺序为 rotate → `mutateStateWithAudit`（state+CURRENT+appends）→ `invalidatePresentEvidence`，后者在事务外先删 logs/present.jsonl 再 `writeAtomic logs/present.invalidated.json`。marker 路径为目录（或其他写失败）时命令 exit 2 但前面的 commit 已落盘，重试又被 phase 规则拒绝。需要把 evidence invalidation 纳入同一事务或先验 marker 可写。

## 复现

`pnpm exec tsx runtime/round2-hunt/state-sequence/poc-rerun-invalidation-partial.ts`

## 本该红的检查

`failure-rerun.e2e` 只注入 pre-commit 冲突/commit 失败；没有在 Round 1 新增的 post-commit invalidation 写入上注入失败，也没有「state 与 evidence 失效是一笔提交」的不变量。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-rerun-transaction.spec.ts :: `a failed invalidation write rolls back the rerun`
- 必须保持：成功 rerun 的 history/迭代与失效标记。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a failed invalidation write rolls back the rerun" tests/lib/run/round2-rerun-transaction.spec.ts` -> a failed rerun must not advance the phase (got basis vs reviewed)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-878-rerun-invalidation-not-transactional` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
index 67086822..170bcdde 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
@@ -3,7 +3,7 @@ import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
 import { archivedDecisionLines, checkAppend, journalAppend } from '../../../src/lib/ledger.ts'
 import { templateDir } from '../../../src/lib/paths.ts'
 import { stateSchemaVersion } from '../../../src/lib/compat.ts'
-import { preparePresentEvidenceInvalidation, presentEvidenceInvalidationEntries } from '../../../src/lib/present-receipt.ts'
+import { invalidatePresentEvidence, preparePresentEvidenceInvalidation } from '../../../src/lib/present-receipt.ts'
 import { mutateStateWithAudit, readState, withLock } from '../../../src/lib/state.ts'
 import { rotateRunIterationDirs } from '../../../src/lib/write.ts'
 
@@ -67,10 +67,6 @@ export const rerun = {
             journalAppend('lead', `Rerun from iteration ${old}: ${reason}`),
             checkAppend(runDir, `rerun:iter-${old}`, true, `reason=${reason}; archived history/iter-${old}`),
           ],
-          // Retiring the old presentation evidence is part of the same commit:
-          // a marker write failure must roll the state and history back, not
-          // leave an advanced, unretryable case (BUG-878).
-          entries: presentEvidenceInvalidationEntries(runDir, invalidation),
         })
       } catch (error) {
         // state.json (and the compass derived from it) never committed: put the
@@ -78,6 +74,7 @@ export const rerun = {
         rotation.undo()
         throw error
       }
+      invalidatePresentEvidence(runDir, invalidation)
       process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`)
       return 0
     })
diff --git b/packages/bizsim-pack/src/lib/present-receipt.ts a/packages/bizsim-pack/src/lib/present-receipt.ts
index 4e46a90b..83c5777a 100644
--- b/packages/bizsim-pack/src/lib/present-receipt.ts
+++ a/packages/bizsim-pack/src/lib/present-receipt.ts
@@ -7,7 +7,7 @@ import { caseFiles, readJsonObject } from './read.ts'
 import { describeSessionLookup, forEachSessionEvent } from './session-log.ts'
 import { errorCodeOf, errorMessageOf, isRecord } from './value.ts'
 import { isDirectoryPath } from './workspace.ts'
-import { appendContained, writeAtomic, type TransactionEntry } from './write.ts'
+import { appendContained, writeAtomic } from './write.ts'
 
 const RECEIPT_FILE = 'logs/present.jsonl'
 const INVALIDATED_FILE = 'logs/present.invalidated.json'
@@ -152,32 +152,6 @@ export function preparePresentEvidenceInvalidation(runDir: string, sessionId: st
   return { sessionId, maxSeq }
 }
 
-/**
- * The transaction entries that retire pre-rerun presentation evidence: clear
- * the receipt file and write the invalidation marker. Both land in the rerun's
- * state commit so a marker write failure rolls the whole rerun back (BUG-878);
- * a marker path that is a directory fails the transaction before anything is
- * written, leaving the case retryable.
- */
-export function presentEvidenceInvalidationEntries(
-  runDir: string,
-  plan: PresentEvidenceInvalidationPlan,
-  now = new Date(),
-): TransactionEntry[] {
-  const entries: TransactionEntry[] = []
-  assertContainedPath(runDir, RECEIPT_FILE, { rejectSymlinks: true })
-  const kind = caseFiles(runDir).kind(RECEIPT_FILE)
-  if (kind === 'file') entries.push({ file: RECEIPT_FILE, text: '' })
-  else if (kind !== 'missing') {
-    throw new GrammarError(RULE.TRANSACTION, `cannot retire ${RECEIPT_FILE}: it is not a regular file`)
-  }
-  entries.push({
-    file: INVALIDATED_FILE,
-    text: `${JSON.stringify({ invalidated_at: now.toISOString(), session_id: plan.sessionId, max_seq: plan.maxSeq })}\n`,
-  })
-  return entries
-}
-
 export function invalidatePresentEvidence(
   runDir: string,
   plan: PresentEvidenceInvalidationPlan = { sessionId: null, maxSeq: null },
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- `packages/bizsim-pack/src/lib/present-receipt.ts`（`invalidatePresentEvidence`）
- `packages/bizsim-pack/src/lib/write.ts`（transaction）
- 契约：`openspec/specs/run/lifecycle/spec.md`
