---
status: 调查中
opened: 2026-12-23
severity: P0
source: contract
fix: none
family: round6-ooxml-zip-ingest
---

# BUG-1017: Unbounded XLSX column-ref expansion allows tiny archive to trigger OOM/DoS

## 症状

`extractXlsxMarkdown` 解析仅包含两个单元格（`A1` 与 `ZZZZ1`）的 645B `.xlsx` 文件时，输出 4,277,306B Markdown（**6,631× 放大**）：
- `r="Z1"` (642B zip) → `254B` md
- `r="ZZ1"` (643B zip) → `6,338B` md
- `r="ZZZ1"` (644B zip) → `164,522B` md
- `r="ZZZZ1"` (645B zip) → `4,277,306B` md in `58.7ms`
- 若输入 `r="ZZZZZ1"`（约 646B zip），`colIndexFromCellRef` 返回 `12,356,630`，直接挂死/OOM。

预期：对单元格列索引设定显式上限（如 Excel 上限或受控宽表截断并附带截断说明），拒绝或截断超限稀疏列引用。

## 根因

`parseXlsxSheetRows`（`packages/bizsim-pack/src/lib/ingest-ooxml.ts`）中 `colIndexFromCellRef` 对列字母数量无上界，随后通过 `while (row.length <= col) row.push('')` 物化全部中间空列；`renderGfmTable` 再将每一行填充到最大列宽 `width`。`XLSX_MAX_ROWS = 200` 仅限制了行数，未限制列数。

边界：正常业务表格（几十列以内）与现有稀疏列对齐行为必须保持不变；`BUG-954` 仅处理列截断说明，未覆盖无界 `r=` 放大。

## 复现

构建最小 `.xlsx`（`xl/worksheets/sheet1.xml` 仅含 `<row r="1"><c r="A1"><v>1</v></c><c r="ZZZZ1"><v>2</v></c></row>`），调用 `extractXlsxMarkdown(buf)`。

- Observed: `ZZZZ1: zip=645B -> md=4277306B (6631x expansion!) in 58.7ms`
- Expected: 抛出受控错误或截断至受控最大列数并标记 `truncated: true`。

## 本该红的检查

现有 XLSX 测试只覆盖了正常窄表与超 200 行截断，缺少恶意大列引用（如 `XFD1` / `ZZZZ1` / `ZZZZZ1`）的预算断言。

## 修复编组

- 编组: cluster
- 共同契约: OOXML / ZIP / 文本表格解析器（`ingest-ooxml.ts`、`ingest-zip.ts`、`ingest.ts`）必须 bounded、fail-closed 拒绝不安全归档，且不得静默篡改或错位数据。
- 同组: BUG-1017, BUG-1026, BUG-1028, BUG-1029
- 不并组: round6-pdf-parser-bounds / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: `tests/lib/run/ingest.e2e.ts :: XLSX rejects or truncates unbounded sparse column refs`
- 必须保持：正常宽度的多列稀疏表（如 `A1`, `C1`, `F1`）列对齐保持准确。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-ooxml.ts`（`parseXlsxSheetRows`, `colIndexFromCellRef`, `renderGfmTable`）
- 本轮来源：Round 6 Lane D（OOXML fuzzing）。
