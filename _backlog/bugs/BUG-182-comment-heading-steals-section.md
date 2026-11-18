---
status: 已落修
opened: 2026-11-19
severity: P2
fix: markdown-structure-integrity
---

# BUG-182: a commented-out heading creates a duplicate or steals the following table

## 症状

在有效 BASIS.md 顶部放 `<!--\n## Basis Items\n-->`，basis gate 红：
`G8: heading "Basis Items" appears more than once at the same level`。在
`## Basis Items` 和它的表之间放 `<!--\n## Notes\n-->`，basis gate 红：
`missing ## Basis Items table`——表被算到 phantom `## Notes` 下。一个自然的
“把旧 block 注释掉”编辑会让有效文档失败，或者让表从 required section 里消失。

## 根因

[document.mjs](../../packages/bizsim-pack/src/lib/document.mjs) 的
`parseDocument`/`sectionAt` 没有 HTML comment 状态：注释里的 heading 进入
`sections`，注释里的 heading 还会接管后面的 table。owner：
`packages/bizsim-pack/src/lib/document.mjs`。boundary：真正的 heading/table
不变；fenced code 不变；注释里的 heading/table 必须不可见。证伪：注释掉的
heading 不影响 G8/table ownership，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first-2/parsers/probe-gates.mjs`：
`C2-basis-comment-duplicate-heading` → G8；
新增的 `C8`（`<!--\n## Notes\n-->` between heading/table）→ missing table。
证据在 `.../parsers/artifacts/`。

## 本该红的检查

G8 duplicate sibling headings、G6 table ownership；comments 应像 fenced code
一样不参与结构。现有
[document.spec.mjs](../../tests/lib/method/document.spec.mjs) 只有
`<!-- corpus: ... -->` 指令，没有内容注释 fixture。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-164（the grammar sees only visible structure）
- 同组: BUG-164-html-comment-content-satisfies-gate（primary）

## 修好判据

- 永久回归: `tests/lib/method/document.spec.mjs` :: `a commented-out heading is invisible to G8 and table ownership`
  同时保持真正 duplicate、fenced code、table ownership。

## 红绿证据

- 先红: `node --test --test-name-pattern="a commented-out heading is invisible to G8 and table ownership" tests/lib/method/document.spec.mjs` -> 注释里的 heading 成为 section、抢走表或触发 G8
- 后绿: 同一命令 -> pass；相关套件全绿
- 变异: `pnpm backlog:prove-red BUG-182-comment-heading-steals-section`（反向补丁见下）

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

fixed by `markdown-structure-integrity`；owner `packages/bizsim-pack/src/lib/document.mjs`（+`packages/bizsim-pack/src/lib/md.mjs`），回归在 `tests/lib/method/document.spec.mjs`。本卡与 164 共享同一 comment 可见性补丁；不含 splitRow/H1/level。
