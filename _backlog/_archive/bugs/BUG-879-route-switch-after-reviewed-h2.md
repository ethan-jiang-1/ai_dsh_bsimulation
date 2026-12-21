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
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-879-route-switch-after-reviewed-h2 RED then GREEN
---

# BUG-879: review_route switch to candidates after an H2 recorded at reviewed leaves that H2 in force and decision_review closes without a validated H2

## 症状

decision_review 走 `reviewed → review_route finalize → candidate_disposition adopt（candidate=none） → candidate_selection select C1 → review_route candidates → advance candidates → PEV-C → advance validated → FINAL+brief → advance closed`，全部 exit 0。最终：

```text
latest H2 row = DEC-004 phase=reviewed option=adopt candidate=none
validated-phase H2 exists = false
advance closed = 0   final phase=closed/closed_unpublished
```

checkBrief/checkFinal 均绿：用一条在 reviewed 录下、早于 validation 且不指向候选的 H2 关闭了 decision_review。违反 run/protocol「Candidate decisions are finite and name a real candidate … H2 selection SHALL … name an existing candidate in the case's comparison set」与代码自己的 dispositionPhaseRejection 注释（reviewed 的 H2 会让 gates 把未验证候选当已决定）。

## 根因

candidate_disposition 的 reviewed-vs-validated 限制只在**写入时**（`dispositionPhaseRejection`）检查；H2 之后仍可再次追加 `review_route candidates`，没有「有 H2 后禁止改路由」的守卫。`checkFinal` / `hasDecisionTypeAt` 又只取 `latestDecision(candidate_disposition, ['reviewed','validated'])`，不核对当前 route、不核对 H2 是否晚于当前 comparison set。

## 复现

`pnpm exec tsx runtime/round2-hunt/state-sequence/poc-route-switch-h2.ts`

## 本该红的检查

`h2-no-candidate.e2e` 只覆盖没有 H2 的 route switch；comparison-round 只覆盖 validated 的 H2。没有「H2 之后切路由」的序列，也没有「latest disposition 必须属于当前 route / 晚于当前 comparison set」的重新推导断言。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/state-sequence-invariants.spec.ts` :: `a reviewed H2 does not validate a later candidate comparison set`
- 必须保持：正常 reviewed→finalize 或 candidates→validated→H2 的路径。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a reviewed H2 does not validate a later candidate comparison set" tests/lib/run/state-sequence-invariants.spec.ts` -> review_route candidates must not supersede a reviewed H2 (status 0 !== 2)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-879-route-switch-after-reviewed-h2` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/decisions.ts a/packages/bizsim-pack/src/lib/decisions.ts
index 60846427..45019e63 100644
--- b/packages/bizsim-pack/src/lib/decisions.ts
+++ a/packages/bizsim-pack/src/lib/decisions.ts
@@ -115,50 +115,10 @@ export function decisionRows(runDir: string): DecisionRow[] {
   return parseDecisionRows(files.read(file))
 }
 
-/**
- * True when an H2 row still belongs to the current review route and comparison
- * set. On the candidates route an H2 is recorded after validation and after the
- * newest comparison set; an H2 recorded at reviewed on the finalize route does
- * not carry over a later route switch (BUG-879).
- */
-function dispositionInForce(rows: readonly DecisionRow[], row: DecisionRow): boolean {
-  let route: string | null = null
-  let setIndex = -1
-  for (let index = 0; index < rows.length; index += 1) {
-    const entry = rows[index]
-    if (!entry) continue
-    if (entry.type === 'review_route') route = entry.option
-    if (entry.type === 'candidate_selection' && entry.option === 'select' && entry.candidate !== 'none') setIndex = index
-  }
-  if (route === 'stop') return false
-  if (route !== 'candidates') return true
-  if (row.phase !== 'validated') return false
-  const rowIndex = rows.indexOf(row)
-  if (setIndex < 0 || rowIndex < setIndex) return false
-  const members = (rows[setIndex]?.candidate ?? '').split(',').map(id => id.trim()).filter(Boolean)
-  return members.includes(row.candidate)
-}
-
 /** Latest row of one type, optionally restricted to the row's phase. */
 export function latestDecision(runDir: string, type: string, phases: readonly string[] | null = null): DecisionRow | null {
-  const rows = decisionRows(runDir)
-  const latest = rows.filter(row => row.type === type && (!phases || phases.includes(row.phase))).at(-1) ?? null
-  if (latest && type === 'candidate_disposition' && !dispositionInForce(rows, latest)) return null
-  return latest
-}
-
-/**
- * Why the recorded H2 is not in force for the current review route and
- * comparison set, or null when there is no H2 or it is current.
- */
-export function candidateDispositionProblem(runDir: string): string | null {
-  const rows = decisionRows(runDir)
-  let latest: DecisionRow | null = null
-  for (const row of rows) {
-    if (row.type === 'candidate_disposition' && (row.phase === 'reviewed' || row.phase === 'validated')) latest = row
-  }
-  if (latest === null || dispositionInForce(rows, latest)) return null
-  return `candidate_disposition (H2) ${latest.id} recorded at ${latest.phase} is not in force for the current review route and comparison set; record H2 after validation for the comparison set`
+  const rows = decisionRows(runDir).filter(row => row.type === type && (!phases || phases.includes(row.phase)))
+  return rows.at(-1) ?? null
 }
 
 /** Read one `key=value` token from a decision note without partial key-suffix matches. */
@@ -184,7 +144,6 @@ export function comparisonSet(runDir: string): string[] | null {
 
 /** True when a row of `type` was recorded at one of `phases` (the row's node). */
 export function hasDecisionTypeAt(runDir: string, type: string, phases: readonly string[]): boolean {
-  if (type === 'candidate_disposition') return latestDecision(runDir, type, phases) !== null
   return decisionRows(runDir).some(row => row.type === type && phases.includes(row.phase))
 }
 
@@ -253,20 +212,6 @@ function dispositionPhaseRejection(
   return null
 }
 
-/**
- * An H2 in force belongs to the route that produced it: switching to the
- * candidates route afterwards would leave a reviewed H2 (which names no
- * candidate and predates validation) as the disposition of a new comparison
- * set (BUG-879). Recording the closing finalize route after a quick_review H2
- * stays allowed.
- */
-function reviewRouteRejection(runDir: string | null, type: string, option: string): string | null {
-  if (type !== 'review_route' || option !== 'candidates' || runDir === null) return null
-  const disposition = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])
-  if (disposition === null) return null
-  return `review_route candidates cannot supersede candidate_disposition ${disposition.id} (${disposition.option}) already in force; record H2 after validation for the comparison set`
-}
-
 /**
  * The one owner of "may this decision be recorded?": the state writer's gate
  * order, shared with every read-only consumer so none of them re-derives it.
@@ -299,7 +244,5 @@ export function decisionRejection(
       return 'no confirmed comparison set to reconfirm at candidates'
     }
   }
-  const routeRejection = reviewRouteRejection(runDir, type, option)
-  if (routeRejection) return routeRejection
   return dispositionPhaseRejection(runDir, state, type, options.route)
 }
diff --git b/packages/bizsim-pack/src/lib/gates/brief.ts a/packages/bizsim-pack/src/lib/gates/brief.ts
index c227cf81..83c62b3e 100644
--- b/packages/bizsim-pack/src/lib/gates/brief.ts
+++ a/packages/bizsim-pack/src/lib/gates/brief.ts
@@ -14,7 +14,7 @@ import {
 } from '../brief.ts'
 import { adoptionGuardsRejection } from '../brief-core.ts'
 import { GrammarError, isPlaceholderText } from '../document.ts'
-import { candidateDispositionProblem, decisionRows } from '../decisions.ts'
+import { decisionRows } from '../decisions.ts'
 import { asText, errorMessageOf } from '../value.ts'
 import { V9_FINAL_SECTIONS } from './final.ts'
 import type { GateCheckResult } from './read-state.ts'
@@ -118,8 +118,6 @@ function checkBriefInner(runDir: string): GateCheckResult {
   }
   const guardRejection = adoptionGuardsRejection(runDir, state)
   if (guardRejection) errors.push(guardRejection)
-  const dispositionProblem = candidateDispositionProblem(runDir)
-  if (dispositionProblem) errors.push(dispositionProblem)
 
   const digest = status.digest ?? ''
   const expectedBody = readRegion(renderBriefText(status.brief, digest))?.body ?? null
diff --git b/packages/bizsim-pack/src/lib/gates/final.ts a/packages/bizsim-pack/src/lib/gates/final.ts
index f0484f8c..e1c1ae77 100644
--- b/packages/bizsim-pack/src/lib/gates/final.ts
+++ a/packages/bizsim-pack/src/lib/gates/final.ts
@@ -1,6 +1,5 @@
 import path from 'node:path'
 import { decisionRows, hasDecisionTypeAt, latestDecision } from '../ledger.ts'
-import { candidateDispositionProblem } from '../decisions.ts'
 import { caseFiles, finalFile, isArtifactReadError, readJsonObject, type CaseFilesHandle } from '../read.ts'
 import { hasSectionContent, sectionBody, sectionTable, topHeaderValue } from '../md.ts'
 import { stateSchemaVersion } from '../compat.ts'
@@ -294,7 +293,6 @@ function checkFinalInner(runDir: string): GateCheckResult {
     }
   }
   const disposition = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])
-  errors.push(...dispositionPresenceErrors(runDir))
 
   if (v5) {
     checkFinalOutcome(text, disposition, errors)
@@ -330,17 +328,10 @@ function checkFinalInner(runDir: string): GateCheckResult {
   else if (!hasSectionContent(text, 'Open gaps') || isPlaceholderText(openGaps)) {
     errors.push('FINAL Open gaps is empty; disclose a gap or write "none"')
   }
-  return { ok: errors.length === 0, errors }
-}
-
-/** One owner for "an in-force H2 exists": the route problem wins over the generic missing row. */
-function dispositionPresenceErrors(runDir: string): string[] {
-  const problem = candidateDispositionProblem(runDir)
-  if (problem) return [problem]
   if (!hasDecisionTypeAt(runDir, 'candidate_disposition', ['reviewed', 'validated'])) {
-    return ['decisions/DECISIONS.md has no candidate_disposition (H2) row recorded at reviewed or validated']
+    errors.push('decisions/DECISIONS.md has no candidate_disposition (H2) row recorded at reviewed or validated')
   }
-  return []
+  return { ok: errors.length === 0, errors }
 }
 
 /** Validate `deliverables/FINAL.md` structure, brief digest binding, evidence map, and H2 record. */
```

## 修复关联

- `packages/bizsim-pack/src/lib/decisions.ts`（`dispositionPhaseRejection` / `latestDecision`）
- `packages/bizsim-pack/src/lib/gates/final.ts` / `brief.ts`
- `packages/bizsim-pack/src/lib/ledger.ts`（appendDecision）
- 契约：`openspec/specs/run/protocol/spec.md`
