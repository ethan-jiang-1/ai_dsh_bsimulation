---
status: 调查中
opened: 2026-12-23
severity: P0
source: contract
fix: none
family: round6-pdf-parser-bounds
---

# BUG-1019: PDF content stream containing literal `begincmap` or `beginbfchar` dropped as `scanned_pdf`

## 症状

任何正文内容流中包含字面量 `begincmap` 或 `beginbfchar`（例如技术架构文档、解析器说明、引用 PDF 内部结构的 BP）的页面会被整个丢弃；若该页是唯一页面，整个文本 PDF 被误判为 `scanned_pdf`。

实测输入 `BT (Technical Architecture: PDF beginbfchar parser) Tj ET`：
- Observed: `{ status: 'scanned_pdf', text: '', pageCount: 1, charCount: 0 }`
- Expected: `{ status: 'ok', text: 'Technical Architecture: PDF beginbfchar parser', pageCount: 1, charCount: ... }`

## 根因

`extractPdfText` 内的 `extractStreamObj`（`packages/bizsim-pack/src/lib/ingest-pdf.ts`）使用粗粒度子串判断 `if (raw.includes('begincmap') || raw.includes('beginbfchar')) return` 来试图跳过 CMap 流，而未依据对象是否被 `/ToUnicode` 引用或是否属于页面 `/Contents` 来区分。

边界：真正的 `/ToUnicode` CMap 流仍必须被跳过，不得当作正文输出；`BUG-963` 修复的是提取出短文本后被误判为扫描件的阈值问题，此处流在提取前即被丢弃。

## 复现

构造最小单页 PDF，页面 `/Contents` 指向流 `BT (Technical Architecture: PDF beginbfchar parser) Tj ET`，调用 `extractPdfText(buf)`：
- Observed: `{ status: 'scanned_pdf', text: '', pageCount: 1, charCount: 0 }`
- Expected: `{ status: 'ok', text: 'Technical Architecture: PDF beginbfchar parser', ... }`

## 本该红的检查

现有 PDF 测试未包含正文中出现 PDF CMap 关键字的用例，且 `scanned_pdf` 分类仅检查提取后字符数。

## 修复编组

- 编组: cluster
- 共同契约: PDF 解析器（`packages/bizsim-pack/src/lib/ingest-pdf.ts`）必须对 untrusted 输入保持线性时间、正确拒绝加密文档并避免静默丢弃合法正文流。
- 同组: BUG-1016, BUG-1018, BUG-1019, BUG-1027
- 不并组: round6-ooxml-zip-ingest / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: `tests/lib/run/ingest.e2e.ts :: PDF preserves page text mentioning begincmap or beginbfchar`
- 必须保持：真正的 `/ToUnicode` CMap 流不会被误当正文输出。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts`（`extractPdfText` / `extractStreamObj`）
- 本轮来源：Round 6 Lane D（PDF fuzzing）。
