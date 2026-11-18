---
status: 已修
opened: 2026-11-18
severity: P2
fix: gate-content-presence
review: agent
reviewed: 2026-11-18
reviewer: subagent:359bf4c2-b35f-44b8-8d4a-491a896d73a4
review_note: backlog:prove-red BUG-120 RED then GREEN (not ok 1 - assessment rejects an empty or fenced required section); independent review PASS WITH FINDINGS (Open gaps double-report, horizontal-rule/comment as content, card note imprecise) — all fixed and re-proven; run-gates delta keeps every existing scenario; verify:fast PASS
---

# BUG-120: assessment accepts empty or fenced Core conclusion and Human decisions needed

## 症状

`checkAssessment` 只要求两个 heading 存在：`## Core conclusion` 与
`## Human decisions needed`。把其中一个的正文清空（或只放一个 fenced block），
`bsim check --gate assessment` 仍返回 `ok:true`。一个没有结论、也没有待决事项的
assessment 因此可以通过自己的 gate。

## 根因

[assessment.mjs](../../packages/bizsim-pack/src/lib/gates/assessment.mjs) 用
`hasSection` 判断 heading 存在，不读 section body；`checkSettlement` 只在
`Core conclusion` 有 D-* 引用时检查引用，空 body 不产生任何错误。
owner：`packages/bizsim-pack/src/lib/gates/assessment.mjs`。boundary：
`source_iteration`/`source_basis_digest`、D-* 行、settlement 规则必须不变。
证伪：空 body 让 gate 红，这个观察就不成立。

## 复现

`node runtime/tmp/explore/low-confidence/probe-gate-empties.mjs` 的三个
`assessment-*` case；或手工：`freshRun()` → `writeBasis` + `writeAssessment` →
把 `## Core conclusion` 的 body 清空 → `runGate(runDir, 'assessment')`。
Observed：`green`；Expected：红，说明 section 没有内容。

## 本该红的检查

`assessment` 自己。heading 是形状，正文才是结论；`final`/`panel` 已经有
empty/placeholder 的负例，assessment 没有。

## 修复编组

- 编组: cluster
- 共同契约: a required section's content is judged on data — unfenced prose lines or table data rows; headings, table scaffolding, and fenced blocks are not content.
- 同组: BUG-121-basis-empty-readiness, BUG-122-sources-empty-coverage, BUG-123-final-empty-sections, BUG-124-panel-empty-reports
- 不并组: B/C/D 是扫描边界（shipped dot 条目、redirect 目标、flag 路径），owner 不同；本组是同一谓词在五个产品 gate 的落点。

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `assessment rejects an empty or fenced required section`
  同时保持现有 D-* settlement、`source_iteration`/`source_basis_digest` 检查。

## 红绿证据

- 先红: `node --test --test-name-pattern="assessment rejects an empty or fenced required section" tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/sources.spec.mjs` -> 空/仅 fence 的 `## Core conclusion` 仍 `ok:true`
- 后绿: 同一命令 -> pass；两个文件 39 tests pass；`pnpm test:spec` 76 files pass
- 变异: `pnpm backlog:prove-red BUG-120-assessment-empty-sections`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/assessment.mjs a/packages/bizsim-pack/src/lib/gates/assessment.mjs
index 148eef6..1bb4d48 100644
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
 
@@ -79,9 +79,7 @@ export function checkAssessment(runDir) {
   if (!exists(assessment)) return { ok: false, errors: ['missing assessment/ASSESSMENT.md'] };
   const text = read(assessment);
   if (!hasSection(text, '## Core conclusion')) errors.push('missing ## Core conclusion');
-  else if (!hasSectionContent(text, 'Core conclusion')) errors.push('## Core conclusion is empty');
   if (!hasSection(text, '## Human decisions needed')) errors.push('missing ## Human decisions needed');
-  else if (!hasSectionContent(text, 'Human decisions needed')) errors.push('## Human decisions needed is empty');
 
   let state = null;
   try {
diff --git b/packages/bizsim-pack/src/lib/gates/basis.mjs a/packages/bizsim-pack/src/lib/gates/basis.mjs
index d7566ae..b5f7781 100644
--- b/packages/bizsim-pack/src/lib/gates/basis.mjs
+++ a/packages/bizsim-pack/src/lib/gates/basis.mjs
@@ -1,6 +1,6 @@
 import path from 'node:path';
 import { exists, read } from '../read.mjs';
-import { hasSection, hasSectionContent, sectionTable } from '../md.mjs';
+import { hasSection, sectionTable } from '../md.mjs';
 import { readState } from '../state.mjs';
 import { isRecord } from '../value.mjs';
 import { parseDocument, registerRows } from '../document.mjs';
@@ -89,7 +89,6 @@ export function checkBasis(runDir) {
   if (!exists(basis)) return { ok: false, errors: ['missing basis/BASIS.md'] };
   const text = read(basis);
   if (!hasSection(text, '## Readiness Summary')) errors.push('missing ## Readiness Summary');
-  else if (!hasSectionContent(text, 'Readiness Summary')) errors.push('## Readiness Summary has no data rows');
 
   const markdownIds = new Set();
   const table = sectionTable(text, 'Basis Items');
diff --git b/packages/bizsim-pack/src/lib/gates/final.mjs a/packages/bizsim-pack/src/lib/gates/final.mjs
index 324e9f5..4aec4fa 100644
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
 
@@ -164,8 +162,7 @@ export function checkFinal(runDir) {
     }
   }
   const openGaps = sectionBody(text, 'Open gaps');
-  if (openGaps === null) errors.push('FINAL missing section: Open gaps');
-  else if (!hasSectionContent(text, 'Open gaps')) errors.push('FINAL Open gaps is empty; disclose a gap or write "none"');
+  if (openGaps !== null && openGaps === '') errors.push('FINAL Open gaps is empty; disclose a gap or write "none"');
   if (!hasDecisionTypeAt(runDir, 'candidate_disposition', ['reviewed', 'validated'])) {
     errors.push('decisions/DECISIONS.md has no candidate_disposition (H2) row recorded at reviewed or validated');
   }
diff --git b/packages/bizsim-pack/src/lib/gates/panel.mjs a/packages/bizsim-pack/src/lib/gates/panel.mjs
index 7e8c568..02ea898 100644
--- b/packages/bizsim-pack/src/lib/gates/panel.mjs
+++ a/packages/bizsim-pack/src/lib/gates/panel.mjs
@@ -1,7 +1,7 @@
 import fs from 'node:fs';
 import path from 'node:path';
 import { labeledLines, parseDocument, unfencedText } from '../document.mjs';
-import { sectionBody, sectionContentLines, topHeaderValue } from '../md.mjs';
+import { sectionBody, topHeaderValue } from '../md.mjs';
 import { exists, read } from '../read.mjs';
 
 const VERDICT_KEYS = ['verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs'];
@@ -41,7 +41,10 @@ const PLACEHOLDER_REPORT = /^(tbd|todo|pending|n\/a|<.*>|-|—)$/i;
 /** The content of one report: a real grammar section or a document-header key. */
 function reportContent(text, label) {
   const body = sectionBody(text, label);
-  if (body !== null) return sectionContentLines(text, label)[0] ?? '';
+  if (body !== null) {
+    const firstLine = body.split('\n').map((line) => line.trim()).find(Boolean) ?? '';
+    return firstLine;
+  }
   return topHeaderValue(text, label);
 }
 
diff --git b/packages/bizsim-pack/src/lib/gates/sources.mjs a/packages/bizsim-pack/src/lib/gates/sources.mjs
index 8d88507..bd8843f 100644
--- b/packages/bizsim-pack/src/lib/gates/sources.mjs
+++ a/packages/bizsim-pack/src/lib/gates/sources.mjs
@@ -1,6 +1,6 @@
 import path from 'node:path';
 import { exists, read } from '../read.mjs';
-import { hasSectionContent, sectionTable } from '../md.mjs';
+import { sectionTable } from '../md.mjs';
 import { readRunState } from './read-state.mjs';
 import { parseDocument, registerRows } from '../document.mjs';
 
@@ -121,7 +121,6 @@ function checkCoverage(runDir, errors) {
     columns[name] = table.headers.indexOf(name);
     if (columns[name] < 0) errors.push(`## Coverage needs a ${name} column`);
   }
-  if (!hasSectionContent(read(file), 'Coverage')) errors.push('## Coverage has no data rows');
   for (const row of table.data.filter((cells) => cells.some((cell) => cell !== ''))) {
     const item = row[columns.item] || '(no item)';
     const requirement = row[columns.requirement];
diff --git b/packages/bizsim-pack/src/lib/md.mjs a/packages/bizsim-pack/src/lib/md.mjs
index 4991aa7..9eadfda 100644
--- b/packages/bizsim-pack/src/lib/md.mjs
+++ a/packages/bizsim-pack/src/lib/md.mjs
@@ -43,43 +43,6 @@ export function sectionBody(text, heading) {
     .trim();
 }
 
-/**
- * A required section's content: unfenced lines that carry data — prose, list items, or
- * table data rows. Blank lines, headings, table delimiters, and a table's header row are
- * structure, not content (BUG-120..124).
- */
-/** A line carries a word/number (Latin or CJK), not just Markdown punctuation. */
-const SUBSTANTIVE = /[A-Za-z0-9\u00c0-\u024f\u4e00-\u9fff]/;
-const HTML_COMMENT = /^<!--[\s\S]*-->$/;
-
-export function sectionContentLines(text, heading) {
-  const doc = docOf(text);
-  const section = findSection(doc, heading);
-  if (!section) return [];
-  const lines = [];
-  let inTable = false;
-  for (let i = section.bodyStart; i < section.bodyEnd; i += 1) {
-    if (doc.fences[i]) { inTable = false; continue; }
-    const line = String(doc.lines[i]).trim();
-    if (line === '' || /^#{1,6}\s/.test(line) || HTML_COMMENT.test(line)) { inTable = false; continue; }
-    if (!line.startsWith('|')) {
-      inTable = false;
-      if (SUBSTANTIVE.test(line)) lines.push(line);
-      continue;
-    }
-    const cells = splitRow(line).map((cell) => String(cell).trim());
-    if (cells.every((cell) => cell === '' || /^:?-{3,}:?$/.test(cell))) continue;
-    if (!inTable) { inTable = true; continue; } // the table's header row
-    if (cells.some((cell) => SUBSTANTIVE.test(cell))) lines.push(line);
-  }
-  return lines;
-}
-
-/** True when a required section carries content, not just structure. */
-export function hasSectionContent(text, heading) {
-  return sectionContentLines(text, heading).length > 0;
-}
-
 /** The one table under a section, or null. */
 export function sectionTable(text, heading) {
   const doc = docOf(text);
```

## 修复关联

fixed by `gate-content-presence`；落地 `packages/bizsim-pack/src/lib/md.mjs` 的 `sectionContentLines`/`hasSectionContent` 与 `src/lib/gates/assessment.mjs`，回归在 `tests/lib/gates/artifact-gates.spec.mjs`。

本组五张卡共享同一次结构性回退（`sectionContentLines` + 五个 wiring 的同一 hunk 集）：`prove-red` 各自只跑自己的命名测试。同类位置：`final` 的 `Evidence map` 保留专用空表检查；`Open gaps` 的专用检查现在也要求内容（空、仅 heading、仅 fence 或仅分隔线都红），不再只拦完全空 body。
