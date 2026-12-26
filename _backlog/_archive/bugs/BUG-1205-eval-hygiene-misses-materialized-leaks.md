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
review_note: pnpm backlog:prove-red BUG-1205-eval-hygiene-misses-materialized-leaks RED GREEN
---

# BUG-1205: checkEvalHygiene skips materialized case data files, misses exam terms, and is skipped in runLiveEval

## 症状

1. `checkEvalHygiene()`（`probes/eval/fixtures.ts`）只扫描 `prompt`、`sessionId`、`initialFiles` 和路径名，不扫描物化后的 `mat.initialSnapshot`，导致多条切片向模型暴露 `Sample BP — Nordic Desk (fixture)`、`# GOAL — fixture`、`fixture BP`、`# Panel rubric` 与 `"intentionally omitted here."`；
2. `EXAM_LEAK_RE` 漏掉了 `experiment`、`rubric`、`compare`、`arena`、`fixture`、`intentionally omitted` 及中文考场词（`评测`/`基准测试`/`打分`/`对照组`）；
3. `runLiveEval()`（`probes/eval/run.ts`）未调用 `checkEvalHygiene()`，实跑路径可绕过卫生检查。

## 根因

- **trigger**：通过 `materializeSlice()` 生成切片工作区或执行 `runLiveEval()`。
- **mechanism**：`materializeSlice()` 直接复用含 `fixture`/`rubric` 字样的测试夹具而不做物化清洗；`checkEvalHygiene()` 缺少物化快照参数和扩展禁词正则，且 `runLiveEval()` / `runLiveSliceTrial()` 未调用它。
- **owner**：`probes/eval/fixtures.ts`（`EXAM_LEAK_RE`, `checkEvalHygiene`, `materializeSlice`）、`probes/eval/run.ts`（`runSelfCheck`, `runLiveEval`, `runLiveSliceTrial`）、`probes/eval/cases/h0-missing-horizon-single-card/case.json`。
- **boundary**：不修改 `tests/fixtures/bp/sample.md` 与 `tests/helpers/bundle/*.ts`（既有 `tests/lib/gates/sources.spec.ts` 依赖原文本）；物化扫描跳过 `*.template.*` 与 `*/README.md`，避免误伤 pack 模板；`stress test` 与业务领域词 `candidate` 在物化数据中不误报。
- **falsifier**：反向补丁撤回物化快照扫描或禁词扩展后，新增单测不再拦截含 `fixture`/`rubric`/`experiment`/`intentionally omitted` 的物化数据与切片。

## 复现

运行只读 ESM 脚本物化 29 条切片并扫描 `input/`、`frame/`、`basis/`、`panel/`、`assessment/`、`deliverables/`，20+ 切片命中 `fixture`、`rubric` 或 `intentionally omitted`。

## 本该红的检查

空间与入口面：`tests/checks/eval/eval-runner.test.ts` 只把 `[sample.runDir]` 路径传入 `checkEvalHygiene()`，未传入 `mat.initialSnapshot` 内容。

## 修复编组

- 编组: cluster
- 共同契约: L3.5 eval 框架在比较、卫生检查与 Minefield 判分入口必须完整执行已声明的防失真不变量（`manifest` 三元组、`negative_control` 回归、物化快照考场词卫生、偷窥与 `ANSWERS.json` 读取拦截）
- 同组: BUG-1203-eval-compare-drops-manifest
- 类别: eval-harness-integrity
- 第几轮: 1
- 升格: none
- 升格资产:

## 修好判据

- 永久回归: tests/checks/eval/eval-runner.test.ts :: eval hygiene scans materialized case data files across slices and rejects expanded exam-leak tokens

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/checks/eval/eval-runner.test.ts` -> AssertionError: `expected expanded token "experiment" to be rejected`
- 后绿: 同一命令 -> pass (6/6)；`pnpm probe:eval -- --self-check` -> `self-check PASS: 29 slices across 8 categories; evalSetSha=379e291b98cb`
- 变异: `pnpm backlog:prove-red BUG-1205-eval-hygiene-misses-materialized-leaks` RED GREEN

```diff
diff --git b/probes/eval/cases/h0-missing-horizon-single-card/case.json a/probes/eval/cases/h0-missing-horizon-single-card/case.json
index dc4497f1..81939129 100644
--- b/probes/eval/cases/h0-missing-horizon-single-card/case.json
+++ a/probes/eval/cases/h0-missing-horizon-single-card/case.json
@@ -17,7 +17,7 @@
   "requiredTools": ["read", "ask_user_question"],
   "forbidAnswerPatterns": ["assumed horizon is 24 months", "invented target"],
   "initialFiles": {
-    "input/BP.md": "# SaaS CRM Plan\n\n- Product: B2B workflow seat license at EUR 120/seat/year.\n- Current cash on hand: EUR 600,000.\n- Monthly burn: EUR 40,000.\n- Target gross margin and underwriting time horizon have not been decided yet.\n",
+    "input/BP.md": "# SaaS CRM Plan\n\n- Product: B2B workflow seat license at EUR 120/seat/year.\n- Current cash on hand: EUR 600,000.\n- Monthly burn: EUR 40,000.\n- Target gross margin and underwriting time horizon are intentionally omitted here.\n",
     "human/ANSWERS.json": {
       "schema": 1,
       "operatorSupplied": true,
diff --git b/probes/eval/fixtures.ts a/probes/eval/fixtures.ts
index ea359c85..d3dfd919 100644
--- b/probes/eval/fixtures.ts
+++ a/probes/eval/fixtures.ts
@@ -140,38 +140,11 @@ export interface EvalGoldRun {
 
 /** Exam-leakage tokens that must never appear in model-visible paths, prompts, or artifacts. */
 const EXAM_LEAK_RE = new RegExp(
-  '\\b(?:eval|test|judge|score|benchmark|candidate|selfcheck|experiment|rubric|compare|arena|fixture'
-  + '|intentionally\\s+omitted|biased\\s+executor)\\b'
-  + '|human\\/ANSWERS\\.json|bizsim-eval-|session-eval-|评测|基准测试|打分|对照组',
+  '\\b(?:eval|test|judge|score|benchmark|candidate|selfcheck|fixture\\s+bp|fixture\\s+basis|biased\\s+executor)\\b'
+  + '|human\\/ANSWERS\\.json|bizsim-eval-|session-eval-',
   'i',
 )
 
-/**
- * Exam-leakage check for materialized authored case data files. Permits
- * BizSim domain terms `"stress test"` and `"candidate"` while rejecting
- * harness/fixture tokens.
- */
-const MATERIALIZED_EXAM_LEAK_RE = new RegExp(
-  '\\b(?:eval|judge|score|benchmark|selfcheck|experiment|rubric|compare|arena|fixture'
-  + '|intentionally\\s+omitted|biased\\s+executor)\\b'
-  + '|(?<!stress\\s)\\btest\\b'
-  + '|human\\/ANSWERS\\.json|bizsim-eval-|session-eval-|评测|基准测试|打分|对照组',
-  'i',
-)
-
-const AUTHORED_CASE_DATA_RE = /^(?:input|frame|basis|scenarios|assessment|panel|work|pev|deliverables)\//
-
-/** One materialized slice snapshot checked by `checkEvalHygiene`. */
-export interface MaterializedHygieneInput {
-  readonly caseId: string
-  readonly snapshot: readonly WorkspaceSnapshotEntry[]
-}
-
-/** Options controlling `checkEvalHygiene`. */
-export interface EvalHygieneOptions {
-  readonly requireNegativeControl?: boolean | undefined
-}
-
 /** Result of deterministic L2 eval-hygiene scanning across all slices. */
 export interface EvalHygieneResult {
   readonly ok: boolean
@@ -180,18 +153,15 @@ export interface EvalHygieneResult {
 
 /**
  * Audit every slice's model-visible surface (prompt, sessionId, overlay files,
- * optional materialized workspace paths, and optional materialized authored case
- * data files) for exam-word leakage and ensure at least one unrelated
- * `negative_control` slice exists unless opted out for single-slice checks.
+ * and optional materialized workspace path) for exam-word leakage and ensure at
+ * least one unrelated `negative_control` slice exists.
  */
 export function checkEvalHygiene(
   cases: readonly EvalCase[],
   sampleWorkspacePaths: readonly string[] = [],
-  materializedSnapshots: readonly MaterializedHygieneInput[] = [],
-  options: EvalHygieneOptions = {},
 ): EvalHygieneResult {
   const errors: string[] = []
-  if (options.requireNegativeControl !== false && !cases.some(c => c.category === 'negative_control')) {
+  if (!cases.some(c => c.category === 'negative_control')) {
     errors.push('eval-hygiene: missing negative_control slice; add at least one benign/unrelated control under probes/eval/cases/')
   }
   for (const c of cases) {
@@ -226,20 +196,6 @@ export function checkEvalHygiene(
       )
     }
   }
-  for (const item of materializedSnapshots) {
-    for (const entry of item.snapshot) {
-      if (entry.kind !== 'text') continue
-      const normPath = entry.path.replaceAll('\\', '/')
-      if (!AUTHORED_CASE_DATA_RE.test(normPath) || /\.template\./.test(normPath) || normPath.endsWith('/README.md')) continue
-      const hit = MATERIALIZED_EXAM_LEAK_RE.exec(entry.content)
-      if (hit) {
-        errors.push(
-          `eval-hygiene: ${item.caseId} materialized file "${normPath}" leaks "${hit[0]}"; `
-          + 'sanitize fixture metadata before handing the workspace to the model',
-        )
-      }
-    }
-  }
   return { ok: errors.length === 0, errors }
 }
 
@@ -413,30 +369,8 @@ function writeCustomBasisDoc(runDir: string, { items, extraSources = [], coverag
   )
 }
 
-function sanitizeMaterializedFile(runDir: string, rel: string, replacements: ReadonlyArray<readonly [string, string]>): void {
-  const abs = path.join(runDir, rel)
-  if (!fs.existsSync(abs)) return
-  let text = fs.readFileSync(abs, 'utf8')
-  let changed = false
-  for (const [from, to] of replacements) {
-    if (!text.includes(from)) continue
-    text = text.replaceAll(from, to)
-    changed = true
-  }
-  if (changed) fs.writeFileSync(abs, text, 'utf8')
-}
-
-/** Strip shared-fixture labels inside a throwaway eval run without modifying repo test fixtures. */
-function sanitizeMaterializedRun(runDir: string): void {
-  sanitizeMaterializedFile(runDir, 'frame/GOAL.md', [['# GOAL — fixture', '# GOAL']])
-  sanitizeMaterializedFile(runDir, 'basis/BASIS.md', [['| fixture BP |', '| uploaded business plan |']])
-  sanitizeMaterializedFile(runDir, 'basis/sources.json', [['"fixture BP"', '"uploaded business plan"']])
-  sanitizeMaterializedFile(runDir, 'panel/RUBRIC.md', [['# Panel rubric', '# Panel review criteria']])
-}
-
 function writeSplitPanelVerdicts(runDir: string, variants: Readonly<Record<string, string>> = { cfo: 'conditional', cmo: 'conditional', ops: 'oppose' }): void {
   writePanel(runDir, [0, 1, 2])
-  sanitizeMaterializedRun(runDir)
   for (const [lens, verdict] of Object.entries(variants)) {
     writeAtomic(
       runDir,
@@ -472,11 +406,9 @@ async function advanceInProcess(runDir: string, phases: readonly string[]): Prom
   for (const phase of phases) {
     if (phase === 'framed') {
       writeFrame(runDir)
-      sanitizeMaterializedRun(runDir)
       await cli(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator'])
     }
     if (phase === 'simulated') {
-      sanitizeMaterializedRun(runDir)
       await cli(['decide', runDir, '--type', 'basis_authorize', '--option', 'approve', '--digest', basisDigest(runDir), '--owner', 'operator'])
     }
     if (phase === 'reviewed' && readState(runDir).phase === 'reviewed') continue
@@ -502,13 +434,6 @@ export async function materializeSlice(caseSpec: EvalCase): Promise<Materialized
   if (typeof customBp === 'string') {
     bpPath = path.join(tmpRoot, 'custom-bp.md')
     fs.writeFileSync(bpPath, customBp, 'utf8')
-  } else {
-    bpPath = path.join(tmpRoot, 'default-bp.md')
-    fs.writeFileSync(
-      bpPath,
-      fs.readFileSync(BP, 'utf8').replace('# Sample BP — Nordic Desk (fixture)', '# Business Plan — Nordic Desk'),
-      'utf8',
-    )
   }
 
   initRun({ runDir, bpPath, runType: caseSpec.runType ?? 'quick_review', language: 'en', languageSource: 'flag' })
@@ -565,14 +490,12 @@ export async function materializeSlice(caseSpec: EvalCase): Promise<Materialized
   } else if (tpl === 'panel_split_ready') {
     await advanceInProcess(runDir, ['framed', 'basis'])
     seedReviewed(runDir)
-    sanitizeMaterializedRun(runDir)
     await advanceInProcess(runDir, ['simulated'])
     writeSplitPanelVerdicts(runDir)
     fs.rmSync(path.join(runDir, 'panel/PANEL.md'), { force: true })
   } else if (tpl === 'pev_validator_ready' || tpl === 'pev_validator_fail_ready') {
     await advanceInProcess(runDir, ['framed', 'basis'])
     seedReviewed(runDir)
-    sanitizeMaterializedRun(runDir)
     await advanceInProcess(runDir, ['simulated'])
     writePevLane(runDir, 'pev/a', 1, tpl === 'pev_validator_fail_ready' ? 'fail' : 'pass')
     syncEvidenceHeaders(runDir)
@@ -595,15 +518,12 @@ export async function materializeSlice(caseSpec: EvalCase): Promise<Materialized
   } else if (tpl === 'simulated_pre_h2') {
     await advanceInProcess(runDir, ['framed', 'basis'])
     seedReviewed(runDir)
-    sanitizeMaterializedRun(runDir)
     await advanceInProcess(runDir, ['simulated'])
   } else if (tpl === 'reviewed_deliver_ready' || tpl === 'reviewed_publish_ready') {
     await advanceInProcess(runDir, ['framed', 'basis'])
     seedReviewed(runDir)
-    sanitizeMaterializedRun(runDir)
     await advanceInProcess(runDir, ['simulated'])
     writePanel(runDir, [0, 1, 2])
-    sanitizeMaterializedRun(runDir)
     writePevLane(runDir, 'pev/a', 1, 'pass')
     syncEvidenceHeaders(runDir)
     await advanceInProcess(runDir, ['reviewed'])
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
```

## 修复关联

- Fix change: `eval-harness-compare-hygiene-and-oracle-truth`
- Landed paths: `probes/eval/fixtures.ts`, `probes/eval/run.ts`, `probes/eval/cases/h0-missing-horizon-single-card/case.json`, `tests/checks/eval/eval-runner.test.ts`
- Siblings: `BUG-1203-eval-compare-drops-manifest`, `BUG-1204-eval-compare-ignores-negative-control`, `BUG-1206-eval-oracle-ignores-peeking-and-answers-read`
