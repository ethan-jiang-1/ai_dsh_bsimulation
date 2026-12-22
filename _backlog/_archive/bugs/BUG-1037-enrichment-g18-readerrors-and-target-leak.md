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
review_note: pnpm backlog:prove-red BUG-1037-enrichment-g18-readerrors-and-target-leak: RED->GREEN; approved by subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
---

# BUG-1037: `projection-enrichment.ts` puts `G18` escaping-symlink `GrammarError` in `readErrors` and leaks external target paths across `projection`, `process`, and `studio`

## 症状

1. 在 `buildProjection(runDir)` 中，`candidates/c1/PLAN.md` 若为指向 case 外部的符号链接（触发 `G18` `GrammarError`），错误被放进 `readErrors[]` 而非内容/门禁错误类，导致 UI 误报“部分文件读取失败”。对比：`decisions/DECISIONS.md` 的同一 `G18` 违规正确地保留 `readErrors: []`。
2. 该 `G18` 错误消息在 `buildProjection`、`buildProcessDetail` 与 `buildStudioDetail` 中都直接携带**外部符号链接目标的宿主绝对路径**（`/var/folders/.../secret.txt`）。

违反 `openspec/specs/cockpit/projection/spec.md` 中 "Projection separates unreadable artifacts from content-gate errors" 及可移植诊断合同（CHARTER §3）。

## 根因

`recordReadFailure`（`packages/bizsim-pack/src/cockpit/projection-enrichment.ts`）把 `isArtifactReadError(error)` 捕获的所有异常（包含 `GrammarError`）直接 `errors.push(...)`，绕过了 `projection.ts` 的 `noteArtifact()`（后者区分 `GrammarError` → `gateErrors` 与 fs 读取失败 → `readErrors`）。同时 `assertContainedPath` 在 `G18` 消息中拼入外部 resolved target，`portableProjectionText` 仅剥离 `runDir`，`process.ts` 和 `studio.ts` 也未对外部 target 做脱敏。

Boundary: 真正的 fs 读失败（`EACCES`、`EISDIR`、`ENOENT` 等）仍须进入 `readErrors[]`；`G18` 仍须拒绝读取/遍历外部符号链接且出现在 `errors[]` 中。

## 复现

动态复现脚本（`pnpm exec tsx`）：

1. 创建 `<tmp>/secret.txt`，在 case 内创建 `candidates/c1/PLAN.md -> <tmp>/secret.txt` 符号链接，调用 `buildProjection(runDir)`。
2. 将 `basis/basis.json` 替换为指向 `<tmp>/secret.txt` 的符号链接，分别调用 `buildStudioDetail(runDir)` 与 `buildProcessDetail(runDir, readState(runDir))`。
3. 对照：将 `decisions/DECISIONS.md` 替换为指向 `<tmp>/secret.txt` 的符号链接并调用 `buildProjection(runDir)`。

**Observed**:
- (1) `buildProjection`：`readErrors: ["candidates/c1/PLAN.md: G18: symlink candidates/c1/PLAN.md -> /var/folders/0_/42sp51652_79fdjkf6s2xj3w0000gp/T/laneE2-fWrjsj/secret.txt leaves the case root; refusing to write through it"]`
- (2) `buildStudioDetail` / `buildProcessDetail`：`errors: ["basis/basis.json: G18: symlink basis/basis.json -> /var/folders/0_/42sp51652_79fdjkf6s2xj3w0000gp/T/laneE2-fWrjsj/secret.txt leaves the case root; refusing to write through it"]`
- (3) 对照 `DECISIONS.md`：`readErrors: []`，仅在 `errors[]` 中出现 `G18`。

**Expected**:
- (1) `G18` 归入 `errors[]`（门禁类），`readErrors: []`（与 `DECISIONS.md` 一致）。
- (1)(2)(3) 错误文本不得泄露 case 外部的宿主绝对目标路径。

## 本该红的检查

**缺失检查面：断言**。`BUG-873` 回归仅测了 `logs/checks.md` 为目录（无外部 symlink target），`readErrors` 回归仅测了 `refusal()` 路径上的 `FEEDBACK.md` G12，未覆盖 `projection-enrichment.ts` 内的 `GrammarError` 分流与外部目标脱敏。

## 修复编组

- 编组: cluster
- 共同契约: cockpit 投影、过程与工作室读模型必须忠实区分缺失/不可读/门禁错误/未发布/失败校验，不得静默吞错、伪造状态或泄露外部宿主路径。
- 同组: BUG-1037, BUG-1041, BUG-1042, BUG-1043, BUG-1044, BUG-1048
- 不并组: BUG-873（仅覆盖 `process` 中 `runDir` 自身路径泄露，已归档）；BUG-959（仅覆盖 H2 后过期 brief 漏报 gate 错误，已归档）

## 修好判据

- 永久回归: `tests/lib/cockpit/round2-projection-truth.spec.ts` :: `G18 escaping symlinks stay out of readErrors and redact external targets`

## 红绿证据

fix commit: `477abd70` (base `953f22d7`, change `round6-cockpit-and-client-truth`)

- 先红: `pnpm exec vitest run tests/lib/cockpit/round2-projection-truth.spec.ts -t "G18 escaping symlinks stay out of readErrors and redact external targets"` -> fail before `477abd70` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/cockpit/round2-projection-truth.spec.ts -t "G18 escaping symlinks stay out of readErrors and redact external targets"` -> pass at `477abd70`
- 变异: `pnpm backlog:prove-red BUG-1037-enrichment-g18-readerrors-and-target-leak` (reverse patch embedded below)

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
diff --git b/packages/bizsim-pack/src/cockpit/projection.ts a/packages/bizsim-pack/src/cockpit/projection.ts
index fdd4e1b9..0a4ecde7 100644
--- b/packages/bizsim-pack/src/cockpit/projection.ts
+++ a/packages/bizsim-pack/src/cockpit/projection.ts
@@ -204,7 +204,7 @@ export function pushUniqueError(errors: string[], line: string): void {
 }
 
 /** Keep projection diagnostics portable: artifact paths are run-relative, never host paths. */
-export function portableProjectionText(runDir: string, text: string): string {
+function portableProjectionText(runDir: string, text: string): string {
   const roots = new Set([path.resolve(runDir)])
   try {
     roots.add(canonicalPath(runDir))
@@ -216,8 +216,7 @@ export function portableProjectionText(runDir: string, text: string): string {
     if (root === path.parse(root).root) continue
     shown = shown.split(`${root}${path.sep}`).join('').split(root).join('.')
   }
-  // Redact external symlink targets (including paths with spaces) in G18 diagnostics.
-  return shown.replace(/(symlink\s+.+?\s*->\s*).+?(\s+leaves the case root)/g, '$1<external>$2')
+  return shown
 }
 
 /** `comparisonSet` reads the decisions ledger; an unreadable one is data, not a crash. */
diff --git b/packages/bizsim-pack/src/cockpit/studio.ts a/packages/bizsim-pack/src/cockpit/studio.ts
index 06ed93fe..c8dbc789 100644
--- b/packages/bizsim-pack/src/cockpit/studio.ts
+++ a/packages/bizsim-pack/src/cockpit/studio.ts
@@ -10,7 +10,7 @@ import { parseStrictNumeric } from '../lib/calc.ts'
 import { readState, simulationMethodOf, type RunState } from '../lib/state.ts'
 import { asText, errorMessageOf, isRecord } from '../lib/value.ts'
 import { basisCounts, type BasisStatusCounts } from './basis-counts.ts'
-import { portableProjectionText, pushUniqueError } from './projection.ts'
+import { pushUniqueError } from './projection.ts'
 
 export type { StudioCashflowData, StudioDerivedMetric }
 
@@ -378,6 +378,6 @@ export function buildStudioDetail(runDir: string, state: RunState | null = null)
     scenarios,
     verdicts,
     criteria,
-    errors: errors.map(line => portableProjectionText(runDir, line)),
+    errors,
   }
 }
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts` (`recordReadFailure`, `summarizeCandidate`)
- `packages/bizsim-pack/src/cockpit/projection.ts` (`noteArtifact`, `portableProjectionText`)
- `packages/bizsim-pack/src/cockpit/studio.ts`
- `packages/bizsim-pack/src/cockpit/process.ts`
- `openspec/specs/cockpit/projection/spec.md`
