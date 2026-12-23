---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1089-versioned-gate-legacy-bypass-on-missing-state-schema -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1089: Deleting run_schema_version from state.json makes versioned gates return legacy: true bypass

## 症状

Deleting `run_schema_version` from a v12 `state.json` (while `RUN_RECORD.md` still declares `12`) passes `validateState`, yet `checkSources`, `checkAuthorize`, `checkReview`, `checkBrief`, `runGate(runDir, "sources")`, `readiness`, `checkFrame`, and `checkAssessment` silently skip versioned checks (`ok: true, legacy: true`).

## 根因

`packages/bizsim-pack/src/lib/gates/read-state.ts` (`readVersionedGateState`) checks only `!Number.isInteger(res.state.run_schema_version)` without falling back to `declaredRecordVersion(runDir)` (unlike `runSchemaVersion()` right below it!). Similarly `frame.ts`, `assessment.ts`, `brief.ts`, and `brief-readiness.ts` read `stateSchemaVersion(state)` directly (`0`) instead of `effectiveStateSchemaVersion(runDir, state)`. Boundary: genuinely unversioned legacy runs (no `RUN_RECORD.md` version either) keep legacy behavior.

## 复现

`initRun` v12 `decision_review`, delete `state.run_schema_version`, rewrite `state.json`:
- `runSchemaVersion`: `12`
- `readVersionedGateState`: `{"early":{"ok":true,"errors":[],"legacy":true}}`
- `checkSources`/`checkAuthorize`/`checkReview`/`checkBrief`: all `{ ok: true, errors: [], legacy: true }`
- `readiness`: `{"state":"legacy"}`
- `checkFrame` (empty `GOAL.md`): `{ ok: true, legacy: true }`
- `checkAssessment` (missing reviewer/digest/iteration): `{ ok: true, errors: [] }`

## 本该红的检查

缺少 owner-pair 对拍：在保留 `RUN_RECORD.md` v12 的前提下删除 `state.json.run_schema_version`，断言所有门禁与 `runSchemaVersion` 一致 fail-closed。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `fails closed when state.json drops run_schema_version while RUN_RECORD declares a version`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "fails closed when state.json drops run_schema_version while RUN_RECORD declares a version" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1089-versioned-gate-legacy-bypass-on-missing-state-schema` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/brief-readiness.ts a/packages/bizsim-pack/src/lib/brief-readiness.ts
index 30a594bf..42d031a8 100644
--- b/packages/bizsim-pack/src/lib/brief-readiness.ts
+++ a/packages/bizsim-pack/src/lib/brief-readiness.ts
@@ -1,6 +1,7 @@
 import path from 'node:path'
+import { stateSchemaVersion } from './compat.ts'
 import { parseDocument, registerColumn, registerTable } from './document.ts'
-import { effectiveStateSchemaVersion, readState, type RunState } from './state.ts'
+import { readState, type RunState } from './state.ts'
 import { caseFiles, isArtifactReadError } from './read.ts'
 import { errorMessageOf, isRecord } from './value.ts'
 import {
@@ -100,7 +101,7 @@ export function readiness(runDir: string, options: ReadinessOptions = {}): Readi
   if (runState === null) {
     try { runState = readState(runDir) } catch { runState = null }
   }
-  if (runState && (effectiveStateSchemaVersion(runDir, runState) ?? 0) < BRIEF_SCHEMA_VERSION) {
+  if (runState && stateSchemaVersion(runState) < BRIEF_SCHEMA_VERSION) {
     return { state: 'legacy', completeness: 'legacy', evidence: 'legacy', judgments: 'legacy', missing: [], errors: [] }
   }
   if (briefError) {
diff --git b/packages/bizsim-pack/src/lib/gates/brief.ts a/packages/bizsim-pack/src/lib/gates/brief.ts
index cfa3278c..adf4cc38 100644
--- b/packages/bizsim-pack/src/lib/gates/brief.ts
+++ a/packages/bizsim-pack/src/lib/gates/brief.ts
@@ -1,7 +1,8 @@
 import path from 'node:path'
 import { caseFiles, finalFile, isArtifactReadError } from '../read.ts'
 import { sectionBody } from '../md.ts'
-import { effectiveStateSchemaVersion, readState, type RunState } from '../state.ts'
+import { stateSchemaVersion } from '../compat.ts'
+import { readState, type RunState } from '../state.ts'
 import {
   BRIEF_SCHEMA_VERSION,
   assessmentPath,
@@ -121,7 +122,7 @@ function checkBriefInner(runDir: string): GateCheckResult {
   } catch (error) {
     return { ok: false, errors: [`state: ${errorMessageOf(error)}`] }
   }
-  if ((effectiveStateSchemaVersion(runDir, state) ?? 0) < BRIEF_SCHEMA_VERSION) {
+  if (stateSchemaVersion(state) < BRIEF_SCHEMA_VERSION) {
     return {
       ok: true,
       errors: [],
diff --git b/packages/bizsim-pack/src/lib/gates/frame.ts a/packages/bizsim-pack/src/lib/gates/frame.ts
index 05aeea92..0c3ea143 100644
--- b/packages/bizsim-pack/src/lib/gates/frame.ts
+++ a/packages/bizsim-pack/src/lib/gates/frame.ts
@@ -5,7 +5,8 @@ import { isPlaceholderBlock, isPlaceholderText } from '../document.ts'
 import { sectionBody, sectionTable } from '../md.ts'
 import { latestDecision } from '../ledger.ts'
 import { readQuestion } from '../run-question.ts'
-import { effectiveStateSchemaVersion, readState, type RunState } from '../state.ts'
+import { stateSchemaVersion } from '../compat.ts'
+import { readState, type RunState } from '../state.ts'
 import { parsePosture } from '../posture.ts'
 import { errorMessageOf } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
@@ -85,13 +86,6 @@ function checkFrameInner(runDir: string): GateCheckResult {
     return { ok: false, errors: [`state: ${errorMessageOf(error)}`] }
   }
   if (!Number.isInteger(state.run_schema_version)) {
-    const effectiveVersion = effectiveStateSchemaVersion(runDir, state)
-    if (effectiveVersion !== null) {
-      return {
-        ok: false,
-        errors: [`state.json is missing run_schema_version while RUN_RECORD.md declares v${effectiveVersion}`],
-      }
-    }
     // The explicit-H0-confirm boundary applies to every schema: a legacy run
     // without a confirm row stays pending and cannot advance. No migration.
     const decision = latestDecision(runDir, 'frame_run', ['intake'])
@@ -114,13 +108,13 @@ function checkFrameInner(runDir: string): GateCheckResult {
     for (const table of FRAME_TABLES) {
       checkTable(text, table.heading, table.idPattern, table.fields, errors, { required: table.required })
     }
-    if ((effectiveStateSchemaVersion(runDir, state) ?? 0) >= 11) {
+    if (stateSchemaVersion(state) >= 11) {
       const posture = parsePosture(text)
       if (!posture.present) errors.push('missing ## Run posture table')
       else errors.push(...posture.errors)
     }
   }
-  if ((effectiveStateSchemaVersion(runDir, state) ?? 0) >= 8 && readQuestion(runDir) === '(H0 pending)') {
+  if (stateSchemaVersion(state) >= 8 && readQuestion(runDir) === '(H0 pending)') {
     errors.push('RUN.md decision question is missing or pending H0 confirmation')
   }
   const decision = latestDecision(runDir, 'frame_run', ['intake'])
diff --git b/packages/bizsim-pack/src/lib/gates/read-state.ts a/packages/bizsim-pack/src/lib/gates/read-state.ts
index d9c62a7e..cb476e40 100644
--- b/packages/bizsim-pack/src/lib/gates/read-state.ts
+++ a/packages/bizsim-pack/src/lib/gates/read-state.ts
@@ -29,20 +29,11 @@ export function readRunState(runDir: string): ReadRunStateResult {
   }
 }
 
-/** Read state and short-circuit legacy runs lacking both `run_schema_version` and record version cleanly. */
+/** Read state and short-circuit legacy runs lacking `run_schema_version` cleanly. */
 export function readVersionedGateState(runDir: string): VersionedGateStateResult {
   const res = readRunState(runDir)
   if (res.error !== undefined) return { early: { ok: false, errors: [res.error] } }
   if (!Number.isInteger(res.state.run_schema_version)) {
-    const recordVersion = declaredRecordVersion(runDir)
-    if (recordVersion !== null) {
-      return {
-        early: {
-          ok: false,
-          errors: [`state.json is missing run_schema_version while RUN_RECORD.md declares v${recordVersion}`],
-        },
-      }
-    }
     return { early: { ok: true, errors: [], legacy: true, note: 'legacy: no run_schema_version' } }
   }
   return { state: res.state }
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/read-state.ts` (`readVersionedGateState` vs `runSchemaVersion`)
- `packages/bizsim-pack/src/lib/gates/frame.ts`, `assessment.ts`, `brief.ts`, `brief-readiness.ts`
- 来源：Round 7 Hunter #3（Owner-pair 差分审计）。
