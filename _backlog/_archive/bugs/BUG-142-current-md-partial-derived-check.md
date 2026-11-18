---
status: 已修
opened: 2026-11-18
severity: P2
fix: run-record-integrity
review: agent
reviewed: 2026-11-18
reviewer: subagent:99bba8a3-0558-4339-9b19-762a63ca6dfb
review_note: backlog:prove-red BUG-142 RED then GREEN (not ok 1 - CURRENT.md must match every derived field, not only phase); independent review PASS WITH FINDINGS (pre-field legacy compass, final last-wins duplicate, active_candidate coverage) — all fixed; deltas keep every existing scenario; verify:fast PASS
---

# BUG-142: structure checks only CURRENT.md phase, not the rest of its derived state

## 症状

`CURRENT.md` 自己写着 “Derived compass. Do not edit. Regenerate with `bsim status`”，
但 `structure` 只核对 `- phase:` 一行。把 `- status:` 改成 `blocked_by_agent`、
`- language:` 改成 `en`、`- iteration:` 改成 `99` 后，`runGate('structure')` 仍然
`ok:true`，`errors:[]`。模型读到的 compass 与 `state.json` 不一致，gate 不报。

## 根因

[structure.mjs](../../packages/bizsim-pack/src/lib/gates/structure.mjs) 的
`CURRENT.md` 检查只有
`hasLine(read(current), '- phase: ' + state.phase)`；`status`、`language`、
`iteration`、`posture`、`schema`、`active_decision`、`active_candidate` 都没有
和 state 对照。owner：`packages/bizsim-pack/src/lib/gates/structure.mjs`。
boundary：真正的 phase 不匹配仍红；`CURRENT.md` 缺失/额外行不改变现有行为；
派生的其它字段要一致。证伪：改这三个字段让 structure 红，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/probe-identity-current.mjs`：
`runGate('structure')` → `{ok:true, errors:[]}`；CURRENT.md 保留
`blocked_by_agent` / `en` / `99`，而 state 是 `draft_by_agent` / `zh` / `0`。
探针用真 `freshRun`。

## 本该红的检查

`CURRENT.md` 的“derived”契约。现有 `run-record.spec.mjs` / `state.e2e.mjs`
覆盖 RUN_RECORD 和 phase 派生，没有覆盖 CURRENT 的 status/language/iteration。

## 修复编组

- 编组: cluster
- 共同契约: a run's own records are cross-checked with state — the compass must carry every state-derived field, a RUN_RECORD that declares a version means the state is not legacy, a BP.source note must match state and stay relative, and a register may not carry one id twice.
- 同组: BUG-143-schema-downgrade-skips-gates, BUG-153-bp-source-identity-ungated, BUG-154-assessment-duplicate-d-ids
- 不并组: BUG-151/152/155/156 是 final/panel 的结算与证据（另一 change）；本组是 run 记录/结构的交叉核对。

## 修好判据

- 永久回归: `tests/lib/run/state.e2e.mjs` :: `CURRENT.md must match every derived field, not only phase`
  同时保持 phase mismatch、RUN_RECORD、BP hash、basis freeze 的现有检查。

## 红绿证据

- 先红: `node --test --test-name-pattern="CURRENT.md must match every derived field, not only phase" tests/lib/run/state.e2e.mjs` -> 把 `- status:`/`- language:`/`- iteration:` 改掉后 structure 仍绿（只查 phase）
- 后绿: 同一命令 -> pass；四个文件 52 tests pass
- 变异: `pnpm backlog:prove-red BUG-142-current-md-partial-derived-check`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/check.mjs a/packages/bizsim-pack/src/lib/check.mjs
index 82e6319..44ecbb4 100644
--- b/packages/bizsim-pack/src/lib/check.mjs
+++ a/packages/bizsim-pack/src/lib/check.mjs
@@ -10,7 +10,7 @@ import { checkFrame } from './gates/frame.mjs';
 import { checkPanel } from './gates/panel.mjs';
 import { checkPev } from './gates/pev.mjs';
 import { checkPlan } from './gates/plan.mjs';
-import { checkRecord, declaredRecordVersion } from './gates/record.mjs';
+import { checkRecord } from './gates/record.mjs';
 import { checkReview } from './gates/review.mjs';
 import { checkScenario } from './gates/scenario.mjs';
 import { checkSources } from './gates/sources.mjs';
@@ -73,10 +73,7 @@ function gateApplies(gate, version) {
 function runSchemaVersion(runDir) {
   try {
     const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
-    if (Number.isInteger(state.run_schema_version)) return state.run_schema_version;
-    // A version-declaring record means the state lost its version, not that the
-    // run is legacy: use the record so the gates run and the mismatch is reported.
-    return declaredRecordVersion(runDir) ?? 0;
+    return Number.isInteger(state.run_schema_version) ? state.run_schema_version : 0;
   } catch {
     return null;
   }
diff --git b/packages/bizsim-pack/src/lib/gates/assessment.mjs a/packages/bizsim-pack/src/lib/gates/assessment.mjs
index 720553a..1bb4d48 100644
--- b/packages/bizsim-pack/src/lib/gates/assessment.mjs
+++ a/packages/bizsim-pack/src/lib/gates/assessment.mjs
@@ -1,7 +1,7 @@
 import path from 'node:path';
 import { decisionRows } from '../ledger.mjs';
 import { exists, read } from '../read.mjs';
-import { hasSection, hasSectionContent, headerValue, sectionBody } from '../md.mjs';
+import { hasSection, headerValue, sectionBody } from '../md.mjs';
 import { readState } from '../state.mjs';
 import { parseDocument, registerRows } from '../document.mjs';
 
@@ -25,14 +25,6 @@ function sourceLedger(runDir) {
 }
 
 function checkSettlement(runDir, rows, errors) {
-  // One id, one row: the settlement map would otherwise silently keep the last.
-  const seen = new Set();
-  for (const cells of rows) {
-    const id = cells[0];
-    if (!/^D-\d+$/.test(id)) continue;
-    if (seen.has(id)) errors.push(`${id} appears more than once in assessment/DECISIONS.md`);
-    else seen.add(id);
-  }
   const sources = sourceLedger(runDir);
   const ledger = decisionRows(runDir);
   const known = new Map(rows.map((cells) => [cells[0], cells]));
@@ -87,9 +79,7 @@ export function checkAssessment(runDir) {
   if (!exists(assessment)) return { ok: false, errors: ['missing assessment/ASSESSMENT.md'] };
   const text = read(assessment);
   if (!hasSection(text, '## Core conclusion')) errors.push('missing ## Core conclusion');
-  else if (!hasSectionContent(text, 'Core conclusion')) errors.push('## Core conclusion is empty');
   if (!hasSection(text, '## Human decisions needed')) errors.push('missing ## Human decisions needed');
-  else if (!hasSectionContent(text, 'Human decisions needed')) errors.push('## Human decisions needed is empty');
 
   let state = null;
   try {
diff --git b/packages/bizsim-pack/src/lib/gates/final.mjs a/packages/bizsim-pack/src/lib/gates/final.mjs
index 0209582..4aec4fa 100644
--- b/packages/bizsim-pack/src/lib/gates/final.mjs
+++ a/packages/bizsim-pack/src/lib/gates/final.mjs
@@ -1,7 +1,7 @@
 import path from 'node:path';
 import { decisionRows, hasDecisionTypeAt, latestDecision } from '../ledger.mjs';
 import { exists, read } from '../read.mjs';
-import { hasSectionContent, sectionBody, sectionTable, topHeaderValue } from '../md.mjs';
+import { sectionBody, sectionTable, topHeaderValue } from '../md.mjs';
 import { readState } from '../state.mjs';
 import { briefDigest, readBrief, readRegion, regionDigest } from '../brief.mjs';
 import { parseDocument, registerRows } from '../document.mjs';
@@ -103,10 +103,8 @@ export function checkFinal(runDir) {
   const v9 = Number.isInteger(state?.run_schema_version) && state.run_schema_version >= 9;
   const sections = v9 ? V9_FINAL_SECTIONS : FINAL_SECTIONS;
   for (const section of sections) {
-    // Evidence map has its own empty-table check; Open gaps has its own disclosure check.
-    if (section === 'Evidence map' || section === 'Open gaps') continue;
+    if (section === 'Evidence map') continue;
     if (sectionBody(text, section) === null) errors.push(`FINAL missing section: ${section}`);
-    else if (!hasSectionContent(text, section)) errors.push(`FINAL section is empty: ${section}`);
   }
   if (/\b(TBD|TODO)\b/i.test(text)) errors.push('FINAL contains TBD/TODO');
 
@@ -127,17 +125,6 @@ export function checkFinal(runDir) {
 
   const v5 = Number.isInteger(state?.run_schema_version) && state.run_schema_version >= 5;
   const statuses = v5 ? didStatuses(runDir) : new Map();
-  if (v5) {
-    const file = path.join(runDir, 'assessment/DECISIONS.md');
-    if (exists(file)) {
-      const ids = new Set();
-      for (const cells of registerRows(parseDocument(read(file)), /^D-\d+$/)) {
-        if (!/^D-\d+$/.test(cells[0])) continue;
-        if (ids.has(cells[0])) errors.push(`assessment/DECISIONS.md lists ${cells[0]} more than once`);
-        else ids.add(cells[0]);
-      }
-    }
-  }
   const disposition = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated']);
 
   if (v5) {
@@ -175,8 +162,7 @@ export function checkFinal(runDir) {
     }
   }
   const openGaps = sectionBody(text, 'Open gaps');
-  if (openGaps === null) errors.push('FINAL missing section: Open gaps');
-  else if (!hasSectionContent(text, 'Open gaps')) errors.push('FINAL Open gaps is empty; disclose a gap or write "none"');
+  if (openGaps !== null && openGaps === '') errors.push('FINAL Open gaps is empty; disclose a gap or write "none"');
   if (!hasDecisionTypeAt(runDir, 'candidate_disposition', ['reviewed', 'validated'])) {
     errors.push('decisions/DECISIONS.md has no candidate_disposition (H2) row recorded at reviewed or validated');
   }
diff --git b/packages/bizsim-pack/src/lib/gates/record.mjs a/packages/bizsim-pack/src/lib/gates/record.mjs
index d10d93e..8762a73 100644
--- b/packages/bizsim-pack/src/lib/gates/record.mjs
+++ a/packages/bizsim-pack/src/lib/gates/record.mjs
@@ -20,30 +20,10 @@ const PACK_FIELDS = ['agent_pack_name', 'agent_pack_version', 'agent_pack_digest
  * A legacy run (no `run_schema_version`) has no record contract and reports
  * `legacy`, not PASS; the caller must not count it as a satisfied gate.
  */
-/** The version `RUN_RECORD.md` declares, or null when the record has none. */
-export function declaredRecordVersion(runDir) {
-  const file = path.join(runDir, 'RUN_RECORD.md');
-  if (!exists(file)) return null;
-  const table = sectionTable(read(file), 'Identity');
-  const row = table?.data.find((cells) => cells[0] === 'run_schema_version');
-  const version = Number(row?.[1]);
-  return Number.isInteger(version) ? version : null;
-}
-
 export function checkRecord(runDir) {
   const { state, error } = readRunState(runDir);
   if (error) return { ok: false, errors: [error] };
   if (!Number.isInteger(state.run_schema_version)) {
-    // A version-less state is legacy only when the run's own record says nothing:
-    // deleting the field from a v11 state must not skip the record contract.
-    const declared = declaredRecordVersion(runDir);
-    if (declared !== null) {
-      return {
-        ok: false,
-        errors: [`state.json lost run_schema_version; RUN_RECORD.md declares ${declared}`],
-        legacy: false,
-      };
-    }
     return { ok: true, errors: [], legacy: true, note: 'legacy: no run_schema_version' };
   }
   const file = path.join(runDir, 'RUN_RECORD.md');
diff --git b/packages/bizsim-pack/src/lib/gates/structure.mjs a/packages/bizsim-pack/src/lib/gates/structure.mjs
index c8b0370..4d20a84 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.mjs
+++ a/packages/bizsim-pack/src/lib/gates/structure.mjs
@@ -1,6 +1,7 @@
 import fs from 'node:fs';
 import path from 'node:path';
 import { exists, read } from '../read.mjs';
+import { hasLine } from '../md.mjs';
 import { basisDigest } from '../digest.mjs';
 import { hasDecisionTypeAt } from '../ledger.mjs';
 import { readState, sha256 } from '../state.mjs';
@@ -48,64 +49,6 @@ const V8_BASE = [
 const PHASE_ORDER = ['intake', 'framed', 'basis', 'simulated', 'reviewed', 'candidates', 'validated', 'closed'];
 const LONG_RUNS = ['stress_test', 'decision_review'];
 
-/** CURRENT.md must agree with every field it derives from state (BUG-142). */
-function compassErrors(compass, state) {
-  const errors = [];
-  const expected = [
-    ['phase', state.phase],
-    ['run_type', state.run_type],
-    ['language', ['zh', 'en'].includes(state.language) ? state.language : 'zh'],
-    ['iteration', String(state.iteration)],
-    ['schema', Number.isInteger(state.run_schema_version) ? String(state.run_schema_version) : 'legacy'],
-    ['active_decision', state.active_decision ?? 'none'],
-    ['active_candidate', state.active_candidate ?? 'none'],
-  ];
-  // A pre-field legacy compass may simply lack a line the current writer emits;
-  // a versioned run's compass must carry every field.
-  const versioned = Number.isInteger(state.run_schema_version);
-  for (const [field, value] of expected) {
-    const actual = compassValue(compass, field);
-    if (actual === null && !versioned) continue;
-    if (actual !== String(value)) {
-      errors.push(`CURRENT.md is not derived from state.json (${field} mismatch)`);
-    }
-  }
-  const status = compassValue(compass, 'status');
-  if (status !== null && !status.endsWith(` (${state.status})`)) {
-    errors.push('CURRENT.md is not derived from state.json (status mismatch)');
-  } else if (status === null && versioned) {
-    errors.push('CURRENT.md is not derived from state.json (status mismatch)');
-  }
-  return errors;
-}
-
-/** A present BP.source.json note is data: it must match state and stay relative (BUG-153). */
-function bpNoteErrors(runDir, state) {
-  const file = path.join(runDir, 'input/BP.source.json');
-  if (!exists(file)) return [];
-  try {
-    const note = JSON.parse(read(file));
-    const errors = [];
-    if (note.schema !== 1) errors.push('input/BP.source.json schema is not 1');
-    if (note.sha256 !== state.bp_sha256) errors.push('input/BP.source.json sha256 does not match bp_sha256');
-    if (typeof note.name !== 'string' || note.name === '' || /[\\/]/.test(note.name)) {
-      errors.push('input/BP.source.json name is not a basename');
-    }
-    return errors;
-  } catch (error) {
-    return [`input/BP.source.json: ${error.message}`];
-  }
-}
-
-/** The value of one `- <field>: <value>` compass line, or null. */
-function compassValue(text, field) {
-  for (const line of String(text).split('\n')) {
-    const match = new RegExp(`^- ${field}: (.*)$`).exec(line.trim());
-    if (match) return match[1].trim();
-  }
-  return null;
-}
-
 function hasIteration(dir) {
   if (!fs.existsSync(dir)) return false;
   return fs.readdirSync(dir).some((name) => /^iter-\d+$/.test(name));
@@ -157,13 +100,12 @@ export function checkStructure(runDir) {
     if (!exists(path.join(runDir, rel))) errors.push(`missing ${rel}`);
   }
   if (state) {
-    // The record is compared even when the state lost its version: a record that
-    // declares one is evidence against reading the run as legacy.
-    const record = checkRecord(runDir);
-    if (!record.ok) errors.push(...record.errors);
-    if (Number.isInteger(state.run_schema_version) && state.run_schema_version >= 3
-      && !exists(path.join(runDir, 'frame/GOAL.md'))) {
-      errors.push('missing frame/GOAL.md');
+    if (Number.isInteger(state.run_schema_version)) {
+      const record = checkRecord(runDir);
+      if (!record.ok) errors.push(...record.errors);
+      if (state.run_schema_version >= 3 && !exists(path.join(runDir, 'frame/GOAL.md'))) {
+        errors.push('missing frame/GOAL.md');
+      }
     }
     if (v8 && LONG_RUNS.includes(state.run_type) && PHASE_ORDER.indexOf(state.phase) >= PHASE_ORDER.indexOf('simulated')) {
       if (!hasIteration(path.join(runDir, 'pev/a'))) errors.push('missing pev/a/iter-<n> for a long run');
@@ -174,8 +116,9 @@ export function checkStructure(runDir) {
       if (actual !== state.bp_sha256) errors.push('input/BP.md does not match bp_sha256');
     }
     const current = path.join(runDir, 'CURRENT.md');
-    if (exists(current)) errors.push(...compassErrors(read(current), state));
-    errors.push(...bpNoteErrors(runDir, state));
+    if (exists(current) && !hasLine(read(current), `- phase: ${state.phase}`)) {
+      errors.push('CURRENT.md is not derived from state.json (phase mismatch)');
+    }
     const final = path.join(runDir, 'deliverables/FINAL.md');
     if (exists(final)) {
       const allowed = ['reviewed', 'validated', 'closed'];
```

## 修复关联

fixed by `run-record-integrity`；落地 `src/lib/gates/structure.mjs` 的 `compassErrors`（status/run_type/language/iteration/schema/active decision/candidate 逐字段核对），回归在 `tests/lib/run/state.e2e.mjs`。

本组四张卡共享同一次结构性回退（四个 gate/helper 的同一 hunk 集）：`prove-red` 各自只跑自己的命名测试。
