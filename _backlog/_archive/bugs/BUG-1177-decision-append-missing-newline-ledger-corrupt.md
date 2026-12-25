---
status: 已修
opened: 2026-12-25
severity: P1
source: contract
fix: round8-state-gates-truth
family: state-precondition-omitted
review: agent
reviewed: 2026-12-25
reviewer: subagent:review-tooling-state
review_note: backlog:prove-red BUG-1177-decision-append-missing-newline-ledger-corrupt RED -> GREEN (batch 8/8 at 1737928f); independent review APPROVED; gates/CLI suites passed; verify:fast PASS.
---

# BUG-1177: Appending to a ledger without a trailing newline merges the new row and corrupts the ledger

## 症状

`decisions/DECISIONS.md`（或 `human/FEEDBACK.md`）缺末尾换行时，`appendDecision` 返回 `DEC-001` 并设
`state.active_decision`，但新行被拼在 delimiter 行后面；此后 `decisionRows()` / `pendingBlockRequest()`
抛 `G12: table under document header has no delimiter row`。期望 append 从新行开始（G2 只规范化 EOL，
不要求 trailing newline）。0 字节既有 ledger 也不会补 header（header 只在文件不存在时用）。

```text
tail before: "note |\n|---|---|---|---|---|---|---|---|"
appendDecision returned DEC-001 | state.active_decision = DEC-001
tail after: "|---|---|---|---|---|---|| DEC-001 | frame_run | intake | confirm | ... |\n"
decisionRows threw: G12: table under document header has no delimiter row
```

## 根因

`packages/bizsim-pack/src/lib/write.ts` 的 append 分支直接
`` `${prior ?? original ?? entry.header ?? ''}${body}` `` 拼接；`appendContained` 也直接 `fs.writeSync`。
影响 decisions、FEEDBACK、checks、journal。边界：以换行结尾的 ledger append 正常。

owner: `packages/bizsim-pack/src/lib/write.ts`（append 分支）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
export TMPDIR="$PWD/runtime/bughunt/state-gates-cli/tmp"
pnpm exec tsx runtime/bughunt/state-gates-cli/f1-append-missing-newline.ts
```

## 本该红的检查

grammar corpus / append 测试都从模板（末尾 `\n`）或不存在文件开始。

## 修复编组

- 编组: cluster
- 共同契约: State, decision ledger and gate truth: append boundaries are line-safe, gates read the effective schema and header-named columns, only confirmed decisions count, the spec panel field name is accepted, --json failures stay structured, and optional state fields are validated.
- 同组: BUG-1177, BUG-1178, BUG-1179, BUG-1180, BUG-1181, BUG-1182, BUG-1183, BUG-1184
- 类别: state-precondition-omitted
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/lib/gates/round8-state-gates-truth.spec.ts

## 修好判据

- 永久回归: `tests/lib/gates/round8-state-gates-truth.spec.ts` :: `append writes a new line when the ledger lacks a trailing newline and seeds an empty ledger header`
## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "append writes a new line when the ledger lacks a trailing newline and seeds an empty ledger header" tests/lib/gates/round8-state-gates-truth.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1177-decision-append-missing-newline-ledger-corrupt` → RED → GREEN (batch, 2026-12-25)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/brief.ts a/packages/bizsim-pack/scripts/bsim/commands/brief.ts
index acd4735c..ff8735fd 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/brief.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/brief.ts
@@ -15,18 +15,7 @@ export const brief = {
     const runDir = requireDir(positional[1])
     if (flags.write) {
       const result = withGuardedCaseLock(runDir, () => writeBrief(runDir))
-      if (!result.ok) {
-        if (flags.json) {
-          const status = briefStatus(runDir)
-          process.stdout.write(`${JSON.stringify({
-            readiness: status.readiness,
-            digest: status.digest,
-            errors: result.errors.length > 0 ? result.errors : status.errors,
-          }, null, 2)}\n`)
-          return 2
-        }
-        throw new Error(result.errors.join('; '))
-      }
+      if (!result.ok) throw new Error(result.errors.join('; '))
       if (flags.json) {
         process.stdout.write(`${JSON.stringify({ ok: true, digest: result.digest }, null, 2)}\n`)
       } else {
diff --git b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
index 45fa6a21..ce04201c 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
@@ -62,7 +62,7 @@ export const rerun = {
           draft.active_candidate = null
           draft.active_decision = null
           // A new iteration starts a new comparison; the old round never carries over.
-          delete draft.comparison_round
+          draft.comparison_round = 0
         }, {
           // The carried H0 confirmation is what makes RUN.md's question readable;
           // the compass is rendered before the commit, so the pending fact must
diff --git b/packages/bizsim-pack/src/lib/decisions.ts a/packages/bizsim-pack/src/lib/decisions.ts
index 160a81e8..7133ee85 100644
--- b/packages/bizsim-pack/src/lib/decisions.ts
+++ a/packages/bizsim-pack/src/lib/decisions.ts
@@ -84,50 +84,24 @@ export function retryExhausted(runDir: string, candidates: readonly string[]): b
 
 /** Parse one decision ledger document into rows; the note is optional. */
 export function parseDecisionRows(text: string, label = 'decisions/DECISIONS.md'): DecisionRow[] {
-  const doc = parseDocument(text)
-  const tables = [...doc.documentTables, ...doc.sections.flatMap(section => section.tables)]
-  const table = tables.find(candidate => candidate.headers.some(header => header.trim().toLowerCase() === 'decision_id')) ?? null
-  const headers = (table?.headers ?? []).map(header => header.trim().toLowerCase())
-  const column = (names: readonly string[], fallback: number): number => {
-    for (const name of names) {
-      const at = headers.indexOf(name)
-      if (at >= 0) return at
-    }
-    return fallback
-  }
-  const columns = {
-    id: column(['decision_id'], 0),
-    type: column(['type'], 1),
-    phase: column(['node', 'phase'], 2),
-    option: column(['option'], 3),
-    candidate: column(['candidate_id', 'candidate'], 4),
-    owner: column(['owner'], 5),
-    status: column(['status'], 6),
-    note: column(['note'], 7),
-  }
-  const sourceRows = table !== null
-    ? table.data
-    : registerRows(doc, /^DEC-\d+$/).map(cells => cells.map(cell => cell.trim()))
   const rows: DecisionRow[] = []
   const seen = new Set<string>()
-  for (const raw of sourceRows) {
-    const cells = raw.map(cell => cell.trim())
+  for (const cells of registerRows(parseDocument(text), /^DEC-\d+$/)) {
     if (cells.length < 7) continue
-    const id = cells[columns.id] ?? ''
-    if (!/^DEC-\d+$/.test(id)) continue
+    const id = cells[0] ?? ''
     if (seen.has(id)) {
       throw new GrammarError(RULE.DUPLICATE, `${label} repeats ${id}`)
     }
     seen.add(id)
     rows.push({
       id,
-      type: cells[columns.type] ?? '',
-      phase: cells[columns.phase] ?? '',
-      option: cells[columns.option] ?? '',
-      candidate: cells[columns.candidate] ?? '',
-      owner: cells[columns.owner] ?? '',
-      status: cells[columns.status] ?? '',
-      note: cells[columns.note] ?? '',
+      type: cells[1] ?? '',
+      phase: cells[2] ?? '',
+      option: cells[3] ?? '',
+      candidate: cells[4] ?? '',
+      owner: cells[5] ?? '',
+      status: cells[6] ?? '',
+      note: cells[7] ?? '',
     })
   }
   return rows
@@ -168,7 +142,7 @@ function dispositionInForce(rows: readonly DecisionRow[], row: DecisionRow): boo
 /** Latest row of one type, optionally restricted to the row's phase. */
 export function latestDecision(runDir: string, type: string, phases: readonly string[] | null = null): DecisionRow | null {
   const rows = decisionRows(runDir)
-  const latest = rows.filter(row => row.status === 'confirmed' && row.type === type && (!phases || phases.includes(row.phase))).at(-1) ?? null
+  const latest = rows.filter(row => row.type === type && (!phases || phases.includes(row.phase))).at(-1) ?? null
   if (latest && type === 'candidate_disposition' && !dispositionInForce(rows, latest)) return null
   return latest
 }
@@ -203,7 +177,7 @@ export function decisionNoteValue(note: unknown, key: string): string | null {
 export function comparisonSet(runDir: string): string[] | null {
   const row = [...decisionRows(runDir)]
     .reverse()
-    .find(entry => entry.status === 'confirmed' && entry.type === 'candidate_selection' && entry.option === 'select')
+    .find(entry => entry.type === 'candidate_selection' && entry.option === 'select')
   if (!row || row.candidate === 'none') return null
   return row.candidate.split(',').map(id => id.trim()).filter(Boolean)
 }
@@ -211,7 +185,7 @@ export function comparisonSet(runDir: string): string[] | null {
 /** True when a row of `type` was recorded at one of `phases` (the row's node). */
 export function hasDecisionTypeAt(runDir: string, type: string, phases: readonly string[]): boolean {
   if (type === 'candidate_disposition') return latestDecision(runDir, type, phases) !== null
-  return decisionRows(runDir).some(row => row.status === 'confirmed' && row.type === type && phases.includes(row.phase))
+  return decisionRows(runDir).some(row => row.type === type && phases.includes(row.phase))
 }
 
 /**
diff --git b/packages/bizsim-pack/src/lib/gates/assessment.ts a/packages/bizsim-pack/src/lib/gates/assessment.ts
index 6c0636e0..e119a05f 100644
--- b/packages/bizsim-pack/src/lib/gates/assessment.ts
+++ a/packages/bizsim-pack/src/lib/gates/assessment.ts
@@ -4,7 +4,8 @@ import { decisionRows } from '../ledger.ts'
 import { caseFiles, readJsonObject } from '../read.ts'
 import { hasSection, hasSectionContent, headerValue, sectionBody } from '../md.ts'
 import { isPlaceholderBlock } from '../document.ts'
-import { effectiveStateSchemaVersion, readState, type RunState } from '../state.ts'
+import { stateSchemaVersion } from '../compat.ts'
+import { readState, type RunState } from '../state.ts'
 import { assertStructuralClean, isPlaceholderText, parseDocument, type DocumentTable } from '../document.ts'
 import { asText, errorMessageOf, isRecord } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
@@ -197,7 +198,7 @@ function checkAssessmentInner(runDir: string): GateCheckResult {
   } catch (error) {
     errors.push(`state: ${errorMessageOf(error)}`)
   }
-  const version = state === null ? 0 : (effectiveStateSchemaVersion(runDir, state) ?? 0)
+  const version = stateSchemaVersion(state)
   if (state && version >= 4 && state.basis_digest) {
     const iteration = headerValue(text, 'source_iteration')
     const digest = headerValue(text, 'source_basis_digest')
diff --git b/packages/bizsim-pack/src/lib/gates/final.ts a/packages/bizsim-pack/src/lib/gates/final.ts
index 278f24ec..1cfbf2d5 100644
--- b/packages/bizsim-pack/src/lib/gates/final.ts
+++ a/packages/bizsim-pack/src/lib/gates/final.ts
@@ -3,10 +3,11 @@ import { decisionRows, hasDecisionTypeAt, latestDecision } from '../ledger.ts'
 import { candidateDispositionProblem } from '../decisions.ts'
 import { caseFiles, finalFile, isArtifactReadError, readJsonObject, type CaseFilesHandle } from '../read.ts'
 import { hasSectionContent, sectionBody, sectionTable, topHeaderValue } from '../md.ts'
-import { effectiveStateSchemaVersion, readState, type RunState } from '../state.ts'
+import { stateSchemaVersion } from '../compat.ts'
+import { readState, type RunState } from '../state.ts'
 import { briefDigest, readBrief, readRegion, regionDigest, renderBriefText, type DecisionBrief } from '../brief.ts'
 import { adoptionGuardsRejection } from '../brief-core.ts'
-import { GrammarError, isPlaceholderBlock, isPlaceholderText, parseDocument, registerColumn, registerTable, unfencedText } from '../document.ts'
+import { GrammarError, isPlaceholderBlock, isPlaceholderText, parseDocument, registerColumn, registerRows, registerTable, unfencedText } from '../document.ts'
 import { asText, errorMessageOf, isRecord } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
 
@@ -54,43 +55,19 @@ function didStatuses(runDir: string): Map<string, string> {
   // works for the canonical column order, so a legal reorder made a rejected
   // judgment read as settled (BUG-757).
   const table = registerTable(doc)
-  const headers = (table?.headers ?? []).map(header => header.trim().toLowerCase())
-  const named = registerColumn(headers, 'status')
+  const named = registerColumn((table?.headers ?? []).map(header => header.trim().toLowerCase()), 'status')
   // A table without a `status` header keeps the historical cell, so a legacy
   // register row set does not silently lose its settlement check.
   const statusIndex = named >= 0 ? named : 6
-  const idNamed = registerColumn(headers, 'd-id')
-  const idIndex = idNamed >= 0 ? idNamed : 0
   const statuses = new Map<string, string>()
-  for (const row of table?.data ?? []) {
-    const cells = row.map(cell => cell.trim())
-    const id = cells[idIndex]
+  for (const cells of registerRows(doc, /^D-\d+$/)) {
+    const id = cells[0]
     const status = cells[statusIndex]
-    if (id !== undefined && /^D-\d+$/.test(id) && status !== undefined && status !== '') statuses.set(id, status)
+    if (id !== undefined && status !== undefined && status !== '') statuses.set(id, status)
   }
   return statuses
 }
 
-/** Duplicate D-IDs in the v5 assessment register, resolved by its header column. */
-function duplicateDidErrors(runDir: string): string[] {
-  const files = caseFiles(runDir)
-  const file = path.join(runDir, 'assessment/DECISIONS.md')
-  if (!files.exists(file)) return []
-  const doc = parseDocument(files.read(file))
-  const table = registerTable(doc)
-  const headers = (table?.headers ?? []).map(header => header.trim().toLowerCase())
-  const idIndex = Math.max(0, registerColumn(headers, 'd-id'))
-  const ids = new Set<string>()
-  const errors: string[] = []
-  for (const row of table?.data ?? []) {
-    const id = (row[idIndex] ?? '').trim()
-    if (!id || !/^D-\d+$/.test(id)) continue
-    if (ids.has(id)) errors.push(`assessment/DECISIONS.md lists ${id} more than once`)
-    else ids.add(id)
-  }
-  return errors
-}
-
 function checkDids(refs: readonly string[], statuses: ReadonlyMap<string, string>, errors: string[], where: string): void {
   for (const ref of refs) {
     const status = statuses.get(ref)
@@ -273,7 +250,7 @@ function checkFinalInner(runDir: string): GateCheckResult {
   } catch (error) {
     errors.push(`state: ${errorMessageOf(error)}`)
   }
-  const version = state === null ? 0 : (effectiveStateSchemaVersion(runDir, state) ?? 0)
+  const version = stateSchemaVersion(state)
   const v9 = version >= 9
   if (state) {
     const guardRejection = adoptionGuardsRejection(runDir, state)
@@ -320,7 +297,18 @@ function checkFinalInner(runDir: string): GateCheckResult {
 
   const v5 = version >= 5
   const statuses = v5 ? didStatuses(runDir) : new Map<string, string>()
-  if (v5) errors.push(...duplicateDidErrors(runDir))
+  if (v5) {
+    const file = path.join(runDir, 'assessment/DECISIONS.md')
+    if (files.exists(file)) {
+      const ids = new Set<string>()
+      for (const cells of registerRows(parseDocument(files.read(file)), /^D-\d+$/)) {
+        const id = cells[0]
+        if (!id || !/^D-\d+$/.test(id)) continue
+        if (ids.has(id)) errors.push(`assessment/DECISIONS.md lists ${id} more than once`)
+        else ids.add(id)
+      }
+    }
+  }
   const disposition = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])
   errors.push(...dispositionPresenceErrors(runDir))
 
diff --git b/packages/bizsim-pack/src/lib/gates/panel.ts a/packages/bizsim-pack/src/lib/gates/panel.ts
index a2fa858f..b234b3b8 100644
--- b/packages/bizsim-pack/src/lib/gates/panel.ts
+++ a/packages/bizsim-pack/src/lib/gates/panel.ts
@@ -259,14 +259,7 @@ function checkPanelReport(text: string): string[] {
   return errors
 }
 
-/** The normative spec calls this `must_answer_questions`; accept the writer's legacy name too. */
-function normalizeVerdictFields(record: Record<string, unknown>): Record<string, unknown> {
-  if ('must_answer' in record || !('must_answer_questions' in record)) return record
-  return { ...record, must_answer: record.must_answer_questions }
-}
-
-function checkVerdict(file: string, record: Record<string, unknown>): string[] {
-  const verdict = normalizeVerdictFields(record)
+function checkVerdict(file: string, verdict: Record<string, unknown>): string[] {
   const errors: string[] = []
   for (const key of VERDICT_KEYS) {
     if (!(key in verdict)) errors.push(`${file} missing ${key}`)
diff --git b/packages/bizsim-pack/src/lib/gates/pev.ts a/packages/bizsim-pack/src/lib/gates/pev.ts
index 25ade29c..240c8134 100644
--- b/packages/bizsim-pack/src/lib/gates/pev.ts
+++ a/packages/bizsim-pack/src/lib/gates/pev.ts
@@ -7,7 +7,8 @@ import { type DocumentTable } from '../document.ts'
 import { childSessionsForRun, type ChildSessionRecord } from '../trace.ts'
 import { describeSessionLookup, forEachSessionEvent, isSessionId, type SessionEventRecord } from '../session-log.ts'
 import { headerValue, sectionBody, sectionTable } from '../md.ts'
-import { effectiveStateSchemaVersion, readState, type RunState } from '../state.ts'
+import { stateSchemaVersion } from '../compat.ts'
+import { readState, type RunState } from '../state.ts'
 import { shellWriteTargets } from '../shell.ts'
 import { asText, errorMessageOf, isRecord } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
@@ -541,7 +542,7 @@ export const checkPev = withGateData(function checkPev(runDir: string): GateChec
   } catch (error) {
     return { ok: false, errors: [`state: ${errorMessageOf(error)}`] }
   }
-  const version = effectiveStateSchemaVersion(runDir, state) ?? 0
+  const version = stateSchemaVersion(state)
   const v4 = version >= 4
   const v7 = version >= 7
   const active = state.active_candidate
diff --git b/packages/bizsim-pack/src/lib/state.ts a/packages/bizsim-pack/src/lib/state.ts
index 56d73e7d..01885ad8 100644
--- b/packages/bizsim-pack/src/lib/state.ts
+++ a/packages/bizsim-pack/src/lib/state.ts
@@ -394,14 +394,6 @@ function validateCrossFieldInvariants(state: Record<string, unknown>): void {
   }
 }
 
-/** Validate the optional positive-integer comparison round. */
-function validateComparisonRound(state: Record<string, unknown>): void {
-  if (!('comparison_round' in state) || state.comparison_round === undefined) return
-  if (typeof state.comparison_round !== 'number' || !Number.isInteger(state.comparison_round) || state.comparison_round < 0) {
-    throw new Error('comparison_round must be a non-negative integer when set')
-  }
-}
-
 /** Validate every required field and invariant on a parsed `state.json` object. */
 export function validateState(state: unknown): state is RunState {
   if (!isRecord(state)) throw new Error('state.json must be a JSON object')
@@ -477,7 +469,6 @@ export function validateState(state: unknown): state is RunState {
   if (typeof state.revision !== 'number' || !Number.isInteger(state.revision) || state.revision < 0) {
     throw new Error('revision must be a non-negative integer')
   }
-  validateComparisonRound(state)
   validateCrossFieldInvariants(state)
   return true
 }
diff --git b/packages/bizsim-pack/src/lib/write.ts a/packages/bizsim-pack/src/lib/write.ts
index c116ad55..501df3c5 100644
--- b/packages/bizsim-pack/src/lib/write.ts
+++ a/packages/bizsim-pack/src/lib/write.ts
@@ -155,15 +155,7 @@ export function writeTransaction(
     const original = existed ? fs.readFileSync(target, 'utf8') : null
     const prior = pendingAppend.get(target)
     const body = writerText(entry.text)
-    let text: string
-    if (entry.append === true) {
-      const existing = prior ?? original
-      const prefix = existing === null || existing === '' ? (entry.header ?? '') : existing
-      const separator = prefix === '' || prefix.endsWith('\n') ? '' : '\n'
-      text = `${prefix}${separator}${body}`
-    } else {
-      text = body
-    }
+    const text = entry.append === true ? `${prior ?? original ?? entry.header ?? ''}${body}` : body
     pendingAppend.set(target, text)
     plans.push({
       rel,
@@ -225,24 +217,6 @@ export function writeTransaction(
   return plans.map(plan => plan.file)
 }
 
-/** A newline separator when the existing append target lacks one. */
-function appendSeparator(target: string): string {
-  try {
-    const stat = fs.statSync(target)
-    if (!stat.isFile() || stat.size === 0) return ''
-    const fd = fs.openSync(target, 'r')
-    try {
-      const last = Buffer.alloc(1)
-      fs.readSync(fd, last, 0, 1, stat.size - 1)
-      return last[0] === 0x0a ? '' : '\n'
-    } finally {
-      fs.closeSync(fd)
-    }
-  } catch {
-    return ''
-  }
-}
-
 /** G17/G18/G19: contained append inside `rootDir` (for append-only ledgers/logs). */
 export function appendContained(rootDir: string, targetFile: string, content: unknown, options: WriteOptions = {}): ContainedPath {
   assertExistingRootDir(rootDir)
@@ -276,7 +250,7 @@ export function appendContained(rootDir: string, targetFile: string, content: un
     if (!stat.isFile()) {
       throw new GrammarError(RULE.ATOMIC, `cannot append ${rel}: it is not a regular file`)
     }
-    fs.writeSync(fd, `${appendSeparator(target)}${writerText(content)}`, undefined, 'utf8')
+    fs.writeSync(fd, writerText(content), undefined, 'utf8')
   } catch (error) {
     if (error instanceof GrammarError) throw error
     throw new GrammarError(RULE.ATOMIC, writeFailureText(rel, error, 'append'))
```

## 修复关联

- `packages/bizsim-pack/src/lib/write.ts`
- 来源：Round 8 state-gates-cli hunter。
- 回归: `tests/lib/gates/round8-state-gates-truth.spec.ts`
