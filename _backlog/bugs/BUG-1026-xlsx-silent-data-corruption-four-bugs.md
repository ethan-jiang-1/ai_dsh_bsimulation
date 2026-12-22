---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-ooxml-zip-ingest
---

# BUG-1026: Four XLSX silent data-corruption bugs in `ingest-ooxml.ts` (`rPh`, empty `<v>`, sparse `<c/>`, `SharedStrings.xml` case)

## 症状

解析包含 `inlineStr` 注音、空 `<v></v>` 公式、无 `r=` 稀疏单元格及大写 `xl/SharedStrings.xml` 的合法 `.xlsx` 时，四处静默损坏数据：
1. `inlineStr` 未剥离 `<rPh>` 注音/假名：`東京` + `<rPh><t>トウキョウ</t></rPh>` 输出 `東京トウキョウ`。
2. `<c r="B1"><f>SUM(A2:A5)</f><v></v></c>` 空 `<v></v>` 丢弃公式，输出 `''` 而非 `=SUM(A2:A5)`。
3. `<c/><c><v>99</v></c>` 跳过空 `<c/>` 后，紧随其后的无 `r=` 单元格左移一列。
4. `xl/SharedStrings.xml`（大小写与硬编码不符）被忽略，导致所有字符串单元格退化为原始数字索引 `0`。

## 根因

均位于 `packages/bizsim-pack/src/lib/ingest-ooxml.ts`：
1. `parseXlsxCellValue` 的 `inlineStr` 分支未调用 `removeBalancedTagRanges(body, 'rPh')`（与 `parseSharedStringsXml` 不一致）。
2. `parseXlsxCellValue` 仅在 `v === undefined` 时回退到 `<f>`，未处理 `v === ''`。
3. `parseXlsxSheetRows` 在 `!body` 时直接 `continue`，未递增列游标，导致后续无 `r=` 单元格按 `row.length` 错位。
4. `extractXlsxMarkdown` 硬编码 `entries.get('xl/sharedStrings.xml')`，未按关系表或大小写不敏感匹配定位 shared strings。

边界：现有带正确 `r=` 属性、标准小写 `xl/sharedStrings.xml`、正常缓存值 `<v>123</v>` 与 `sharedStrings` 中 `<rPh>` 剥离行为必须保持不变。

## 复现

构造最小 `.xlsx` 包含：
- `<row r="1"><c r="A1" t="inlineStr"><is><r><t>東京</t></r><rPh sb="0" eb="2"><t>トウキョウ</t></rPh></is></c><c r="B1"><f>SUM(A2:A5)</f><v></v></c><c/><c><v>99</v></c></row>`
- `<row r="2"><c r="A2" t="s"><v>0</v></c></row>`
- `xl/SharedStrings.xml`: `<sst><si><t>Revenue</t></si></sst>`

调用 `extractXlsxMarkdown(buf)`：
- Observed:
  ```text
  ## Sheet: S1

  | 東京トウキョウ |  | 99 |
  | --- | --- | --- |
  | 0 |  |  |
  ```
- Expected: `東京`、`=SUM(A2:A5)`、空列、`99`，且第二行第一列为 `Revenue`。

## 本该红的检查

现有 XLSX 测试仅使用小写 `xl/sharedStrings.xml`、带 `r=` 的完整单元格、`sharedStrings`（而非 `inlineStr`）中的 `<rPh>` 以及无 `<v>`（而非 `<v></v>`）的公式单元格。

## 修复编组

- 编组: cluster
- 共同契约: OOXML / ZIP / 文本表格解析器（`ingest-ooxml.ts`、`ingest-zip.ts`、`ingest.ts`）必须 bounded、fail-closed 拒绝不安全归档，且不得静默篡改或错位数据。
- 同组: BUG-1017, BUG-1026, BUG-1028, BUG-1029
- 不并组: round6-pdf-parser-bounds / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: `tests/lib/run/ingest.e2e.ts :: XLSX strips inlineStr rPh, keeps formula on empty v, preserves sparse col cursor, resolves SharedStrings case-insensitively`
- 必须保持：带缓存值的公式优先输出缓存值，标准 `xl/sharedStrings.xml` 与 `r=` 稀疏表行为不变。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-ooxml.ts`（`parseXlsxCellValue`, `parseXlsxSheetRows`, `extractXlsxMarkdown`）
- 本轮来源：Round 6 Lane D（OOXML fuzzing）。
