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
review_note: pnpm backlog:prove-red BUG-1044-process-checks-substring-pass-fail-regex: RED->GREEN; approved by subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
---

# BUG-1044: `process.ts` substring regex `/FAIL/i` and `/PASS/i` misclassify `PASS (0 failed)` as `blocked` and `NOT_PASS` as `PASS`

## 症状

在 `buildProcessDetail()` 解析 `logs/checks.md` 时：
1. 结果文本为 `PASS (0 failed)` 的检查行被计为 `fails: 1`、加入 `unresolved`，并把当前阶段 `stage` 错判为 `blocked`（附带 `exception: { key: 'gate' }`）。
2. 先有 `FAIL` 行、后有 `NOT_PASS` 行时，`NOT_PASS` 被当作 `PASS`，清除了未解决的 `FAIL`，阶段从 `blocked` 错变为 `active`。

违反 `openspec/specs/cockpit/projection/spec.md`（过程投影须忠实汇总 gate 通过/失败态）。

## 根因

`markCoveredGates`、`aggregateGates` 与 `stageOf`（`packages/bizsim-pack/src/cockpit/process.ts`）使用无锚点子串正则 `/FAIL/i`（先于 `/PASS/i` 执行）与 `/PASS/i` 判定检查结果，而不是词首锚定或闭集枚举匹配（如 `/^PASS\b/i` / `/^FAIL\b/i`）。

Boundary: 标准 `'PASS'`、`'FAIL'` 行以及 `advance:<phase> PASS` 清除已覆盖失败门禁的现有语义必须保持不变。

## 复现

动态复现脚本（`pnpm exec tsx`），在 `phase: 'basis'` 的 case 下：

1. 将 `logs/checks.md` 写为含 `| 2026-12-22T00:00:00Z | check:basis | PASS (0 failed) | ok |`，调用 `buildProcessDetail(runDir, readState(runDir))`。
2. 将 `logs/checks.md` 写为含 `| 2026-12-22T00:00:00Z | check:basis | FAIL | bad |` 与 `| 2026-12-22T00:01:00Z | check:basis | NOT_PASS | still bad |`，再次调用。

**Observed**:
- (1) `gates: [{ gate: 'check:basis', attempts: 1, fails: 1, last: 'PASS (0 failed)', at: '2026-12-22T00:00:00Z' }]`, `basisPhaseStage: 'blocked'`, `basisException: { key: 'gate' }`
- (2) `gates: [{ gate: 'check:basis', attempts: 2, fails: 1, last: 'NOT_PASS', at: '2026-12-22T00:01:00Z' }]`, `basisPhaseStage: 'active'`

**Expected**:
- (1) `fails: 0`，`basisPhaseStage: 'active'`，`basisException: null`。
- (2) `NOT_PASS` 不得匹配 `PASS` 清除先前 `FAIL`。

## 本该红的检查

**缺失检查面：输入变体断言**。现有 `process` 测试只使用字面量 `'PASS'` 和 `'FAIL'`，未覆盖带修饰语的结果文本。

## 修复编组

- 编组: cluster
- 同组: BUG-1037

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.ts` :: `process gate aggregation anchors PASS and FAIL tokens`

## 红绿证据

fix commit: `477abd70` (base `953f22d7`, change `round6-cockpit-and-client-truth`)

- 先红: `pnpm exec vitest run tests/lib/cockpit/cockpit-process.spec.ts -t "process gate aggregation anchors PASS and FAIL tokens"` -> fail before `477abd70` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/cockpit/cockpit-process.spec.ts -t "process gate aggregation anchors PASS and FAIL tokens"` -> pass at `477abd70`
- 变异: `pnpm backlog:prove-red BUG-1044-process-checks-substring-pass-fail-regex` (reverse patch embedded below)

```diff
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

- `packages/bizsim-pack/src/cockpit/process.ts` (`markCoveredGates`, `aggregateGates`, `stageOf`)
- `openspec/specs/cockpit/projection/spec.md`
