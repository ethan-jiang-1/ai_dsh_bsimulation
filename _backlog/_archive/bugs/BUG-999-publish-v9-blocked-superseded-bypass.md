---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-publish-evidence
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-999-publish-v9-blocked-superseded-bypass: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-999: publishRun publishes blocked, superseded, and draft_by_agent v7-v9 runs

## 症状

对 `run_schema_version` 为 `9`（或 `7..9`）、`phase: 'closed'` 且 `status` 为 `'blocked'`、`'superseded'` 或 `'draft_by_agent'` 的案件直接调用 `publishRun(runDir)`（只要 `FINAL.md` 存在且 session log 有 `deliverables/presented` 事件），全部成功跃迁为 `status: 'accepted_working_view'`。

这与 CLI 入口 `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts` 拒绝 `blocked`/`superseded` 发布、以及 `packages/bizsim-pack/src/lib/navigation.ts` 将 `blocked`/`superseded` 视为终态的契约直接冲突。

## 根因

Trigger → mechanism → symptom：
- `publishRun`（`packages/bizsim-pack/src/lib/publish.ts`）把 `state.status !== 'closed_unpublished'` 检查包在 `stateSchemaVersion(state) >= 10` 条件内。
- 对 `v7..v9` 案件，`publishRun` 完全没有拒绝 `state.status === 'blocked'` 或 `state.status === 'superseded'`（也未拒绝 `draft_by_agent`）。
- 只有 CLI 包装层 `scripts/bsim/commands/lifecycle.ts` 在调用 `publishRun` 前拦截了 `blocked`/`superseded`，库函数入口自身缺少 owner 守卫。

Owner：`packages/bizsim-pack/src/lib/publish.ts`（`publishRun`）。

Boundary：
- `v7..v9` 处于 `phase: 'closed'` 且 `status: 'closed_unpublished'`（或需兼容的合法旧态）的正常发布行为应保持可用；若确实允许某些 legacy 状态，须至少对 `blocked` 与 `superseded` 在全部 schema 版本无条件拒绝。
- `v10+` 继续严格要求 `status === 'closed_unpublished'`。

## 复现

在隔离临时目录用真实 `initRun` 创建三个案件，写入 `deliverables/FINAL.md`，将 `state.json` 设为 `run_schema_version: 9`、`phase: 'closed'`、`status` 分别为 `'blocked'` / `'superseded'` / `'draft_by_agent'`，并在 `$DSH_HOME/sessions/grp-1/<sid>/session.v4.jsonl` 写入匹配的 `deliverables/presented` 事件后调用 `publishRun(runDir)`。

观察输出（`laneC-repro2.ts` C-3）：

```text
C-3 REAL OBSERVED (v9 status=blocked): { status: 'accepted_working_view' }
C-3 REAL OBSERVED (v9 status=superseded): { status: 'accepted_working_view' }
C-3 REAL OBSERVED (v9 status=draft_by_agent): { status: 'accepted_working_view' }
```

预期输出：`blocked` 与 `superseded`（以及按合同不允许直接发布的非 `closed_unpublished` 状态）均抛出 `cannot publish` 错误并保持原状态。

## 本该红的检查

**缺失检查面：空间/入口（owner-pair）**。`BUG-774` 的测试走 CLI `lifecycle.ts`（提前拦截 `blocked`/`superseded`），没有对 `publishRun` 直接做 `(schema_version × status)` 组合矩阵断言。

## 修复编组

- 编组: cluster
- 共同契约: `publishRun` 必须对所有发布路径（含回执、不可读日志回退及所有受支持 schema 版本）一致执行 rerun watermark、序列号与终态前置条件，禁止以回执时间或异常分支绕过证据校验。
- 同组: BUG-997, BUG-998, BUG-999

## 修好判据

- 永久回归: `tests/lib/run/round1-protocol-evidence.spec.ts` :: `publishRun refuses blocked and superseded runs across v7-v12`
- boundary：合法 `v9` 与 `v12` `closed_unpublished` 案件仍可正常发布至 `accepted_working_view`。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/run/round1-protocol-evidence.spec.ts -t "publishRun refuses blocked and superseded runs across v7-v12"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/run/round1-protocol-evidence.spec.ts -t "publishRun refuses blocked and superseded runs across v7-v12"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-999-publish-v9-blocked-superseded-bypass` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/publish.ts a/packages/bizsim-pack/src/lib/publish.ts
index 5e7bb372..703ad735 100644
--- b/packages/bizsim-pack/src/lib/publish.ts
+++ a/packages/bizsim-pack/src/lib/publish.ts
@@ -13,6 +13,7 @@ import {
   type PresentWatermark,
 } from './present-receipt.ts'
 import { describeSessionLookup, findSessionEvent, SUPPORTED_GENERATIONS, type SessionEventRecord } from './session-log.ts'
+import { stateSchemaVersion } from './compat.ts'
 import { mutateStateWithAudit, readState, type RunState } from './state.ts'
 import { traceSummaryDocument } from './trace.ts'
 import { assertNever } from '../shared/contracts.ts'
@@ -119,11 +120,8 @@ export function publishRun(runDir: string): RunState {
   assertAgentPack(runDir)
   const state = readState(runDir)
   if (state.status === 'accepted_working_view') fail(runDir, 'cannot publish: run is already accepted_working_view (published)')
-  if (state.status === 'blocked' || state.status === 'superseded') {
-    fail(runDir, `cannot publish: status is ${state.status}; resolve or start a new run`)
-  }
   if (state.phase !== 'closed') fail(runDir, `cannot publish: phase is ${state.phase}, expected closed`)
-  if (state.status !== 'closed_unpublished') {
+  if (stateSchemaVersion(state) >= 10 && state.status !== 'closed_unpublished') {
     fail(runDir, `cannot publish: status is ${state.status}, expected closed_unpublished`)
   }
   let final: ReturnType<typeof finalFile>
@@ -200,19 +198,7 @@ export function publishRun(runDir: string): RunState {
     if (receipt) {
       const targetSeq = receipt.seq
       const found = scan(lookup.log, event => typeof event.seq === 'number' && Number.isInteger(event.seq) && event.seq === targetSeq)
-      if (!found.ok) {
-        if (!Number.isInteger(receipt.seq)) {
-          fail(runDir, `cannot publish: receipt at ${receiptFile} has no seq; the presentation cannot be reconciled`)
-        }
-        return accept(runDir, 'receipt-only; session log unreadable', state)
-      }
-      const mustCheckEventTime = invalidation !== null && (
-        foreignWatermark
-        || (watermarkApplies && invalidation.watermark.kind === 'since_rerun')
-      )
-      if (mustCheckEventTime && (!found.event || !afterInvalidation(found.event.time))) {
-        fail(runDir, 'cannot publish: present evidence predates the latest rerun; present FINAL again')
-      }
+      if (!found.ok) return accept(runDir, 'receipt-only; session log unreadable', state)
       if (!reconciles(receipt, found.event, final.path, runDir)) {
         const prefix = eventNamesOutsidePath(found.event, runDir) ? `${RULE.CONTAINMENT}: ` : ''
         fail(
```

## 修复关联

- `packages/bizsim-pack/src/lib/publish.ts`（`publishRun`）
- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`（`publish`）
- `packages/bizsim-pack/src/lib/navigation.ts`
- `tests/lib/run/round1-protocol-evidence.spec.ts`
