---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-parser-and-math-hardening
family: round6-ooxml-zip-ingest
review: agent
reviewed: 2026-12-22
reviewer: subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
review_note: pnpm backlog:prove-red BUG-1028-csv-tsv-quote-parsing-corruption: RED (× CSV trims leading space before quoted field and TSV recovers from unclosed leading quote 44ms) / prove-red BUG-1028-csv-tsv-quote-parsing-corruption: GREEN (tests/lib/run/ingest.spec.ts :: CSV trims leading space before quoted field and TSV recovers from unclosed leading quote); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
---

# BUG-1028: `parseDelimitedTextRows` CSV leading-space quote split and TSV leading-quote swallow

## 症状

通过 `ingestToInbox` 导入文件夹中的 `.csv` / `.tsv` 附件时，两类常见引号形式导致整行或整份文件列错位/吞并：
1. CSV 引号前有空格（`Rev, "1,000,000", Q1`）：未进入引号模式，字段内逗号被拆分，表格平白增加两列。
2. TSV 字段以裸 `"` 开头（`"Pro Plan\t100\nBasic Plan\t50\n`）：进入引号模式后吞掉后续所有行与制表符，压成一个单元格。

## 根因

`parseDelimitedTextRows`（`packages/bizsim-pack/src/lib/ingest.ts`）使用 `if (ch === '"' && field === '') inQuotes = true`：
1. 逗号后的前导空格使 `field === ' '`（非 `''`），跳过引号状态机。
2. TSV 未考虑非对称裸引号或跨行未闭合引号，导致文件余部全部并入单一字段。

边界：标准 RFC-4180 CSV（含字段内逗号、换行、双引号转义 `""`）与正常 TSV 解析结果必须保持不变；`BUG-936` 仅修复超行数截断提示，未修改引号状态机。

## 复现

使用 `ingestToInbox` 导入含以下文件的目录（另附最小 `bp.md`）：
1. `metrics.csv`: `Metric, Value, Note\nRev, "1,000,000", Q1\n`
   - Observed:
     ```markdown
     | Metric | Value | Note |  |  |
     | --- | --- | --- | --- | --- |
     | Rev | "1 | 000 | 000" | Q1 |
     ```
   - Expected: 3 列 `| Rev | 1,000,000 | Q1 |`。
2. `parts.tsv`: `Item\tPrice\n"Pro Plan\t100\nBasic Plan\t50\n`
   - Observed:
     ```markdown
     | Item | Price |
     | --- | --- |
     | Pro Plan	100 Basic Plan	50 |  |
     ```
   - Expected: 保留两行两列数据，不因单个未闭合引号吞没整份文件。

## 本该红的检查

现有 CSV/TSV 测试只使用紧贴逗号的规范引号和无裸引号的 TSV。

## 修复编组

- 编组: cluster
- 共同契约: OOXML / ZIP / 文本表格解析器（`ingest-ooxml.ts`、`ingest-zip.ts`、`ingest.ts`）必须 bounded、fail-closed 拒绝不安全归档，且不得静默篡改或错位数据。
- 同组: BUG-1017, BUG-1026, BUG-1028, BUG-1029
- 不并组: round6-pdf-parser-bounds / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.ts :: CSV trims leading space before quoted field and TSV recovers from unclosed leading quote
- 必须保持：RFC-4180 转义引号 `""` 与多行引号字段行为不变。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/run/ingest.spec.ts :: CSV trims leading space before quoted field and TSV recovers from unclosed leading quote` 失败（见 `pnpm backlog:prove-red BUG-1028-csv-tsv-quote-parsing-corruption`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1028-csv-tsv-quote-parsing-corruption`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/ingest.ts a/packages/bizsim-pack/src/lib/ingest.ts
index 7498b38d..891932d0 100644
--- b/packages/bizsim-pack/src/lib/ingest.ts
+++ a/packages/bizsim-pack/src/lib/ingest.ts
@@ -277,7 +277,6 @@ function parseDelimitedTextRows(text: string, delim: string): { rows: string[][]
     field = ''
   }
   const clean = text.replace(/^\uFEFF/, '')
-  const isTsv = delim === '\t'
   for (let i = 0; i < clean.length; i += 1) {
     const ch = clean[i] ?? ''
     if (inQuotes) {
@@ -291,22 +290,7 @@ function parseDelimitedTextRows(text: string, delim: string): { rows: string[][]
       }
       continue
     }
-    if (ch === '"' && (field === '' || (!isTsv && field.trim() === ''))) {
-      if (isTsv) {
-        // Recover from an unclosed leading quote in TSV in O(field) without
-        // scanning to EOF or swallowing remaining rows (BUG-1028).
-        let hasCloseOnLine = false
-        for (let j = i + 1; j < clean.length; j += 1) {
-          const c = clean[j]
-          if (c === '\r' || c === '\n') break
-          if (c === '"') { hasCloseOnLine = true; break }
-        }
-        if (!hasCloseOnLine) {
-          field += ch
-          continue
-        }
-      }
-      field = ''
+    if (ch === '"' && field === '') {
       inQuotes = true
     } else if (ch === delim) {
       row.push(field.trim())
```

## 修复关联

- `packages/bizsim-pack/src/lib/ingest.ts`（`parseDelimitedTextRows`）
- 本轮来源：Round 6 Lane D（CSV/TSV fuzzing）。
