---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-pdf-extraction-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5191591-9102-4fbe-a16f-f29d914e6827
review_note: backlog:prove-red BUG-450-pdf-cid-cmap-unmapped-glyph-desync RED then GREEN; archived in 2026-12-04-fix-pdf-extraction-fidelity
---

# BUG-450: PDF CID ToUnicode CMap 遇到单个未映射 4-hex 字形时步进 +=2 错位，整串后续字符崩溃为空

## 症状

在含 2 字节 Type0 CID `ToUnicode` CMap（`begincodespacerange <0000> <FFFF>`，且 `<0010>`..`<0013>` 已映射为 `A`..`D`）的 PDF 文本流中，只要字符串里出现单个未映射的 4-hex 字形（如 `<00100011990000120013...>` 中的 `<9900>`，后跟 `<0012>`），`extractPdfText` 返回 `{ status: 'scanned_pdf', text: '', pageCount: 1, charCount: 0 }`，该未映射字形之后的全部已映射字符被彻底破坏并丢失。

## 根因

`packages/bizsim-pack/src/lib/ingest-pdf.mjs` 中 `decodeHexPayload` 遍历 hex 字符串时，若在 `cmap.keyLengths` 中未命中任何 key，仅固定跳过 `i += 2`（1 字节 / 2 hex 字符）而非按当前 `ToUnicode` CMap 的字形编码宽度步进。trigger 为 Type0 2 字节字体字符串包含单个未映射的 2 字节 CID（例如紧邻高字节为 `00` 的字形 `<9900>` + `<0012>`），mechanism 为 `i += 2` 命中未映射后指针落到半个字形中间并错位成 `0000`，随后连续失步，symptom 为整段原本可读的 PDF 文本变成空串并误判为 `scanned_pdf`。Adjacent boundary：合法 1 字节 + 2 字节混合 CMap（若确实存在变长编码需尊重 `begincodespacerange` 定义的码长范围）及全命中 CMap 不得被破坏；可通过分别测“全映射 Type0 串”与“中间夹带单个未映射 4-hex CID `<9900>` 的 Type0 串”证伪。

## 复现

```sh
node --input-type=module -e '
import { extractPdfText } from "./packages/bizsim-pack/src/lib/ingest-pdf.mjs";
// 构造含 ToUnicode <0010>-><0041>..<0013>-><0044> 及流 "(<00100011990000120013...>) Tj" 的 PDF Buffer
// 调用 extractPdfText(buf) 返回 { status: "scanned_pdf", text: "", charCount: 0 }
'
```

## 本该红的检查

`tests/lib/intake/` 对 PDF `ToUnicode` 的测试仅使用全部码点均有映射的紧凑样例，未包含含未映射 2 字节字形导致半字形错位的场景。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-437-pdf-et-in-string-truncates-text
- 同组: BUG-437, BUG-442, BUG-443, BUG-444, BUG-445, BUG-450, BUG-466, BUG-473

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractPdfText advances by 2-byte CID code width on unmapped glyphs without desynchronizing subsequent characters
- 边界保持绿色: 全映射 Type0 CMap 与 1 字节/混合变长 codespacerange CMap 解码保持不变。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractPdfText advances by 2-byte CID code width on unmapped glyphs without desynchronizing subsequent characters" tests/lib/run/ingest.spec.mjs` -> `AssertionError: 'scanned_pdf' !== 'ok'`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-450-pdf-cid-cmap-unmapped-glyph-desync`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-pdf.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-pdf.mjs
@@ -525,7 +525,7 @@ function decodeHexPayload(hexRaw, cmap) {
           break;
         }
       }
-      if (!matched) i += unmappedStride(hex, i, cmap);
+      if (!matched) i += 2;
     }
     return out;
   }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-pdf-extraction-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- `tests/lib/run/ingest.spec.mjs`
