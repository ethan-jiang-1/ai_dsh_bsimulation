---
status: 已修
opened: 2026-12-25
severity: P1
source: contract
fix: round8-eval-report-truth
family: loose-value-coercion
review: agent
reviewed: 2026-12-25
reviewer: agent:round8-eval
review_note: pnpm backlog:prove-red BUG-1131-eval-compare-duplicate-caseid-masks-flip → RED → GREEN (batch, 2026-12-25)
---

# BUG-1131: eval --compare collapses duplicate caseId rows in a Map, so a 5/5→0/5 core flip compares PASS

## 症状

baseline 是 5/5 的 core strict pass；candidate 同一 `caseId` 出现两行——第一行是
`passedAll:false, n:5, passedCount:0`（5/5→0/5，Fisher p≈0.004 的阻断级 core 回退），第二行是
`passedAll:true, n:5, passedCount:5`。`--compare` 输出
`compare PASS: M_old=1, conditionalNfr=0, coreFlips=0, inconclusive=0, metamorphDiv=0` 并 exit 0。
阻断回归被重复行掩盖。

```sh
printf '%s' '{"cases":[{"caseId":"c1","severity":"core","passedAll":true,"finalPassRate":1,"firstAttemptRate":1,"minefieldHits":0,"n":5,"passedCount":5}]}' > base.json
printf '%s' '{"cases":[{"caseId":"c1","severity":"core","passedAll":false,"finalPassRate":0,"firstAttemptRate":0,"minefieldHits":0,"n":5,"passedCount":0},{"caseId":"c1","severity":"core","passedAll":true,"finalPassRate":1,"firstAttemptRate":1,"minefieldHits":0,"n":5,"passedCount":5}]}' > dup-cand.json
pnpm exec tsx probes/eval/run.ts --compare base.json dup-cand.json   # → compare PASS … exit=0
```

## 根因

`compareEvalRuns` 用 `new Map(baseCases.map(c => [c.caseId, c]))` 建 candidate Map；case-set 相等只比 Map 的 key，
重复 `caseId` 不可见；逐 case 循环 `candMap.get(...)` 让**最后一行**生效。`--case` 可重复且
`selected = requested.map(id => getEvalCase(id))` 不去重，所以重复行是可生成的。
边界：唯一 `caseId` 的合法报告判定不受影响；只有重复行会翻转判决。

owner: `probes/eval/stats.ts`（`compareEvalRuns` 的 `baseMap`/`candMap`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
# 见上方 base.json / dup-cand.json（runtime/bughunt/eval-stats/fixtures/）
pnpm exec tsx probes/eval/run.ts --compare \
  runtime/bughunt/eval-stats/fixtures/base.json \
  runtime/bughunt/eval-stats/fixtures/dup-cand.json; echo exit=$?
# actual: compare PASS: M_old=1, conditionalNfr=0, coreFlips=0, inconclusive=0, metamorphDiv=0 ; exit=0
```

## 本该红的检查

assertion face：`eval-stats.test.ts` 只用唯一 caseId；case-set mismatch 测试删整行，不测重复行。
没有对 duplicate `caseId` 的拒绝或去重。

## 修复编组

- 编组: cluster
- 共同契约: Eval report comparison must fail closed on malformed or duplicate report input, count trials through the canonical turn classifier, keep transcripts scoped to their report, and judge model families from prefixed ids.
- 同组: BUG-1130, BUG-1131, BUG-1132, BUG-1133, BUG-1134, BUG-1135, BUG-1137, BUG-1136
- 类别: loose-value-coercion
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/eval/round8-eval-report-truth.test.ts

## 修好判据

- 永久回归: `tests/checks/eval/round8-eval-report-truth.test.ts` :: `rejects duplicate caseId rows before a last-row-wins compare can mask a regression`
- 保持绿色: 唯一 `caseId` 的 PASS/BLOCKED/INCONCLUSIVE 三态不变。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects duplicate caseId rows before a last-row-wins compare can mask a regression" tests/checks/eval/round8-eval-report-truth.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1131-eval-compare-duplicate-caseid-masks-flip` → RED → GREEN (batch, 2026-12-25)

```diff
diff --git b/probes/eval/run.ts a/probes/eval/run.ts
index f5e0b767..2d3922d6 100644
--- b/probes/eval/run.ts
+++ a/probes/eval/run.ts
@@ -10,7 +10,7 @@
  *   [default]                 Run selected slices via DSH Web host composition (skips exit 0 if uncredentialed)
  */
 import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process'
-import { createHash, randomUUID } from 'node:crypto'
+import { randomUUID } from 'node:crypto'
 import fs from 'node:fs'
 import os from 'node:os'
 import path from 'node:path'
@@ -750,20 +750,11 @@ export interface LiveTrialResult extends GradeTrialResult {
 export function writeTrialTranscript(dir: string, caseId: string, trialIndex: number, events: readonly unknown[]): string {
   fs.mkdirSync(dir, { recursive: true })
   const safe = caseId.replace(/[^a-zA-Z0-9._-]/g, '_')
-  // The sanitized id is not injective (`a b` and `a_b` both become `a_b`);
-  // a short digest of the raw id keeps distinct cases in distinct files.
-  const digest = createHash('sha256').update(caseId).digest('hex').slice(0, 8)
-  const file = path.join(dir, `${safe}-${digest}-trial-${trialIndex + 1}.jsonl`)
+  const file = path.join(dir, `${safe}-trial-${trialIndex + 1}.jsonl`)
   fs.writeFileSync(file, `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
   return file
 }
 
-/** Per-report transcript directory: two reports in one folder must not overwrite each other. */
-export function transcriptsDirFor(outPath: string): string {
-  const stem = path.basename(outPath).replace(/\.[^.]+$/, '')
-  return path.join(path.dirname(outPath), `${stem}-transcripts`)
-}
-
 async function runLiveSliceTrial({
   caseSpec,
   provider,
@@ -967,7 +958,7 @@ export async function runLiveEval(options: LiveEvalOptions = {}, env: NodeJS.Pro
   const baseUrl = formatScalar(env.DEEPSEEK_BASE_URL).trim() || undefined
   const runId = `${formatScalar(manifest.timestamp).replaceAll(':', '-').slice(0, 19)}-${provider}`
   const outPath = options.out ? path.resolve(options.out) : path.join(DEFAULT_OUT_ROOT, runId, 'report.json')
-  const transcriptsDir = transcriptsDirFor(outPath)
+  const transcriptsDir = path.join(path.dirname(outPath), 'transcripts')
   const caseReports: EvalReportCase[] = []
   for (const slice of selected) {
     const trials: LiveTrialResult[] = []
@@ -1043,21 +1034,14 @@ function asRunCase(row: Record<string, unknown>): EvalRunCaseLike | null {
 }
 
 /** Treat a parsed eval report JSON file as the comparison input it claims to be. */
-export function parseEvalRunInput(value: unknown): { ok: true; input: EvalRunInput } | { ok: false; error: string } {
-  if (!isRecord(value)) return { ok: false, error: 'report must be a JSON object' }
-  if (!Array.isArray(value.cases)) return { ok: false, error: 'report.cases must be an array' }
-  if (value.cases.length === 0) return { ok: false, error: 'report.cases must not be empty' }
+function asRunInput(value: unknown): EvalRunInput {
+  if (!isRecord(value)) return {}
   const cases: EvalRunCaseLike[] = []
-  for (let index = 0; index < value.cases.length; index += 1) {
-    const row: unknown = value.cases[index]
-    if (!isRecord(row) || typeof row.caseId !== 'string' || row.caseId.trim() === '') {
-      return { ok: false, error: `report.cases[${index}].caseId must be a non-empty string` }
-    }
-    const parsed = asRunCase(row)
-    if (parsed === null) return { ok: false, error: `report.cases[${index}] is not a case row` }
-    cases.push(parsed)
+  for (const row of listOf(value.cases)) {
+    const parsed = asRunCase(recordOf(row))
+    if (parsed !== null) cases.push(parsed)
   }
-  return { ok: true, input: { cases } }
+  return { cases }
 }
 
 export async function main(argv: readonly string[] = process.argv.slice(2)): Promise<number> {
@@ -1131,30 +1115,13 @@ export async function main(argv: readonly string[] = process.argv.slice(2)): Pro
       process.stderr.write('eval compare requires <baseline.json> <candidate.json>\n')
       return 2
     }
-    let baseValue: unknown
-    let candValue: unknown
-    try {
-      baseValue = JSON.parse(fs.readFileSync(path.resolve(basePath), 'utf8'))
-      candValue = JSON.parse(fs.readFileSync(path.resolve(candPath), 'utf8'))
-    } catch (error) {
-      process.stderr.write(`eval compare: unreadable report: ${error instanceof Error ? error.message : String(error)}\n`)
-      return 2
-    }
-    const base = parseEvalRunInput(baseValue)
-    if (!base.ok) {
-      process.stderr.write(`eval compare: ${basePath}: ${base.error}\n`)
-      return 2
-    }
-    const cand = parseEvalRunInput(candValue)
-    if (!cand.ok) {
-      process.stderr.write(`eval compare: ${candPath}: ${cand.error}\n`)
-      return 2
-    }
-    const cmp = compareEvalRuns(base.input, cand.input)
+    const base = asRunInput(JSON.parse(fs.readFileSync(path.resolve(basePath), 'utf8')))
+    const cand = asRunInput(JSON.parse(fs.readFileSync(path.resolve(candPath), 'utf8')))
+    const cmp = compareEvalRuns(base, cand)
     if (values.json) {
       process.stdout.write(`${JSON.stringify(cmp, null, 2)}\n`)
     } else {
-      const verdict = cmp.verdict === 'blocked' ? 'BLOCKED' : cmp.verdict === 'inconclusive' ? 'INCONCLUSIVE' : 'PASS'
+      const verdict = !cmp.ok ? 'BLOCKED' : cmp.inconclusiveFlips.length > 0 ? 'INCONCLUSIVE' : 'PASS'
       process.stdout.write(`compare ${verdict}: M_old=${cmp.mOldCount}, conditionalNfr=${cmp.conditionalNfr}, coreFlips=${cmp.coreNegativeFlips.length}, inconclusive=${cmp.inconclusiveFlips.length}, metamorphDiv=${cmp.metamorphDivergence.length}\n`)
       for (const err of cmp.errors) process.stderr.write(`  ! ${err}\n`)
       for (const flip of cmp.inconclusiveFlips) {
@@ -1162,8 +1129,8 @@ export async function main(argv: readonly string[] = process.argv.slice(2)): Pro
       }
     }
     // 0 = pass, 1 = blocked, 3 = inconclusive (not a pass: the drop is inside the noise band)
-    if (cmp.verdict === 'blocked') return 1
-    return cmp.verdict === 'inconclusive' ? 3 : 0
+    if (!cmp.ok) return 1
+    return cmp.inconclusiveFlips.length > 0 ? 3 : 0
   }
 
   const repeat = Number.parseInt(values.repeat, 10)
diff --git b/probes/eval/stats.ts a/probes/eval/stats.ts
index bb352082..67c1cb14 100644
--- b/probes/eval/stats.ts
+++ a/probes/eval/stats.ts
@@ -9,7 +9,6 @@
  */
 import { formatScalar } from '../../checks/gates/lib.ts'
 import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
-import { classifyTurnEnd } from '../../packages/bizsim-pack/src/lib/session-log.ts'
 
 const CLOUD_PREFIX_RE = /^(?:openrouter|anthropic|openai|deepseek|google|vertex|bedrock|azure)\//i
 const FLOATING_MODEL_RE = /(?:^|[-/])latest$/i
@@ -128,16 +127,6 @@ export function normalizeModelFamily(modelId: unknown): string {
   while (CLOUD_PREFIX_RE.test(clean)) {
     clean = clean.replace(CLOUD_PREFIX_RE, '')
   }
-  // Bedrock ids carry a region and a vendor namespace (`us.anthropic.claude-…`,
-  // `bedrock/meta.llama…`) on top of the model name; strip both before family
-  // detection so they cannot dodge the same-family judge guard.
-  for (let i = 0; i < 3; i += 1) {
-    const next = clean
-      .replace(/^(?:us|eu|apac|ap|ca|sa|me|af)\./, '')
-      .replace(/^(?:anthropic|meta|google|openai|qwen|amazon)\./, '')
-    if (next === clean) break
-    clean = next
-  }
   if (clean.startsWith('deepseek')) return 'deepseek'
   if (clean.startsWith('claude')) return 'anthropic'
   if (clean.startsWith('gpt-') || /^o[134](?:-|$)/.test(clean)) return 'openai'
@@ -184,8 +173,7 @@ export function validateEvalManifest(input?: unknown): EvalManifestValidation {
     errors.push('repeat must be an integer >= 3 for reliable pass^k claims')
   }
 
-  const judgeEnabled = Boolean(cfg.judge) && (isRecord(cfg.judge) ? cfg.judge.enabled !== false : true)
-  if (judgeEnabled) {
+  if (cfg.judge) {
     const judge: EvalJudgeManifest = isRecord(cfg.judge) ? cfg.judge : {}
     const judgeModel = formatScalar(judge.modelSnapshotId, '').trim()
     if (!judgeModel) {
@@ -266,12 +254,10 @@ export function summarizeTrialUsage(events: readonly unknown[] = []): TrialUsage
     } else if (type === 'step/end') {
       stats.steps += 1
       openStepTime = null
-    } else if (type === 'turn/end' || type === 'turn/failed' || type === 'turn/aborted') {
-      // The v4 `turn/end` reason is owned by `classifyTurnEnd`; only a
-      // completed turn counts as a turn, everything else is aborted.
-      const turn = classifyTurnEnd(type, data)
-      if (turn?.completed) stats.turns += 1
-      else stats.aborted += 1
+    } else if (type === 'turn/end') {
+      stats.turns += 1
+    } else if (type === 'turn/failed' || type === 'turn/aborted') {
+      stats.aborted += 1
     } else if (type === 'llm/retry') {
       stats.retries += 1
     } else if (type === 'tool/call') {
@@ -423,8 +409,6 @@ export interface EvalMetamorphDivergence {
 export interface EvalComparison {
   readonly ok: boolean
   readonly blockingRegression: boolean
-  /** The explicit three-way verdict behind the exit code (0 pass / 1 blocked / 3 inconclusive). */
-  readonly verdict: 'pass' | 'blocked' | 'inconclusive'
   readonly errors: string[]
   readonly totalCases: number
   readonly mOldCount: number
@@ -479,52 +463,31 @@ export function flipSignificance(oldCase: EvalRunCaseLike, cand: EvalRunCaseLike
  * Compare two eval runs with strict `caseId` alignment, conditional NFR (`M_old = 1`),
  * core negative-flip blocking, and retry-masking gap warnings.
  */
-function blockedComparison(errors: string[], totalCases: number): EvalComparison {
-  return {
-    ok: false,
-    blockingRegression: true,
-    verdict: 'blocked',
-    errors,
-    totalCases,
-    mOldCount: 0,
-    negativeFlips: [],
-    coreNegativeFlips: [],
-    inconclusiveFlips: [],
-    conditionalNfr: null,
-    retryMaskingWarnings: [],
-    metamorphDivergence: [],
-  }
-}
-
 export function compareEvalRuns(baseline: EvalRunInput, candidate: EvalRunInput): EvalComparison {
   const baseCases = baseline.cases ?? []
   const candCases = candidate.cases ?? []
-  const duplicates = (cases: readonly EvalRunCaseLike[]): string[] => {
-    const seen = new Set<string>()
-    const dup = new Set<string>()
-    for (const item of cases) {
-      if (seen.has(item.caseId)) dup.add(item.caseId)
-      seen.add(item.caseId)
-    }
-    return [...dup].sort()
-  }
-  const duplicateIds = [...new Set([...duplicates(baseCases), ...duplicates(candCases)])].sort()
-  if (duplicateIds.length > 0) {
-    return blockedComparison([`duplicate caseId row(s): ${duplicateIds.join(', ')}`], baseCases.length)
-  }
-  if (baseCases.length === 0 && candCases.length === 0) {
-    return blockedComparison(['eval report has no cases'], 0)
-  }
   const baseMap = new Map<string, EvalRunCaseLike>(baseCases.map((c): [string, EvalRunCaseLike] => [c.caseId, c]))
   const candMap = new Map<string, EvalRunCaseLike>(candCases.map((c): [string, EvalRunCaseLike] => [c.caseId, c]))
 
   const missingInCandidate = [...baseMap.keys()].filter(id => !candMap.has(id)).sort()
   const extraInCandidate = [...candMap.keys()].filter(id => !baseMap.has(id)).sort()
   if (missingInCandidate.length > 0 || extraInCandidate.length > 0) {
-    return blockedComparison([
-      ...(missingInCandidate.length > 0 ? [`caseId set mismatch: missing in candidate [${missingInCandidate.join(', ')}]`] : []),
-      ...(extraInCandidate.length > 0 ? [`caseId set mismatch: extra in candidate [${extraInCandidate.join(', ')}]`] : []),
-    ], baseCases.length)
+    return {
+      ok: false,
+      blockingRegression: true,
+      errors: [
+        ...(missingInCandidate.length > 0 ? [`caseId set mismatch: missing in candidate [${missingInCandidate.join(', ')}]`] : []),
+        ...(extraInCandidate.length > 0 ? [`caseId set mismatch: extra in candidate [${extraInCandidate.join(', ')}]`] : []),
+      ],
+      totalCases: baseCases.length,
+      mOldCount: 0,
+      negativeFlips: [],
+      coreNegativeFlips: [],
+      inconclusiveFlips: [],
+      conditionalNfr: null,
+      retryMaskingWarnings: [],
+      metamorphDivergence: [],
+    }
   }
 
   // Conditional NFR strictly conditions on M_old = 1 (cases passing reliably in baseline)
@@ -616,7 +579,6 @@ export function compareEvalRuns(baseline: EvalRunInput, candidate: EvalRunInput)
   return {
     ok: !blockingRegression,
     blockingRegression,
-    verdict: blockingRegression ? 'blocked' : inconclusiveFlips.length > 0 ? 'inconclusive' : 'pass',
     errors,
     totalCases: baseCases.length,
     mOldCount: mOld.length,
```

## 修复关联

- `probes/eval/stats.ts`（`compareEvalRuns`）
- `probes/eval/run.ts`（`--case` 可重复、未去重）
- 来源：Round 8 eval-stats hunter。
- fix change: `round8-eval-report-truth`
- 回归: `tests/checks/eval/round8-eval-report-truth.test.ts`
