---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-pdf-parser-bounds
---

# BUG-1027: PDF silent text loss from >4096B object dict before `stream` and unclosed `ActualText` `BDC`

## 症状

两类合法/略畸形 PDF 导致正文静默丢失且无错误提示：
1. 对象字典长度超过 4096 字节（例如含较长 `/Note`、元数据或结构树字典）且后接 `stream` 时，整个正文流被静默丢弃，返回 `{ status: 'scanned_pdf', text: '', pageCount: 1, charCount: 0 }`。
2. 内容流中出现 `<</ActualText (Intro)>> BDC` 但缺少对应 `EMC` 时，同一 `BT..ET` 块内后续全部文本操作符均被静默吞掉，仅返回 `Intro`。

## 根因

均位于 `packages/bizsim-pack/src/lib/ingest-pdf.ts`：
1. `parsePdfObjects` 使用硬编码 `windowEnd = Math.min(latin.length, start + 4096)` 搜索 `stream` 关键字，字典超过 4096B 时 `streamAt === -1`，导致流被跳过。
2. `consumeInlineDictBdc` 设置 `state.actualTextDepth = 1` 后，只有遇到 `EMC` 才会递减归零；缺失 `EMC` 时所有后续 `Tj`/`TJ` 均因 `actualTextDepth !== 0` 被丢弃。

边界：正常含配对 `BDC ... EMC` 的 `ActualText` 替代文本语义必须保持不变（不重复输出原字形）；`stream` 搜索仍必须保持线性且受 `budget` 约束。

## 复现

1. 构造单页 PDF，对象 `4` 字典包含 4200 个空格的 `/Note (...)`，流为 `BT (Revenue is $100M USD) Tj ET`，调用 `extractPdfText(buf)`：
   - Observed: `{ status: 'scanned_pdf', text: '', pageCount: 1, charCount: 0 }`
   - Expected: `{ status: 'ok', text: 'Revenue is $100M USD', ... }`
2. 构造单页 PDF，流为 `BT <</ActualText (Intro)>> BDC (Old) Tj ( Revenue $50M Critical Forecast) Tj ET`，调用 `extractPdfText(buf)`：
   - Observed: `{ status: 'ok', text: 'Intro', pageCount: 1, charCount: 5 }`
   - Expected: 缺失 `EMC` 时避免吞没整个后续文本块（或明确限定恢复策略/发出警告）。

## 本该红的检查

现有 PDF 测试仅使用短字典对象（< 4096B）和严格配对的 `BDC ... EMC` 标记。

## 修复编组

- 编组: cluster
- 共同契约: PDF 解析器（`packages/bizsim-pack/src/lib/ingest-pdf.ts`）必须对 untrusted 输入保持线性时间、正确拒绝加密文档并避免静默丢弃合法正文流。
- 同组: BUG-1016, BUG-1018, BUG-1019, BUG-1027
- 不并组: round6-ooxml-zip-ingest / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: `tests/lib/run/ingest.e2e.ts :: PDF extracts stream after >4096B dict and handles unclosed ActualText BDC`
- 必须保持：配对 `ActualText BDC ... EMC` 不重复输出被替换的字形。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts`（`parsePdfObjects`, `consumeInlineDictBdc`）
- 本轮来源：Round 6 Lane D（PDF fuzzing）。
