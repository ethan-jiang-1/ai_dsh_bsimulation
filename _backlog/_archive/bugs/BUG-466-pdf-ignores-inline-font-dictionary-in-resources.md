---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-pdf-extraction-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5191591-9102-4fbe-a16f-f29d914e6827
review_note: backlog:prove-red BUG-466-pdf-ignores-inline-font-dictionary-in-resources RED then GREEN; archived in 2026-12-04-fix-pdf-extraction-fidelity
---

# BUG-466: ingest-pdf resolvePageFontCMaps 忽略 /Resources /Font 内的内联字体字典（非间接引用），导致页面文本归零误判 scanned_pdf

## 症状

当 PDF 页面 `/Resources << /Font << /F1 << /Type /Font /Subtype /Type0 /ToUnicode 4 0 R >> >> >>` 直接内联书写字体字典（而非写成 `/F1 <id> 0 R` 间接字体对象）时，`extractPdfText` 无法找到字体 `/F1` 对应的 `ToUnicode` CMap（因无映射将 hex `<0102...>` 按 latin1 控制字节解码并清洗为空），最终返回 `{ status: 'scanned_pdf', text: '', pageCount: 1, charCount: 0 }`。

## 根因

`packages/bizsim-pack/src/lib/ingest-pdf.mjs` 中 `resolvePageFontCMaps` 解析 `fontText` 时仅正则匹配间接字体引用 `/([A-Za-z0-9_+.-]+)\s+(\d+)\s+\d+\s+R/g`，而 PDF 规范合法允许 `/Resources /Font` 下某个字体键直接对应一个内联字典 `<< ... /ToUnicode N 0 R >>`。trigger 为 PDF 生成器在页级 `/Resources /Font` 内联嵌入字体字典，mechanism 为仅扫描间接对象引用、跳过内联字典内部的 `/ToUnicode N 0 R` 查找，symptom 为合法带 CMap 的 PDF 页面文本全部丢失并误判为扫描件。Adjacent boundary：传统间接字体引用 `/F1 N 0 R` 及字体字典内多层级合并仍须正常解析；可通过对比同一 `ToUnicode` 流采用间接引用与内联字典时的 `extractPdfText` 输出证伪。

## 复现

```sh
node --input-type=module -e '
import { extractPdfText } from "./packages/bizsim-pack/src/lib/ingest-pdf.mjs";
// 构造 /Resources << /Font << /F1 << /Type /Font /Subtype /Type0 /ToUnicode 4 0 R >> >> >> 的 PDF Buffer
// extractPdfText(buf) 返回 { status: "scanned_pdf", text: "", charCount: 0 }
'
```

## 本该红的检查

`tests/lib/intake/` 对 PDF 字体的单测全部使用 `/F1 N 0 R` 间接引用格式，未测试合法内联 `/Font << /F1 << ... >> >>` 结构。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-437-pdf-et-in-string-truncates-text
- 同组: BUG-437, BUG-442, BUG-443, BUG-444, BUG-445, BUG-450, BUG-466, BUG-473

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractPdfText resolves inline font dictionaries inside /Resources /Font with /ToUnicode CMaps
- 边界保持绿色: 传统间接字体引用 `/F1 N 0 R` 保持不变。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractPdfText resolves inline font dictionaries inside /Resources /Font with /ToUnicode CMaps" tests/lib/run/ingest.spec.mjs` -> `AssertionError: 'scanned_pdf' !== 'ok'`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-466-pdf-ignores-inline-font-dictionary-in-resources`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-pdf.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-pdf.mjs
@@ -445,10 +445,5 @@ function parseFontDictIntoMap(fontText, pageMap, byObjId, cmapByStreamId) {
     if (body[i] === '<' && body[i + 1] === '<') {
       const inlineFont = readBalancedDict(body, i);
       i = inlineFont.end;
-      const toUni = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(inlineFont.text);
-      if (toUni) {
-        const cmap = cmapByStreamId.get(Number.parseInt(toUni[1], 10));
-        if (cmap) pageMap.set(fontName, cmap);
-      }
       continue;
     }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-pdf-extraction-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- `tests/lib/run/ingest.spec.mjs`
