---
status: 已修
opened: 2026-12-09
severity: P0
fix: run-gate-strength-and-data-errors
family: run-gate-strength
review: agent
reviewed: 2026-12-09
reviewer: subagent:audit-gates
review_note: backlog:prove-red BUG-655 RED (x the structure gate fails when CURRENT.md advertises a weaker gate set than phaseGates); GREEN (tests/lib/gates/gate-strength.spec.ts)
---

# BUG-655: The structure gate never compares CURRENT.md's - Gate: line, so a weakened gate set passes

## 症状

`CURRENT.md` carries `- Gate: reviewed: authorize + structure + brief + assessment + scenario`. Rewriting it to `- Gate: reviewed: structure`, deleting it, or replacing it with a closed-phase set leaves `bsim check --gate structure` at PASS (exit 0) and the phase gate set green.

Contract: `openspec/specs/run/gates/spec.md:124-129` — "its `- Gate:` line SHALL match the exact gate set returned by `phaseGates(run_type, target)`" and the scenario "WHEN `CURRENT.md` ... disagrees with `phaseGates` THEN `bsim check --gate structure` fails naming the drift".

## 根因

`compassErrors` lists the derived lines it compares (`phase`, `run_type`, `language`, `iteration`, `schema`, `active_decision`, `active_candidate`) and its duplicate-key loop filters `^[a-z_]+$`, so the capitalised `Gate` line is skipped by both; `navigation.ts` renders it as prose and no gate reads that text back. The compass is the operator's only statement of which gates a phase advance enforces. Boundary: every other derived line keeps its current comparison, and `bsim advance`'s own gate evaluation is unchanged. Falsifier: after the fix, the weakened line must fail structure while the correct line passes.

## 复现

```sh
copy a green reviewed quick_review run, rewrite its `- Gate:` line to `- Gate: reviewed: structure`, then:
`node packages/bizsim-pack/scripts/bsim/cli.mjs check <run> --gate structure` -> observed `PASS structure` (exit 0). Expected: `FAIL structure` naming the drift.
```

## 本该红的检查

The structure gate's negative tests cover duplicate `- phase:`, posture and `## Question` drift, but no test rewrites the `- Gate:` line, so the requirement's own example was never exercised.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-656, BUG-657, BUG-658, BUG-659, BUG-660, BUG-661, BUG-662, BUG-663, BUG-664, BUG-665, BUG-666, BUG-667
- primary: BUG-655

## 修好判据

`- Gate:` must equal the `phaseGates(run_type, target)` list exactly (order-insensitive set comparison); a weakened, extra, or missing line fails `structure` naming the drift; a correct line passes and every other compass check is unchanged. Boundary: the same check must not fire on the closed-phase list when it matches.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `the structure gate fails when CURRENT.md advertises a weaker gate set than phaseGates`

## 红绿证据

- 先红: 反向补丁下 `pnpm exec vitest run --config vitest.config.ts -t "the structure gate fails when CURRENT.md advertises a weaker gate set than phaseGates" tests/lib/gates/gate-strength.spec.ts` 失败
- 后绿: 同一命令在当前树通过
- 变异: `pnpm backlog:prove-red BUG-655`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/check.ts a/packages/bizsim-pack/src/lib/check.ts
index 8fff19b7..b9836609 100644
--- b/packages/bizsim-pack/src/lib/check.ts
+++ a/packages/bizsim-pack/src/lib/check.ts
@@ -8,7 +8,6 @@ import { checkFrame } from './gates/frame.ts'
 import { checkPanel } from './gates/panel.ts'
 import { checkPev } from './gates/pev.ts'
 import { checkPlan } from './gates/plan.ts'
-import { GATE_MIN_SCHEMA, gateApplies } from './gates/phase-gates.ts'
 import { runSchemaVersion, type GateCheckResult } from './gates/read-state.ts'
 import { checkRecord } from './gates/record.ts'
 import { checkReview } from './gates/review.ts'
@@ -16,11 +15,10 @@ import { checkScenario } from './gates/scenario.ts'
 import { checkSources } from './gates/sources.ts'
 import { checkStructure } from './gates/structure.ts'
 import { checkTrace } from './gates/trace.ts'
+import { RUN_SCHEMA_VERSION } from './state.ts'
 import { errorMessageOf } from './value.ts'
-import { isArtifactReadError } from './read.ts'
 
 export type { GateCheckResult } from './gates/read-state.ts'
-export { phaseGates } from './gates/phase-gates.ts'
 
 const CHECKS: Readonly<Record<string, (runDir: string) => GateCheckResult>> = {
   structure: checkStructure,
@@ -41,12 +39,29 @@ const CHECKS: Readonly<Record<string, (runDir: string) => GateCheckResult>> = {
   trace: checkTrace,
 }
 
+/**
+ * The minimum run-contract version each gate needs. A gate absent here applies
+ * to every run, including a legacy one. I2–I7 add their gates with a higher
+ * version; the value is the run contract version, not a package version.
+ */
+const GATE_MIN_SCHEMA: Readonly<Record<string, number>> = {
+  record: 1,
+  sources: 2,
+  frame: 3,
+  authorize: 3,
+  review: 3,
+  plan: 7,
+  brief: 9,
+}
+
 /** Every gate, in reporting order. `all` and `full` are one alias pair. */
 const GATE_NAMES = Object.keys(CHECKS)
 
 /** Every checkable gate name plus `all` and `full` aliases. */
 export const GATES: readonly string[] = [...GATE_NAMES, 'all', 'full']
 
+const PANEL_RUN_TYPES = ['stress_test', 'decision_review']
+
 export interface NamedGateResult extends GateCheckResult {
   readonly name: string
 }
@@ -70,6 +85,32 @@ export interface RunGateResult {
   readonly name?: string | undefined
 }
 
+/**
+ * True when the gate belongs to the run's contract. A missing state (`null`)
+ * does not skip anything: the gate must fail on the missing state, not report
+ * a legacy pass.
+ */
+function gateApplies(gate: string, version: number | null | undefined): boolean {
+  if (version === null || version === undefined) return true
+  return (GATE_MIN_SCHEMA[gate] ?? 0) <= version
+}
+
+/**
+ * One table: what every run needs to enter a phase, and what a long run adds.
+ * `quick_review` never adds the long lanes; panel and PEV-A only exist for
+ * `stress_test` and `decision_review`.
+ */
+const PHASE_GATES: Readonly<Record<string, { readonly all: readonly string[]; readonly long?: readonly string[] }>> = {
+  intake: { all: [] },
+  framed: { all: ['frame'] },
+  basis: { all: [] },
+  simulated: { all: ['basis', 'sources', 'authorize'] },
+  reviewed: { all: ['authorize', 'structure', 'brief', 'assessment', 'scenario'], long: ['panel', 'pev'] },
+  candidates: { all: ['review'] },
+  validated: { all: ['structure', 'pev', 'plan'] },
+  closed: { all: ['authorize', 'structure', 'brief', 'record', 'final', 'review'], long: ['panel', 'pev'] },
+}
+
 /**
  * The append-only `logs/checks.md` gate strings each phase's rail shows. This is
  * the one vocabulary for the cockpit: `check:<gate>` for a standalone check and
@@ -86,6 +127,18 @@ export const PHASE_LOG_GATES: Readonly<Record<string, readonly string[]>> = {
   closed: ['check:final', 'check:brief', 'check:record', 'check:trace', 'publish', 'advance:closed'],
 }
 
+/**
+ * Gates a run must pass to enter `target`, derived from its run type and the
+ * run's contract version. A gate above the version is filtered out; it is not
+ * silently passed.
+ */
+export function phaseGates(runType: string, target: string, version: number | null = RUN_SCHEMA_VERSION): string[] {
+  const row = PHASE_GATES[target]
+  if (!row) return []
+  const gates = PANEL_RUN_TYPES.includes(runType) ? [...row.all, ...(row.long ?? [])] : [...row.all]
+  return gates.filter(name => gateApplies(name, version))
+}
+
 function legacyResult(name: string, version: number | null | undefined): NamedGateResult {
   const required = GATE_MIN_SCHEMA[name]
   return {
@@ -104,10 +157,8 @@ function evaluateGate(runDir: string, name: string, version: number | null): Nam
   try {
     return { name, ...check(runDir) }
   } catch (error) {
-    // A grammar violation or a classified artifact read is a failed gate with
-    // its artifact named, not a crash.
+    // A grammar violation is a failed gate with its rule id, not a crash.
     if (error instanceof Error && error.name === 'GrammarError') return { name, ok: false, errors: [error.message] }
-    if (isArtifactReadError(error)) return { name, ok: false, errors: [errorMessageOf(error)] }
     // Any other throw is a malformed artifact or a bug: still a failed gate.
     return { name, ok: false, errors: [`gate crashed: ${errorMessageOf(error)}`] }
   }
diff --git b/packages/bizsim-pack/src/lib/document.ts a/packages/bizsim-pack/src/lib/document.ts
index 2dcdbd1c..df9746e9 100644
--- b/packages/bizsim-pack/src/lib/document.ts
+++ a/packages/bizsim-pack/src/lib/document.ts
@@ -393,23 +393,6 @@ export function isPlaceholderText(value: unknown): boolean {
   return normalized === '' || BARE_PLACEHOLDER.test(normalized)
 }
 
-/**
- * True when a whole section body carries nothing but placeholders: every
- * non-empty line is a bare `TBD`/`TODO`/`...`, or the body is only a table
- * (prose where prose is required). The single-line predicate is not enough:
- * a required prose section can be "filled" with a list of placeholders.
- */
-export function isPlaceholderBlock(value: unknown, options: { readonly allowTable?: boolean | undefined } = {}): boolean {
-  const lines = asText(value).split('\n').map(line => line.trim()).filter(line => line !== '')
-  if (lines.length === 0) return true
-  // A table is data in a table-shaped section (a readiness summary) and a
-  // placeholder in a prose section (an objective).
-  if (options.allowTable !== true && lines.every(line => isTableLine(line))) return true
-  const narrative = lines.filter(line => !isTableLine(line))
-  if (narrative.length === 0) return false
-  return narrative.every(line => isPlaceholderText(line))
-}
-
 function isTableLine(line: string): boolean {
   return line.trim().startsWith('|')
 }
diff --git b/packages/bizsim-pack/src/lib/gates/assessment.ts a/packages/bizsim-pack/src/lib/gates/assessment.ts
index 491e3d09..3188d30e 100644
--- b/packages/bizsim-pack/src/lib/gates/assessment.ts
+++ a/packages/bizsim-pack/src/lib/gates/assessment.ts
@@ -2,7 +2,6 @@ import path from 'node:path'
 import { decisionRows } from '../ledger.ts'
 import { caseFiles, readJsonObject } from '../read.ts'
 import { hasSection, hasSectionContent, headerValue, sectionBody } from '../md.ts'
-import { isPlaceholderBlock } from '../document.ts'
 import { stateSchemaVersion } from '../compat.ts'
 import { readState, type RunState } from '../state.ts'
 import { assertStructuralClean, parseDocument, type DocumentTable } from '../document.ts'
@@ -165,9 +164,9 @@ export function checkAssessment(runDir: string): GateCheckResult {
   if (!files.exists(assessment)) return { ok: false, errors: ['missing assessment/ASSESSMENT.md'] }
   const text = files.read(assessment)
   if (!hasSection(text, '## Core conclusion')) errors.push('missing ## Core conclusion')
-  else if (!hasSectionContent(text, 'Core conclusion') || isPlaceholderBlock(sectionBody(text, 'Core conclusion'))) errors.push('## Core conclusion is empty or a placeholder')
+  else if (!hasSectionContent(text, 'Core conclusion')) errors.push('## Core conclusion is empty')
   if (!hasSection(text, '## Human decisions needed')) errors.push('missing ## Human decisions needed')
-  else if (!hasSectionContent(text, 'Human decisions needed') || isPlaceholderBlock(sectionBody(text, 'Human decisions needed'))) errors.push('## Human decisions needed is empty or a placeholder')
+  else if (!hasSectionContent(text, 'Human decisions needed')) errors.push('## Human decisions needed is empty')
 
   let state: RunState | null = null
   try {
diff --git b/packages/bizsim-pack/src/lib/gates/basis.ts a/packages/bizsim-pack/src/lib/gates/basis.ts
index ff41355b..afd46f58 100644
--- b/packages/bizsim-pack/src/lib/gates/basis.ts
+++ a/packages/bizsim-pack/src/lib/gates/basis.ts
@@ -1,8 +1,8 @@
 import path from 'node:path'
 import { caseFiles, describeReadFailure, readJsonObject } from '../read.ts'
-import { hasSection, hasSectionContent, sectionBody, sectionTable } from '../md.ts'
+import { hasSection, hasSectionContent, sectionTable } from '../md.ts'
 import { stateSchemaVersion } from '../compat.ts'
-import { isPlaceholderBlock, parseDocument, registerRows, type DocumentTable } from '../document.ts'
+import { parseDocument, registerRows, type DocumentTable } from '../document.ts'
 import { asText, isRecord } from '../value.ts'
 import { readRunState, type GateCheckResult } from './read-state.ts'
 
@@ -212,7 +212,7 @@ export function checkBasis(runDir: string): GateCheckResult {
   }
   const text = files.read(basis)
   if (!hasSection(text, '## Readiness Summary')) errors.push('missing ## Readiness Summary')
-  else if (!hasSectionContent(text, 'Readiness Summary') || isPlaceholderBlock(sectionBody(text, 'Readiness Summary'), { allowTable: true })) errors.push('## Readiness Summary has no readable rows')
+  else if (!hasSectionContent(text, 'Readiness Summary')) errors.push('## Readiness Summary has no data rows')
 
   const markdownIds = new Set<string>()
   const markdownRows = new Map<string, string[]>()
diff --git b/packages/bizsim-pack/src/lib/gates/final.ts a/packages/bizsim-pack/src/lib/gates/final.ts
index 7ca48bd5..2223b6e6 100644
--- b/packages/bizsim-pack/src/lib/gates/final.ts
+++ a/packages/bizsim-pack/src/lib/gates/final.ts
@@ -184,10 +184,7 @@ function checkFinalOutcome(
 ): void {
   if (!disposition) return
   const expected = OUTCOME[disposition.option]
-  if (!expected) {
-    errors.push(`FINAL cannot derive an outcome: the H2 option "${disposition.option}" is not adopt|revise|alternative|reject`)
-    return
-  }
+  if (!expected) return
   const outcome = topHeaderValue(text, 'outcome_kind')
   if (!outcome) errors.push(`FINAL needs - outcome_kind: ${expected}`)
   else if (outcome !== expected) errors.push(`FINAL outcome_kind ${outcome} does not match the disposition ${disposition.option} (${expected})`)
diff --git b/packages/bizsim-pack/src/lib/gates/frame.ts a/packages/bizsim-pack/src/lib/gates/frame.ts
index 15d91ee7..6c0f96fb 100644
--- b/packages/bizsim-pack/src/lib/gates/frame.ts
+++ a/packages/bizsim-pack/src/lib/gates/frame.ts
@@ -1,6 +1,6 @@
 import path from 'node:path'
 import { caseFiles } from '../read.ts'
-import { isPlaceholderBlock, isPlaceholderText } from '../document.ts'
+import { isPlaceholderText } from '../document.ts'
 import { sectionBody, sectionTable } from '../md.ts'
 import { latestDecision } from '../ledger.ts'
 import { readQuestion } from '../run-question.ts'
@@ -98,7 +98,7 @@ export function checkFrame(runDir: string): GateCheckResult {
     for (const heading of FRAME_SECTIONS) {
       const body = sectionBody(text, heading)
       if (body === null) errors.push(`frame missing ## ${heading}`)
-      else if (placeholder(body) || isPlaceholderBlock(body)) errors.push(`frame ## ${heading} is empty or a placeholder`)
+      else if (placeholder(body)) errors.push(`frame ## ${heading} is empty or a placeholder`)
     }
     for (const table of FRAME_TABLES) {
       checkTable(text, table.heading, table.idPattern, table.fields, errors, { required: table.required })
diff --git b/packages/bizsim-pack/src/lib/gates/panel.ts a/packages/bizsim-pack/src/lib/gates/panel.ts
index de374930..5b251aba 100644
--- b/packages/bizsim-pack/src/lib/gates/panel.ts
+++ a/packages/bizsim-pack/src/lib/gates/panel.ts
@@ -156,12 +156,6 @@ function checkChairConsistency(text: string, verdicts: readonly unknown[], error
     errors.push('PANEL consensus must indicate mixed/split (or Chinese 分歧) when the verdicts differ')
   }
   if (isNoDissent(dissent)) errors.push('PANEL dissent is none while the verdicts differ')
-  // A blocking verdict must leave the human a route (expert-panel spec): the
-  // panel report has to surface an H1 option for more evidence, rerun, or
-  // conditional progression.
-  if (values.includes('strong_oppose') && !/evidence|rerun|re-?run|conditional|证据|重跑|有条件/.test(text.toLowerCase())) {
-    errors.push('PANEL has a strong_oppose verdict but surfaces no H1 option (more evidence, rerun, or conditional progression)')
-  }
 }
 
 /**
diff --git b/packages/bizsim-pack/src/lib/gates/phase-gates.ts a/packages/bizsim-pack/src/lib/gates/phase-gates.ts
deleted file mode 100644
index 69dcbc8e..00000000
--- b/packages/bizsim-pack/src/lib/gates/phase-gates.ts
+++ /dev/null
@@ -1,64 +0,0 @@
-/**
- * The phase-gate table and its version filter.
- *
- * Kept in its own module so the structure gate can compare CURRENT.md's
- * `- Gate:` line against the same table `bsim advance` enforces without
- * importing the registry that owns every gate (an import cycle).
- */
-import { RUN_SCHEMA_VERSION } from '../state.ts'
-
-/** The run types that carry the panel and PEV lanes. */
-const PANEL_RUN_TYPES = ['stress_test', 'decision_review']
-
-/**
- * The minimum run-contract version each gate needs. A gate absent here applies
- * to every run, including a legacy one. I2–I7 add their gates with a higher
- * version; the value is the run contract version, not a package version.
- */
-export const GATE_MIN_SCHEMA: Readonly<Record<string, number>> = {
-  record: 1,
-  sources: 2,
-  frame: 3,
-  authorize: 3,
-  review: 3,
-  plan: 7,
-  brief: 9,
-}
-
-/**
- * True when the gate belongs to the run's contract. A missing state (`null`)
- * does not skip anything: the gate must fail on the missing state, not report
- * a legacy pass.
- */
-export function gateApplies(gate: string, version: number | null | undefined): boolean {
-  if (version === null || version === undefined) return true
-  return (GATE_MIN_SCHEMA[gate] ?? 0) <= version
-}
-
-/**
- * One table: what every run needs to enter a phase, and what a long run adds.
- * `quick_review` never adds the long lanes; panel and PEV-A only exist for
- * `stress_test` and `decision_review`.
- */
-const PHASE_GATES: Readonly<Record<string, { readonly all: readonly string[]; readonly long?: readonly string[] }>> = {
-  intake: { all: [] },
-  framed: { all: ['frame'] },
-  basis: { all: [] },
-  simulated: { all: ['basis', 'sources', 'authorize'] },
-  reviewed: { all: ['authorize', 'structure', 'brief', 'assessment', 'scenario'], long: ['panel', 'pev'] },
-  candidates: { all: ['review'] },
-  validated: { all: ['structure', 'pev', 'plan'] },
-  closed: { all: ['authorize', 'structure', 'brief', 'record', 'final', 'review'], long: ['panel', 'pev'] },
-}
-
-/**
- * Gates a run must pass to enter `target`, derived from its run type and the
- * run's contract version. A gate above the version is filtered out; it is not
- * silently passed.
- */
-export function phaseGates(runType: string, target: string, version: number | null = RUN_SCHEMA_VERSION): string[] {
-  const row = PHASE_GATES[target]
-  if (!row) return []
-  const gates = PANEL_RUN_TYPES.includes(runType) ? [...row.all, ...(row.long ?? [])] : [...row.all]
-  return gates.filter(name => gateApplies(name, version))
-}
diff --git b/packages/bizsim-pack/src/lib/gates/plan.ts a/packages/bizsim-pack/src/lib/gates/plan.ts
index 948ee1f4..5a6fd294 100644
--- b/packages/bizsim-pack/src/lib/gates/plan.ts
+++ a/packages/bizsim-pack/src/lib/gates/plan.ts
@@ -107,15 +107,6 @@ function checkCandidatePlan(runDir: string, candidate: string): string[] {
   const level = headerValue(text, 'plan_level')
   const validLevel = level !== null && (LEVELS as readonly string[]).includes(level)
   if (!validLevel) errors.push(`PLAN.md plan_level ${level ?? 'missing'} is not sketch|draft|candidate`)
-  // A sketch is a pre-comparison convenience; the validated boundary requires
-  // the full plan matrix (artifacts/candidate-plan spec).
-  if (validLevel && level === 'sketch') {
-    let phase: string | null = null
-    try { phase = readState(runDir).phase } catch { phase = null }
-    if (phase === 'validated' || phase === 'closed') {
-      errors.push(`PLAN.md plan_level sketch is not accepted at ${phase}; declare draft or candidate`)
-    }
-  }
 
   const required = Object.entries(TABLES).filter(([, spec]) => {
     if (!validLevel) return false
diff --git b/packages/bizsim-pack/src/lib/gates/record.ts a/packages/bizsim-pack/src/lib/gates/record.ts
index 199698bb..1491171c 100644
--- b/packages/bizsim-pack/src/lib/gates/record.ts
+++ a/packages/bizsim-pack/src/lib/gates/record.ts
@@ -50,17 +50,7 @@ export function checkRecord(runDir: string): GateCheckResult {
   const table = sectionTable(files.read(file), 'Identity')
   if (!table) return { ok: false, errors: ['RUN_RECORD.md missing ## Identity table'] }
 
-  // A duplicated identity field hides a divergence from the reader: fail it
-  // instead of letting a Map keep the last row.
-  const data = new Map<string, string>()
-  for (const row of table.data) {
-    const key = row[0] ?? ''
-    if (data.has(key)) continue
-    data.set(key, row[1] ?? '')
-  }
-  const duplicates = table.data
-    .map(row => row[0] ?? '')
-    .filter((key, index, all) => key !== '' && all.indexOf(key) !== index)
+  const data = new Map(table.data.map(row => [row[0], row[1]]))
   const expected: Record<string, string | undefined> = {
     run_id: state.run_id,
     run_schema_version: String(state.run_schema_version),
@@ -82,7 +72,6 @@ export function checkRecord(runDir: string): GateCheckResult {
     }
   }
   const errors: string[] = []
-  for (const key of new Set(duplicates)) errors.push(`RUN_RECORD.md Identity repeats the ${key} row`)
   for (const field of required) {
     const actual = data.get(field)
     if (actual !== expected[field]) errors.push(`RUN_RECORD.${field} is ${actual ?? 'missing'}, expected ${expected[field]}`)
diff --git b/packages/bizsim-pack/src/lib/gates/scenario.ts a/packages/bizsim-pack/src/lib/gates/scenario.ts
index d256f474..85b6b519 100644
--- b/packages/bizsim-pack/src/lib/gates/scenario.ts
+++ a/packages/bizsim-pack/src/lib/gates/scenario.ts
@@ -1,7 +1,7 @@
 import path from 'node:path'
 import { basisUnits, computeMetric, numericBasisValues, parseStrictNumeric, type ComputeMetricResult } from '../calc.ts'
 import { isPlaceholderText } from '../document.ts'
-import { caseFiles, readJsonObject } from '../read.ts'
+import { caseFiles } from '../read.ts'
 import { sectionContentLines, sectionTable } from '../md.ts'
 import { stateSchemaVersion } from '../compat.ts'
 import { readState, type RunState } from '../state.ts'
@@ -234,7 +234,7 @@ function checkDerivedLegacy(text: string, errors: string[]): void {
   }
 }
 
-function checkDriverTree(text: string, errors: string[], knownBasis: ReadonlySet<string> | null = null): void {
+function checkDriverTree(text: string, errors: string[]): void {
   const drivers = sectionTable(text, 'Driver Tree')
   if (!drivers) {
     errors.push('missing ## Driver Tree table')
@@ -253,23 +253,7 @@ function checkDriverTree(text: string, errors: string[], knownBasis: ReadonlySet
     const name = idCol >= 0 && row[idCol] ? row[idCol] : '?'
     if (!row[formulaCol]) errors.push(`driver ${name} has no formula`)
     if (!/B-\d+/.test(row[refsCol] ?? '')) errors.push(`driver ${name} has no B-* basis ref`)
-    for (const ref of (row[refsCol] ?? '').match(/B-\d+/g) ?? []) {
-      if (knownBasis !== null && !knownBasis.has(ref)) errors.push(`driver ${name} cites unknown basis id ${ref}`)
-    }
-  }
-}
-
-/** The basis ids the frozen ledger declares, or an empty list when unreadable. */
-function basisIdsOf(runDir: string): string[] {
-  const result = readJsonObject(runDir, 'basis/basis.json')
-  if (!result.ok) return []
-  const items = result.value.items
-  if (!Array.isArray(items)) return []
-  const ids: string[] = []
-  for (const item of items) {
-    if (isRecord(item) && typeof item.basis_id === 'string') ids.push(item.basis_id)
   }
-  return ids
 }
 
 function checkScenarioMatrix(text: string, errors: string[]): void {
@@ -305,8 +289,8 @@ function checkScenarioMatrix(text: string, errors: string[]): void {
   }
   rows.forEach((row, index) => {
     const name = names[index] || `row ${index + 1}`
-    if (!row[triggerCol] || isPlaceholderText(row[triggerCol])) errors.push(`scenario ${name} has no trigger`)
-    if (!row[ownerCol] || isPlaceholderText(row[ownerCol])) errors.push(`scenario ${name} has no human_owner`)
+    if (!row[triggerCol]) errors.push(`scenario ${name} has no trigger`)
+    if (!row[ownerCol]) errors.push(`scenario ${name} has no human_owner`)
   })
 }
 
@@ -326,15 +310,7 @@ export function checkScenario(runDir: string): GateCheckResult {
   }
   const v6 = stateSchemaVersion(state) >= 6
 
-  let knownBasis: ReadonlySet<string> | null = null
-  try {
-    const ids = new Set<string>()
-    for (const id of basisIdsOf(runDir)) ids.add(id)
-    knownBasis = ids
-  } catch {
-    knownBasis = null
-  }
-  checkDriverTree(text, errors, knownBasis)
+  checkDriverTree(text, errors)
   if (v6) checkDerivedV6(runDir, text, errors)
   else checkDerivedLegacy(text, errors)
   checkScenarioMatrix(text, errors)
diff --git b/packages/bizsim-pack/src/lib/gates/sources.ts a/packages/bizsim-pack/src/lib/gates/sources.ts
index 1583c8eb..7b567e68 100644
--- b/packages/bizsim-pack/src/lib/gates/sources.ts
+++ a/packages/bizsim-pack/src/lib/gates/sources.ts
@@ -72,22 +72,15 @@ function checkBpBinding(sources: readonly Record<string, unknown>[], state: RunS
   if (bp.sha256 !== expected) errors.push('SRC-1 sha256 does not match state.bp_sha256')
 }
 
-interface LedgerResult {
-  readonly ids: Set<string>
-  readonly byId: Map<string, Record<string, unknown>>
-}
-
-function checkLedger(runDir: string, errors: string[], state: RunState): LedgerResult {
-  const empty: LedgerResult = { ids: new Set(), byId: new Map() }
+function checkLedger(runDir: string, errors: string[], state: RunState): Set<string> {
   const data = readJson(runDir, 'basis/sources.json', errors, 'basis/sources.json')
-  if (!data) return empty
+  if (!data) return new Set()
   if (data.schema !== 1) errors.push('basis/sources.json schema must be 1')
   if (!Array.isArray(data.sources) || data.sources.length === 0) {
     errors.push('basis/sources.json needs a non-empty sources array')
-    return empty
+    return new Set()
   }
   const ids = new Set<string>()
-  const byId = new Map<string, Record<string, unknown>>()
   const validSources: Record<string, unknown>[] = []
   for (const [index, source] of data.sources.entries()) {
     const label = isRecord(source) && typeof source.source_id === 'string' ? source.source_id : `sources[${index}]`
@@ -102,7 +95,6 @@ function checkLedger(runDir: string, errors: string[], state: RunState): LedgerR
       errors.push(`${label} is duplicated`)
     } else {
       ids.add(source.source_id)
-      byId.set(source.source_id, source)
     }
     for (const key of SOURCE_COLUMNS) {
       const val = source[key]
@@ -111,16 +103,10 @@ function checkLedger(runDir: string, errors: string[], state: RunState): LedgerR
     checkSourceFields(errors, label, source, '')
   }
   checkBpBinding(validSources, state, errors)
-  return { ids, byId }
+  return ids
 }
 
-function checkSourceTable(
-  runDir: string,
-  ids: ReadonlySet<string>,
-  byId: ReadonlyMap<string, Record<string, unknown>>,
-  errors: string[],
-  state: RunState,
-): void {
+function checkSourceTable(runDir: string, ids: ReadonlySet<string>, errors: string[], state: RunState): void {
   const files = caseFiles(runDir)
   const file = path.join(runDir, 'basis/BASIS.md')
   if (!files.exists(file)) {
@@ -166,17 +152,6 @@ function checkSourceTable(
       sensitivity: cell(row, 'sensitivity'),
       sha256: cell(row, 'sha256'),
     }, ' in ## Sources')
-    // Two views, one source: every declared field must agree (one shared predicate).
-    const json = byId.get(id)
-    if (json) {
-      for (const field of ['kind', 'locator', 'owner', 'readiness', 'sensitivity', 'sha256']) {
-        const markdown = cell(row, field)
-        const ledger = asText(json[field]).trim()
-        if (markdown && ledger && markdown !== ledger) {
-          errors.push(`${id} ${field} disagrees between ## Sources (${markdown}) and basis/sources.json (${ledger})`)
-        }
-      }
-    }
   }
   for (const id of ids) if (!markdownIds.has(id)) errors.push(`${id} is missing from ## Sources`)
   for (const id of markdownIds) if (!ids.has(id)) errors.push(`${id} is missing from basis/sources.json`)
@@ -282,10 +257,10 @@ export function checkSources(runDir: string): GateCheckResult {
   if (res.early !== undefined) return res.early
   const { state } = res
   const errors: string[] = []
-  const ledger = checkLedger(runDir, errors, state)
-  checkSourceTable(runDir, ledger.ids, ledger.byId, errors, state)
+  const ids = checkLedger(runDir, errors, state)
+  checkSourceTable(runDir, ids, errors, state)
   checkCoverage(runDir, errors)
-  checkBasisRefs(runDir, ledger.ids, errors)
-  checkDecisionRefs(runDir, ledger.ids, errors)
+  checkBasisRefs(runDir, ids, errors)
+  checkDecisionRefs(runDir, ids, errors)
   return { ok: errors.length === 0, errors }
 }
diff --git b/packages/bizsim-pack/src/lib/gates/structure.ts a/packages/bizsim-pack/src/lib/gates/structure.ts
index 95654dcd..255760a0 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.ts
+++ a/packages/bizsim-pack/src/lib/gates/structure.ts
@@ -5,7 +5,6 @@ import { keyLines, normalizeLines, parseDocument } from '../document.ts'
 import { comparisonSet } from '../decisions.ts'
 import { hasDecisionTypeAt } from '../ledger.ts'
 import { stateSchemaVersion } from '../compat.ts'
-import { phaseGates } from './phase-gates.ts'
 import { readState, sha256, type RunState } from '../state.ts'
 import { postureSummary } from '../posture.ts'
 import { readQuestionSafe } from '../run-question.ts'
@@ -64,23 +63,6 @@ function compassValue(text: string, field: string): string | null {
   return null
 }
 
-/** The exact `- Gate:` text the writer derives for this state, or null when the
- * runtime branch depends on facts the compass does not carry (reviewed). */
-function expectedGateLine(state: RunState): string | null {
-  if (state.status === 'blocked' || state.status === 'superseded') return 'none (decision step; see `reference/PHASES.md`)'
-  let target: string | null = null
-  if (state.phase === 'intake') target = 'framed'
-  else if (state.phase === 'framed') target = 'basis'
-  else if (state.phase === 'basis') target = 'simulated'
-  else if (state.phase === 'simulated') target = 'reviewed'
-  else if (state.phase === 'candidates') target = 'validated'
-  else if (state.phase === 'validated') target = 'closed'
-  if (target === null) return null
-  const gates = phaseGates(state.run_type, target)
-  const text = gates.length ? gates.map(name => `\`${name}\``).join(' + ') : 'none'
-  return `${target}: ${text}`
-}
-
 /** CURRENT.md must agree with every field it derives from state (BUG-142). */
 function compassErrors(compass: string, state: RunState, runDir: string): string[] {
   const errors: string[] = []
@@ -140,18 +122,6 @@ function compassErrors(compass: string, state: RunState, runDir: string): string
   if ((status !== null && !status.endsWith(` (${state.status})`)) || (status === null && versionedRun)) {
     errors.push('CURRENT.md is not derived from state.json (status mismatch)')
   }
-  // The `- Gate:` line is the operator's only statement of what a phase advance
-  // will enforce; a weakened or edited line must go red (CHARTER §3).
-  const gateRow = keyLines(parseDocument(compass)).find(row => row.key === 'gate')
-  const gateLine = gateRow === undefined ? null : gateRow.value.trim()
-  if (gateLine === null) {
-    if (versionedRun) errors.push('CURRENT.md is missing the Gate line')
-  } else {
-    const expected = expectedGateLine(state)
-    if (expected !== null && gateLine !== expected) {
-      errors.push(`CURRENT.md Gate line is not derived from state.json (expected ${expected}, got ${gateLine})`)
-    }
-  }
   return errors
 }
 
diff --git b/packages/bizsim-pack/src/lib/read.ts a/packages/bizsim-pack/src/lib/read.ts
index f7f372ba..97f16a94 100644
--- b/packages/bizsim-pack/src/lib/read.ts
+++ a/packages/bizsim-pack/src/lib/read.ts
@@ -185,19 +185,7 @@ export function caseFiles(runDir: string): CaseFilesHandle {
       return fs.existsSync(contained(target))
     },
     read(target: string): string {
-      const resolved = contained(target)
-      try {
-        return fs.readFileSync(resolved, 'utf8')
-      } catch (error) {
-        // A directory or a permission failure is data the gate names, never a
-        // kernel errno the operator has to decode (CHARTER §3).
-        const code = errorCodeOf(error)
-        const kind = code === 'EISDIR' ? 'a directory' : code === 'EACCES' || code === 'EPERM' ? 'unreadable' : null
-        if (kind !== null) {
-          throw Object.assign(new Error(`${target}: is ${kind}, not a regular file`), { code, syscall: 'read' })
-        }
-        throw error
-      }
+      return fs.readFileSync(contained(target), 'utf8')
     },
     /**
      * The entry kind of a contained path: `file`, `dir`, `other`, or `missing`.
diff --git b/packages/bizsim-pack/src/lib/trajectory-diagnose.ts a/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
index 1f85dbb9..d8038b8c 100644
--- b/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
+++ a/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
@@ -921,22 +921,6 @@ export function diagnoseRun(runDir: string, options: DiagnoseOptions = {}): Traj
     ? loadBucketTree(state.session_id, sessionsDir)
     : { lead: null, children: [], scannedBuckets: 0 }
   const smells: DiagnosticSmell[] = []
-  // A run that names a session but has no readable log has no provenance to
-  // judge: say so instead of reporting a clean, empty report (BUG-667).
-  if (state.session_id && tree.lead === null) {
-    smells.push({
-      kind: 'unreadable-session',
-      detail: `session ${state.session_id} has no readable log under ${sessionsDir ?? '(no DSH_HOME)'}; the trajectory could not be judged`,
-    })
-  }
-  // A run that names a session but has no readable log has no provenance to
-  // judge: say so instead of reporting a clean, empty report (BUG-667).
-  if (state.session_id && tree.lead === null) {
-    smells.push({
-      kind: 'unreadable-session',
-      detail: `session ${state.session_id} has no readable log under ${sessionsDir ?? '(no DSH_HOME)'}; the trajectory could not be judged`,
-    })
-  }
   const checkRows = detectGateThrashing(resolvedRun, smells)
   const consistency = checkProjectionConsistency(resolvedRun, state, tree.lead, tree.children, home, {
     buildProcess: options.buildProcess,
```

## 修复关联

`packages/bizsim-pack/src/lib/gates/structure.ts` (`compassErrors`), `packages/bizsim-pack/src/lib/navigation.ts`, `tests/lib/gates/gate-strength.spec.ts`
