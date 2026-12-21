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
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-868-direct-gates-throw-hostile-artifacts RED then GREEN
---

# BUG-868: direct gate functions still throw on wrong-kind artifacts after the hostile sweep (8 gates)

## 症状

commit 69a67d56 只给 assessment/authorize/frame/review/sources 加了 `gateData` 包装、给 brief/final 的 catch 加了 ArtifactReadError；直接调用以下 8 个 gate 仍抛异常（runGate 会兜住，但直接调用者不会）：

```text
checkRecord: RUN_RECORD.md 是目录          -> THREW EISDIR
checkBasis: frame/GOAL.md 是目录           -> THREW EISDIR
checkScenario: scenarios/SCENARIOS.md 是目录 -> THREW EISDIR
checkPanel: panel/RUBRIC.md 是逃逸 symlink -> THREW GrammarError G18
checkPev: pev/a/iter-1/PLAN.md 是目录      -> THREW EISDIR
checkTrace: human/FEEDBACK.md 是逃逸 symlink -> THREW GrammarError G18
checkStructure: CURRENT.md 是逃逸 symlink  -> THREW GrammarError G18
checkPlan: decision_review candidates/x/PLAN.md 是目录 -> THREW EISDIR
```

违反 gates spec：「A gate that reads a case artifact … SHALL NOT throw to the caller」（BUG-858 同族）。

## 根因

上述 gate 的 `files.read` / `requireFile` / `kind` / `list` 调用不在任何 catch 内；新的 direct-gate 测试只喂 assessment/DECISIONS.md 与 decisions/DECISIONS.md 两个目录形状，恰好都落在已包装的 6 个 gate 上。缺少「16 个 gate × 每个 artifact 的目录/symlink/不可读形状」的笛卡尔积。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F3 段）

## 本该红的检查

direct gate sweep 没有覆盖全部 gate 的实际 artifact 形状；没有「gate 永不抛」的穷举断言。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/round2-gate-totality.spec.ts` :: `every direct gate returns data on wrong-kind artifacts`
- 必须保持：已包装 6 个 gate 的行为。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "every direct gate returns data on wrong-kind artifacts" tests/lib/gates/round2-gate-totality.spec.ts` -> checkRecord / RUN_RECORD.md is a directory: direct gate threw EISDIR
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-868-direct-gates-throw-hostile-artifacts` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/basis.ts a/packages/bizsim-pack/src/lib/gates/basis.ts
index 0a11cf63..ff41355b 100644
--- b/packages/bizsim-pack/src/lib/gates/basis.ts
+++ a/packages/bizsim-pack/src/lib/gates/basis.ts
@@ -5,7 +5,6 @@ import { stateSchemaVersion } from '../compat.ts'
 import { isPlaceholderBlock, parseDocument, registerRows, type DocumentTable } from '../document.ts'
 import { asText, isRecord } from '../value.ts'
 import { readRunState, type GateCheckResult } from './read-state.ts'
-import { gateData } from './gate-data.ts'
 
 /** Required machine and Markdown columns for each `B-*` basis item. */
 export const REQUIRED_COLUMNS = [
@@ -199,7 +198,7 @@ function checkJsonView(
 }
 
 /** Validate `basis/BASIS.md` and `basis/basis.json` ledger completeness and parity. */
-function checkBasisInner(runDir: string): GateCheckResult {
+export function checkBasis(runDir: string): GateCheckResult {
   const files = caseFiles(runDir)
   const errors: string[] = []
   const requireFrame = runVersion(runDir, errors) >= 3
@@ -267,7 +266,3 @@ function checkBasisInner(runDir: string): GateCheckResult {
   checkViewAgreement(errors, table, markdownRows, jsonItems)
   return { ok: errors.length === 0, errors }
 }
-
-export function checkBasis(runDir: string): GateCheckResult {
-  return gateData(() => checkBasisInner(runDir))
-}
diff --git b/packages/bizsim-pack/src/lib/gates/gate-data.ts a/packages/bizsim-pack/src/lib/gates/gate-data.ts
index ee780c82..0d190321 100644
--- b/packages/bizsim-pack/src/lib/gates/gate-data.ts
+++ a/packages/bizsim-pack/src/lib/gates/gate-data.ts
@@ -17,13 +17,3 @@ export function gateData(run: () => GateCheckResult): GateCheckResult {
     throw error
   }
 }
-
-/**
- * Wrap a gate function while keeping the named function's identity for the
- * complexity allowlist. The returned arrow only calls gateData.
- */
-export function withGateData<Args extends readonly unknown[]>(
-  fn: (...args: Args) => GateCheckResult,
-): (...args: Args) => GateCheckResult {
-  return (...args) => gateData(() => fn(...args))
-}
diff --git b/packages/bizsim-pack/src/lib/gates/panel.ts a/packages/bizsim-pack/src/lib/gates/panel.ts
index 9f935bbc..36178003 100644
--- b/packages/bizsim-pack/src/lib/gates/panel.ts
+++ a/packages/bizsim-pack/src/lib/gates/panel.ts
@@ -5,7 +5,6 @@ import { caseFiles } from '../read.ts'
 import { readState } from '../state.ts'
 import { asText, errorMessageOf, isRecord } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
-import { gateData } from './gate-data.ts'
 
 const VERDICT_KEYS = ['lens', 'verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs'] as const
 
@@ -227,7 +226,7 @@ function checkVerdict(file: string, verdict: Record<string, unknown>): string[]
 }
 
 /** Validate `panel/RUBRIC.md`, `panel/brief.md`, `panel/PANEL.md`, and `panel/verdicts/*.json`. */
-function checkPanelInner(runDir: string): GateCheckResult {
+export function checkPanel(runDir: string): GateCheckResult {
   const files = caseFiles(runDir)
   const errors: string[] = []
   for (const rel of ['panel/RUBRIC.md', 'panel/brief.md', 'panel/PANEL.md']) {
@@ -293,7 +292,3 @@ function checkPanelInner(runDir: string): GateCheckResult {
   }
   return { ok: errors.length === 0, errors }
 }
-
-export function checkPanel(runDir: string): GateCheckResult {
-  return gateData(() => checkPanelInner(runDir))
-}
diff --git b/packages/bizsim-pack/src/lib/gates/pev.ts a/packages/bizsim-pack/src/lib/gates/pev.ts
index 77a2c156..c8315e3a 100644
--- b/packages/bizsim-pack/src/lib/gates/pev.ts
+++ a/packages/bizsim-pack/src/lib/gates/pev.ts
@@ -12,7 +12,6 @@ import { readState, type RunState } from '../state.ts'
 import { shellWriteTargets } from '../shell.ts'
 import { asText, errorMessageOf, isRecord } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
-import { withGateData } from './gate-data.ts'
 
 const LANE_FILES = ['PLAN.md', 'EXECUTE.md', 'VALIDATE.md', 'DISPOSITION.md'] as const
 
@@ -496,7 +495,7 @@ function comparisonRoundOf(state: RunState): number {
 }
 
 /** Validate assessment and candidate PEV-A / PEV-C lanes, hooks, verdicts, and validator independence. */
-export const checkPev = withGateData(function checkPev(runDir: string): GateCheckResult {
+export function checkPev(runDir: string): GateCheckResult {
   const files = caseFiles(runDir)
   const errors: string[] = []
   const notes: string[] = []
@@ -646,4 +645,4 @@ export const checkPev = withGateData(function checkPev(runDir: string): GateChec
     errors,
     ...(allNotes.length > 0 ? { note: allNotes.join('; ') } : {}),
   }
-})
+}
diff --git b/packages/bizsim-pack/src/lib/gates/plan.ts a/packages/bizsim-pack/src/lib/gates/plan.ts
index b0327d68..5bf9ec9a 100644
--- b/packages/bizsim-pack/src/lib/gates/plan.ts
+++ a/packages/bizsim-pack/src/lib/gates/plan.ts
@@ -7,7 +7,6 @@ import { readState, type RunState } from '../state.ts'
 import { asText, errorMessageOf } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
 import type { GateEvalOptions } from '../check.ts'
-import { gateData } from './gate-data.ts'
 
 const LEVELS = ['sketch', 'draft', 'candidate'] as const
 
@@ -144,7 +143,7 @@ function checkCandidatePlan(runDir: string, candidate: string, targetPhase: stri
  * Validate the candidate PLAN.md gate for `decision_review` runs. The optional
  * target phase lets `bsim advance` evaluate the boundary the run is entering.
  */
-function checkPlanInner(runDir: string, options?: GateEvalOptions): GateCheckResult {
+export function checkPlan(runDir: string, options?: GateEvalOptions): GateCheckResult {
   let state: RunState
   try {
     state = readState(runDir)
@@ -166,7 +165,3 @@ function checkPlanInner(runDir: string, options?: GateEvalOptions): GateCheckRes
   }
   return { ok: errors.length === 0, errors }
 }
-
-export function checkPlan(runDir: string, options?: GateEvalOptions): GateCheckResult {
-  return gateData(() => checkPlanInner(runDir, options))
-}
diff --git b/packages/bizsim-pack/src/lib/gates/record.ts a/packages/bizsim-pack/src/lib/gates/record.ts
index 386e3deb..199698bb 100644
--- b/packages/bizsim-pack/src/lib/gates/record.ts
+++ a/packages/bizsim-pack/src/lib/gates/record.ts
@@ -2,7 +2,6 @@ import path from 'node:path'
 import { caseFiles } from '../read.ts'
 import { sectionTable } from '../md.ts'
 import { readRunState, type GateCheckResult } from './read-state.ts'
-import { gateData } from './gate-data.ts'
 
 const FIELDS = [
   'run_id',
@@ -32,7 +31,7 @@ export function declaredRecordVersion(runDir: string): number | null {
  * A legacy run (no `run_schema_version`) has no record contract and reports
  * `legacy`, not PASS; the caller must not count it as a satisfied gate.
  */
-function checkRecordInner(runDir: string): GateCheckResult {
+export function checkRecord(runDir: string): GateCheckResult {
   const files = caseFiles(runDir)
   const res = readRunState(runDir)
   if (res.error !== undefined) return { ok: false, errors: [res.error] }
@@ -90,7 +89,3 @@ function checkRecordInner(runDir: string): GateCheckResult {
   }
   return { ok: errors.length === 0, errors }
 }
-
-export function checkRecord(runDir: string): GateCheckResult {
-  return gateData(() => checkRecordInner(runDir))
-}
diff --git b/packages/bizsim-pack/src/lib/gates/scenario.ts a/packages/bizsim-pack/src/lib/gates/scenario.ts
index c32e273b..8cafb8e8 100644
--- b/packages/bizsim-pack/src/lib/gates/scenario.ts
+++ a/packages/bizsim-pack/src/lib/gates/scenario.ts
@@ -3,12 +3,11 @@ import { checkWhatIfScenario } from '../methods/what-if.ts'
 import { readState, simulationMethodOf, type RunState } from '../state.ts'
 import { errorMessageOf } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
-import { gateData } from './gate-data.ts'
 
 export { checkWhatIfScenario }
 
 /** Validate `scenarios/SCENARIOS.md` and scenario models for the case's declared simulation method. */
-function checkScenarioInner(runDir: string): GateCheckResult {
+export function checkScenario(runDir: string): GateCheckResult {
   let state: RunState | null = null
   const stateErrors: string[] = []
   try {
@@ -22,7 +21,3 @@ function checkScenarioInner(runDir: string): GateCheckResult {
   const methodId = simulationMethodOf(state).method
   return getNodeSimulationMethod(methodId).checkScenario(runDir, state)
 }
-
-export function checkScenario(runDir: string): GateCheckResult {
-  return gateData(() => checkScenarioInner(runDir))
-}
diff --git b/packages/bizsim-pack/src/lib/gates/structure.ts a/packages/bizsim-pack/src/lib/gates/structure.ts
index ac1af1b7..ddf74c48 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.ts
+++ a/packages/bizsim-pack/src/lib/gates/structure.ts
@@ -13,7 +13,6 @@ import { readQuestionSafe } from '../run-question.ts'
 import { errorMessageOf } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
 import { checkRecord } from './record.ts'
-import { gateData } from './gate-data.ts'
 
 const LEGACY_REQUIRED = [
   'state.json',
@@ -113,9 +112,6 @@ function reviewedGateText(state: RunState, runDir: string): string {
 function expectedGateLine(state: RunState, runDir: string): string | null {
   if (state.status === 'blocked' || state.status === 'superseded') return 'none (decision step; see `reference/PHASES.md`)'
   if (state.phase === 'reviewed') return reviewedGateText(state, runDir)
-  // The closed phase has no advance target, but deriveCompass still writes the
-  // decision-step line; a missing check let an edited Gate line pass (BUG-885).
-  if (state.phase === 'closed') return 'none (decision step; see `reference/PHASES.md`)'
   let target: string | null = null
   if (state.phase === 'intake') target = 'framed'
   else if (state.phase === 'framed') target = 'basis'
@@ -284,7 +280,7 @@ function v8Required(state: RunState | null, runDir: string, errors: string[]): s
 }
 
 /** Validate run-bundle structural completeness, CURRENT.md parity, and basis freeze. */
-function checkStructureInner(runDir: string): GateCheckResult {
+export function checkStructure(runDir: string): GateCheckResult {
   const files = caseFiles(runDir)
   const errors: string[] = []
   let state: RunState | null = null
@@ -345,7 +341,3 @@ function checkStructureInner(runDir: string): GateCheckResult {
   }
   return { ok: errors.length === 0, errors }
 }
-
-export function checkStructure(runDir: string): GateCheckResult {
-  return gateData(() => checkStructureInner(runDir))
-}
diff --git b/packages/bizsim-pack/src/lib/gates/trace.ts a/packages/bizsim-pack/src/lib/gates/trace.ts
index 3f28e5ba..97be7014 100644
--- b/packages/bizsim-pack/src/lib/gates/trace.ts
+++ a/packages/bizsim-pack/src/lib/gates/trace.ts
@@ -12,7 +12,6 @@ import { readState, type RunState } from '../state.ts'
 import { childSessionsForRun, type ChildSessionRecord } from '../trace.ts'
 import { asText, errorMessageOf } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
-import { gateData } from './gate-data.ts'
 
 /** Require the run-level goal once the run reached a terminal phase. */
 function checkRunGoal(state: RunState, summary: SessionSummary, errors: string[]): void {
@@ -62,7 +61,7 @@ function completedChildPresets(childSessions: readonly ChildSessionRecord[], err
 }
 
 /** Verify the run's DSH session link, Lead log, goal, and required subagent traces. */
-function checkTraceInner(runDir: string): GateCheckResult {
+export function checkTrace(runDir: string): GateCheckResult {
   const files = caseFiles(runDir)
   const errors: string[] = []
   let state: RunState
@@ -152,7 +151,3 @@ function checkTraceInner(runDir: string): GateCheckResult {
     ...(notes.length > 0 ? { note: notes.join('; ') } : {}),
   }
 }
-
-export function checkTrace(runDir: string): GateCheckResult {
-  return gateData(() => checkTraceInner(runDir))
-}
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/record.ts`、`basis.ts`、`scenario.ts`、`panel.ts`、`pev.ts`、`trace.ts`、`structure.ts`、`plan.ts`
- 契约：`openspec/specs/run/gates/spec.md`
