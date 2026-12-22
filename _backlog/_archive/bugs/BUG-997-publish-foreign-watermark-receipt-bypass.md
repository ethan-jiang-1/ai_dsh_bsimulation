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
review_note: pnpm backlog:prove-red BUG-997-publish-foreign-watermark-receipt-bypass: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-997: publishRun foreign rerun watermark bypassed by pre-rerun event with post-rerun receipt presented_at

## 症状

在 rerun 后发生 session takeover（`logs/present.invalidated.json` 记录旧 session 的 `session_id`，而 `state.json` 已切换到新 `session_id`）的场景下，如果新 session 的 `session.v4.jsonl` 中存在一条早于 `invalidated_at` 的历史 `deliverables/presented` 事件，同时 `logs/present.jsonl` 中存在一条指向该旧事件 `seq`、但 `presented_at` 晚于 `invalidated_at` 的回执，调用 `publishRun(runDir)` 会接受并把案件推进到 `accepted_working_view`。

对照同一函数内的无回执分支（`packages/bizsim-pack/src/lib/publish.ts` 仅允许 `afterInvalidation(event.time)` 的事件发布），以及 rerun 使旧呈递证据失效的契约，这是真实的 rerun watermark 绕过。

## 根因

Trigger → mechanism → symptom：
- Rerun 写入 `logs/present.invalidated.json`（绑定旧 `session_id` 与 `invalidated_at`），随后案件切换链接到新 session（`foreignWatermark === true`），同时存在指向新 session 内旧 `seq` 的回执且 `receipt.presented_at >= invalidation.at`。
- `packages/bizsim-pack/src/lib/publish.ts` 中的 `publishRun` 在 `invalidation !== null && receipt !== null` 检查时，当 `!watermarkApplies`（即 `foreignWatermark`）直接把 `allowed` 置为 `true`，只校验了 `receipt.presented_at >= invalidation.at`；随后的 `reconciles(receipt, found.event, final.path, runDir)` 也没有校验 `afterInvalidation(found.event.time)`。
- 结果：一条时间早于 rerun 的历史 `deliverables/presented` 事件仅靠回执侧较新的 `presented_at` 就通过了校验并完成发布。

Owner：`packages/bizsim-pack/src/lib/publish.ts`（`publishRun`、`reconciles`）。

Boundary：
- 同一 session 下 `seq > maxSeq` 的正常 rerun 后新呈递必须继续通过。
- foreign watermark 下若 `found.event.time >= invalidation.at` 且 `receipt.presented_at >= invalidation.at`，应继续通过。
- 无 invalidation marker 的历史回执与无 log 时的回执校验路径保持原有语义。

## 复现

在隔离临时目录用真实 `initRun` 创建 closed `quick_review` 案件，链接 `session-new`，并在 `$DSH_HOME/sessions/grp-1/session-new/session.v4.jsonl` 写入一条 `seq: 5`、`time: Date.parse('2026-01-01T00:00:00.000Z')`、`type: 'deliverables/presented'`、`data: { files: [finalFile], callId: 'call-old' }` 的事件。写入 `logs/present.invalidated.json`：

```json
{ "invalidated_at": "2026-06-01T00:00:00.000Z", "session_id": "session-old", "max_seq": 100 }
```

再用 `makePresentReceipt`（`seq: 5`、`callId: 'call-old'`、`now: '2026-07-01T00:00:00.000Z'`）和 `appendPresentReceipt` 追加回执后调用 `publishRun(runDir)`。

观察输出（`laneC-repro2.ts` C-1）：

```text
C-1 REAL OBSERVED: {
  logFound: true,
  status: 'accepted_working_view',
  eventTime: '2026-01-01T00:00:00.000Z',
  invalidationAt: '2026-06-01T00:00:00.000Z',
  receiptPresentedAt: '2026-07-01T00:00:00.000Z'
}
```

预期输出：抛出 `cannot publish: present evidence predates the latest rerun; present FINAL again`，状态保持 `closed_unpublished`。

## 本该红的检查

**缺失检查面：执行/断言（interleaved sequence）**。`BUG-877` 与 `tests/lib/run/state-sequence-invariants.spec.ts` 覆盖了 foreign watermark 下的纯 session-log 路径（无回执）和同 session 的回执+watermark 路径，但未覆盖“foreign watermark + 回执指向 `event.time < invalidation.at` 的旧事件”。

## 修复编组

- 编组: cluster
- 共同契约: `publishRun` 必须对所有发布路径（含回执、不可读日志回退及所有受支持 schema 版本）一致执行 rerun watermark、序列号与终态前置条件，禁止以回执时间或异常分支绕过证据校验。
- 同组: BUG-997, BUG-998, BUG-999

## 修好判据

- 永久回归: `tests/lib/run/state-sequence-invariants.spec.ts` :: `publishRun refuses a foreign-watermark receipt referencing a pre-rerun event`
- boundary：foreign watermark 下 `event.time >= invalidation.at` 的新事件+回执仍可通过；同 session 的 `seq > maxSeq` 仍可通过。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/run/state-sequence-invariants.spec.ts -t "publishRun refuses a foreign-watermark receipt referencing a pre-rerun event"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/run/state-sequence-invariants.spec.ts -t "publishRun refuses a foreign-watermark receipt referencing a pre-rerun event"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-997-publish-foreign-watermark-receipt-bypass` (reverse patch embedded below)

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

- `packages/bizsim-pack/src/lib/publish.ts`（`publishRun`、`reconciles`）
- `packages/bizsim-pack/src/lib/present-receipt.ts`
- `tests/lib/run/state-sequence-invariants.spec.ts`
- 相关历史卡：`BUG-877`、`BUG-908`
