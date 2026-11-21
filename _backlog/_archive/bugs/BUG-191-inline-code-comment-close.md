---
status: 已修
opened: 2026-11-22
severity: P1
fix: comment-close-shielding
review: agent
reviewed: 2026-11-22
reviewer: subagent:3618c149-5e2a-4547-97f1-090650e45aa9
review_note: independent reviewer conditional approve; backlog:prove-red BUG-191-inline-code-comment-close RED (not ok 1 - an inline-code comment close stays inside the comment) then GREEN; grammar-corpus 8/8; real basis gate false; spec-trace row added before merge; unclosed-span boundary added
---

# BUG-191: A `-->` inside inline code closes an HTML comment early and exposes a commented table

## 症状

把一个合法的 Basis 表格用 HTML 注释包住，并在注释内容里放一个 `` `-->` `` 行内代码：

```md
<!--
`-->`
## Basis Items

| basis_id | status |
|---|---|
| B-001 | usable |
-->
```

真实入口 `runGate(run, 'basis')` 返回 `ok: true`：被注释掉的表头/表格重新可见并满足了
basis 结构。`openspec/specs/run-gates/spec.md` 的 “A commented heading or table” 要求
`WHEN a required heading or its only table appears inside an HTML comment THEN the gate
fails as if the content were absent`。Expected：basis gate 失败（内容视为不存在）；
Observed：通过。

这也推翻了 `BUG-184` 原本想写的 “inline code 里的 `-->` 也不会关闭注释”的边界：当前
实现只遮蔽 `<!--`，不遮蔽 `-->`。

## 根因

触发：HTML 注释已经打开（`open === true` / `inComment === true`），注释内容里出现
一个行内代码跨度，跨度里含 `-->`。

机制：`packages/bizsim-pack/src/lib/document.mjs` 的 `stripComments` 只在 `!open`
分支调用 `inlineCodeEnd` 来跳过行内代码；`open` 分支直接 `rest.indexOf('-->')`。
`scanStructure` 的 `inComment` 分支同样直接 `line.indexOf('-->')`，不看行内代码。
因此 `` `-->` `` 被当成注释结束符，后续的表格行变成可见内容。shared fact 是
“行内代码遮蔽文法元字符”，缺的是 **comment close** 这个消费者。

owner：`packages/bizsim-pack/src/lib/document.mjs` 的 `stripComments` / `scanStructure`
（open-comment 分支）。

boundary：普通注释（没有行内代码）仍正常关闭；`-->` 在行内代码外仍是注释结束符；
围栏与注释的优先级不变；未闭合的行内代码不改变普通注释的关闭行为。

证伪：若 `` `-->` `` 在已打开的注释里不再关闭注释，且上述文档被 basis gate 判为内容缺失，
则本判断不成立。

## 复现

最小、确定、走真实 gate：

```sh
node --input-type=module -e '
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { freshRun, writeBasis } from "./tests/helpers/run.mjs";
import { runGate } from "./packages/bizsim-pack/src/lib/check.mjs";
const run = freshRun({ type: "quick_review" });
writeBasis(run);
const file = path.join(run, "basis/BASIS.md");
const text = fs.readFileSync(file, "utf8");
const start = text.indexOf("## Basis Items");
const end = text.indexOf("##", start + 3);
const wrapped = "<!--\n`-->`\n" + text.slice(start, end) + "-->\n" + text.slice(end);
fs.writeFileSync(file, text.slice(0, start) + wrapped, "utf8");
console.log(runGate(run, "basis"));
'
```

Observed：`ok: true`。Expected：`ok: false`，错误指向缺失的 `## Basis Items`/表格，
与普通注释包住表格时一致。

## 本该红的检查

`openspec/specs/run-gates/spec.md` 的 “A commented heading or table” 只覆盖普通注释，
没有“注释里含有行内代码 `-->`”的边界；`tests/fixtures/grammar/` 的注释样例也只覆盖
`<!--` 打开，不覆盖关闭。检查面停在“注释能藏内容”，没有覆盖“行内代码也能藏结束符”。

## 修复编组

- 编组: solo
- 共同契约: inline code hides comment delimiters for both opening and closing, in every comment scanner.
- 同组: —
- 不并组: BUG-184（table-cell pipe splitting）是同一规则的另一个消费者，已单独收口；本卡只修 comment close。

## 修好判据

- 永久回归: `tests/lib/gates/grammar-corpus.spec.mjs` :: `an inline-code comment close stays inside the comment`
  （或文法套件里同名的组合 case），同时保持普通注释关闭、行内代码外的 `-->` 关闭、围栏优先级不变。
- boundary: 普通注释仍能关闭同一行的后续文本；未闭合的行内代码不让注释永久打开；
  `BUG-184` 的表格 pipe 回归仍绿。

## 红绿证据

- 先红: `895e8a4` 的 `node --test --test-name-pattern="an inline-code comment close stays inside the comment" tests/lib/gates/grammar-corpus.spec.mjs`：`expected false, actual true`（被注释的 Basis 表仍满足 gate）。
- 后绿: 同一 case 通过；`grammar-corpus.spec.mjs` 8/8；真实入口 `runGate(run, 'basis')` 返回 `false`，错误 `missing ## Basis Items table`。
- boundary: 未闭合 span 不隐藏后续 `-->`（`an unclosed span does not hide a comment close` 通过）。
- 变异: `pnpm backlog:prove-red BUG-191-inline-code-comment-close`: `RED (not ok 1 - an inline-code comment close stays inside the comment)` then `GREEN (tests/lib/gates/grammar-corpus.spec.mjs :: an inline-code comment close stays inside the comment)`。

```diff
diff --git b/packages/bizsim-pack/src/lib/document.mjs a/packages/bizsim-pack/src/lib/document.mjs
index 2e24504..3aff7af 100644
--- b/packages/bizsim-pack/src/lib/document.mjs
+++ a/packages/bizsim-pack/src/lib/document.mjs
@@ -43,27 +43,6 @@ function inlineCodeEnd(line, start) {
   return close < 0 ? -1 : close + run;
 }
 
-/**
- * G21: the first `-->` outside an inline backtick code span. A span that opens
- * before the close hides it; an unclosed span leaves the close literal, matching
- * the old behavior for malformed input.
- */
-function commentClose(line) {
-  let offset = 0;
-  while (offset < line.length) {
-    const tick = line.indexOf('`', offset);
-    const end = line.indexOf('-->', offset);
-    if (tick >= 0 && (end < 0 || tick < end)) {
-      const spanEnd = inlineCodeEnd(line, tick);
-      if (spanEnd < 0) return end;
-      offset = spanEnd;
-      continue;
-    }
-    return end;
-  }
-  return -1;
-}
-
 /** G10: split a table row on unescaped pipes, dropping the outer edges. */
 export function splitRow(line) {
   const cells = [];
@@ -174,7 +153,7 @@ function stripComments(line) {
       touched = true;
       continue;
     }
-    const end = commentClose(rest);
+    const end = rest.indexOf('-->');
     touched = true;
     if (end < 0) {
       rest = '';
@@ -215,7 +194,7 @@ function scanStructure(lines) {
     }
     if (inComment) {
       comments[index] = true;
-      const end = commentClose(line);
+      const end = line.indexOf('-->');
       if (end < 0) {
         visible[index] = '';
       } else {
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/document.mjs`（`stripComments` / `scanStructure` 的 open-comment 分支，共享 `commentClose`）
- 永久回归: `tests/lib/gates/grammar-corpus.spec.mjs` :: `an inline-code comment close stays inside the comment`
- 关联: `BUG-184-grammar-inline-code-table-pipe`（同一 inline-code 规则的 sibling；本卡只修 comment close）
- 关联 change: `comment-close-shielding`
- 真实入口: `runGate(run, 'basis')`（被注释的 Basis 表视为缺失）
