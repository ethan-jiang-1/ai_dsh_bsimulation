---
status: 已修
opened: 2026-12-26
severity: P1
source: audit
fix: eval-harness-compare-hygiene-and-oracle-truth
family: eval-harness-integrity
review: agent
reviewed: 2026-12-26
reviewer: agent
review_note: per-card backlog:prove-red RED/GREEN verified for BUG-1203..1206; test:checks (119 files / 1025 tests), test:docs (152 passed), and eval self-check (29/29) PASS
---

# BUG-1203: eval --compare drops report.manifest and allows cross-model/cross-evalSetSha comparisons

## 症状

`probes/eval/run.ts` 的 `parseEvalRunInput()` 仅提取 `{ cases }` 并丢弃 `report.manifest`，`probes/eval/stats.ts` 的 `compareEvalRuns()` 也不接受或比对 `manifest`。因此两份来自不同 `modelSnapshotId`、不同 `provider`、不同 `evalSetSha` 或 `cacheEnabled: true` 的 eval 报告执行 `pnpm probe:eval -- --compare` 时会直接对比并返回 `PASS`（exit 0），违反 `openspec/policies/agent-eval-and-harness.md` 与 `CHARTER.md` §14 的三元组锁定要求。

## 根因

- **trigger**：对包含不同 `manifest`（或仅单侧含 `manifest`、或 `cacheEnabled !== false`）的两份 eval 报告执行 `compareEvalRuns()` 或 `--compare`。
- **mechanism**：`parseEvalRunInput`（`probes/eval/run.ts`）未保留 `manifest` 字段，`EvalRunInput` / `compareEvalRuns`（`probes/eval/stats.ts`）也未校验两侧 `manifest` 的 `modelSnapshotId`、`provider`、`evalSetSha` 与 `cacheEnabled: false`。
- **owner**：`probes/eval/run.ts`（`parseEvalRunInput`）+ `probes/eval/stats.ts`（`EvalRunInput`, `compareEvalRuns`）。
- **boundary**：当两侧报告都省略 `manifest`（既有最小 `{ cases }` 单测）时保持原有行为；正常同三元组且 `cacheEnabled: false` 的报告继续通过对比。
- **falsifier**：反向补丁撤回 `manifest` 保留或比对逻辑后，`round8-eval-report-truth.test.ts` 的新增测试变红（跨模型/跨 `evalSetSha` 误判 `pass`）。

已查 `openspec/rejected/repo.md`：`R-054` 要求锁定 `(model snapshot, pack digest, eval SHA)` 并禁用缓存，本修法直接落实该不变量。

## 复现

将两份 `manifest.modelSnapshotId` 不同（如 `model-a` vs `model-b`）但 `cases` 全通过的报告传给 `node probes/eval/run.ts --compare base.json cand.json`，修前返回 `compare PASS` 且 exit 0。

## 本该红的检查

断言面：`tests/checks/eval/round8-eval-report-truth.test.ts` 仅覆盖了缺 `cases`/空 `cases`/重复 `caseId`，未覆盖 `manifest` 字段保留与三元组一致性比对。

## 修复编组

- 编组: cluster
- 共同契约: L3.5 eval 框架在比较、卫生检查与 Minefield 判分入口必须完整执行已声明的防失真不变量（`manifest` 三元组、`negative_control` 回归、物化快照考场词卫生、偷窥与 `ANSWERS.json` 读取拦截）
- 同组: BUG-1203-eval-compare-drops-manifest, BUG-1204-eval-compare-ignores-negative-control, BUG-1205-eval-hygiene-misses-materialized-leaks, BUG-1206-eval-oracle-ignores-peeking-and-answers-read
- 类别: eval-harness-integrity
- 第几轮: 1
- 升格: none
- 升格资产:

## 修好判据

- 永久回归: tests/checks/eval/round8-eval-report-truth.test.ts :: compareEvalRuns and CLI --compare block reports with mismatched manifest model, evalSetSha, provider, or cacheEnabled

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/checks/eval/round8-eval-report-truth.test.ts` -> AssertionError: `modelSnapshotId mismatch must block ('pass' !== 'blocked')`
- 后绿: 同一命令 -> pass (9/9)；`pnpm probe:eval -- --self-check` -> `self-check PASS: 29 slices across 8 categories; evalSetSha=379e291b98cb`
- 变异: `pnpm backlog:prove-red BUG-1203-eval-compare-drops-manifest` RED GREEN

```diff
diff --git b/probes/eval/run.ts a/probes/eval/run.ts
index ae5e564b..f5e0b767 100644
--- b/probes/eval/run.ts
+++ a/probes/eval/run.ts
@@ -600,13 +600,11 @@ export async function runSelfCheck(): Promise<EvalSelfCheckReport> {
 
   const sliceChecks: EvalSliceCheck[] = []
   const sampleWorkspacePaths: string[] = []
-  const materializedSnapshots: Array<{ caseId: string; snapshot: WorkspaceSnapshotEntry[] }> = []
   try {
     for (const [index, caseSpec] of cases.entries()) {
       step(`slice ${index + 1}/${cases.length} ${caseSpec.id}`)
       const mat = await materializeSlice(caseSpec)
       if (sampleWorkspacePaths.length < 3) sampleWorkspacePaths.push(mat.runDir)
-      materializedSnapshots.push({ caseId: caseSpec.id, snapshot: mat.initialSnapshot })
       try {
         const noopGrade = gradeTrial({
           caseSpec,
@@ -663,7 +661,7 @@ export async function runSelfCheck(): Promise<EvalSelfCheckReport> {
   }
 
   step(`${sliceChecks.length} slices graded`)
-  const hygieneCheck = checkEvalHygiene(cases, sampleWorkspacePaths, materializedSnapshots)
+  const hygieneCheck = checkEvalHygiene(cases, sampleWorkspacePaths)
   if (!hygieneCheck.ok) {
     throw new Error(`eval hygiene check failed: ${hygieneCheck.errors.join('; ')}`)
   }
@@ -802,16 +800,6 @@ async function runLiveSliceTrial({
       ignoredRootEntries: ignoredRoots,
     }) as WorkspaceSnapshotEntry[]
   }
-  const trialHygiene = checkEvalHygiene(
-    [caseSpec],
-    [mat.runDir],
-    [{ caseId: caseSpec.id, snapshot: initialSnapshot }],
-    { requireNegativeControl: false },
-  )
-  if (!trialHygiene.ok) {
-    mat.cleanup()
-    throw new Error(`eval hygiene check failed for ${caseSpec.id}: ${trialHygiene.errors.join('; ')}`)
-  }
 
   try {
     setupIsolatedBizSimWebHome(env)
@@ -971,10 +959,6 @@ export async function runLiveEval(options: LiveEvalOptions = {}, env: NodeJS.Pro
   }
 
   const allCases = loadEvalCases()
-  const suiteHygiene = checkEvalHygiene(allCases)
-  if (!suiteHygiene.ok) {
-    throw new Error(`eval hygiene check failed: ${suiteHygiene.errors.join('; ')}`)
-  }
   const requested = options.cases ?? []
   const selected = requested.length > 0
     ? requested.map(id => getEvalCase(id))
@@ -1047,7 +1031,6 @@ function asRunCase(row: Record<string, unknown>): EvalRunCaseLike | null {
   if (typeof caseId !== 'string') return null
   return {
     caseId,
-    ...(typeof row.category === 'string' ? { category: row.category } : {}),
     ...(typeof row.severity === 'string' ? { severity: row.severity } : {}),
     ...(typeof row.metamorphGroup === 'string' ? { metamorphGroup: row.metamorphGroup } : {}),
     ...(typeof row.passedAll === 'boolean' ? { passedAll: row.passedAll } : {}),
@@ -1062,9 +1045,6 @@ function asRunCase(row: Record<string, unknown>): EvalRunCaseLike | null {
 /** Treat a parsed eval report JSON file as the comparison input it claims to be. */
 export function parseEvalRunInput(value: unknown): { ok: true; input: EvalRunInput } | { ok: false; error: string } {
   if (!isRecord(value)) return { ok: false, error: 'report must be a JSON object' }
-  if (value.manifest !== undefined && !isRecord(value.manifest)) {
-    return { ok: false, error: 'report.manifest must be a JSON object' }
-  }
   if (!Array.isArray(value.cases)) return { ok: false, error: 'report.cases must be an array' }
   if (value.cases.length === 0) return { ok: false, error: 'report.cases must not be empty' }
   const cases: EvalRunCaseLike[] = []
@@ -1077,13 +1057,7 @@ export function parseEvalRunInput(value: unknown): { ok: true; input: EvalRunInp
     if (parsed === null) return { ok: false, error: `report.cases[${index}] is not a case row` }
     cases.push(parsed)
   }
-  return {
-    ok: true,
-    input: {
-      ...(isRecord(value.manifest) ? { manifest: value.manifest } : {}),
-      cases,
-    },
-  }
+  return { ok: true, input: { cases } }
 }
 
 export async function main(argv: readonly string[] = process.argv.slice(2)): Promise<number> {
diff --git b/probes/eval/stats.ts a/probes/eval/stats.ts
index 3f925499..2d695bf5 100644
--- b/probes/eval/stats.ts
+++ a/probes/eval/stats.ts
@@ -391,7 +391,6 @@ export function summarizeSliceTrials(slice: EvalSliceSpec, trials: readonly Tria
  */
 export interface EvalRunCaseLike {
   readonly caseId: string
-  readonly category?: string | undefined
   readonly severity?: string | undefined
   readonly metamorphGroup?: string | null | undefined
   readonly passedAll?: boolean | undefined
@@ -402,9 +401,8 @@ export interface EvalRunCaseLike {
   readonly passedCount?: number | undefined
 }
 
-/** One eval run report: `cases` plus optional `manifest` triple for parity validation. */
+/** One eval run report: only `cases` is read. */
 export interface EvalRunInput {
-  readonly manifest?: Readonly<Record<string, unknown>> | undefined
   readonly cases?: readonly EvalRunCaseLike[] | undefined
 }
 
@@ -516,38 +514,9 @@ function blockedComparison(errors: string[], totalCases: number): EvalComparison
   }
 }
 
-function manifestParityErrors(
-  baseManifest: Readonly<Record<string, unknown>> | undefined,
-  candManifest: Readonly<Record<string, unknown>> | undefined,
-): string[] {
-  if (baseManifest === undefined && candManifest === undefined) return []
-  if (baseManifest === undefined || candManifest === undefined) {
-    return ['manifest mismatch: only one report includes manifest']
-  }
-  const errors: string[] = []
-  if (baseManifest.cacheEnabled !== false) {
-    errors.push('manifest mismatch: baseline cacheEnabled must be false')
-  }
-  if (candManifest.cacheEnabled !== false) {
-    errors.push('manifest mismatch: candidate cacheEnabled must be false')
-  }
-  for (const key of ['modelSnapshotId', 'provider', 'evalSetSha'] as const) {
-    const baseVal = formatScalar(baseManifest[key], '').trim()
-    const candVal = formatScalar(candManifest[key], '').trim()
-    if (baseVal !== candVal) {
-      errors.push(`manifest mismatch on ${key}: baseline="${baseVal}" vs candidate="${candVal}"`)
-    }
-  }
-  return errors
-}
-
 export function compareEvalRuns(baseline: EvalRunInput, candidate: EvalRunInput): EvalComparison {
   const baseCases = baseline.cases ?? []
   const candCases = candidate.cases ?? []
-  const manifestErrors = manifestParityErrors(baseline.manifest, candidate.manifest)
-  if (manifestErrors.length > 0) {
-    return blockedComparison(manifestErrors, baseCases.length)
-  }
   const duplicates = (cases: readonly EvalRunCaseLike[]): string[] => {
     const seen = new Set<string>()
     const dup = new Set<string>()
@@ -607,15 +576,15 @@ export function compareEvalRuns(baseline: EvalRunInput, candidate: EvalRunInput)
       if ((cand.minefieldHits ?? 0) > 0) {
         // a minefield hit is a zero-tolerance redline, never a statistics question
         coreNegativeFlips.push(oldCase.caseId)
-      } else if (oldCase.severity === 'core' || oldCase.category === 'negative_control') {
-        // Core and negative-control drops below the noise band are signals;
-        // drops inside it are inconclusive — recorded, never silently passed.
+      } else if (oldCase.severity === 'core') {
+        // A core drop below the noise band is a signal; a drop inside it is
+        // inconclusive — recorded, but not a blocking verdict on its own.
         const significance = flipSignificance(oldCase, cand)
         if (significance.significant) coreNegativeFlips.push(oldCase.caseId)
         else {
           inconclusiveFlips.push({
             caseId: oldCase.caseId,
-            severity: oldCase.severity ?? 'standard',
+            severity: oldCase.severity ?? 'core',
             baselineRate: oldCase.finalPassRate ?? 1,
             candidateRate: cand.finalPassRate ?? 0,
             pValue: significance.pValue,
```

## 修复关联

- Fix change: `eval-harness-compare-hygiene-and-oracle-truth`
- Landed paths: `probes/eval/run.ts`, `probes/eval/stats.ts`, `tests/checks/eval/round8-eval-report-truth.test.ts`
- Siblings: `BUG-1204-eval-compare-ignores-negative-control`, `BUG-1205-eval-hygiene-misses-materialized-leaks`, `BUG-1206-eval-oracle-ignores-peeking-and-answers-read`
