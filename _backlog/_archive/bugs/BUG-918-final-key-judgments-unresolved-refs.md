---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-918-final-key-judgments-unresolved-refs RED then GREEN
---

# BUG-918: checkFinal resolves B-*/DEC-*/SRC-* and evidence files only inside ## Evidence map; ## Key judgments may cite anything

## 症状

openspec/specs/artifacts/decision-brief/spec.md — "Every `D-*` in the source map and `## Key judgments` SHALL exist and be `accepted`/`revised`; every `DEC-*` SHALL exist; every `B-*` SHALL resolve in `basis/basis.json`; every `SRC-*` in `basis/sources.json`; and every named evidence file SHALL exist inside the case."

A FINAL whose `## Key judgments` cites `B-999`, `DEC-999`, `SRC-999` or names `deliverables/missing-evidence.md` returns `{ok:true, errors:[]}`. Even inside the Evidence map a named `deliverables/missing-evidence.pdf` is never checked for existence (EVIDENCE_EXT suffix allowlist). Observed `[unknown B-*] final.ok=true brief.ok=true`, same for DEC/SRC/missing .md and .pdf; evidence-map missing .md is caught, .pdf is not.

## 根因

`checkFinal` calls `checkDids` on `## Key judgments` (final.ts L302-306) but never applies the other resolution predicates there — `referenceErrors` is invoked only per row of the `## Evidence map` table (final.ts L149-181). `extractEvidenceFiles` gates on the fixed suffix list `EVIDENCE_EXT = /\.(?:md|json|jsonl|csv|txt|ya?ml|png|svg|tgz)$/i` (final.ts L103).

## 复现

`pnpm exec tsx runtime/round3-hunt/grammar-owner-pair/poc-final-keyjudgments-refs.ts`

## 本该红的检查

`tests/lib/gates/did-settlement.e2e.ts` only asserts D-* resolution for Key judgments and DEC-*/evidence resolution for the Evidence map table. Missing: a FINAL-wide reference witness and a negative for a named file with a non-allowlisted extension (.pdf, .xlsx, .html, …).

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/gates/did-settlement.e2e.ts :: every B-*/DEC-*/SRC-* and named evidence file in FINAL sections resolves
- 必须保持：Existing D-* and Evidence-map resolution errors stay red; valid FINAL stays green.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "every B-*/DEC-*/SRC-* and named evidence file in FINAL sections resolves" tests/lib/gates/did-settlement.e2e.ts` -> unknown basis id must fail final (true !== false)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-918` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/lib/gates/final.ts a/packages/bizsim-pack/src/lib/gates/final.ts
index 890a17e0..f0484f8c 100644
--- b/packages/bizsim-pack/src/lib/gates/final.ts
+++ a/packages/bizsim-pack/src/lib/gates/final.ts
@@ -7,7 +7,7 @@ import { stateSchemaVersion } from '../compat.ts'
 import { readState, type RunState } from '../state.ts'
 import { briefDigest, readBrief, readRegion, regionDigest, renderBriefText, type DecisionBrief } from '../brief.ts'
 import { adoptionGuardsRejection } from '../brief-core.ts'
-import { GrammarError, isPlaceholderBlock, isPlaceholderText, parseDocument, registerColumn, registerRows, registerTable, unfencedText } from '../document.ts'
+import { GrammarError, isPlaceholderText, parseDocument, registerColumn, registerRows, registerTable, unfencedText } from '../document.ts'
 import { asText, errorMessageOf, isRecord } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
 
@@ -101,7 +101,6 @@ function sourceIds(runDir: string): Set<string> {
 }
 
 const EVIDENCE_EXT = /\.(?:md|json|jsonl|csv|txt|ya?ml|png|svg|tgz)$/i
-const EVIDENCE_PATH_EXT = /\.[A-Za-z][A-Za-z0-9]{0,7}$/
 const EVIDENCE_DELIMS = /[\s`|,;:!?()[\]{}<>"'、，；：。！？（）【】《》“”‘’]+/u
 const EVIDENCE_URL = /https?:\/\/[^\s,;:()[\]{}<>"'、，；：（）【】《》“”‘’]+/gu
 
@@ -110,10 +109,7 @@ function extractEvidenceFiles(cell: unknown): string[] {
   const files = new Set<string>()
   for (const raw of cleaned.split(EVIDENCE_DELIMS)) {
     const token = raw.replace(/\.+$/g, '')
-    if (!token) continue
-    // Any case-relative path is a named evidence file, whatever its extension:
-    // a fixed suffix allowlist let a missing .pdf/.xlsx/.html token pass (BUG-918).
-    if (!EVIDENCE_EXT.test(token) && !(token.includes('/') && EVIDENCE_PATH_EXT.test(token))) continue
+    if (!token || !EVIDENCE_EXT.test(token)) continue
     // Separate CJK prose directly glued before an ASCII relative path (e.g. "见basis/BASIS.md").
     const cjkPrefixAsciiPath = /^[\u3400-\u9fff\uf900-\ufaff]+([A-Za-z0-9_.-]+\/[^\s]+)$/.exec(token)
     files.add(cjkPrefixAsciiPath?.[1] ? cjkPrefixAsciiPath[1] : token)
@@ -121,37 +117,36 @@ function extractEvidenceFiles(cell: unknown): string[] {
   return [...files]
 }
 
-/** Every B-*, SRC-*, DEC-*, and named evidence file in a FINAL text resolves in the case. */
-function referenceErrors(runDir: string, text: string): string[] {
+/** A source-map row's basis ids, source ids, and named evidence files resolve in the case. */
+function referenceErrors(runDir: string, cells: readonly string[], columns: readonly number[], claim: string): string[] {
   const files = caseFiles(runDir)
   const errors: string[] = []
   const basis = basisIds(runDir)
   const sources = sourceIds(runDir)
-  for (const ref of new Set([...text.matchAll(/B-\d+/g)].map(match => match[0]))) {
-    if (!basis.has(ref)) errors.push(`FINAL cites ${ref}, which is not in basis/basis.json`)
+  const basisCell = cells[columns[1] ?? -1] ?? ''
+  const evidenceCell = cells[columns[4] ?? -1] ?? ''
+  for (const ref of new Set([...basisCell.matchAll(/B-\d+/g)].map(match => match[0]))) {
+    if (!basis.has(ref)) errors.push(`FINAL source map ${claim} cites ${ref}, which is not in basis/basis.json`)
   }
-  for (const ref of new Set([...text.matchAll(/SRC-\d+/g)].map(match => match[0]))) {
-    if (!sources.has(ref)) errors.push(`FINAL cites ${ref}, which is not in basis/sources.json`)
+  for (const ref of new Set([...evidenceCell.matchAll(/SRC-\d+/g)].map(match => match[0]))) {
+    if (!sources.has(ref)) errors.push(`FINAL source map ${claim} cites ${ref}, which is not in basis/sources.json`)
   }
-  for (const ref of new Set([...text.matchAll(/DEC-\d+/g)].map(match => match[0]))) {
-    if (!decisionExists(runDir, ref)) errors.push(`FINAL cites ${ref}, which is not in decisions/DECISIONS.md`)
-  }
-  for (const file of extractEvidenceFiles(text)) {
+  for (const file of extractEvidenceFiles(evidenceCell)) {
     // `path.join(runDir, '/etc/hosts.md')` re-anchors the absolute fragment under
     // the case, so a same-named decoy passed while a real absolute path was
     // reported missing. The record is case-relative (BUG-761).
     if (path.isAbsolute(file)) {
-      errors.push(`FINAL names evidence ${file}, which is not case-relative`)
+      errors.push(`FINAL source map ${claim} names evidence ${file}, which is not case-relative`)
       continue
     }
     if (!files.exists(path.join(runDir, file))) {
-      errors.push(`FINAL names evidence ${file}, which does not exist in the case`)
+      errors.push(`FINAL source map ${claim} names evidence ${file}, which does not exist in the case`)
     }
   }
   return errors
 }
 
-function checkSourceMap(text: string, statuses: ReadonlyMap<string, string>, errors: string[]): void {
+function checkSourceMap(runDir: string, text: string, statuses: ReadonlyMap<string, string>, errors: string[]): void {
   const table = sectionTable(text, 'Evidence map')
   if (!table) {
     errors.push('FINAL Evidence map needs a source-map table (claim | basis | judgment | decision | evidence)')
@@ -169,29 +164,22 @@ function checkSourceMap(text: string, statuses: ReadonlyMap<string, string>, err
   }
   const c0 = columns[0] ?? -1
   const c2 = columns[2] ?? -1
+  const c3 = columns[3] ?? -1
   for (const cells of rows) {
     const claim = cells[c0] ?? ''
     if (!claim) errors.push('FINAL Evidence map row has no claim')
-    else if (isPlaceholderText(claim)) errors.push(`FINAL Evidence map row claim "${claim}" is a placeholder`)
     if (cells.slice(1).every(cell => !cell.trim())) {
       errors.push(`FINAL Evidence map row "${claim || '?'}" names no basis, judgment, decision, or evidence`)
     }
     const dids = [...new Set([...(cells[c2] ?? '').matchAll(/D-\d+/g)].map(match => match[0]))]
     checkDids(dids, statuses, errors, `FINAL source map ${claim || '?'}`)
+    for (const id of [...new Set([...(cells[c3] ?? '').matchAll(/DEC-\d+/g)].map(match => match[0]))]) {
+      if (!decisionExists(runDir, id)) errors.push(`FINAL source map cites ${id}, which is not in decisions/DECISIONS.md`)
+    }
+    errors.push(...referenceErrors(runDir, cells, columns, claim || '?'))
   }
 }
 
-/** Evidence-map claim cells that are placeholders; shared by the final and brief gates. */
-export function evidenceMapPlaceholderClaims(text: string): string[] {
-  const table = sectionTable(text, 'Evidence map')
-  if (!table) return []
-  const claimIndex = table.headers.indexOf('claim')
-  if (claimIndex < 0) return []
-  return table.data
-    .map(cells => (cells[claimIndex] ?? '').trim())
-    .filter(claim => claim !== '' && isPlaceholderText(claim))
-}
-
 type ReadFinalResult =
   | { readonly error: string; readonly text?: undefined }
   | { readonly error?: undefined; readonly text: string }
@@ -316,8 +304,7 @@ function checkFinalInner(runDir: string): GateCheckResult {
       const refs = [...new Set([...keyJudgments.matchAll(/D-\d+/g)].map(match => match[0]))]
       checkDids(refs, statuses, errors, 'FINAL Key judgments')
     }
-    checkSourceMap(text, statuses, errors)
-    errors.push(...referenceErrors(runDir, unfenced))
+    checkSourceMap(runDir, text, statuses, errors)
   } else {
     const evidenceMap = sectionBody(text, 'Evidence map')
     if (evidenceMap === null) {
@@ -340,7 +327,7 @@ function checkFinalInner(runDir: string): GateCheckResult {
   }
   const openGaps = sectionBody(text, 'Open gaps')
   if (openGaps === null) errors.push('FINAL missing section: Open gaps')
-  else if (!hasSectionContent(text, 'Open gaps') || isPlaceholderBlock(openGaps)) {
+  else if (!hasSectionContent(text, 'Open gaps') || isPlaceholderText(openGaps)) {
     errors.push('FINAL Open gaps is empty; disclose a gap or write "none"')
   }
   return { ok: errors.length === 0, errors }
````

## 修复关联

- `packages/bizsim-pack/src/lib/gates/final.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

