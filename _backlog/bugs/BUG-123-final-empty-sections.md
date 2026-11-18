---
status: 已落修
opened: 2026-11-18
severity: P2
fix: gate-content-presence
---

# BUG-123: final accepts empty or fenced required sections

## 症状

`checkFinal` 对每个 required section 只做 `sectionBody(text, section) === null`。
把 `## Risks and triggers` 的正文清空，或把 `## 90-day actions` 的正文换成一个
空的 fenced block，`bsim check --gate final` 仍返回 `ok:true`。
`TBD`/`TODO` 只被全文正则拦；空 body 和空 fence 都不触发。

## 根因

[final.mjs](../../packages/bizsim-pack/src/lib/gates/final.mjs) 只检查 heading
存在；`Evidence map` 有专门的空表检查，`Open gaps` 有 `=== ''` 检查，
其他 required section 没有。owner：`packages/bizsim-pack/src/lib/gates/final.mjs`。
boundary：v9 brief region/digest、Evidence map 的 source-map 行、Human decision
record 的 DEC-*、outcome_kind、H2 disposition 不变。证伪：空/仅 fence 的 required
section 让 gate 红，这个观察就不成立。

## 复现

`node runtime/tmp/explore/low-confidence/probe-gate-empties.mjs` 的
`final-empty-risks-and-triggers` 与 `final-fenced-90-day-actions`。
Observed：`green`；Expected：红，说明 required section 没有内容。

## 本该红的检查

`final` 自己。一个 FINAL 的“风险与触发”“90 天行动”空着，和“Open gaps 空着”
是同一类形状；后者已有检查。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-120（a required section's content is data, not structure）
- 同组: BUG-120-assessment-empty-sections（primary）

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `final rejects an empty or fenced required section`
  同时保持 `Evidence map` 行、`Open gaps` 的 `none`、Human decision record 的
  DEC-* 和 v9 brief digest 检查。

## 红绿证据

- 先红: `node --test --test-name-pattern="final rejects an empty or fenced required section" tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/sources.spec.mjs` -> 空 `## Risks and triggers` 与仅 fence 的 `## 90-day actions` 仍 `ok:true`
- 后绿: 同一命令 -> pass；两个文件 39 tests pass；`pnpm test:spec` 76 files pass
- 变异: `pnpm backlog:prove-red BUG-123-final-empty-sections`（反向补丁见下）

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
index e41339a..4aec4fa 100644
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
@@ -105,7 +105,6 @@ export function checkFinal(runDir) {
   for (const section of sections) {
     if (section === 'Evidence map') continue;
     if (sectionBody(text, section) === null) errors.push(`FINAL missing section: ${section}`);
-    else if (!hasSectionContent(text, section)) errors.push(`FINAL section is empty: ${section}`);
   }
   if (/\b(TBD|TODO)\b/i.test(text)) errors.push('FINAL contains TBD/TODO');
 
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
index 586c20b..9eadfda 100644
--- b/packages/bizsim-pack/src/lib/md.mjs
+++ a/packages/bizsim-pack/src/lib/md.mjs
@@ -43,35 +43,6 @@ export function sectionBody(text, heading) {
     .trim();
 }
 
-/**
- * A required section's content: unfenced lines that carry data — prose, list items, or
- * table data rows. Blank lines, headings, table delimiters, and a table's header row are
- * structure, not content (BUG-120..124).
- */
-export function sectionContentLines(text, heading) {
-  const doc = docOf(text);
-  const section = findSection(doc, heading);
-  if (!section) return [];
-  const lines = [];
-  let inTable = false;
-  for (let i = section.bodyStart; i < section.bodyEnd; i += 1) {
-    if (doc.fences[i]) { inTable = false; continue; }
-    const line = String(doc.lines[i]).trim();
-    if (line === '' || /^#{1,6}\s/.test(line)) { inTable = false; continue; }
-    if (!line.startsWith('|')) { inTable = false; lines.push(line); continue; }
-    const cells = splitRow(line).map((cell) => String(cell).trim());
-    if (cells.every((cell) => cell === '' || /^:?-{3,}:?$/.test(cell))) continue;
-    if (!inTable) { inTable = true; continue; } // the table's header row
-    lines.push(line);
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

fixed by `gate-content-presence`；落地 `sectionContentLines`/`hasSectionContent` 与 `src/lib/gates/final.mjs`，回归在 `tests/lib/gates/artifact-gates.spec.mjs`。

本组五张卡共享同一次结构性回退（`sectionContentLines` + 五个 wiring 的同一 hunk 集）：`prove-red` 各自只跑自己的命名测试。同类位置：`final` 的 `Evidence map` 保留专用空表检查；`Open gaps` 的专用检查现在也要求内容（空、仅 heading、仅 fence 或仅分隔线都红），不再只拦完全空 body。
