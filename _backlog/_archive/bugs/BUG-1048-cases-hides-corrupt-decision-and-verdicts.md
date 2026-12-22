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
review_note: pnpm backlog:prove-red BUG-1048-cases-hides-corrupt-decision-and-verdicts: RED->GREEN; approved by subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
---

# BUG-1048: `cases.ts` silently hides corrupt `assessment/DECISION.json` and `process.ts` masks corrupt `panel/verdicts/*.json` as `reviewedNone`

## 症状

1. 在 `readCases()` / `POST /bizsim/cases` 中，当某 case 的 `assessment/DECISION.json` 存在但内容是损坏 JSON 时，返回行仍为 `ready: "not_ready", recommendation: null, error: null`——该 case 不会被归入 Cases 中心的 `Unreadable` 分组，也无任何错误提示。
2. 在 `buildProcessDetail()` 中，当 `panel/verdicts/finance.json` 存在但内容是损坏 JSON 时，尽管 `errors[]` 记录了解析错误，但 `reviewed` 阶段的摘要仍返回 `{ key: 'reviewedNone' }`（“评审未跑”）。

违反 `openspec/specs/cockpit/ui/spec.md`（Cases hub 须忠实归因不可读 case 文件）与 `openspec/specs/cockpit/projection/spec.md`（过程投影不得把不可读评审伪装成未跑）。

## 根因

1. `briefMetaOf`（`packages/bizsim-pack/src/cockpit/cases.ts`）捕获 `GrammarError` / `SyntaxError` / `EACCES` 后直接返回 `{ ready: null, recommendation: null }`，没有错误回传通道，`readCase` 也未检查 `briefStatus` 的 `readErrors` / `corrupt` 状态。
2. `summaryOf`（`packages/bizsim-pack/src/cockpit/process.ts`）的 `reviewed` 分支仅判断 `!context.verdicts.length`，未考虑 `panel/verdicts/` 中存在解析/读取失败文件的情况。

Boundary: 缺失 `assessment/DECISION.json`（尚未生成）的正常进行中 case 仍须 `error: null`；真正没有任何 `panel/verdicts/*.json` 文件的 case 仍须返回 `reviewedNone`。

## 复现

动态复现脚本（`pnpm exec tsx`）：

1. 初始化 case，写入 `"{broken json"` 到 `assessment/DECISION.json`，调用 `readCases([ws])`。
2. 初始化 case，创建 `panel/verdicts/finance.json` 并写入 `"{bad json"`，调用 `buildProcessDetail(runDir, readState(runDir))`。

**Observed**:
- (1) `readCases`：`ready: "not_ready", recommendation: null, error: null`
- (2) `buildProcessDetail`：`verdicts: []`, `reviewedSummary: { key: 'reviewedNone' }`, `errors: ["panel/verdicts/finance.json: Expected property name or '}' in JSON at position 1 (line 1 column 2)"]`

**Expected**:
- (1) `CaseRunRow.error` 明确记录 `assessment/DECISION.json` 不可读，使其进入 `Unreadable` 分组。
- (2) 当存在损坏/不可读 verdict 文件且无有效 verdict 时，`reviewed` 摘要应标明不可读状态而非 `reviewedNone`（“评审未跑”）。

## 本该红的检查

**缺失检查面：文件种类覆盖**。Cases hub 不可读回归仅损坏了 `state.json` 和 `decisions/DECISIONS.md`；`process` 评审测试未覆盖全部 verdict 文件损坏的摘要键。

## 修复编组

- 编组: cluster
- 同组: BUG-1037

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-cases.e2e.ts` :: `readCases surfaces corrupt DECISION.json and process distinguishes corrupt verdicts from reviewedNone`

## 红绿证据

fix commit: `477abd70` (base `953f22d7`, change `round6-cockpit-and-client-truth`)

- 先红: `pnpm exec vitest run tests/lib/cockpit/cockpit-cases.e2e.ts -t "readCases surfaces corrupt DECISION.json and process distinguishes corrupt verdicts from reviewedNone"` -> fail before `477abd70` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/cockpit/cockpit-cases.e2e.ts -t "readCases surfaces corrupt DECISION.json and process distinguishes corrupt verdicts from reviewedNone"` -> pass at `477abd70`
- 变异: `pnpm backlog:prove-red BUG-1048-cases-hides-corrupt-decision-and-verdicts` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/client/contract/dictionaries-en.ts a/packages/bizsim-pack/src/client/contract/dictionaries-en.ts
index 9e8a0498..c4d8c3bd 100644
--- b/packages/bizsim-pack/src/client/contract/dictionaries-en.ts
+++ a/packages/bizsim-pack/src/client/contract/dictionaries-en.ts
@@ -189,7 +189,6 @@ export const EN: Record<string, string> = {
   'process.summary.simulatedPending': 'Scenarios and assessment pending',
   'process.summary.reviewedStats': '{seats} independent reviews: {support} support / {conditional} conditional / {oppose} oppose',
   'process.summary.reviewedNone': 'Review not run',
-  'process.summary.reviewedUnreadable': 'Review verdicts unreadable',
   'process.summary.candidatesSkipped': 'Candidate path skipped',
   'process.summary.candidatesPending': 'Candidate path pending',
   'process.summary.candidatesBlocked': 'Candidate route blocked',
diff --git b/packages/bizsim-pack/src/client/contract/dictionaries-zh.ts a/packages/bizsim-pack/src/client/contract/dictionaries-zh.ts
index 8c95ebd7..b49391c7 100644
--- b/packages/bizsim-pack/src/client/contract/dictionaries-zh.ts
+++ a/packages/bizsim-pack/src/client/contract/dictionaries-zh.ts
@@ -189,7 +189,6 @@ export const ZH: Record<string, string> = {
   'process.summary.simulatedPending': '情景与评估待生成',
   'process.summary.reviewedStats': '{seats} 席独立评审：支持 {support} / 有条件 {conditional} / 反对 {oppose}',
   'process.summary.reviewedNone': '评审未跑',
-  'process.summary.reviewedUnreadable': '评审意见不可读',
   'process.summary.candidatesSkipped': '未走候选流程',
   'process.summary.candidatesPending': '待走候选',
   'process.summary.candidatesBlocked': '候选路线已阻塞',
diff --git b/packages/bizsim-pack/src/cockpit/cases.ts a/packages/bizsim-pack/src/cockpit/cases.ts
index c2ae4c33..d81cb08d 100644
--- b/packages/bizsim-pack/src/cockpit/cases.ts
+++ a/packages/bizsim-pack/src/cockpit/cases.ts
@@ -49,34 +49,21 @@ export interface WorkspaceCasesRow {
 }
 
 /** The derived readiness state & optional call recommendation, or nulls when unreadable. */
-function briefMetaOf(runDir: string): {
-  readonly ready: string | null
-  readonly recommendation: unknown
-  readonly error: string | null
-} {
+function briefMetaOf(runDir: string): { readonly ready: string | null; readonly recommendation: unknown } {
   try {
     const status = briefStatus(runDir)
     const readyState = status.readiness.state
     const canRecommend = readyState === 'ready' || readyState === 'ready_with_gaps'
-    const unreadableBrief = status.readErrors?.find(line => /^assessment\/DECISION\.json:/.test(line))
-      ?? (status.readiness.completeness === 'unreadable:brief'
-        ? 'assessment/DECISION.json: unreadable or invalid JSON'
-        : null)
     return {
       ready: readyState,
       recommendation: canRecommend ? (status.brief?.call?.recommendation ?? null) : null,
-      error: unreadableBrief,
     }
   } catch (error) {
     const name = error instanceof Error ? error.name : undefined
     const code = errorCodeOf(error)
     if (name === 'GrammarError' || name === 'SyntaxError'
       || code === 'ENOENT' || code === 'ENOTDIR' || code === 'EISDIR' || code === 'EACCES') {
-      return {
-        ready: null,
-        recommendation: null,
-        error: code === 'ENOENT' ? null : `assessment/DECISION.json: ${errorMessageOf(error)}`,
-      }
+      return { ready: null, recommendation: null }
     }
     throw error
   }
@@ -118,7 +105,6 @@ function readCase(pathValue: string): CaseRunRow {
     error = error ?? unreadableLedger ?? null
   }
   const briefMeta = briefMetaOf(runDir)
-  error = error ?? briefMeta.error ?? null
   return {
     path: runDir,
     isRun: true,
diff --git b/packages/bizsim-pack/src/cockpit/process.ts a/packages/bizsim-pack/src/cockpit/process.ts
index 7aa8a03e..56a4d564 100644
--- b/packages/bizsim-pack/src/cockpit/process.ts
+++ a/packages/bizsim-pack/src/cockpit/process.ts
@@ -2,7 +2,6 @@ import path from 'node:path'
 import type { BasisStatusCounts } from './basis-counts.ts'
 import {
   basisStats,
-  portableProjectionText,
   pushUniqueError,
   safeComparisonSet,
   safeRetryExhausted,
@@ -176,7 +175,7 @@ function parseChecks(text: string, errors: string[]): CheckRow[] {
 
 /** Mark `check:<g>` failures resolved when a later `advance:<phase> PASS` re-evaluates them. */
 function markCoveredGates(unresolved: Set<string>, row: CheckRow, state: RunState | null): void {
-  if (row.gate.startsWith('advance:') && /^PASS\b/i.test(row.result)) {
+  if (row.gate.startsWith('advance:') && /PASS/i.test(row.result)) {
     const target = row.gate.slice('advance:'.length)
     const covered = phaseGates(state?.run_type ?? 'decision_review', target, state?.run_schema_version ?? 0)
     for (const name of covered) unresolved.delete(`check:${name}`)
@@ -184,8 +183,8 @@ function markCoveredGates(unresolved: Set<string>, row: CheckRow, state: RunStat
     unresolved.delete(row.gate)
     return
   }
-  if (/^FAIL\b/i.test(row.result)) unresolved.add(row.gate)
-  else if (/^PASS\b/i.test(row.result)) unresolved.delete(row.gate)
+  if (/FAIL/i.test(row.result)) unresolved.add(row.gate)
+  else if (/PASS/i.test(row.result)) unresolved.delete(row.gate)
 }
 
 /** Aggregate attempts per gate name; the last row wins, the counts keep the friction. */
@@ -198,7 +197,7 @@ function aggregateGates(rows: readonly CheckRow[], state: RunState | null = null
   for (const row of rows) {
     const current = byGate.get(row.gate) ?? { gate: row.gate, attempts: 0, fails: 0, last: null, at: null }
     current.attempts += 1
-    if (/^FAIL\b/i.test(row.result)) current.fails += 1
+    if (/FAIL/i.test(row.result)) current.fails += 1
     current.last = row.result
     current.at = row.at
     byGate.set(row.gate, current)
@@ -462,7 +461,7 @@ function stageOf(phase: PhaseEntry, state: RunState, unresolved: ReadonlySet<str
   if (phase.state === 'pending') return 'pending'
   const gates = phase.gates
   if (phase.state === 'current') {
-    const blockedByGate = gates.some(gate => unresolved.has(gate.gate) && /^FAIL\b/i.test(gate.last ?? ''))
+    const blockedByGate = gates.some(gate => unresolved.has(gate.gate) && /FAIL/i.test(gate.last ?? ''))
     if (blockedByGate) return 'blocked'
     return phase.id === 'closed'
       && (state.status === 'accepted_working_view' || state.status === 'closed_unpublished')
@@ -478,7 +477,6 @@ function summaryOf(
   context: {
     readonly basis: BasisStatusCounts | null
     readonly verdicts: readonly ProcessVerdictRow[]
-    readonly verdictsUnreadable: boolean
     readonly distribution: PanelDistribution
     readonly pev: ProcessPevSummary
     readonly quick: boolean
@@ -502,7 +500,6 @@ function summaryOf(
     case 'reviewed': {
       if (phase.state === 'n/a') return null
       if (!context.verdicts.length) {
-        if (context.verdictsUnreadable) return { key: 'reviewedUnreadable' }
         return context.quick ? { key: 'reviewedQuick' } : { key: 'reviewedNone' }
       }
       const distribution = context.distribution
@@ -622,7 +619,6 @@ export function buildProcessDetail(runDir: string, state: RunState, options: Bui
       summary: summaryOf(withGates, {
         basis,
         verdicts,
-        verdictsUnreadable: errors.some(line => /^panel\/verdicts(?:\/|:)/.test(line)),
         distribution,
         pev,
         quick: state.run_type === 'quick_review',
@@ -644,6 +640,6 @@ export function buildProcessDetail(runDir: string, state: RunState, options: Bui
     scope: scopeOf(hitl, state),
     subagents: readSubagents(state, options),
     truncated: checksTruncated || verdictsTruncated || pev.truncated,
-    errors: errors.map(line => portableProjectionText(runDir, line)),
+    errors,
   }
 }
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/cases.ts` (`briefMetaOf`, `readCase`)
- `packages/bizsim-pack/src/cockpit/process.ts` (`readVerdicts`, `summaryOf`)
- `openspec/specs/cockpit/ui/spec.md`
- `openspec/specs/cockpit/projection/spec.md`
