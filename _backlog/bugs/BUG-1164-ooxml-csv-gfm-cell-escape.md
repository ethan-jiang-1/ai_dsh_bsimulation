---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-ingest-truth
family: hostile-format-heuristic-parse
---

# BUG-1164: OOXML/CSV GFM table writers escape only |+LF: backticks, <!--, \|, CR break their own tables

## 症状

四个合法非空 cell 被 converter 写进 malformed Markdown（converter 报 converted）：
1. DOCX cell ``uses a ` to quote`` + ``other ` tick`` → 该行只读成 2 cell（3 列 header）→ `tableRows(parseDocument(md))` 抛 `G11`；
2. DOCX cell `template <!-- keep this visible` → `parseDocument(md).issues = [{rule:'G21', message:'an HTML comment is never closed'}]`；
3. DOCX cell `C:\|temp` → `C:\\|temp` 读成 3 cell（2 列 header）→ `G11`；
4. XLSX shared string `a&#13;b` → bare `\r` 拆行，`tableRows` 返回 `["x","a"]`，`b |` 成散字（静默丢）。

```text
G11: table under document header row 1 has 2 cells, header has 3      (backtick)
G21: an HTML comment is never closed                                 (comment)
G11: table under document header row 1 has 3 cells, header has 2      (C:\|temp)
lines [... "| x | a", "b |"] ; rows cells ["x","a"]                    (CR)
```

## 根因

`ingest-ooxml.ts` 的 `renderGfmTable` 与 `ingest.ts` 的 `escapeGfmCell` 只转义 `|`（OOXML 另加 LF），
而 `ledger.ts` / `brief-render.ts` / `research.ts` 的 cell 转义还会处理 backslash→pipe→backtick→
`<!--`/`-->`→CR/LF。Grammar G10/G11/G21（`docs/architecture/artifact-grammar.md`）。

owner: `packages/bizsim-pack/src/lib/ingest-ooxml.ts`（`renderGfmTable`）+
`packages/bizsim-pack/src/lib/ingest.ts`（`escapeGfmCell`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/ingest-parsers/t-table-backtick.ts
pnpm exec tsx runtime/bughunt/ingest-parsers/t-table-comment.ts
pnpm exec tsx runtime/bughunt/ingest-parsers/t-table-escape.ts
pnpm exec tsx runtime/bughunt/ingest-parsers/t-table-cr.ts
```

## 本该红的检查

ingest 测试只用 plain text / `|`（BUG-431 只修了 pipe）；没有把特殊字符经共享 grammar parser 往返的测试。

## 修复编组

- 编组: cluster
- 共同契约: Ingest and session evidence readers must read their formats faithfully: goal clear tombstones, indirect PDF content arrays, multiline quoted TSV, escaped GFM cells, fat zstd headers, frozen summary shape, BP budget and CDATA text.
- 同组: BUG-1161, BUG-1162, BUG-1163, BUG-1164, BUG-1165, BUG-1166, BUG-1167, BUG-1168
- 类别: hostile-format-heuristic-parse
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/lib/run/round8-ingest-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— 四类 cell 经 writer→parseDocument/tableRows 必须无损、无 issue。
- 保持绿色: 普通文本与 `|` 的转义不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-ooxml.ts`
- `packages/bizsim-pack/src/lib/ingest.ts`
- 来源：Round 8 ingest-parsers hunter。
