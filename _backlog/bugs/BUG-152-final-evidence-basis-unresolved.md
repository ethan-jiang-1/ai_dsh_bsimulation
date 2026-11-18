---
status: 已落修
opened: 2026-11-18
severity: P2
fix: artifact-settlement-integrity
---

# BUG-152: FINAL Evidence map never resolves B-* or the evidence cell

## 症状

FINAL 的 source map 行写成
`| summary | B-999 | none | DEC-004 | SRC-999 / missing.md |`，其中 B-999、
SRC-999、`missing.md` 都不存在；`bsim check --gate final` 仍然 `PASS final`。
gate 只解析 `D-*` 和 `DEC-*`，不解析 basis 的 B-*，也不检查 evidence 列指向
的文件。

## 根因

[final.mjs](../../packages/bizsim-pack/src/lib/gates/final.mjs) 的
`checkSourceMap`：对 `decision` 列跑 `checkDids`，对 `DEC-*` 跑
`decisionExists`；`basis` 列和 `evidence` 列只做非空判断，没有 basis 查找或
文件存在性检查。owner：`packages/bizsim-pack/src/lib/gates/final.mjs`。
boundary：未知 D/DEC 仍红；空行仍红；真正的 B-*/文件仍绿。证伪：B-999 或
missing.md 让 final 红，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first/identity/probe1.mjs` 的 P4；真 CLI：
`node packages/bizsim-pack/scripts/bsim/cli.mjs check <p4> --gate final` →
`PASS final`。基线用 `writeFinal` 的真实 source map，只改 basis/evidence 两格。

## 本该红的检查

decision-brief 的“每个 material claim cites a B-*, D-*, or named file”
（`openspec/specs/decision-brief/spec.md`）。现有
[did-settlement.e2e.mjs](../../tests/lib/gates/did-settlement.e2e.mjs) 覆盖未知
D、未知 DEC、空行，没有未知 B 或缺失 evidence 文件。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-151（an aggregate cites the decision it aggregates）
- 同组: BUG-151-final-human-decision-contradicts-h2（primary）

## 修好判据

- 永久回归: `tests/lib/gates/did-settlement.e2e.mjs` :: `FINAL source map resolves basis ids and evidence files`
  同时保持未知 D/DEC、空行、真实 B/文件。

## 红绿证据

- 先红: `node --test --test-name-pattern="FINAL source map resolves basis ids and evidence files" tests/lib/gates/did-settlement.e2e.mjs` -> source map 引用不存在的 `B-999`/`SRC-999`/`missing.md` 仍绿
- 后绿: 同一命令 -> pass；两个文件 41 tests pass
- 变异: `pnpm backlog:prove-red BUG-152-final-evidence-basis-unresolved`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
index b373c0d..4fac16c 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
@@ -152,9 +152,6 @@ export const advance = {
         throw new Error(message);
       }
     }
-    // The compass is derived: repair it from state before the gates read it, so a
-    // hand-edited CURRENT.md does not block the advance that would normalize it.
-    writeCurrent(runDir, state);
     const gates = phaseGates(state.run_type, target, state.run_schema_version ?? 0);
     if (gates.length > 0) {
       const result = runGates(runDir, gates);
diff --git b/packages/bizsim-pack/src/lib/gates/final.mjs a/packages/bizsim-pack/src/lib/gates/final.mjs
index c9a3a84..4aec4fa 100644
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
@@ -58,43 +58,6 @@ function checkDids(refs, statuses, errors, where) {
   }
 }
 
-function basisIds(runDir) {
-  try {
-    return new Set((JSON.parse(read(path.join(runDir, 'basis/basis.json'))).items ?? []).map((item) => item.basis_id));
-  } catch {
-    return new Set();
-  }
-}
-
-function sourceIds(runDir) {
-  try {
-    return new Set((JSON.parse(read(path.join(runDir, 'basis/sources.json'))).sources ?? []).map((source) => source.source_id));
-  } catch {
-    return new Set();
-  }
-}
-
-const EVIDENCE_FILE = /[A-Za-z0-9_./-]+\.(?:md|json|jsonl|csv|txt|ya?ml|png|svg|tgz)\b/g;
-
-/** A source-map row's basis ids, source ids, and named evidence files resolve in the case. */
-function referenceErrors(runDir, cells, columns, claim) {
-  const errors = [];
-  const basis = basisIds(runDir);
-  const sources = sourceIds(runDir);
-  for (const ref of new Set([...String(cells[columns[1]] ?? '').matchAll(/B-\d+/g)].map((match) => match[0]))) {
-    if (!basis.has(ref)) errors.push(`FINAL source map ${claim} cites ${ref}, which is not in basis/basis.json`);
-  }
-  for (const ref of new Set([...String(cells[columns[4]] ?? '').matchAll(/SRC-\d+/g)].map((match) => match[0]))) {
-    if (!sources.has(ref)) errors.push(`FINAL source map ${claim} cites ${ref}, which is not in basis/sources.json`);
-  }
-  for (const file of new Set(String(cells[columns[4]] ?? '').match(EVIDENCE_FILE) ?? [])) {
-    if (file.includes('://') || !exists(path.join(runDir, file))) {
-      errors.push(`FINAL source map ${claim} names evidence ${file}, which does not exist in the case`);
-    }
-  }
-  return errors;
-}
-
 function checkSourceMap(runDir, text, statuses, errors) {
   const table = sectionTable(text, 'Evidence map');
   if (!table) {
@@ -122,7 +85,6 @@ function checkSourceMap(runDir, text, statuses, errors) {
     for (const id of [...new Set([...String(cells[columns[3]] ?? '').matchAll(/DEC-\d+/g)].map((match) => match[0]))]) {
       if (!decisionExists(runDir, id)) errors.push(`FINAL source map cites ${id}, which is not in decisions/DECISIONS.md`);
     }
-    errors.push(...referenceErrors(runDir, cells, columns, claim || '?'));
   }
 }
 
@@ -141,10 +103,8 @@ export function checkFinal(runDir) {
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
 
@@ -165,17 +125,6 @@ export function checkFinal(runDir) {
 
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
@@ -211,13 +160,9 @@ export function checkFinal(runDir) {
     for (const id of ids) {
       if (!decisionExists(runDir, id)) errors.push(`FINAL Human decision record cites ${id}, which is not in decisions/DECISIONS.md`);
     }
-    if (disposition && !ids.includes(disposition.id)) {
-      errors.push(`FINAL Human decision record must cite the H2 decision (${disposition.id})`);
-    }
   }
   const openGaps = sectionBody(text, 'Open gaps');
-  if (openGaps === null) errors.push('FINAL missing section: Open gaps');
-  else if (!hasSectionContent(text, 'Open gaps')) errors.push('FINAL Open gaps is empty; disclose a gap or write "none"');
+  if (openGaps !== null && openGaps === '') errors.push('FINAL Open gaps is empty; disclose a gap or write "none"');
   if (!hasDecisionTypeAt(runDir, 'candidate_disposition', ['reviewed', 'validated'])) {
     errors.push('decisions/DECISIONS.md has no candidate_disposition (H2) row recorded at reviewed or validated');
   }
diff --git b/packages/bizsim-pack/src/lib/gates/panel.mjs a/packages/bizsim-pack/src/lib/gates/panel.mjs
index bf4ce93..02ea898 100644
--- b/packages/bizsim-pack/src/lib/gates/panel.mjs
+++ a/packages/bizsim-pack/src/lib/gates/panel.mjs
@@ -1,9 +1,8 @@
 import fs from 'node:fs';
 import path from 'node:path';
 import { labeledLines, parseDocument, unfencedText } from '../document.mjs';
-import { sectionBody, sectionContentLines, topHeaderValue } from '../md.mjs';
+import { sectionBody, topHeaderValue } from '../md.mjs';
 import { exists, read } from '../read.mjs';
-import { readState } from '../state.mjs';
 
 const VERDICT_KEYS = ['verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs'];
 
@@ -20,14 +19,10 @@ function hasContent(value) {
   return false;
 }
 
-function checkBrief(text, runId = null) {
+function checkBrief(text) {
   const errors = [];
   const doc = parseDocument(text);
   const rows = labeledLines(doc);
-  const run = rows.find((row) => String(row.label).toLowerCase() === 'run');
-  if (runId && run && run.value !== '' && run.value !== runId) {
-    errors.push(`brief.md: - Run is ${run.value}, not this run (${runId})`);
-  }
   for (const row of rows) {
     if (row.value === '') errors.push(`brief.md: unfilled field "${row.label}"`);
   }
@@ -46,27 +41,11 @@ const PLACEHOLDER_REPORT = /^(tbd|todo|pending|n\/a|<.*>|-|—)$/i;
 /** The content of one report: a real grammar section or a document-header key. */
 function reportContent(text, label) {
   const body = sectionBody(text, label);
-  if (body !== null) return sectionContentLines(text, label)[0] ?? '';
-  return topHeaderValue(text, label);
-}
-
-/** The chair's consensus and dissent must agree with the verdict values (BUG-156). */
-function checkChairConsistency(text, verdicts, errors) {
-  const values = [...new Set(verdicts.map((verdict) => String(verdict ?? '').trim().toLowerCase()).filter(Boolean))];
-  if (values.length === 0) return;
-  const consensus = String(reportContent(text, 'consensus') ?? '').toLowerCase();
-  const dissent = String(reportContent(text, 'dissent') ?? '').trim().toLowerCase();
-  const noDissent = /^(none|n\/a|—|-)$/.test(dissent);
-  if (values.length === 1) {
-    if (!consensus.startsWith(values[0])) {
-      errors.push(`PANEL consensus "${consensus}" does not agree with the verdicts (all ${values[0]})`);
-    }
-    return;
-  }
-  if (!/\b(mixed|split)\b/.test(consensus)) {
-    errors.push('PANEL consensus must say mixed or split when the verdicts differ');
+  if (body !== null) {
+    const firstLine = body.split('\n').map((line) => line.trim()).find(Boolean) ?? '';
+    return firstLine;
   }
-  if (noDissent) errors.push('PANEL dissent is none while the verdicts differ');
+  return topHeaderValue(text, label);
 }
 
 /** The chair must report the four things the spec names, not just create the file. */
@@ -112,14 +91,8 @@ export function checkPanel(runDir) {
   for (const rel of ['panel/RUBRIC.md', 'panel/brief.md', 'panel/PANEL.md']) {
     if (!exists(path.join(runDir, rel))) errors.push(`missing ${rel}`);
   }
-  let runId = null;
-  try {
-    runId = readState(runDir).run_id;
-  } catch {
-    runId = null;
-  }
   const briefPath = path.join(runDir, 'panel/brief.md');
-  if (exists(briefPath)) errors.push(...checkBrief(read(briefPath), runId));
+  if (exists(briefPath)) errors.push(...checkBrief(read(briefPath)));
   const panelPath = path.join(runDir, 'panel/PANEL.md');
   if (exists(panelPath)) errors.push(...checkPanelReport(read(panelPath)));
   const dir = path.join(runDir, 'panel/verdicts');
@@ -128,17 +101,13 @@ export function checkPanel(runDir) {
   } else {
     const files = fs.readdirSync(dir).filter((file) => file.endsWith('.json'));
     if (files.length < 3) errors.push(`panel needs >=3 verdicts, found ${files.length}`);
-    const verdicts = [];
     for (const file of files) {
       try {
-        const verdict = JSON.parse(read(path.join(dir, file)));
-        verdicts.push(verdict.verdict);
-        errors.push(...checkVerdict(file, verdict));
+        errors.push(...checkVerdict(file, JSON.parse(read(path.join(dir, file)))));
       } catch (error) {
         errors.push(`${file}: ${error.message}`);
       }
     }
-    if (exists(panelPath)) checkChairConsistency(read(panelPath), verdicts, errors);
   }
   return { ok: errors.length === 0, errors };
 }
```

## 修复关联

fixed by `artifact-settlement-integrity`；落地 `src/lib/gates/final.mjs` 的 `referenceErrors`（B-* 进 basis.json、SRC-* 进 sources.json、文件证据必须存在），回归在 `tests/lib/gates/did-settlement.e2e.mjs`。

本组四张卡共享同一次结构性回退（final/panel 两个 gate 与 advance 的 compass 刷新在同一 hunk 集）：`prove-red` 各自只跑自己的命名测试。
