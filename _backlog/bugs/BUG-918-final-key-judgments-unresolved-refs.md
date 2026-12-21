---
status: 已落修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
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
diff --git b/packages/bizsim-pack/src/lib/gates/pev.ts a/packages/bizsim-pack/src/lib/gates/pev.ts
index 444309c0..77a2c156 100644
--- b/packages/bizsim-pack/src/lib/gates/pev.ts
+++ a/packages/bizsim-pack/src/lib/gates/pev.ts
@@ -495,21 +495,6 @@ function comparisonRoundOf(state: RunState): number {
   return typeof state.comparison_round === 'number' && Number.isInteger(state.comparison_round) ? state.comparison_round : 0
 }
 
-/** The candidate-lane requirement a decision_review carries at candidates, validated, or closed. */
-function candidateLaneRequirementErrors(
-  state: RunState,
-  setMembers: readonly string[] | null,
-  active: string | null,
-  candidateLanes: number,
-): string[] {
-  if (state.run_type !== 'decision_review' || candidateLanes !== 0) return []
-  if (state.phase !== 'candidates' && state.phase !== 'validated' && state.phase !== 'closed') return []
-  if (setMembers) return [`decision_review at ${state.phase} needs a current-round PEV-C lane for every confirmed set member`]
-  if (active) return [`decision_review at ${state.phase} needs a candidate PEV-C lane (${CANDIDATE_PEV_PATH})`]
-  if (state.phase === 'candidates') return ['decision_review at candidates needs an active candidate; select one first']
-  return []
-}
-
 /** Validate assessment and candidate PEV-A / PEV-C lanes, hooks, verdicts, and validator independence. */
 export const checkPev = withGateData(function checkPev(runDir: string): GateCheckResult {
   const files = caseFiles(runDir)
@@ -647,7 +632,13 @@ export const checkPev = withGateData(function checkPev(runDir: string): GateChec
     if (errors.length === 0 && state.run_type === 'quick_review') return { ok: true, errors, note: 'quick_review: no PEV lane required' }
     errors.push('no PEV lane with iter-* (expected PEV-A or PEV-C)')
   }
-  errors.push(...candidateLaneRequirementErrors(state, setMembers, active, candidateLanes))
+  if (state.run_type === 'decision_review' && state.phase === 'candidates' && candidateLanes === 0) {
+    errors.push(setMembers
+      ? 'decision_review at candidates needs a current-round PEV-C lane for every confirmed set member'
+      : active
+        ? `decision_review at candidates needs a candidate PEV-C lane (${CANDIDATE_PEV_PATH})`
+        : 'decision_review at candidates needs an active candidate; select one first')
+  }
   const allNotes = [...new Set(notes)]
   if (superseded.length > 0) allNotes.push(`superseded candidate lanes ignored: ${superseded.join(', ')}`)
   return {
diff --git b/packages/bizsim-pack/src/lib/gates/sources.ts a/packages/bizsim-pack/src/lib/gates/sources.ts
index 84516cdf..ce236159 100644
--- b/packages/bizsim-pack/src/lib/gates/sources.ts
+++ a/packages/bizsim-pack/src/lib/gates/sources.ts
@@ -10,23 +10,18 @@ import { readVersionedGateState, type GateCheckResult } from './read-state.ts'
 const KINDS = ['bp', 'local_file', 'url', 'human_statement', 'model_inference', 'tool_output']
 const READINESS = ['evidence_ready', 'reference_only', 'missing', 'stale']
 const SENSITIVITY = ['public', 'internal', 'restricted', 'secret']
-/** Reverse the research table-cell escapes (backslash, pipe, backtick, comment, CR/LF). */
+/** Reverse escapeMdCell's backslash, pipe, and backtick escapes for comparison. */
 function unescapeMdCell(text: string): string {
   let out = ''
   for (let index = 0; index < text.length; index += 1) {
     const ch = text[index] ?? ''
     if (ch === '\\' && index + 1 < text.length) {
       const next = text[index + 1] ?? ''
-      if (next === '\\' || next === '|' || next === '`' || next === '!' || next === '>') {
+      if (next === '\\' || next === '|' || next === '`') {
         out += next
         index += 1
         continue
       }
-      if (next === 'n' || next === 'r') {
-        out += next === 'n' ? '\n' : '\r'
-        index += 1
-        continue
-      }
     }
     out += ch
   }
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
diff --git b/packages/bizsim-pack/src/lib/research.ts a/packages/bizsim-pack/src/lib/research.ts
index 0af81782..b425ed93 100644
--- b/packages/bizsim-pack/src/lib/research.ts
+++ a/packages/bizsim-pack/src/lib/research.ts
@@ -78,27 +78,8 @@ function jsonText(data: unknown): string {
   return `${JSON.stringify(data, null, 2)}\n`
 }
 
-/**
- * The shared table-cell escape. Comment delimiters are broken inside the token
- * (`<\!--`, `--\>`) so the artifact grammar never reads a source cell as an
- * HTML comment (G21); the Sources gate reverses these escapes for comparison.
- */
-function escapeMdCellBody(value: unknown): string {
-  return asText(value)
-    .replaceAll('\\', '\\\\')
-    .replaceAll('|', '\\|')
-    .replaceAll('`', '\\`')
-    .replaceAll('<!--', '<\\!--')
-    .replaceAll('-->', '--\\>')
-}
-
 function escapeMdCell(value: unknown): string {
-  return escapeMdCellBody(value).replaceAll(/[\r\n]+/g, ' ')
-}
-
-/** A cell whose value must round-trip exactly: CR/LF become `\r`/`\n` escapes. */
-function escapeMdCellExact(value: unknown): string {
-  return escapeMdCellBody(value).replaceAll('\r', '\\r').replaceAll('\n', '\\n')
+  return asText(value).replaceAll('\\', '\\\\').replaceAll('|', '\\|').replaceAll('`', '\\`').replaceAll(/[\r\n]+/g, ' ')
 }
 
 function tableRow(cells: readonly unknown[]): string {
@@ -343,11 +324,13 @@ function sourceRow(source: SourceEntry, headers: readonly string[] | null = null
     sensitivity: source.sensitivity,
     note: source.note ?? '',
   }
-  const names = headers && headers.length > 0
-    ? headers.map(header => header.trim().toLowerCase())
-    : ['source_id', 'kind', 'locator', 'owner', 'sha256', 'readiness', 'sensitivity', 'note']
-  const cells = names.map(name => (name === 'locator' ? escapeMdCellExact(byHeader[name] ?? '') : escapeMdCell(byHeader[name] ?? '')))
-  return `| ${cells.join(' | ')} |`
+  if (headers && headers.length > 0) {
+    return tableRow(headers.map(header => byHeader[header.trim().toLowerCase()] ?? ''))
+  }
+  return tableRow([
+    source.source_id, source.kind, source.locator, source.owner,
+    source.sha256, source.readiness, source.sensitivity, source.note ?? '',
+  ])
 }
 
 /** The BASIS text with one source row appended (the JSON is the machine view). */
diff --git b/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts a/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
index 96dde618..e0aa1079 100644
--- b/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
+++ a/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
@@ -4,7 +4,7 @@
  * Shared across Node (`src/lib/`, `scripts/bsim/`) and browser (`src/client/`).
  * Zero `node:*` imports.
  */
-import { parseUnitSpec, unitVocabularyError } from '../what-if.ts'
+import { parseUnitSpec } from '../what-if.ts'
 import type { SharedSimulationMethod } from './types.ts'
 
 /** Method identifier for Method #2 (`multi-period-cashflow`). */
@@ -207,8 +207,6 @@ function assertScaleFactor(value: number | undefined, label: string): number {
 export function normalizeCashflowCurrency(raw: unknown): string {
   const text = typeof raw === 'string' ? raw.trim() : ''
   if (!text) throw new Error(`currency is required; ${EXPECTED_SHAPE_HINT}`)
-  const vocabulary = unitVocabularyError(text)
-  if (vocabulary) throw new Error(`currency "${text}" is invalid: ${vocabulary}`)
   const spec = parseUnitSpec(text)
   if (!spec.currency || spec.scale !== 'base') {
     throw new Error(`currency "${text}" must be an unscaled ISO currency (e.g. EUR, USD, CNY)`)
@@ -247,11 +245,6 @@ export function validateCashflowUnitConsistency(
       }
       continue
     }
-    const vocabulary = unitVocabularyError(rawUnit)
-    if (vocabulary) {
-      errors.push(`${basisId} ${vocabulary}`)
-      continue
-    }
     const spec = parseUnitSpec(rawUnit)
     if (isAnchor && !spec.currency) {
       errors.push(`${basisId} cash stock anchor unit "${spec.raw}" must declare model currency ${normalizedCurrency}`)
diff --git b/packages/bizsim-pack/src/shared/what-if.ts a/packages/bizsim-pack/src/shared/what-if.ts
index b299c4e9..30fa14cd 100644
--- b/packages/bizsim-pack/src/shared/what-if.ts
+++ a/packages/bizsim-pack/src/shared/what-if.ts
@@ -182,53 +182,6 @@ export const UNIT_COUNT_PIN: Readonly<Record<string, string>> = {
   'calc.cac.v1': 'customers',
 }
 
-const UNIT_NUMBER = /\d[\d,]*(?:\.\d+)?(?:[eE][+-]?\d+)?/g
-const UNIT_SCALE_RESIDUE = new RegExp(
-  '(?<![a-z])(?:thousand|thousands|million|millions|billion|billions|trillion|trillions|mn|bn|mm|k|m|b)(?![a-z])',
-  'i',
-)
-
-function unitPatternSpans(text: string, patterns: readonly (readonly [string, RegExp])[]): Array<{ start: number; end: number }> {
-  const spans: Array<{ start: number; end: number }> = []
-  for (const [, re] of patterns) {
-    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`
-    for (const match of text.matchAll(new RegExp(re.source, flags))) {
-      const start = match.index
-      spans.push({ start, end: start + match[0].length })
-    }
-  }
-  return spans
-}
-
-/**
- * The closed unit vocabulary: a unit names at most one currency and any
- * magnitude token it contains must be one the scale parser recognizes. A
- * leftover `m`, `millions`, or `/1000` is not silently read as base (BUG-920).
- */
-export function unitVocabularyError(raw: unknown): string | null {
-  const text = typeof raw === 'string' ? raw.trim() : ''
-  if (!text) return null
-  const currencies = [...new Set(UNIT_CURRENCY_PATTERNS.filter(([, re]) => re.test(text)).map(([code]) => code))]
-  if (currencies.length > 1) return `unit "${text}" names more than one currency (${currencies.join(', ')})`
-  const scaleSpans = unitPatternSpans(text, UNIT_SCALE_PATTERNS)
-  const currencySpans = unitPatternSpans(text, UNIT_CURRENCY_PATTERNS)
-  for (const match of text.matchAll(UNIT_NUMBER)) {
-    const start = match.index
-    const end = start + match[0].length
-    // `$100K` / `100K` is an amount times a recognized scale, not a bare multiplier.
-    if (!scaleSpans.some(span => start < span.end && end > span.start)) {
-      return `unit "${text}" names an unrecognized scale token "${match[0]}"`
-    }
-  }
-  const chars = text.split('')
-  for (const span of [...scaleSpans, ...currencySpans]) {
-    for (let index = span.start; index < span.end; index += 1) chars[index] = ' '
-  }
-  const residue = UNIT_SCALE_RESIDUE.exec(chars.join(''))
-  if (residue) return `unit "${text}" names an unrecognized scale token "${residue[0]}"`
-  return null
-}
-
 export function parseUnitSpec(raw: unknown): UnitSpec {
   const text = typeof raw === 'string' ? raw.trim() : ''
   if (!text) return { raw: '', currency: null, scale: 'base', period: null }
@@ -246,10 +199,6 @@ export function parseUnitSpec(raw: unknown): UnitSpec {
 /** Return the unit mismatch reason for a formula invocation, or `null` when consistent. */
 export function formulaUnitError(formulaRef: string, inputUnits: Readonly<Record<string, unknown>> | null | undefined): string | null {
   if (!inputUnits || typeof inputUnits !== 'object') return null
-  for (const [param, unit] of Object.entries(inputUnits)) {
-    const problem = unitVocabularyError(unit)
-    if (problem) return `${formulaRef} input ${param} ${problem}`
-  }
   if (formulaRef === 'calc.runway.v1') {
     const cash = parseUnitSpec(inputUnits.cash)
     const burn = parseUnitSpec(inputUnits.monthly_burn)
````

## 修复关联

- `packages/bizsim-pack/src/lib/gates/final.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

