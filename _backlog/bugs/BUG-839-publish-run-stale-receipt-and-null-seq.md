---
status: 已落修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-protocol-evidence-integrity
family: protocol-evidence-integrity
---

# BUG-839: `publishRun` 复用 `rerun` 前旧 `present.jsonl` 回执且在无 `DSH_HOME` 下放行 `seq: null` 回执

## 症状

发布前必须验证**当前迭代终稿**的真实呈现证据。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`rerun` 后未使旧 `logs/present.jsonl` 失效，新写的 `COMPLETELY DIFFERENT UNPRESENTED V2` 直接凭旧回执发布成功；且当 `DSH_HOME` 未设置时，缺失 `seq` 字段的回执仍直接将 run 标记为 `accepted_working_view`。

定位：[publish.ts](../../packages/bizsim-pack/src/lib/publish.ts#L111)（`publishRun`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C7` — 协议状态机、发布回执与 PEV 证据。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-31 [P0] pubStale={"status":"accepted_working_view","phase":"closed","rev":2} pubNullSeq={"status":"accepted_working_view","phase":"closed"}`。
```

## 本该红的检查

- 现有 publish / research / PEV / 状态机测试没有覆盖这个状态序列（rerun 后旧回执、撤销/阻断、H2 后 guard、v4 字符串 arguments）；缺永久回归。
- 修就绪时须先在建议泳道（`tests/lib/run / tests/lib/gates`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Protocol, research, brief, settings, and PEV gates all read the same current state and evidence; revocation, pending critical guards, semantic identity, and schema-string arguments cannot be bypassed.
- 同组: BUG-839-publish-run-stale-receipt-and-null-seq, BUG-840-research-approval-ignores-revocation-block, BUG-841-conditional-go-critical-guard-bypass, BUG-842-question-phase-line-and-compass-drift, BUG-843-source-pipe-digest-settings-retry-bypasses, BUG-844-pev-lead-v4-string-arguments-tamper-blind
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-protocol-evidence.spec.ts` :: publish rejects a pre-rerun receipt and a seq-less receipt-only publication
- 必须保持绿色：既有对应的 protocol / publish / research / brief / calc / CLI / trace 套件。

## 红绿证据

- 先红: Round 1 C7 R1-31 saw publish accept a receipt left by a rerun and receipt-only publication with `seq:null` when DSH_HOME was unset. After the fix the same calls fail with `present evidence predates the latest rerun` / `has no seq`.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-839-publish-run-stale-receipt-and-null-seq` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/src/lib/present-receipt.ts a/packages/bizsim-pack/src/lib/present-receipt.ts
index a7f512f7..bdabb93b 100644
--- b/packages/bizsim-pack/src/lib/present-receipt.ts
+++ a/packages/bizsim-pack/src/lib/present-receipt.ts
@@ -1,15 +1,13 @@
 import fs from 'node:fs'
 import path from 'node:path'
-import { removePathForce } from './case-ops.ts'
 import { GrammarError, RULE } from './document.ts'
 import { assertContainedPath, canonicalPath, type ContainedPath } from './paths.ts'
 import { caseFiles, readJsonObject } from './read.ts'
 import { errorCodeOf, errorMessageOf, isRecord } from './value.ts'
 import { isDirectoryPath } from './workspace.ts'
-import { appendContained, writeAtomic } from './write.ts'
+import { appendContained } from './write.ts'
 
 const RECEIPT_FILE = 'logs/present.jsonl'
-const INVALIDATED_FILE = 'logs/present.invalidated.json'
 const RECEIPT_SCHEMA = 1
 
 export interface PresentReceiptRow {
@@ -115,24 +113,6 @@ export function appendPresentReceipt(runDir: string, row: PresentReceiptRow): Co
   return file
 }
 
-/**
- * A rerun archives the old deliverables. Retire their presentation evidence too:
- * a new presentation (and its fresh receipt) is required for the new iteration.
- */
-export function invalidatePresentEvidence(runDir: string): void {
-  removePathForce(path.join(runDir, RECEIPT_FILE))
-  writeAtomic(runDir, INVALIDATED_FILE, `${JSON.stringify({ invalidated_at: new Date().toISOString() })}\n`)
-}
-
-/** The timestamp of the last rerun invalidation, or null when none was recorded. */
-export function presentEvidenceInvalidatedAt(runDir: string): number | null {
-  const res = readJsonObject(runDir, INVALIDATED_FILE)
-  if (!res.ok) return res.status === 'absent' ? null : Number.MAX_SAFE_INTEGER
-  const value = res.value.invalidated_at
-  const at = typeof value === 'string' ? Date.parse(value) : Number.NaN
-  return Number.isFinite(at) ? at : Number.MAX_SAFE_INTEGER
-}
-
 export function readPresentReceipts(runDir: string): PresentReceiptRow[] {
   const files = caseFiles(runDir)
   if (!files.exists(RECEIPT_FILE)) return []
diff --git b/packages/bizsim-pack/src/lib/publish.ts a/packages/bizsim-pack/src/lib/publish.ts
index b004d69d..03ea0a5f 100644
--- b/packages/bizsim-pack/src/lib/publish.ts
+++ a/packages/bizsim-pack/src/lib/publish.ts
@@ -4,13 +4,7 @@ import { finalFile, readJsonObject } from './read.ts'
 import { RULE } from './document.ts'
 import { assertAgentPack } from './gates/agent-pack.ts'
 import { canonicalPath, insidePath } from './paths.ts'
-import {
-  findPresentReceipt,
-  findReceiptContainmentError,
-  presentEvidenceInvalidatedAt,
-  receiptPath,
-  type PresentReceiptRow,
-} from './present-receipt.ts'
+import { findPresentReceipt, findReceiptContainmentError, receiptPath, type PresentReceiptRow } from './present-receipt.ts'
 import { describeSessionLookup, findSessionEvent, SUPPORTED_GENERATIONS, type SessionEventRecord } from './session-log.ts'
 import { stateSchemaVersion } from './compat.ts'
 import { mutateStateWithAudit, readState, type RunState } from './state.ts'
@@ -140,13 +134,6 @@ export function publishRun(runDir: string): RunState {
   } catch (error) {
     fail(runDir, `receipt file at ${receiptFile} is unreadable: ${errorMessageOf(error)}`)
   }
-  const invalidatedAt = presentEvidenceInvalidatedAt(runDir)
-  if (invalidatedAt !== null) {
-    const presentedAt = receipt ? Date.parse(receipt.presented_at) : Number.NaN
-    if (!Number.isFinite(presentedAt) || presentedAt < invalidatedAt) {
-      fail(runDir, 'cannot publish: present evidence predates the latest rerun; present FINAL again')
-    }
-  }
   const lookup = describeSessionLookup(state.session_id)
 
   // A readable log is the evidence; a receipt only has to corroborate it.
@@ -186,9 +173,6 @@ export function publishRun(runDir: string): RunState {
 
   // No readable log: the receipt is the evidence that travelled with the case.
   if (receipt) {
-    if (!Number.isInteger(receipt.seq)) {
-      fail(runDir, `cannot publish: receipt at ${receiptFile} has no seq; the presentation cannot be reconciled`)
-    }
     const generation = lookup.unsupported.length ? `; unsupported session generation ${lookup.unsupported.join(', ')}` : ''
     return accept(runDir, `receipt-only${generation}`, state)
   }
diff --git b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
index 76d6e828..3f2013ec 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
@@ -3,7 +3,6 @@ import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
 import { archivedDecisionLines, checkAppend, journalAppend } from '../../../src/lib/ledger.ts'
 import { templateDir } from '../../../src/lib/paths.ts'
 import { stateSchemaVersion } from '../../../src/lib/compat.ts'
-import { invalidatePresentEvidence } from '../../../src/lib/present-receipt.ts'
 import { mutateStateWithAudit, readState, withLock } from '../../../src/lib/state.ts'
 import { rotateRunIterationDirs } from '../../../src/lib/write.ts'
 
@@ -73,7 +72,6 @@ export const rerun = {
         rotation.undo()
         throw error
       }
-      invalidatePresentEvidence(runDir)
       process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`)
       return 0
     })
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[publish.ts](../../packages/bizsim-pack/src/lib/publish.ts#L111)（`publishRun`）
- 永久回归落点：`tests/lib/run/round1-protocol-evidence.spec.ts` :: publish rejects a pre-rerun receipt and a seq-less receipt-only publication
