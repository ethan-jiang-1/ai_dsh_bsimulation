---
status: 已修
opened: 2026-11-23
severity: P2
fix: document-grammar-fail-closed
review: agent
reviewed: 2026-11-23
reviewer: subagent:15512c47-6ba0-4328-b6dc-f09e0c539d05
review_note: backlog:prove-red BUG-238 RED then GREEN; subagent review PASS
---

# BUG-238: document.mjs inlineCodeEnd 匹配更长反引号前缀导致 G21/G10 行内代码提前闭合

## 症状

当 G21 HTML 注释内的行内代码以 `N` 个反引号开启、并在内部包含 `M > N` 个连续反引号时（例如 `` <!-- ``a ``` --> `` --> ``），`inlineCodeEnd` 把 `M` 的前 `N` 个反引号当成闭合符，导致剩余反引号变成未闭合的 1-反引号区间，进而使原本处于代码区间内的 `-->` 提前闭合整段注释，泄露后续标题/表格（例如 `## Should Be Hidden`）。

违反契约（`openspec/specs/run-gates/spec.md` `Inline code hides a comment close` & `docs/design/85-artifact-grammar.md` G21）：
- CommonMark 中 `N` 个反引号开启的行内代码区间只能由**恰好 `N` 个**连续反引号关闭；代码区间内的 `-->` 必须被隐藏。

## 根因

- **trigger**：`N` 个反引号开启的行内代码区间内部出现长度不等于 `N`（尤其更长 `M > N`）的反引号序列。
- **mechanism**：`packages/bizsim-pack/src/lib/document.mjs` 的 `inlineCodeEnd(line, start)` 使用 `line.indexOf('`'.repeat(run), start + run)` 查找闭合，未校验匹配位置前后是否相邻反引号（也未跳过完整连续反引号串），将长度大于 `N` 的反引号前缀误认作闭合定界符。
- **owner**：`packages/bizsim-pack/src/lib/document.mjs`（`inlineCodeEnd`）。
- **boundary**：等长闭合（`N === M`）以及无合法等长闭合时保持原状 literal text（全部 G1–G21 既有语料与 M17 mutant 必须继续通过）。
- **falsifier**：修正 `inlineCodeEnd` 按“完整连续反引号 run 长度严格等于 `run`”匹配后，上述样本注释不再提前闭合，内部 `## Should Be Hidden` 保持不可见。

## 复现

```sh
node --input-type=module -e "
import { parseDocument } from './packages/bizsim-pack/src/lib/document.mjs';
console.log(parseDocument('<!-- \`\`a \`\`\` --> \`\` -->\n## Should Be Hidden\n-->').sections.map(s => s.name));
"
# 观察输出: [ 'Should Be Hidden' ]
# 期望输出: []
```

## 本该红的检查

none: 组合测试与 M17 只覆盖了单/双反引号普通情形，未覆盖“N 个反引号内嵌套 M > N 个反引号”的 CommonMark 定界符长度精确匹配规则。

## 修复编组

- 编组: cluster
- 共同契约: see `BUG-231-document-comment-reopen-and-fence-close`
- 同组: `BUG-231-document-comment-reopen-and-fence-close`, `BUG-244-parse-document-table-comment-and-delimiter-width`, `BUG-238-inline-code-end-matches-longer-backtick-run`
- 不并组: none

## 修好判据

- 永久回归: `tests/lib/gates/grammar-combinatorial.spec.mjs` :: `inlineCodeEnd matches only exact-length backtick runs`
- boundary: `tests/lib/gates/grammar-corpus.spec.mjs`、`grammar-combinatorial.spec.mjs` 与 `M17` mutant 全部通过。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="inlineCodeEnd matches only exact-length backtick runs" tests/lib/gates/grammar-combinatorial.spec.mjs` -> fail (`actual: [ 'Should Be Hidden' ]`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-238-inline-code-end-matches-longer-backtick-run`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/document.mjs a/packages/bizsim-pack/src/lib/document.mjs
index e8e82650..2e245045 100644
--- b/packages/bizsim-pack/src/lib/document.mjs
+++ a/packages/bizsim-pack/src/lib/document.mjs
@@ -32,22 +32,13 @@ export const RULE = Object.freeze({
 
 /**
  * G10/G21: the exclusive end of an inline backtick code span that starts at
- * `start`. A run of N backticks opens the span and the next run of exactly N
+ * `start`. A run of N backticks opens the span and the next run of at least N
  * closes it; an unclosed span returns -1 and stays literal text.
  */
 function inlineCodeEnd(line, start) {
   let run = 1;
   while (line[start + run] === '`') run += 1;
-  let pos = start + run;
-  while (pos < line.length) {
-    if (line[pos] !== '`') {
-      pos += 1;
-      continue;
-    }
-    let end = pos + 1;
-    while (line[end] === '`') end += 1;
-    if (end - pos === run) return end;
-    pos = end;
-  }
-  return -1;
+  const delim = '`'.repeat(run);
+  const close = line.indexOf(delim, start + run);
+  return close < 0 ? -1 : close + run;
 }
```

## 修复关联

- 修复变更：`document-grammar-fail-closed`
- 涉及路径：`packages/bizsim-pack/src/lib/document.mjs`、`tests/lib/gates/grammar-combinatorial.spec.mjs`
