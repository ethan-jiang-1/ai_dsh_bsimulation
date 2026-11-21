---
status: 已修
opened: 2026-11-21
severity: P1
fix: inline-code-shielding
review: agent
reviewed: 2026-11-22
reviewer: subagent:3618c149-5e2a-4547-97f1-090650e45aa9
review_note: independent reviewer approve after narrowing: delta claims only <!-- opening, not --> closing; comment-close hole is BUG-191; backlog:prove-red BUG-184-grammar-inline-code-table-pipe RED (not ok 1 - table cells keep a pipe inside inline code) then GREEN; grammar-corpus 6/6; full suite only the deferred artifact-cut failures
---

# BUG-184: Grammar counts a pipe inside inline code as a table cell, so valid tables fail G11

## 症状

一条在单元格里使用行内代码 `` `basis|sources` `` 的合法表格，被 `parseDocument`
判成 G11（行宽多一列），`tableRows(doc)` 随即抛 `GrammarError`。观察：

```text
issues []
sections[0].tableIssues [
  { rule: 'G11', message: 'table under "Hook results" row 1 has 4 cells, header has 3' }
]
throws G11 G11: table under "Hook results" row 1 has 4 cells, header has 3
```

真实产物也中招：对已归档的 `runs/l4-lead-20261028`（phase `closed`，状态
`accepted_working_view`，`deliverables/FINAL.md` 存在）调用
`buildProjection()`，`errors[]` 返回两条同型 G11：

```text
runs/l4-lead-20261028/pev/a/iter-1/VALIDATE.md: G11: table under "Hook results" row 1 has 4 cells, header has 3
runs/l4-lead-20261028/pev/a/iter-2/VALIDATE.md: G11: table under "Hook results" row 6 has 7 cells, header has 3
```

这两个 VALIDATE.md 的“Hook results”表头都是 3 列；多出来的列全部来自证据文字里的
行内代码管道符，例如 `` `bsim check --gate basis|sources|scenario|assessment|brief|all` ``。
按 `openspec/specs/run-gates/spec.md` 的“A gate reads document structure, not fenced text”，
行内代码里的 `|` 是单元格内容，不是分隔符。当前结果让一份已验收的 run 在 Cockpit 里
显示 degraded 横幅（`brief.degraded`），而文档本身并没有多列。

## 根因

触发：表格行的一个单元格里有未被反斜杠转义的行内代码管道符。
机制：`document.mjs` 的 `splitRow` 只识别反斜杠转义的 `|`，不跟踪反引号代码跨度；
它把每个裸 `|` 都当成列分隔符，于是 `` `basis|sources` `` 被拆成两个单元格，行宽与表头
不符，落到 G11。最近 `carrier-grammar-surface-contracts` 给 `scanStructure` 的注释识别
加了“行内代码优先于注释/围栏”的规则（`scanComments` 的 inline-code 分支），但同一份
“行内代码遮蔽文法元字符”的事实没有应用到 `splitRow`；这是同一机制的另一个消费者。
owner：`packages/bizsim-pack/src/lib/document.mjs` 的 `splitRow`（表格单元格切分）。
boundary：反斜杠转义的 `|` 仍应保留为字面量；真正的多列表格仍应报 G11；代码围栏内的
表格行仍不参与解析；正常的 HTML 注释里的表格行仍被遮蔽。`-->` 出现在行内代码里时
提前关闭注释、让被注释的表格重新可见，是同一“行内代码遮蔽元字符”规则在 **comment close**
分支的另一个机制，已另开 BUG-191，不在本卡修复范围。证伪：若 `splitRow` 在反引号跨度内
不切分，且上述最小文档不再产生 G11，则本判断不成立。

## 复现

最小、确定、不依赖 runtime：

```sh
node --input-type=module -e '
import { parseDocument, tableRows } from "./packages/bizsim-pack/src/lib/document.mjs";
const text = "# T\n\n## Hook results\n\n| hook | result | evidence |\n|---|---|---|\n| H-1 | pass | `basis|sources` |\n";
const doc = parseDocument(text);
console.log(doc.sections[0].tableIssues);
try { tableRows(doc); } catch (e) { console.log("throws", e.rule, e.message); }
'
```

Observed：`G11`（4 cells vs 3）。Expected：无 table issue，`tableRows` 返回一行三格，
第三格是 `` `basis|sources` ``。

真实入口的观察（只读）：

```sh
node --input-type=module -e '
import path from "node:path";
import { buildProjection } from "./packages/bizsim-pack/src/cockpit/projection.mjs";
console.log(buildProjection(path.resolve("runs/l4-lead-20261028")).errors);
'
```

Observed：两条 G11。Expected：`errors: []`（该 run 的表格是 3 列，管道符在行内代码里）。

## 本该红的检查

`carrier-grammar-surface-contracts` 的组合文法套件覆盖了“HTML 注释包围栏”“行内
`` `<!--` `` 不开 G21”，但没有“行内代码里的 `|` 不切表格列”这一类；`document-only`
门禁只扫源码里的 raw parser，不覆盖 `splitRow` 对合法输入的误判。已有的
`tests/lib/gates/artifact-gates.spec.mjs` 与文法语料也没有一条带行内代码管道符的表格。
所以这次没有检查在红：它把“行内代码”当成了注释扫描的局部技巧，而不是表格切分的共享规则。

## 修复编组

- 编组: solo
- 共同契约: inline code hides grammar metacharacters for every consumer that scans a cell/comment (comments, fences, and table cells).
- 同组: —
- 不并组: —

## 修好判据

- 永久回归: `tests/lib/gates/grammar-corpus.spec.mjs` :: `table cells keep a pipe inside inline code`
  （同一份文档也作为 `tests/fixtures/grammar/assessment/valid/register.md` 的合法语料跑真实
  assessment gate）；同时保持反斜杠转义 `\|` 的字面量、真正多列表格的 G11、围栏内表格不解析、
  正常注释内表格不解析。`-->` 在行内代码里提前关闭注释是 BUG-191 的另一个机制，不并入本卡。
- boundary: `runs/l4-lead-20261028` 的 `buildProjection()` 不再报这两条 G11；
  `bsim check` 对同一 VALIDATE 仍能通过原先的 pev 规则。

## 红绿证据

- 先红: `940a10e` 的 `node --test --test-name-pattern="table cells keep a pipe inside inline code" tests/lib/gates/grammar-corpus.spec.mjs`：`G11: table under document header row 2 has 10 cells, header has 9`。
- 后绿: 同一 case 通过；`node --test tests/lib/gates/grammar-corpus.spec.mjs` 6/6；四文件组合（grammar-corpus、grammar-combinatorial、cockpit-documents、artifact-gates）56/56；最小文档的 `tableRows()` 得到 `["H-1","pass","`basis|sources`"]`；`runs/l4-lead-20261028` 的 `buildProjection().errors` 为 `[]`。
- 变异: `pnpm backlog:prove-red BUG-184-grammar-inline-code-table-pipe`: `RED (not ok 1 - table cells keep a pipe inside inline code)` then `GREEN (tests/lib/gates/grammar-corpus.spec.mjs :: table cells keep a pipe inside inline code)`。

```diff
diff --git b/packages/bizsim-pack/src/lib/document.mjs a/packages/bizsim-pack/src/lib/document.mjs
index 3aff7af..fa567cb 100644
--- b/packages/bizsim-pack/src/lib/document.mjs
+++ a/packages/bizsim-pack/src/lib/document.mjs
@@ -30,19 +30,6 @@ export const RULE = Object.freeze({
   COMMENT: 'G21',
 });
 
-/**
- * G10/G21: the exclusive end of an inline backtick code span that starts at
- * `start`. A run of N backticks opens the span and the next run of at least N
- * closes it; an unclosed span returns -1 and stays literal text.
- */
-function inlineCodeEnd(line, start) {
-  let run = 1;
-  while (line[start + run] === '`') run += 1;
-  const delim = '`'.repeat(run);
-  const close = line.indexOf(delim, start + run);
-  return close < 0 ? -1 : close + run;
-}
-
 /** G10: split a table row on unescaped pipes, dropping the outer edges. */
 export function splitRow(line) {
   const cells = [];
@@ -57,15 +44,6 @@ export function splitRow(line) {
     if (slashes % 2 === 0) trimmed = trimmed.slice(0, -1);
   }
   for (let index = 0; index < trimmed.length; index += 1) {
-    if (trimmed[index] === '`') {
-      // An inline code span hides a pipe: append the whole span and skip it.
-      const end = inlineCodeEnd(trimmed, index);
-      if (end >= 0) {
-        current += trimmed.slice(index, end);
-        index = end - 1;
-        continue;
-      }
-    }
     if (trimmed[index] === '\\') {
       let slashes = 0;
       while (trimmed[index] === '\\') {
@@ -132,13 +110,16 @@ function stripComments(line) {
       if (tick >= 0 && (start < 0 || tick < start)) {
         // An inline code span hides its content from comment detection.
         text += rest.slice(0, tick);
-        const end = inlineCodeEnd(rest, tick);
-        if (end < 0) {
+        let run = 1;
+        while (rest[tick + run] === '`') run += 1;
+        const delim = '`'.repeat(run);
+        const close = rest.indexOf(delim, tick + run);
+        if (close < 0) {
           text += rest.slice(tick);
           rest = '';
         } else {
-          text += rest.slice(tick, end);
-          rest = rest.slice(end);
+          text += rest.slice(tick, close + run);
+          rest = rest.slice(close + run);
         }
         continue;
       }
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/document.mjs`（`splitRow`，以及需要复用的 inline-code 扫描）
- 永久回归: `tests/lib/gates/grammar-corpus.spec.mjs`、`tests/fixtures/grammar/assessment/valid/register.md`
- 受影响消费者: `packages/bizsim-pack/src/cockpit/projection.mjs`、`packages/bizsim-pack/src/cockpit/process.mjs`、`checks/gates/document-only.mjs`
- 同类位置: `scanComments`（已处理行内代码）与 `scanFences`（围栏优先）是同一事实的另外两个消费者；本次要把“行内代码遮蔽元字符”收敛成一处共享判定，而不是在 `splitRow` 再抄一份
- 关联 change: `carrier-grammar-surface-contracts`（已归档；本卡是其“行内代码优先级”收敛遗漏的 sibling）
- 证据产物: `runs/l4-lead-20261028`（本地 gitignored run set；复现命令不依赖它）
