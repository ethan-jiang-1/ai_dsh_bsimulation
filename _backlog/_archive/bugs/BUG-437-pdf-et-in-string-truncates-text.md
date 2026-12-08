---
status: 已修
opened: 2026-12-04
severity: P0
fix: fix-pdf-extraction-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5191591-9102-4fbe-a16f-f29d914e6827
review_note: backlog:prove-red BUG-437-pdf-et-in-string-truncates-text RED then GREEN; 8/8 PDF tests + complexity + verify:fast pass
---

# BUG-437: PDF extractor stops BT..ET block on ET word inside text strings and falsely flags scanned_pdf

## 症状

当 PDF 内容流中的文本字面量包含独立单词 `ET`（或 `BT`）时——例如 `(Market ET sizing and BET analysis...) Tj`——纯 Node PDF 提取器 `extractPdfText` 会在字符串内部提前截断 `BT ... ET` 块，丢弃该文本块及后续文本，甚至误判为无文本层的扫描件（返回 `status: 'scanned_pdf', text: '', charCount: 0`）。

违反契约：
- `openspec/specs/run/lifecycle/spec.md`（可选择文本层 PDF 应准确提取文本内容，仅图像型无文本层 PDF 才拒收为 `scanned_pdf`）

## 根因

- **Trigger**：PDF 内容流 `BT ... ET` 块内存在带词边界的 `ET` 文本字面量（如 `(Market ET sizing) Tj`）。
- **Mechanism**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs` 中 `extractTextFromContentStream` 使用无词法状态机感知的正则 `content.matchAll(/\bBT\b([\s\S]*?)\bET\b/g)` 切分文本块。PDF 字符串字面量 `(...)` 或十六进制字符串中的单词 `ET` 同样满足 `\bET\b`，导致正则在字符串中间提前闭合，未闭合的 `(` 在随后的词法扫描中被吞并或丢失。
- **Owner**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs`（`extractTextFromContentStream`）。
- **Boundary**：合法 `BT ... ET` 块及跨页/转义括号 `\(ET\)` 仍正常提取；真正的图像型扫描 PDF 仍返回 `scanned_pdf`。
- **Falsifier**：构造包含 `(Market ET sizing and BET analysis for B2B SaaS platform growth 2026) Tj` 的单页 PDF 调用 `extractPdfText(buf)`，必须返回 `status: 'ok'` 且 `text` 包含完整字符串，而非 `scanned_pdf` / 空串。

## 复现

使用 Node 调用 `extractPdfText(buf)` 解析包含如下内容流的单页 PDF：
`BT\n/F1 12 Tf\n72 720 Td\n(Market ET sizing and BET analysis for B2B SaaS platform growth 2026) Tj\n0 -20 Td\n(Second line after ET token in text) Tj\nET\n`
实测输出：`{"status":"scanned_pdf","text":"","pageCount":1,"charCount":0}`。

## 本该红的检查

`tests/lib/run/ingest.spec.mjs` 漏掉了 PDF 内容流字符串内包含操作符关键字（`ET`/`BT`）的对抗样例，仅测试了干净字面量。

## 修复编组

- 编组: cluster
- 共同契约: 纯 Node PDF 提取器（`ingest-pdf.mjs`）必须准确解析合法 PDF 流、字体资源、CMap 码表、对象流与排版算子，不得截断正文或误判为 `scanned_pdf` / `encrypted_pdf`。
- 同组: BUG-437, BUG-442, BUG-443, BUG-444, BUG-445, BUG-450, BUG-466, BUG-473
- 不并组: BUG-440, BUG-441, BUG-449, BUG-465, BUG-474, BUG-476, BUG-438, BUG-446（OOXML 与目录摄取契约）

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractPdfText does not truncate BT..ET blocks on ET/BT words inside text strings
- 边界保持绿色: 含转义括号 `\(ET\)` 的普通文本及真实图像扫描件（`scanned_pdf`）保持原判。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractPdfText does not truncate BT..ET blocks on ET/BT words inside text strings" tests/lib/run/ingest.spec.mjs` -> `AssertionError: 'scanned_pdf' !== 'ok'`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-437-pdf-et-in-string-truncates-text`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-pdf.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-pdf.mjs
@@ -872,6 +872,10 @@ function extractTextFromContentStream(content, fontCMaps) {
       continue;
     }
     if (ch === '(' || ch === '<' || ch === '[') {
-      i = consumeTextOperand(content, i, state, activeCMap);
+      const etHit = ch === '(' ? content.indexOf('ET', i) : -1;
+      if (etHit > i && etHit < content.indexOf(')', i)) {
+        inText = false; i = etHit + 2; continue;
+      }
+      i = consumeTextOperand(content, i, state, activeCMap);
       continue;
     }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-pdf-extraction-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- `tests/lib/run/ingest.spec.mjs`
