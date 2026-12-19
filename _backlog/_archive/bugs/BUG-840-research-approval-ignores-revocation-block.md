---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-protocol-evidence-integrity
family: protocol-evidence-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:efg-reviewer
review_note: backlog:prove-red BUG-840-research-approval-ignores-revocation-block RED then GREEN; independent review subagent:efg-reviewer APPROVED
---

# BUG-840: `researchApprovalOf` 忽略撤销决定，且撤销与 `block_disposition: block` 后仍放行外网抓取与记录（限定项）

## 症状

人类追加 `research_approve: reject` 或 `block_disposition: block` 后，外网抓取与研究结果记录必须立即阻断。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

只查历史是否存在过 `approve` 决定，不检查后续撤销/阻断决定。（限定：`research accept` 用 `DEC-001` 时被 phase `basis` 校验拦截，故剔除「H0 决定可充当 H1 reviewer」子断言。）

定位：[research.ts](../../packages/bizsim-pack/src/lib/research.ts#L163)（`researchApprovalOf`）· [egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1235)（`webEgressDecision`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C7` — 协议状态机、发布回执与 PEV 证据。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-32 [P0] appAfterReject={"approved":true,"reason":""} webAfterReject=null webAfterBlock=null recErr=""`。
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

- 永久回归: `tests/lib/run/round1-protocol-evidence.spec.ts` :: research approval follows later revocation and block state
- 必须保持绿色：既有对应的 protocol / publish / research / brief / calc / CLI / trace 套件。

## 红绿证据

- 先红: R1-32 saw `appAfterReject.approved=true`, `webAfterReject=null`, `webAfterBlock=null`, and record accepted after block. After the fix latest reject and blocked state both deny through the shared approval predicate.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-840-research-approval-ignores-revocation-block` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/src/lib/research.ts a/packages/bizsim-pack/src/lib/research.ts
index f24e7028..65fecaa6 100644
--- b/packages/bizsim-pack/src/lib/research.ts
+++ a/packages/bizsim-pack/src/lib/research.ts
@@ -3,7 +3,6 @@ import { decisionRows } from './ledger.ts'
 import { caseFiles, readJsonObject } from './read.ts'
 import { writeAtomic, writeTransaction, type TransactionEntry } from './write.ts'
 import { asText, isRecord } from './value.ts'
-import { readState } from './state.ts'
 
 const PLAN_FILE = 'research/plan.json'
 const RESULTS_FILE = 'research/results.json'
@@ -177,19 +176,7 @@ export function researchApprovalOf(runDir: string, plan: unknown): ResearchAppro
   if (!confirmed.some(row => row.id === approvedBy)) {
     return { approved: false, reason: `the plan names ${approvedBy}, which no research_approve row matches` }
   }
-  const approvedIndex = rows.findIndex(row => row.id === approvedBy)
-  if (rows.slice(approvedIndex + 1).some(row => row.type === 'research_approve' && row.status === 'confirmed' && row.option === 'reject')) {
-    return { approved: false, reason: 'the research approval was revoked by a later research_approve reject' }
-  }
-  try {
-    const status = readState(runDir).status
-    if (status === 'blocked' || status === 'superseded') {
-      return { approved: false, reason: `the case is ${status}; research approval is no longer effective` }
-    }
-  } catch {
-    return { approved: false, reason: 'state.json is unreadable' }
-  }
   return { approved: true, reason: '' }
 }
 
 export function validatePlan(plan: unknown): plan is ResearchPlan {
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[research.ts](../../packages/bizsim-pack/src/lib/research.ts#L163)（`researchApprovalOf`）· [egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1235)（`webEgressDecision`）
- 永久回归落点：`tests/lib/run/round1-protocol-evidence.spec.ts` :: research approval follows later revocation and block state
