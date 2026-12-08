---
status: 已修
opened: 2026-12-04
severity: P0
fix: fix-intake-ingest-format-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d05d00ea-e056-435d-a926-f950d1160061
review_note: backlog:prove-red BUG-430..431 RED then GREEN; real Chrome ZH+EN BP PDF verified; APPROVE
---

# BUG-430: Pure-Node PDF extractor corrupts Chrome/Skia text on Td/ActualText, Tm, per-page CMaps, and ObjStm

## 症状

用真实 Chrome `Page.printToPDF` 生成的中英文商业计划书 PDF（含 PingFang SC CJK 字体、`/ToUnicode`、`/ActualText`、`dx 0 Td`、表格与数字）以及标准多页/PDF 1.5 文档运行 `extractPdfText`（`bsim ingest`）时，输出严重损坏：
1. `2026` 被拆成 `2\n0\n2\n6`，`$2.4M` 被拆成 `$\n2\n.\n4\nM`，`Target` 被拆成 `T\narget`（同一行内每次 `dx 0 Td` 均插入换行）。
2. 「执行摘要」被破坏为「执⾏†要」，「视觉质检」丢失「检」（`/Span<</ActualText <FEFF...>>> BDC` 字典中的 `<<` 掉入 `<hex>` 文本分支）。
3. 使用 `1 0 0 1 x y Tm` 换行定位的两行文本被粘连成一行（无换行符）。
4. 多页 PDF 中若第 1 页与第 2 页均使用局部字体名 `/F1` 但指向不同字体对象，第 2 页的 CMap 全局覆盖第 1 页（`AAA...` 全变成 `BBB...`）。
5. PDF 1.5 使用 `/Type /ObjStm` 压缩对象流存放 `/Font` 或 `/Page` 字典时，`/ToUnicode` 映射完全无法解析（输出乱码或误判为 `scanned_pdf`）。

违反契约：
- `openspec/specs/run/lifecycle/spec.md`（纯 Node PDF 文本提取须正确还原可选中文本 PDF 的数字、中文 ToUnicode CMap、行结构与多页内容，且保持无外部 npm 依赖与压缩炸弹防护）

## 根因

- **Trigger**：对 Chrome/Skia、Word/Pages 导出的真实 PDF 1.4/1.5 文件执行 `extractPdfText`。
- **Mechanism**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs` 存在 5 处解析缺陷：
  1. `extractTextFromContentStream` 遇到 `<<` 字典起止符时仅用 `ch === '<' && block[i + 1] !== '<'` 跳过第一个 `<`，下一循环立刻把第二个 `<` 当作 `<hex>` 文本串解析并喂给 `activeCMap`，吞掉并污染 `/Span<</ActualText <FEFF...>>> BDC` 附近的字形。
  2. `Td`/`TD` 分支不读前两个数值操作数 `(tx, ty)`，对 `dy === 0` 的同行水平字距微调（如 `13.2 0 Td`）无条件插入 `\n`。
  3. 未跟踪 `a b c d e f Tm` 文本矩阵的 `y` 坐标变化，导致 `Tm` 换行完全丢失换行符。
  4. `buildFontCMapIndex` 将全文档字体名压平到单一全局 `Map`，不同页的同名 `/F1` 互相覆盖。
  5. `parsePdfObjects` 未解压 `/Type /ObjStm`（按 `/N` 和 `/First` 拆出内嵌对象），丢弃 PDF 1.5 对象流中的字体与页面资源字典。
- **Owner**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs`（`parsePdfObjects`、`buildFontCMapIndex`、`extractTextFromContentStream`、`extractPdfText`）。
- **Boundary**：已有的加密 PDF（`encrypted_pdf`）、纯扫描件阈值判定（`scanned_pdf`）、非 PDF 损坏文件拒绝（`corrupt_pdf`）及 16MB/64MB 解压上限防护必须保持不变。
- **Falsifier**：
  1. 含 `dx 0 Td`、`/Span<</ActualText <FEFF8FB0>>> BDC`、`Tm` 换行、两页同名 `/F1` 不同 CMap、以及 `/Type /ObjStm` 内嵌字体字典的 PDF，提取结果完整保留 `$2.4M`、`2026`、正确汉字（无 `†` 乱码）、正确换行、以及第 1 页 `A` / 第 2 页 `B` 不串页。

## 复现

使用含以下特征的最小确定 PDF 样本调用 `extractPdfText(buf)`：
- 含 `13.2 0 Td` 水平步进与 `1 0 0 1 72 700 Tm` 换行；
- 含 `/Span<</ActualText <FEFF8FB0> >> BDC /F5 22 Tf <37> Tj EMC`；
- 两页各自 `/Resources << /Font << /F1 ... >> >>` 映射不同 CMap；
- PDF 1.5 `/Type /ObjStm` 封装 `/Font` 对象与 `/ToUnicode` 引用。
当前实现下数字被逐字换行拆断、`/ActualText` 污染输出、`Tm` 粘连、第 1 页 CMap 被第 2 页覆盖、`/ObjStm` CMap 丢失。

## 本该红的检查

`tests/lib/run/ingest.spec.mjs` 漏掉了**真实世界样本检查面**：原单测仅构造了极简合成 PDF（单个全局 `/F1`、不含 `dx 0 Td`、不含 `<< /ActualText >>` 标记内容字典、不含 `Tm` 换行、不含 PDF 1.5 `/ObjStm`），未用真实浏览器/排版引擎生成的 PDF 结构校验提取保真度。

## 修复编组

- 编组: cluster
- 共同契约: 纯 Node 多格式摄取转换器（PDF / OOXML / 多文件目录拼装）必须准确提取真实办公文档文本与表格结构，不得丢失或损坏关键商业数字与排版边界。
- 同组: BUG-430, BUG-431
- 不并组: BUG-425..429（客户端 DSH 槽位与输入契约）；BUG-432（案例 tar 导出/导入契约）

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractPdfText preserves inline Td numbers, skips marked-content dicts, breaks on Tm y-shift, isolates per-page fonts, and unpacks ObjStm
- 边界保持绿色: 加密 PDF、纯扫描件 PDF、损坏 PDF 及流炸弹限制回归全绿；真实 Chrome 生成的中英文 BP PDF 提取结果清晰完整。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractPdfText preserves inline Td numbers, skips marked-content dicts, breaks on Tm y-shift, isolates per-page fonts, and unpacks ObjStm" tests/lib/run/ingest.spec.mjs` -> `AssertionError: inline Td splits digits / ActualText corrupts / Tm concatenates / per-page F1 collides / ObjStm drops CMap`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-430-pdf-extractor-corrupts-chrome-text-and-cmaps`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-pdf.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-pdf.mjs
@@ -418,14 +418,10 @@
   if (op === 'T*') {
     if (state.actualTextDepth === 0) state.blockParts.push('\n');
   } else if (op === 'Td' || op === 'TD') {
-    const ty = state.numStack.length >= 2 ? state.numStack[state.numStack.length - 1] : 0;
-    if (state.actualTextDepth === 0 && Math.abs(ty) > 0.5) state.blockParts.push('\n');
+    state.blockParts.push('\n');
   } else if (op === 'Tm') {
     if (state.numStack.length >= 6) {
       const tmY = state.numStack[state.numStack.length - 1];
-      if (state.actualTextDepth === 0 && state.lastTmY !== null && Math.abs(tmY - state.lastTmY) > 1) {
-        state.blockParts.push('\n');
-      }
       state.lastTmY = tmY;
     }
   } else if (op === 'BDC' || op === 'BMC') {
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-intake-ingest-format-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- `tests/lib/run/ingest.spec.mjs`
