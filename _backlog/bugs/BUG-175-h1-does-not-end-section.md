---
status: 已落修
opened: 2026-11-19
severity: P2
fix: markdown-structure-integrity
---

# BUG-175: a level-1 heading does not end a section, so an appendix supplies empty content

## 症状

FINAL 的 `## Open gaps` 正文为空，紧跟着 `# Appendix` 和 `none`；gate 仍
`ok:true`。BASIS 的 `## Readiness Summary` 只有表头+分隔线，移到末尾再加
`# Appendix` 和一行 prose，basis gate 也 `ok:true`。一个 level-1 heading 没有
结束 `##` section，appendix 的内容被算进 required section。

## 根因

[document.mjs](../../packages/bizsim-pack/src/lib/document.mjs) 的
`parseDocument` 跳过 level-1 headings（不加入 `sections`），
`wireSectionHierarchy` 只在 `sections` 上计算 ends；G6 说 body 到下一个
level ≤ 自己的 heading，level 1 应该结束 level 2。owner：
`packages/bizsim-pack/src/lib/document.mjs`。boundary：真正的 `##`/`###`
section 不变；fenced code 里的 `#` 不变；level-1 之后的正文不应属于前一个
`##`。证伪：B1/B2 变红，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first-2/parsers/probe-gates.mjs`：
`B1-final-open-gaps-appendix` → final ok:true；
`B2-basis-readiness-appendix` → basis ok:true；
`B3-basis-appendix-second-table` → G13（appendix 表被算进 Coverage）。
结果在 `.../parsers/gate-results.json`。

## 本该红的检查

G6 的 section body 规则、decision-brief 的非空 Open gaps、run-gates 的
“table scaffold is not content”。现有
[document.spec.mjs](../../tests/lib/method/document.spec.mjs) 的 G6 只测
subsection；`sectionBody` 测试只停在下一个 H2；没有第二个 H1 的 fixture。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-164（the grammar sees only visible structure）
- 同组: BUG-164-html-comment-content-satisfies-gate（primary）

## 修好判据

- 永久回归: `tests/lib/method/document.spec.mjs` :: `a level-1 heading ends a level-2 section`
  同时保持 subsection 结束、`##`/`###` 正常、fenced heading。

## 红绿证据

- 先红: `node --test --test-name-pattern="a level-1 heading ends a level-2 section" tests/lib/method/document.spec.mjs` -> `## Open gaps` 空段后接 `# Appendix` prose 仍算内容
- 后绿: 同一命令 -> pass；相关套件全绿
- 变异: `pnpm backlog:prove-red BUG-175-h1-does-not-end-section`（反向补丁见下）

```diff
diff --git diff --git b/packages/bizsim-pack/src/lib/document.mjs a/packages/bizsim-pack/src/lib/document.mjs
index 311b890..357737d 100644
--- b/packages/bizsim-pack/src/lib/document.mjs
+++ a/packages/bizsim-pack/src/lib/document.mjs
@@ -212,22 +156,23 @@ function recordHeaderKey(line, index, key, value, header, headerKeys, headerIssu
   }
 }
 
-function wireSectionHierarchy(sections, byName, headings) {
-  // G6: a section body ends at the next heading of level <= its own; a level-1
-  // heading is a boundary even though it is not a section.
-  const ordered = [...headings].sort((left, right) => left.start - right.start);
-  for (const section of sections) {
-    const next = ordered.find((heading) => heading.start > section.start && heading.level <= section.level);
-    if (next) {
-      section.end = next.start;
-      section.bodyEnd = next.start;
+function wireSectionHierarchy(sections, byName) {
+  // G6: a section body ends at the next heading of level <= its own.
+  for (let index = 0; index < sections.length; index += 1) {
+    const section = sections[index];
+    for (let next = index + 1; next < sections.length; next += 1) {
+      if (sections[next].level <= section.level) {
+        section.end = sections[next].start;
+        section.bodyEnd = sections[next].start;
+        break;
+      }
     }
-    let parent = null;
-    for (const heading of ordered) {
-      if (heading.start >= section.start) break;
-      if (heading.level < section.level) parent = heading;
+    for (let back = index - 1; back >= 0; back -= 1) {
+      if (sections[back].level < section.level) {
+        section.parent = sections[back].normalized;
+        break;
+      }
     }
-    section.parent = parent ? (parent.level === 1 ? `title:${parent.start}` : normalizeHeading(parent.name)) : null;
   }
   // G8: duplicate sibling headings are ambiguous; cross-parent duplicates are ambiguous on flat lookup.
   const seen = new Map();
@@ -258,24 +203,18 @@ function wireSectionHierarchy(sections, byName, headings) {
  */
 export function parseDocument(text) {
   const lines = normalizeLines(text);
-  const fences = scanFences(lines);
-  const comments = scanComments(lines, fences.flags);
-  const flags = fences.flags;
-  const visible = comments.visible;
-  const issues = [...fences.issues, ...comments.issues];
+  const { flags, issues } = scanFences(lines);
 
   const sections = [];
   const byName = new Map();
-  const headings = [];
   let title = null;
 
   for (let index = 0; index < lines.length; index += 1) {
     if (flags[index]) continue;
-    const match = visible[index].match(HEADING);
+    const match = lines[index].match(HEADING);
     if (!match) continue;
     const level = match[1].length;
     const name = match[2].trim();
-    headings.push({ level, start: index, name });
     if (level === 1) {
       if (title === null) title = name;
       continue;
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
```

## 修复关联

fixed by `markdown-structure-integrity`；owner `packages/bizsim-pack/src/lib/document.mjs`（+`packages/bizsim-pack/src/lib/md.mjs`），回归在 `tests/lib/method/document.spec.mjs`。本卡的补丁是 H1 边界机制的整块回退（heading 收集 + wireSectionHierarchy），不含 comment/level/splitRow。
