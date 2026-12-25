---
status: 已修
opened: 2026-12-25
severity: P1
source: contract
fix: round8-cockpit-truth
family: state-precondition-omitted
review: agent
reviewed: 2026-12-25
reviewer: subagent:review-cockpit-shell
review_note: backlog:prove-red BUG-1145-cockpit-legacy-pack-compat-incompatible RED -> GREEN (batch 9/9 at 1737928f); independent review APPROVED; cockpit suites 165 passed; verify:fast PASS.
---

# BUG-1145: Legacy run without run_schema_version projects pack_compat incompatible and disables actions

## 症状

`validateState` 接受、gates 当作 legacy 的 run（`state.json` 与 `RUN_RECORD.md` 都没有 `run_schema_version`）
投影出 `legacy: true` 但 `pack_compat.status: 'incompatible'`，多出一个 `pack_compat` blocker，
`deriveCaseSituation` 返回 `fault: 'pack_drift', canAct: false`。期望：受支持的无版本 legacy run 不算
“与当前 pack 不兼容”，不应有 incompatible blocker。

```text
legacy: true
pack_compat: {"status":"incompatible","recordedVersion":"0.7.3","installedVersion":"0.7.3",...}
blockers: [{"kind":"pack_compat","code":"incompatible",...}]
situation: {"fault":"pack_drift","canAct":false}
```

## 根因

`packages/bizsim-pack/src/cockpit/projection-enrichment.ts` 的 `collectPackCompat` 用
`stateSchemaVersion(state)`；缺版本时它返回 0，`isSupportedSchemaVersion(0)` 为 false，于是
`incompatible` 分支先于 `unpinned -> legacy` 分支命中。gates 侧已由 BUG-1089 改用
`effectiveStateSchemaVersion` / `readVersionedGateState`，projection 的这条路径没改。
边界：显式不支持版本（如 1）与 v12 run 的映射不变；有 record 行但无 state 字段的 run 仍被 gates 拒。

owner: `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`（`collectPackCompat`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/cockpit-client/01-legacy-pack-compat.ts
# actual: legacy: true ; pack_compat: {"status":"incompatible"...} ; situation fault pack_drift canAct false
```

## 本该红的检查

BUG-1089 只修 gates；cockpit 的 `collectPackCompat` 没被覆盖（round1 只断言 `buildProjection(legacy).legacy === true`）。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit projection truth: read errors and malformed fields stay visible, legacy schema/method resolve via the domain owners, the process summary uses all verdicts, symlink errors stay portable, and tiny valid bounds stay inside their range.
- 同组: BUG-1145, BUG-1146, BUG-1147, BUG-1148, BUG-1149, BUG-1150, BUG-1151, BUG-1152, BUG-1199
- 类别: state-precondition-omitted
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/lib/cockpit/round8-cockpit-truth.spec.ts

## 修好判据

- 永久回归: `tests/lib/cockpit/round8-cockpit-truth.spec.ts` :: `legacy run without run_schema_version keeps a compatible pack projection and can act`
## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "legacy run without run_schema_version keeps a compatible pack projection and can act" tests/lib/cockpit/round8-cockpit-truth.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1145-cockpit-legacy-pack-compat-incompatible` → RED → GREEN (batch, 2026-12-25)

```diff
diff --git b/packages/bizsim-pack/src/client/contract/diagnostics.ts a/packages/bizsim-pack/src/client/contract/diagnostics.ts
index e37fbd69..a3bd2d4f 100644
--- b/packages/bizsim-pack/src/client/contract/diagnostics.ts
+++ a/packages/bizsim-pack/src/client/contract/diagnostics.ts
@@ -26,12 +26,10 @@ function formatError(error: unknown): string {
   if (typeof error === 'string') return error
   if (error === null || error === undefined) return String(error)
   try {
-    const serialized = JSON.stringify(error)
-    if (typeof serialized === 'string') return serialized
+    return JSON.stringify(error)
   } catch {
-    // fall through to the string forms
+    return Object.prototype.toString.call(error)
   }
-  return Object.prototype.toString.call(error)
 }
 
 /** Record one client degradation warning in the bounded ring buffer and console. */
diff --git b/packages/bizsim-pack/src/client/contract/what-if-calc.ts a/packages/bizsim-pack/src/client/contract/what-if-calc.ts
index 3ccb06ca..50e395d4 100644
--- b/packages/bizsim-pack/src/client/contract/what-if-calc.ts
+++ a/packages/bizsim-pack/src/client/contract/what-if-calc.ts
@@ -144,12 +144,8 @@ function decimalPlaces(value: number): number {
 }
 
 function roundCoord(value: number, step: number, base: number): number {
-  // `toFixed` rounds anything below its decimal cap to 0; a tiny boundary such
-  // as 1e-101 must stay inside [min, max]. Fall back to significant digits.
-  const dp = Math.min(100, Math.max(2, decimalPlaces(step), decimalPlaces(base)))
-  const rounded = Number(value.toFixed(dp))
-  if (rounded !== 0 || value === 0) return rounded
-  return Number(value.toPrecision(15))
+  const dp = Math.min(20, Math.max(2, decimalPlaces(step), decimalPlaces(base)))
+  return Number(value.toFixed(dp))
 }
 
 function driverBounds(base: number, domain?: MutableDomainRule): { min: number; max: number; step: number } {
diff --git b/packages/bizsim-pack/src/cockpit/cases.ts a/packages/bizsim-pack/src/cockpit/cases.ts
index aa43073b..53fe40f4 100644
--- b/packages/bizsim-pack/src/cockpit/cases.ts
+++ a/packages/bizsim-pack/src/cockpit/cases.ts
@@ -7,7 +7,7 @@ import { readQuestionSafe } from '../lib/navigation.ts'
 import { readState, type RunState } from '../lib/state.ts'
 import { errorCodeOf, errorMessageOf } from '../lib/value.ts'
 import { hasRunSetMarker, qualifiesAsRunSet, qualifiesAsWorkspace, readRunSetEntries, runSetDir } from '../lib/workspace.ts'
-import { isRunDir, pendingHitl, portableProjectionText } from './projection.ts'
+import { isRunDir, pendingHitl } from './projection.ts'
 
 /** The client-side workspace bound the cases route accepts. */
 export const MAX_CASE_PATHS = 50
@@ -87,10 +87,6 @@ function checkCaseArtifactReadErrors(runDir: string): string | null {
   if (basisRes.status !== 'absent' && !basisRes.ok) {
     return `basis/basis.json: ${basisRes.error.message}`
   }
-  const researchRes = readJsonObject(runDir, 'research/plan.json')
-  if (researchRes.status !== 'absent' && !researchRes.ok) {
-    return `research/plan.json: ${researchRes.error.message}`
-  }
   const files = caseFiles(runDir)
   const verdictsDir = path.join(runDir, 'panel/verdicts')
   let verdictsKind: string
@@ -171,7 +167,7 @@ function readCase(pathValue: string): CaseRunRow {
     session: state?.session_id ? 'linked' : 'unlinked',
     sessionId: state?.session_id ?? null,
     pending: pending ? pending.type : (state?.status === 'human_review_needed' && state.phase !== 'closed' ? 'human_review' : null),
-    error: error === null ? null : portableProjectionText(runDir, error),
+    error,
   }
 }
 
diff --git b/packages/bizsim-pack/src/cockpit/process.ts a/packages/bizsim-pack/src/cockpit/process.ts
index 7dd63ce0..7aa8a03e 100644
--- b/packages/bizsim-pack/src/cockpit/process.ts
+++ a/packages/bizsim-pack/src/cockpit/process.ts
@@ -237,26 +237,21 @@ function artifactPresent(files: CaseFilesHandle, runDir: string, rel: string, er
   }
 }
 
-function readVerdicts(runDir: string, errors: string[]): {
-  readonly verdicts: ProcessVerdictRow[]
-  readonly truncated: boolean
-  readonly distribution: PanelDistribution
-  readonly seats: number
-} {
+function readVerdicts(runDir: string, errors: string[]): { readonly verdicts: ProcessVerdictRow[]; readonly truncated: boolean } {
   const dir = path.join(runDir, 'panel/verdicts')
   const files = caseFiles(runDir)
   let names: string[] = []
   try {
-    if (!files.exists(dir)) return { verdicts: [], truncated: false, distribution: verdictDistribution([]), seats: 0 }
+    if (!files.exists(dir)) return { verdicts: [], truncated: false }
     names = files.list(dir).filter(name => name.endsWith('.json')).sort()
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
     pushUniqueError(errors, `panel/verdicts: ${fsFailureClauseOf(error)}`)
-    return { verdicts: [], truncated: false, distribution: verdictDistribution([]), seats: 0 }
+    return { verdicts: [], truncated: false }
   }
   const truncated = names.length > MAX_VERDICTS
-  const allVerdicts: ProcessVerdictRow[] = []
-  for (const name of names) {
+  const verdicts: ProcessVerdictRow[] = []
+  for (const name of names.slice(0, MAX_VERDICTS)) {
     const text = readBounded(files, path.join(dir, name), `panel/verdicts/${name}`, errors)
     if (text === null) continue
     const parsed = parseJsonObject(text, `panel/verdicts/${name}`)
@@ -265,7 +260,7 @@ function readVerdicts(runDir: string, errors: string[]): {
       continue
     }
     const data = parsed.value
-    allVerdicts.push({
+    verdicts.push({
       lens: asText(data.lens ?? name.replace(/\.json$/, '')),
       verdict: data.verdict ?? null,
       confidence: data.confidence ?? null,
@@ -273,12 +268,7 @@ function readVerdicts(runDir: string, errors: string[]): {
       risks: Array.isArray(data.top_risks) ? data.top_risks.length : 0,
     })
   }
-  return {
-    verdicts: allVerdicts.slice(0, MAX_VERDICTS),
-    truncated,
-    distribution: verdictDistribution(allVerdicts),
-    seats: allVerdicts.length,
-  }
+  return { verdicts, truncated }
 }
 
 /** First matching column index across accepted names, or -1. */
@@ -488,7 +478,6 @@ function summaryOf(
   context: {
     readonly basis: BasisStatusCounts | null
     readonly verdicts: readonly ProcessVerdictRow[]
-    readonly verdictSeats: number
     readonly verdictsUnreadable: boolean
     readonly distribution: PanelDistribution
     readonly pev: ProcessPevSummary
@@ -512,7 +501,7 @@ function summaryOf(
       return phase.state === 'done' ? { key: 'simulatedDone' } : { key: 'simulatedPending' }
     case 'reviewed': {
       if (phase.state === 'n/a') return null
-      if (context.verdictSeats === 0) {
+      if (!context.verdicts.length) {
         if (context.verdictsUnreadable) return { key: 'reviewedUnreadable' }
         return context.quick ? { key: 'reviewedQuick' } : { key: 'reviewedNone' }
       }
@@ -520,7 +509,7 @@ function summaryOf(
       return {
         key: 'reviewedStats',
         params: {
-          seats: context.verdictSeats,
+          seats: context.verdicts.length,
           support: distribution.support,
           conditional: distribution.conditional,
           oppose: distribution.oppose,
@@ -613,10 +602,11 @@ export function buildProcessDetail(runDir: string, state: RunState, options: Bui
   const checksText = readBounded(files, path.join(runDir, 'logs/checks.md'), 'logs/checks.md', errors)
   const checks = checksText === null ? [] : parseChecks(checksText, errors)
   const { gates, unresolved } = aggregateGates(checks, state)
-  const { verdicts, truncated: verdictsTruncated, distribution, seats: verdictSeats } = readVerdicts(runDir, errors)
+  const { verdicts, truncated: verdictsTruncated } = readVerdicts(runDir, errors)
   const pev = readPev(runDir, state, errors)
   const artifacts = phaseArtifacts(runDir, state, verdicts, pev, errors)
   const basis = basisStats(runDir, errors)
+  const distribution = verdictDistribution(verdicts)
   const members = safeComparisonSet(runDir, errors)
   const exhausted = safeRetryExhausted(runDir, members, errors)
   const phases = phaseStates(state, hitl, exhausted).map((phase) => {
@@ -632,7 +622,6 @@ export function buildProcessDetail(runDir: string, state: RunState, options: Bui
       summary: summaryOf(withGates, {
         basis,
         verdicts,
-        verdictSeats,
         verdictsUnreadable: errors.some(line => /^panel\/verdicts(?:\/|:)/.test(line)),
         distribution,
         pev,
diff --git b/packages/bizsim-pack/src/cockpit/projection-enrichment.ts a/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
index d3617d6f..6706ac84 100644
--- b/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
+++ a/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
@@ -1,5 +1,5 @@
 import path from 'node:path'
-import { isSupportedSchema } from '../lib/compat.ts'
+import { isSupportedSchema, stateSchemaVersion } from '../lib/compat.ts'
 import {
   comparisonSet,
   decisionNoteValue,
@@ -15,7 +15,7 @@ import { compareAgentPack } from '../lib/pack-id.ts'
 import { findPresentReceipt } from '../lib/present-receipt.ts'
 import { caseFiles, isArtifactReadError, readJsonObject } from '../lib/read.ts'
 import { researchApprovalOf } from '../lib/research.ts'
-import { effectiveStateSchemaVersion, simulationMethodOf, type RunState } from '../lib/state.ts'
+import type { RunState } from '../lib/state.ts'
 import { fsFailureClauseOf, isRecord } from '../lib/value.ts'
 import type {
   ProjectionBlocker,
@@ -55,8 +55,8 @@ function recordReadFailure(errors: string[], label: string, error: unknown): voi
   if (!errors.includes(line)) errors.push(line)
 }
 
-function collectPackCompat(runDir: string, state: RunState): ProjectionPackCompat {
-  const schemaVersion = effectiveStateSchemaVersion(runDir, state)
+function collectPackCompat(state: RunState): ProjectionPackCompat {
+  const schemaVersion = stateSchemaVersion(state)
   const recordedVersion = state.agent_pack?.version ?? null
   const acceptedVersion = state.pack_accept?.version ?? null
   const cmp = compareAgentPack(state.agent_pack, undefined, state.pack_accept)
@@ -173,9 +173,6 @@ function collectResearchState(runDir: string, errors: string[]): ProjectionResea
     }
     return { status: 'absent', urlCount: 0, approved: false }
   }
-  if (!Array.isArray(res.value.urls)) {
-    noteContentError(errors, 'research/plan.json: urls must be an array')
-  }
   const urls = Array.isArray(res.value.urls) ? res.value.urls : []
   return {
     status: typeof res.value.status === 'string' ? res.value.status : 'draft',
@@ -184,16 +181,6 @@ function collectResearchState(runDir: string, errors: string[]): ProjectionResea
   }
 }
 
-/** Record a content-shape complaint in the sink's gate sibling when it has one. */
-function noteContentError(errors: string[], line: string): void {
-  const gate = (errors as string[] & { gate?: string[] }).gate
-  if (gate) {
-    if (!gate.includes(line)) gate.push(line)
-    return
-  }
-  if (!errors.includes(line)) errors.push(line)
-}
-
 function collectPublishState(
   runDir: string,
   state: RunState,
@@ -353,19 +340,18 @@ export function collectProjectionEnrichment(
   finalInfo: { readonly exists: boolean },
   readErrors: string[],
 ): ProjectionEnrichment {
-  const packCompat = collectPackCompat(runDir, state)
+  const packCompat = collectPackCompat(state)
   const candidates = collectCandidatesState(runDir, state, readErrors)
   const research = collectResearchState(runDir, readErrors)
   const publish = collectPublishState(runDir, state, finalInfo, readErrors)
   const lineage = collectLineageState(runDir, state, readErrors)
   const decisions = collectDecisions(runDir, readErrors)
   const feedbackNotes = collectFeedbackNotes(runDir, readErrors)
-  const simulation = simulationMethodOf(state)
   return {
     observed_at: new Date().toISOString(),
     simulation: {
-      method: simulation.method,
-      method_version: simulation.method_version,
+      method: state.simulation?.method ?? null,
+      method_version: state.simulation?.method_version ?? null,
     },
     pack_compat: packCompat,
     blockers: collectBlockers(state, refusals, packCompat, readErrors),
diff --git b/packages/bizsim-pack/src/cockpit/projection.ts a/packages/bizsim-pack/src/cockpit/projection.ts
index f4f1ffa0..c859131c 100644
--- b/packages/bizsim-pack/src/cockpit/projection.ts
+++ a/packages/bizsim-pack/src/cockpit/projection.ts
@@ -270,17 +270,10 @@ function countTableRows(runDir: string, errors: string[], rel: string, matcher:
   }
 }
 
-function sourceIds(runDir: string, errors: string[]): string[] | null {
+function sourceIds(runDir: string): string[] | null {
   const res = readJsonObject(runDir, 'basis/sources.json')
   if (res.status === 'absent') return []
-  if (!res.ok) {
-    noteArtifact(errors, res.error, `basis/sources.json: ${fsFailureClauseOf(res.error)}`)
-    return null
-  }
-  if (!Array.isArray(res.value.sources)) {
-    noteContent(errors, 'basis/sources.json: sources must be an array')
-    return null
-  }
+  if (!res.ok) return null
   const list = Array.isArray(res.value.sources) ? res.value.sources : []
   const ids: string[] = []
   for (const source of list) {
@@ -299,12 +292,7 @@ export function basisStats(runDir: string, errors: string[]): BasisStatusCounts
     noteArtifact(errors, res.error, `basis/basis.json: ${fsFailureClauseOf(res.error)}`)
     return null
   }
-  const counts = basisCounts(res.value.items)
-  if (counts === null) {
-    noteContent(errors, 'basis/basis.json: items must be an array')
-    return null
-  }
-  return counts
+  return basisCounts(res.value.items)
 }
 
 function panelStats(runDir: string, errors: string[]): PanelStatsSummary | null {
@@ -726,7 +714,8 @@ export function buildProjection(runDir: string): RunProjection {
   // must be able to say "a file could not be read" only when that is true.
   const readErrors: ArtifactSink = [...statusReadErrors]
   readErrors.gate = gateErrors
-  const sources = sourceIds(runDir, readErrors)
+  const sources = sourceIds(runDir)
+  if (sources === null) noteContent(readErrors, 'basis/sources.json: unreadable or malformed')
   const record = safeLatestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated', 'closed'], readErrors)
   let hitl: PendingHitlPrompt | null = null
   try {
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`（`collectPackCompat`）
- 来源：Round 8 cockpit-client hunter（BUG-1089 的 residual owner）。
- 回归: `tests/lib/cockpit/round8-cockpit-truth.spec.ts`
