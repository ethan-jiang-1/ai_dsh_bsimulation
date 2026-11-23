---
status: 已修
opened: 2026-11-23
severity: P1
fix: document-grammar-fail-closed
review: agent
reviewed: 2026-11-23
reviewer: subagent:15512c47-6ba0-4328-b6dc-f09e0c539d05
review_note: backlog:prove-red BUG-244 RED then GREEN; subagent review PASS
---

# BUG-244: parse-document-table-comment-and-delimiter-width

## 症状

`packages/bizsim-pack/src/lib/document.mjs` 的表格扫描循环（`parseDocument`）存在两个直接违反 `docs/design/85-artifact-grammar.md` 与 `openspec/specs/run-gates/spec.md#L505`（G10/G11/G21）的解析缺陷：
1. **评论行遮断后继真表格**：当一个多行 HTML 注释的最后一行以 `|` 开头（例如 `<!-- old table\n| fake | col | -->`）且紧跟一张合法 Markdown 表格（`| a | b |\n|---|---|`）时，`sectionTable` 返回 `null`，整张真表格被静默吞掉；如果放在另一张真表格后面还会逃过 `G13` 同节双表检查。
2. **分隔行（delimiter row）列数不匹配不报 `G11`**：`docs/design/85-artifact-grammar.md#L47` 明确要求 **Every row has the same cell count as the header**（不匹配必须报 `G11`），但 `| a | b |\n|---|\n| 1 | 2 |`（2 列表头配 1 列分隔行）在 `sectionTable` 下正常返回数据，完全未抛 `G11`。

实测输出：
- `sectionTable("## Basis Items\n\n<!-- old table\n| fake | col | -->\n| a | b |\n|---|---|\n| 1 | 2 |", 'Basis Items')` -> `null`
- `sectionTable("## Basis Items\n\n| a | b |\n|---|\n| 1 | 2 |", 'Basis Items')` -> `{ headers: [ 'a', 'b' ], data: [ [ '1', '2' ] ], startLine: 2, endLine: 5 }`（未抛 `G11`）

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**:
  1. Markdown 表格之前紧邻一行原始文本以 `|` 开头但已被 `G21` 注释剥离为空的内容行；或
  2. 表格分隔行（`cells[1]`）的列数与表头行（`cells[0]`）不一致，但每个已存在的分隔单元格语法均满足 `DELIMITER_CELL`。
- **mechanism**:
  1. `parseDocument` 的表格前驱判定 `if (index > 0 && isTableLine(lines[index - 1]) && !flags[index - 1]) continue;` 读取了未剥离注释的 `lines[index - 1]`，而非剥离注释后的 `visible[index - 1]`，把“刚结束注释里的 `| ... -->`”误判成表格中段从而跳过整张真表格；
  2. 表格列宽校验 `for (let row = 2; row < cells.length; row += 1)` 从索引 `2`（首条数据行）开始，漏掉了索引 `1`（分隔行 `cells[1]`）。
- **owner**: `packages/bizsim-pack/src/lib/document.mjs` 中的 `parseDocument`（以及下游门禁通过 `md.mjs` 调用的结构读取）。
- **boundary**: 正常注释后的表格、带 `\|` 转义与反引号内竖线的单元格（`G10`）、以及表头/分隔/数据列数一致的标准表格解析结果必须保持完全不变。
- **falsifier**: 将第 402 行改为检查 `visible[index - 1]`（且循环起点正确处理前导表），并将列宽校验循环从 `row = 1` 开始；重新运行两条复现，前者返回 `{ headers: ['a', 'b'], ... }`，后者抛出 `GrammarError`（`rule === 'G11'`）。

## 复现

```sh
node --input-type=module - <<'EOF'
import { sectionTable } from './packages/bizsim-pack/src/lib/md.mjs';

const md1 = ['## Basis Items', '', '<!-- old table', '| fake | col | -->', '| a | b |', '|---|---|', '| 1 | 2 |'].join('\n');
console.log('TEST 1:', sectionTable(md1, 'Basis Items'));

const md2 = ['## Basis Items', '', '| a | b |', '|---|', '| 1 | 2 |'].join('\n');
console.log('TEST 2:', sectionTable(md2, 'Basis Items'));
EOF
```

实际观察：`TEST 1: null`；`TEST 2` 返回 `{ headers: [ 'a', 'b' ], data: [ [ '1', '2' ] ], ... }` 而未抛 `G11`。

## 本该红的检查

- **断言 / 语料面**：`tests/lib/method/document.spec.mjs` 测了 `G11` 短数据行与 `G21` 注释剥离，但没有测“以 `|` 开头的注释行紧接真表格”的交互，也没有测“分隔行列数 != 表头列数”的 `G11` 负例。

## 修复编组

- 编组: cluster
- 共同契约: see `BUG-231-document-comment-reopen-and-fence-close`
- 同组: `BUG-231-document-comment-reopen-and-fence-close`, `BUG-244-parse-document-table-comment-and-delimiter-width`, `BUG-238-inline-code-end-matches-longer-backtick-run`
- 不并组: none

## 修好判据

- 永久回归: `tests/lib/method/document.spec.mjs` :: `parseDocument preserves tables after commented pipe lines and rejects G11 mismatched delimiter widths`
- boundary: `tests/lib/method/document.spec.mjs` 与 `tests/lib/gates/grammar-corpus.spec.mjs` 全部既有语法门禁保持绿色。

## 红绿证据

- 先红: `node --test --test-name-pattern="parseDocument preserves tables after commented pipe lines and rejects G11 mismatched delimiter widths" tests/lib/method/document.spec.mjs` -> fail (`table immediately following commented pipe line must remain visible`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-244-parse-document-table-comment-and-delimiter-width`

```diff
diff --git b/packages/bizsim-pack/src/lib/document.mjs a/packages/bizsim-pack/src/lib/document.mjs
index e8e82650..2e245045 100644
--- b/packages/bizsim-pack/src/lib/document.mjs
+++ a/packages/bizsim-pack/src/lib/document.mjs
@@ -409,7 +409,7 @@ export function parseDocument(text) {
   const sectionOfLine = (line) => sectionAt({ sections }, line);
   for (let index = 0; index < lines.length; index += 1) {
     if (flags[index] || !isTableLine(visible[index])) continue;
-    if (index > 0 && isTableLine(visible[index - 1]) && !flags[index - 1]) continue;
+    if (index > 0 && isTableLine(lines[index - 1]) && !flags[index - 1]) continue;
     const start = index;
     const rows = [];
     while (index < lines.length && !flags[index] && isTableLine(visible[index])) {
@@ -425,10 +425,9 @@ export function parseDocument(text) {
       continue;
     }
     const width = cells[0].length;
-    for (let row = 1; row < cells.length; row += 1) {
+    for (let row = 2; row < cells.length; row += 1) {
       if (cells[row].length !== width) {
-        const rowLabel = row === 1 ? 'delimiter row' : `row ${row - 1}`;
-        targetIssues.push({ rule: RULE.WIDTH, message: `table under ${label} ${rowLabel} has ${cells[row].length} cells, header has ${width}` });
+        targetIssues.push({ rule: RULE.WIDTH, message: `table under ${label} row ${row - 1} has ${cells[row].length} cells, header has ${width}` });
       }
     }
     const table = { headers: cells[0].map((cell) => cell.toLowerCase()), data: cells.slice(2), startLine: start, endLine: index };
```

## 修复关联

- 修复变更：`document-grammar-fail-closed`
- `packages/bizsim-pack/src/lib/document.mjs` (`parseDocument`)
- `packages/bizsim-pack/src/lib/md.mjs` (`sectionTable`)
- `tests/lib/method/document.spec.mjs`
