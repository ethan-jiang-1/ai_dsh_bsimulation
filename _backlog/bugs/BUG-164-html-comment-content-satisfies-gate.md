---
status: 已落修
opened: 2026-11-19
severity: P2
fix: markdown-structure-integrity
---

# BUG-164: HTML comments satisfy required sections and tables

## 症状

把 BASIS 的 `## Basis Items` 表、sources 的 `## Coverage` 表、scenarios 的
`## Scenario matrix`、FINAL 的 Evidence map、ASSESSMENT 的 `## Core conclusion`
或 frame 的 objective 整段放进 `<!-- ... -->` 注释里，gate 仍然 `ok:true`。人
在 rendered Markdown 里看不到这些内容，AI/审阅者却会以为 section 已填。R37 的
`hasSectionContent` 只跳过了“整行单行注释”，table/section body 解析并没有跳过
HTML 注释。

## 根因

[md.mjs](../../packages/bizsim-pack/src/lib/md.mjs) 的 `docOf`/`sectionBody`/
`sectionTable` 只处理 fenced code，不剥离 HTML comment 区间；
[document.mjs](../../packages/bizsim-pack/src/lib/document.mjs) 的 grammar 也
把注释里的 heading/table 当正文。owner：
`packages/bizsim-pack/src/lib/md.mjs` + `document.mjs`。boundary：真正的可见
table/section 仍绿；fenced code 里的伪 table 仍不是内容；注释**不能**满足 required
content；注释里的重复 heading 也不应触发 G8（见观察）。证伪：注释内容让 gate 红，
这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first-2/parsers/probe-gates.mjs`，结果在
`.../parsers/gate-results.json`：

- `C1-basis-table-in-comment` → basis ok:true
- `C3-sources-coverage-in-comment` → sources ok:true
- `C4-scenario-matrix-in-comment` → scenario ok:true
- `C5-final-evidence-map-in-comment` → final ok:true
- `C7-assessment-core-conclusion-comment` → assessment ok:true
- `N1-final-open-gaps-comment` → final ok:true
- `N3-frame-objective-comment` → frame ok:true

同一探针里，注释里的 duplicate heading/header 反而触发 G8/G16（C2/C6），说明
parser 既读注释又不一致地读。

## 本该红的检查

required section/table 的“可见内容”契约。R37 的 `hasSectionContent` 已经用
`HTML_COMMENT` 处理单行注释；table/section body 解析没有同步；
[grammar-corpus.spec.mjs](../../tests/lib/gates/grammar-corpus.spec.mjs) 没有
comment-only 的 required table 用例。

## 修复编组

- 编组: cluster
- 共同契约: the document grammar sees only visible structure — HTML comment regions are invisible, a required `##` section is matched at its level, a level-1 heading ends a level-2 section, and an escaped pipe is content.
- 同组: BUG-175-h1-does-not-end-section, BUG-176-escaped-pipe-cell-corrupted, BUG-182-comment-heading-steals-section, BUG-183-heading-level-ignored
- 不并组: BUG-165..167 是 run protocol（另一 change）；本组是 `document.mjs`/`md.mjs` 的可见结构与 splitRow。

## 修好判据

- 永久回归: `tests/lib/gates/grammar-corpus.spec.mjs` :: `HTML comments cannot satisfy required content`
  同时保持可见 table/section、fenced code 排除、单行注释、注释内 heading 的
  现有行为（后者应一并修）。

## 红绿证据

- 先红: `node --test --test-name-pattern="HTML comments cannot satisfy required content" tests/lib/gates/grammar-corpus.spec.mjs` -> commented Basis Items 表仍让 basis gate ok:true
- 后绿: 同一命令 -> pass；相关套件全绿
- 变异: `pnpm backlog:prove-red BUG-164-html-comment-content-satisfies-gate`（反向补丁见下）

```diff
diff --git diff --git b/packages/bizsim-pack/src/lib/document.mjs a/packages/bizsim-pack/src/lib/document.mjs
index 311b890..357737d 100644
--- b/packages/bizsim-pack/src/lib/document.mjs
+++ a/packages/bizsim-pack/src/lib/document.mjs
@@ -27,22 +27,13 @@ export const RULE = Object.freeze({
   SYMLINK: 'G18',
   ATOMIC: 'G19',
   TRANSACTION: 'G20',
-  COMMENT: 'G21',
 });
 
 /** G10: split a table row on unescaped pipes, dropping the outer edges. */
 export function splitRow(line) {
   const cells = [];
   let current = '';
-  let trimmed = line.trim();
-  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
-  if (trimmed.endsWith('|')) {
-    // G10: a trailing pipe is the table edge only when it is not escaped; an odd
-    // run of backslashes before it means the pipe is cell content.
-    let slashes = 0;
-    for (let back = trimmed.length - 2; back >= 0 && trimmed[back] === '\\'; back -= 1) slashes += 1;
-    if (slashes % 2 === 0) trimmed = trimmed.slice(0, -1);
-  }
+  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
   for (let i = 0; i < trimmed.length; i += 1) {
     if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
       current += '\\|';
@@ -109,53 +100,6 @@ export function scanFences(lines) {
   return { flags, issues };
 }
 
-/**
- * G21: HTML comment regions are invisible to structure. Fenced lines are literal
- * text (a `<!--` inside a fence is not a comment). An unclosed comment is an issue.
- */
-export function scanComments(lines, fences) {
-  const flags = new Array(lines.length).fill(false);
-  const visible = new Array(lines.length);
-  const issues = [];
-  let open = false;
-  for (let index = 0; index < lines.length; index += 1) {
-    const line = String(lines[index]);
-    if (fences[index]) {
-      visible[index] = line;
-      continue;
-    }
-    let rest = line;
-    let text = '';
-    let touched = false;
-    for (;;) {
-      if (!open) {
-        const start = rest.indexOf('<!--');
-        if (start < 0) {
-          text += rest;
-          break;
-        }
-        text += rest.slice(0, start);
-        rest = rest.slice(start + 4);
-        open = true;
-        touched = true;
-        continue;
-      }
-      const end = rest.indexOf('-->');
-      touched = true;
-      if (end < 0) {
-        rest = '';
-        break;
-      }
-      rest = rest.slice(end + 3);
-      open = false;
-    }
-    flags[index] = touched;
-    visible[index] = text;
-  }
-  if (open) issues.push({ rule: RULE.COMMENT, message: 'an HTML comment is never closed' });
-  return { flags, visible, issues };
-}
-
 const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
 const DELIMITER = /^\s*\|?[\s:|-]+\|?\s*$/;
 const DELIMITER_CELL = /^:?-+:?$/;
@@ -297,19 +236,19 @@ export function parseDocument(text) {
     });
   }
 
-  wireSectionHierarchy(sections, byName, headings);
+  wireSectionHierarchy(sections, byName);
 
   const documentTables = [];
   const documentTableIssues = [];
   // G10-G13: tables, scoped to their section or document header.
   const sectionOfLine = (line) => sectionAt({ sections }, line);
   for (let index = 0; index < lines.length; index += 1) {
-    if (flags[index] || !isTableLine(visible[index])) continue;
+    if (flags[index] || !isTableLine(lines[index])) continue;
     if (index > 0 && isTableLine(lines[index - 1]) && !flags[index - 1]) continue;
     const start = index;
     const rows = [];
-    while (index < lines.length && !flags[index] && isTableLine(visible[index])) {
-      rows.push(visible[index].trim());
+    while (index < lines.length && !flags[index] && isTableLine(lines[index])) {
+      rows.push(lines[index].trim());
       index += 1;
     }
     const section = sectionOfLine(start);
@@ -349,17 +288,15 @@ export function parseDocument(text) {
     const section = sectionOfLine(index);
     if (section) break;
     if (flags[index]) continue;
-    const match = visible[index].match(HEADER_KEY_LINE);
+    const match = lines[index].match(HEADER_KEY_LINE);
     if (!match) continue;
     const key = match[1].toLowerCase();
-    recordHeaderKey(visible[index], index, key, match[2].trim(), header, headerKeys, headerIssues);
+    recordHeaderKey(lines[index], index, key, match[2].trim(), header, headerKeys, headerIssues);
   }
 
   return {
     lines,
-    visible,
     fences: flags,
-    comments: comments.flags,
     issues,
     sections,
     byName,
@@ -415,9 +352,9 @@ export function keyLines(doc) {
   assertStructuralClean(doc);
   const rows = [];
   const seen = new Set();
-  for (let index = 0; index < doc.visible.length; index += 1) {
+  for (let index = 0; index < doc.lines.length; index += 1) {
     if (doc.fences[index]) continue;
-    const match = doc.visible[index].match(KEY_LINE);
+    const match = doc.lines[index].match(KEY_LINE);
     if (!match) continue;
     const section = sectionAt(doc, index);
     const scope = section ? section.normalized : null;
@@ -437,9 +374,9 @@ export function labeledLines(doc) {
   assertStructuralClean(doc);
   const rows = [];
   const seen = new Set();
-  for (let index = 0; index < doc.visible.length; index += 1) {
+  for (let index = 0; index < doc.lines.length; index += 1) {
     if (doc.fences[index]) continue;
-    const match = doc.visible[index].match(LABELED_LINE);
+    const match = doc.lines[index].match(LABELED_LINE);
     if (!match) continue;
     const section = sectionAt(doc, index);
     const scope = section ? section.normalized : null;
@@ -501,11 +424,11 @@ export function headerOf(doc, key) {
   const keyIssue = doc.headerIssues.find((issue) => issue.key === wanted);
   if (keyIssue) throw new GrammarError(keyIssue.rule, keyIssue.message);
   const firstHeader = doc.headerKeys.find((entry) => entry.key === wanted);
-  for (let index = 0; index < doc.visible.length; index += 1) {
+  for (let index = 0; index < doc.lines.length; index += 1) {
     if (doc.fences[index] || index === firstHeader?.line) continue;
     const section = sectionAt(doc, index);
     if (!section) continue;
-    const match = doc.visible[index].match(HEADER_KEY_LINE);
+    const match = doc.lines[index].match(HEADER_KEY_LINE);
     if (match && match[1].toLowerCase() === wanted) {
       throw new GrammarError(RULE.KEY_SCOPE, `header key "${wanted}" appears under section "${section.name}", after the first heading`);
     }
diff --git diff --git b/packages/bizsim-pack/src/lib/md.mjs a/packages/bizsim-pack/src/lib/md.mjs
index 0883683..4991aa7 100644
--- b/packages/bizsim-pack/src/lib/md.mjs
+++ a/packages/bizsim-pack/src/lib/md.mjs
@@ -28,7 +28,7 @@ export function hasLine(text, needle) {
   const target = String(needle ?? '').toLowerCase();
   if (target === '') return false;
   const doc = docOf(text);
-  return doc.visible.some((line, index) => !doc.fences[index] && line.toLowerCase().includes(target));
+  return doc.lines.some((line, index) => !doc.fences[index] && line.toLowerCase().includes(target));
 }
 
 /** Unfenced body of one section, or null when the section is absent. */
@@ -36,7 +36,7 @@ export function sectionBody(text, heading) {
   const doc = docOf(text);
   const section = findSection(doc, heading);
   if (!section) return null;
-  return doc.visible
+  return doc.lines
     .slice(section.bodyStart, section.bodyEnd)
     .filter((_, offset) => !doc.fences[section.bodyStart + offset])
     .join('\n')
@@ -60,7 +60,7 @@ export function sectionContentLines(text, heading) {
   let inTable = false;
   for (let i = section.bodyStart; i < section.bodyEnd; i += 1) {
     if (doc.fences[i]) { inTable = false; continue; }
-    const line = String(doc.visible[i]).trim();
+    const line = String(doc.lines[i]).trim();
     if (line === '' || /^#{1,6}\s/.test(line) || HTML_COMMENT.test(line)) { inTable = false; continue; }
     if (!line.startsWith('|')) {
       inTable = false;
```

## 修复关联

fixed by `markdown-structure-integrity`；owner `packages/bizsim-pack/src/lib/document.mjs`（+`packages/bizsim-pack/src/lib/md.mjs`），回归在 `tests/lib/gates/grammar-corpus.spec.mjs`。本卡与 182 共享同一 comment 可见性补丁（scanComments + visible 读取 + md.mjs）；不含 splitRow/H1/level。
