---
status: 已修
opened: 2026-11-19
severity: P2
fix: markdown-structure-integrity
review: agent
reviewed: 2026-11-19
reviewer: subagent:39cdf61d-0d75-4071-9eda-25d9dc43635b
review_note: backlog:prove-red BUG-182-comment-heading-steals-section RED then GREEN (its own named regression, minimal patch)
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
diff --git a/packages/bizsim-pack/src/lib/document.mjs b/packages/bizsim-pack/src/lib/document.mjs
index e81ecf7..f473335 100644
--- a/packages/bizsim-pack/src/lib/document.mjs
+++ b/packages/bizsim-pack/src/lib/document.mjs
@@ -131,42 +131,3 @@ export function scanFences(lines) {
 export function scanComments(lines, fences) {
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
+  return { flags: new Array(lines.length).fill(false), visible: lines.map((line, index) => (fences[index] ? line : String(line))), issues: [] };
 }
```

## 修复关联

fixed by `markdown-structure-integrity`；owner `packages/bizsim-pack/src/lib/document.mjs`（+`packages/bizsim-pack/src/lib/md.mjs`），回归在 `tests/lib/method/document.spec.mjs`。本卡与 164 共享同一 comment 可见性补丁；不含 splitRow/H1/level。
