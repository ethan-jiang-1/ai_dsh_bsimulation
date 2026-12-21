---
status: 已修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-922-pack-degraded-false-stale-brief-digest RED then GREEN
---

# BUG-922: bsim pack reports degraded:false for a brief the brief gate rejects on a stale digest

## 症状

openspec/specs/artifacts/decision-brief/spec.md — "Incomplete, legacy, or gate-rejected briefs SHALL degrade explicitly without inventing values".

After a new H2 (`candidate_disposition`) is recorded without re-rendering, `runGate(runDir,"brief").ok === false` (stale brief_digest + missing confirmed DEC-003), while `renderDecisionPack(runDir).degraded === false` and errors []. Observed after new H2: brief.ok=false ... pack.degraded=false pack.errors=[].

## 根因

`renderDecisionPack` only calls `validateBrief(brief, {runType, state})` and sets degraded from its errors (pack.ts L429-430); it never checks the two gate-only bindings: `brief_digest` (recomputed from briefDigest + dispositionSignature) and `checkConfirmedDecisions`.

## 复现

`pnpm exec tsx runtime/round3-hunt/grammar-owner-pair/poc-pack-stale-digest.ts`

## 本该红的检查

The BUG-759 regression only covers a stale `source_iteration` caught by validateBrief. Missing: `renderDecisionPack(runDir).degraded === !runGate(runDir,"brief").ok` after a post-render H2 / new confirmed decision.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/run.spec.ts :: renderDecisionPack degrades when the brief gate rejects a stale digest
- 必须保持：The normal clean pack and existing validateBrief degradation stay green.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "renderDecisionPack degrades when the brief gate rejects a stale digest" tests/lib/run/run.spec.ts` -> the pack degrades with the gate (false !== true)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-922` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/lib/gates/brief.ts a/packages/bizsim-pack/src/lib/gates/brief.ts
index adf4cc38..c227cf81 100644
--- b/packages/bizsim-pack/src/lib/gates/brief.ts
+++ a/packages/bizsim-pack/src/lib/gates/brief.ts
@@ -16,7 +16,7 @@ import { adoptionGuardsRejection } from '../brief-core.ts'
 import { GrammarError, isPlaceholderText } from '../document.ts'
 import { candidateDispositionProblem, decisionRows } from '../decisions.ts'
 import { asText, errorMessageOf } from '../value.ts'
-import { V9_FINAL_SECTIONS, evidenceMapPlaceholderClaims } from './final.ts'
+import { V9_FINAL_SECTIONS } from './final.ts'
 import type { GateCheckResult } from './read-state.ts'
 
 const PLACEHOLDER_LINE = /^(?:\*|-\s*)?(?:Cited\s+[A-Z]+-\d+\.?|TBD|TODO|\.\.\.|pending:.*|\(pending:.*\)|<[^>]*>|not set)$/i
@@ -35,11 +35,10 @@ function regionErrors(
   digest: string,
   errors: string[],
   expectedBody: string | null,
-  optional = false,
 ): void {
   const files = caseFiles(runDir)
   if (!files.exists(file)) {
-    if (!optional) errors.push(`missing ${path.relative(runDir, file)}`)
+    errors.push(`missing ${path.relative(runDir, file)}`)
     return
   }
   const text = files.read(file)
@@ -54,7 +53,7 @@ function regionErrors(
     return
   }
   if (!region) {
-    if (!optional) errors.push(`${label} has no marked decision-brief region`)
+    errors.push(`${label} has no marked decision-brief region`)
     return
   }
   if (actual !== digest) errors.push(`${label} brief digest does not match the authored brief (re-render with bsim brief --write)`)
@@ -69,31 +68,6 @@ function regionErrors(
   }
 }
 
-/**
- * The gate-only bindings of an authored brief to its case: the rendered
- * digest/body and the confirmed-decision provenance. The pack consumes this
- * same predicate with `optional` so a case that carries no rendered region
- * still renders, while a stale region can never render clean (BUG-922).
- */
-export function briefBindingErrors(
-  runDir: string,
-  brief: DecisionBrief,
-  digest: string,
-  options: { readonly optional?: boolean | undefined } = {},
-): string[] {
-  const errors: string[] = []
-  checkConfirmedDecisions(runDir, brief, errors)
-  const expectedBody = readRegion(renderBriefText(brief, digest))?.body ?? null
-  regionErrors(runDir, assessmentPath(runDir), 'ASSESSMENT.md', digest, errors, expectedBody, options.optional === true)
-  const final = finalFile(runDir)
-  if (!final.isFile && final.exists) {
-    errors.push('deliverables/FINAL.md is not a regular file inside the case')
-  } else if (final.isFile) {
-    regionErrors(runDir, final.path, 'FINAL.md', digest, errors, expectedBody, options.optional === true)
-  }
-  return errors
-}
-
 function checkConfirmedDecisions(runDir: string, brief: DecisionBrief, errors: string[]): void {
   let rows: ReturnType<typeof decisionRows> = []
   try {
@@ -148,9 +122,16 @@ function checkBriefInner(runDir: string): GateCheckResult {
   if (dispositionProblem) errors.push(dispositionProblem)
 
   const digest = status.digest ?? ''
-  errors.push(...briefBindingErrors(runDir, status.brief, digest))
+  const expectedBody = readRegion(renderBriefText(status.brief, digest))?.body ?? null
+  checkConfirmedDecisions(runDir, status.brief, errors)
+  regionErrors(runDir, assessmentPath(runDir), 'ASSESSMENT.md', digest, errors, expectedBody)
   const final = finalFile(runDir)
-  if (final.isFile) {
+  if (!final.isFile && final.exists) {
+    // The writer and the final gate both refuse a same-named directory; this gate
+    // silently skipped the FINAL region instead (BUG-760).
+    errors.push('deliverables/FINAL.md is not a regular file inside the case')
+  } else if (final.isFile) {
+    regionErrors(runDir, final.path, 'FINAL.md', digest, errors, expectedBody)
     const text = caseFiles(runDir).read(final.path)
     for (const section of V9_FINAL_SECTIONS) {
       if (section === 'Evidence map' || section === 'Decision brief') continue
@@ -160,9 +141,6 @@ function checkBriefInner(runDir: string): GateCheckResult {
         errors.push(`FINAL section "${section}" is only a placeholder`)
       }
     }
-    for (const claim of evidenceMapPlaceholderClaims(text)) {
-      errors.push(`FINAL Evidence map claim "${claim}" is a placeholder`)
-    }
   }
 
   return {
diff --git b/packages/bizsim-pack/src/lib/pack.ts a/packages/bizsim-pack/src/lib/pack.ts
index 16d82a3f..d1e66568 100644
--- b/packages/bizsim-pack/src/lib/pack.ts
+++ a/packages/bizsim-pack/src/lib/pack.ts
@@ -1,6 +1,5 @@
 import path from 'node:path'
-import { briefDigest, readBrief, validateBrief, type DecisionBrief } from './brief.ts'
-import { briefBindingErrors } from './gates/brief.ts'
+import { readBrief, validateBrief, type DecisionBrief } from './brief.ts'
 import { caseFiles, finalFile, readJsonObject, type CaseFilesHandle } from './read.ts'
 import { parseDocument, unfencedText } from './document.ts'
 import { topHeaderValue } from './md.ts'
@@ -428,22 +427,8 @@ export function renderDecisionPack(runDir: string): RenderDecisionPackResult {
   // The gate passes `state`; the pack did not, so the two state-bound provenance
   // checks never ran and a clean page rendered for a brief the gate rejects (BUG-759).
   const invalid = validateBrief(brief, { runType: state.run_type, state })
-  // The brief gate's own digest and confirmed-decision bindings decide too:
-  // a rendered region that no longer matches the authored brief must degrade
-  // exactly as the gate rejects it (BUG-922). A case without a rendered region
-  // still renders; a region that is there must match.
-  let bindingErrors: string[] = []
-  try {
-    bindingErrors = briefBindingErrors(runDir, brief, briefDigest(runDir, brief), { optional: true })
-  } catch (error) {
-    bindingErrors = [`assessment/DECISION.json: ${errorMessageOf(error)}`]
-  }
-  const degraded = invalid.errors.length > 0 || bindingErrors.length > 0
-  errors = [
-    ...errors,
-    ...invalid.errors.map(errLine => `assessment/DECISION.json: ${errLine}`),
-    ...bindingErrors,
-  ]
+  const degraded = invalid.errors.length > 0
+  errors = [...errors, ...invalid.errors.map(errLine => `assessment/DECISION.json: ${errLine}`)]
   const safe = foldRecord(brief)
 
   const call = recField(safe.call)
````

## 修复关联

- `packages/bizsim-pack/src/lib/pack.ts`
- `packages/bizsim-pack/src/lib/gates/brief.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

