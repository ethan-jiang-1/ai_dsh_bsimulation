---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-pdf-extraction-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5191591-9102-4fbe-a16f-f29d914e6827
review_note: backlog:prove-red BUG-443-pdf-multiline-bfrange-and-tf-dot-fail RED then GREEN; archived in 2026-12-04-fix-pdf-extraction-fidelity
---

# BUG-443: PDF extractor drops multiline beginbfrange arrays and trailing-dot Tf font sizes

## 症状

当 PDF `ToUnicode` CMap 使用跨行数组形式的 `beginbfrange`（如 `<0001> <0004> [\n<0048> <0069>\n<0021> <0041>\n]`），或内容流使用带尾随小数点的字号指令（如 `/F1 12. Tf`）时，`extractPdfText` 无法解析码表或切不到对应字体 CMap，提取出空字符串并误报 `scanned_pdf`。

违反契约：
- `openspec/specs/run/lifecycle/spec.md`（合法可提取 PDF 不得因标准 CMap/字号语法被丢字或误拒为扫描件）

## 根因

- **Trigger**：`beginbfrange` 数组条目跨多行排版，或 `Tf` 字号写作 `12.`。
- **Mechanism**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs` 中 `parseToUnicodeCMap` 按行 `split(/\r?\n/)` 逐行匹配 `beginbfrange`，跨行 `[...]` 无法匹配；同时 `extractTextFromContentStream` 匹配字体指令使用 `-?\d+(?:\.\d+)?\s+Tf`，不匹配合法 PDF 浮点数 `12.`。
- **Owner**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs`（`parseToUnicodeCMap`、`extractTextFromContentStream`）。
- **Boundary**：单行 `beginbfrange` 与整数/常规小数 `Tf` 保持不变。
- **Falsifier**：解析含跨行 `beginbfrange` 数组及 `/F1 12. Tf` 的 PDF，应返回 `status: 'ok'` 并准确译出映射字符。

## 复现

构造单页 PDF：CMap 使用跨行 `beginbfrange`（`<0001> <0004> [\n<0048> <0069>\n<0021> <0041>\n]`），内容流使用 `BT /F1 12. Tf <0001000200030004> Tj ... ET`。
实测输出：`{"status":"scanned_pdf","text":"","pageCount":1,"charCount":0}`。

## 本该红的检查

`tests/lib/run/ingest.spec.mjs` 仅测试了单行 `beginbfrange` 与无尾随点的 `Tf`（如 `12 Tf`）。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-437-pdf-et-in-string-truncates-text
- 同组: BUG-437, BUG-442, BUG-443, BUG-444, BUG-445, BUG-450, BUG-466, BUG-473

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractPdfText parses multiline beginbfrange arrays and trailing-dot Tf sizes
- 边界保持绿色: 单行 `beginbfrange` 与常规整数/小数 `Tf` 行为保持不变。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractPdfText parses multiline beginbfrange arrays and trailing-dot Tf sizes" tests/lib/run/ingest.spec.mjs` -> `AssertionError: 'scanned_pdf' !== 'ok'`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-443-pdf-multiline-bfrange-and-tf-dot-fail`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-pdf.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-pdf.mjs
@@ -326,7 +326,7 @@ function parseToUnicodeCMap(text) {
   }
   for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
     const rangeRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:\[([\s\S]*?)\]|<([0-9a-fA-F]+)>)/g;
-    for (const m of block[1].matchAll(rangeRe)) {
+    for (const line of block[1].split(/\r?\n/)) { const m = rangeRe.exec(line); rangeRe.lastIndex = 0; if (!m) continue;
       const start = Number.parseInt(m[1], 16);
       const end = Number.parseInt(m[2], 16);
       const width = m[1].length;
@@ -860,4 +860,4 @@ function extractTextFromContentStream(content, fontCMaps) {
     }
     if (ch === '/') {
-      const tf = /^\/([A-Za-z0-9_+.-]+)\s+(-?(?:\d+\.?\d*|\.\d+))\s+Tf\b/.exec(content.slice(i));
+      const tf = /^\/([A-Za-z0-9_+.-]+)\s+(-?\d+(?:\.\d+)?)\s+Tf\b/.exec(content.slice(i));
       if (tf) {
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-pdf-extraction-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- `tests/lib/run/ingest.spec.mjs`
