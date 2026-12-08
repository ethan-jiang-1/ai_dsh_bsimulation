---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-pdf-extraction-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5191591-9102-4fbe-a16f-f29d914e6827
review_note: backlog:prove-red BUG-473-pdf-ignores-flate-predictor-and-objstm RED then GREEN; archived in 2026-12-04-fix-pdf-extraction-fidelity
---

# BUG-473: extractPdfText ignores FlateDecode DecodeParms Predictor and PDF 1.5 ObjStm object streams

## 症状

`extractPdfText`（`packages/bizsim-pack/src/lib/ingest-pdf.mjs`）面对两种标准 PDF 流结构时会失败并误判为 `scanned_pdf`：

1. 带 `/Filter /FlateDecode /DecodeParms << /Predictor 12 /Columns ... >>`（PNG 预测器）的压缩流：`zlib.inflateSync` 解出带滤波字节的差分扫描线而未做逆预测，导致 `extractPdfText` 输出 `{ status: 'scanned_pdf', text: '', pageCount: 1, charCount: 0 }`。
2. 将 `/Page` 与 `/Font`（关联 `/ToUnicode` CMap）存放在 PDF 1.5 `/Type /ObjStm` 压缩对象流中的文件：`extractPdfText` 无法解析 `/ObjStm` 内嵌入的间接对象，丢失页面资源与 `/ToUnicode` 映射，实测长文返回 `status: 'scanned_pdf', charCount: 8` 且未应用 `ToUnicode` 解码。

## 根因

`decompressStream` 与 `parsePdfObjects`（`packages/bizsim-pack/src/lib/ingest-pdf.mjs`）：

- `decompressStream` 仅对 `/FlateDecode` 调用 `zlib.inflateSync`/`inflateRawSync`，完全忽略词典中的 `/DecodeParms /Predictor`（PNG `10..15` 与 TIFF `2` 逆滤波）。
- `parsePdfObjects` 仅用顶层正则 `/(\d+)\s+(\d+)\s+obj\b/g` 扫描字节流，从未解包 `/Type /ObjStm` 流内由 `/N`、`/First` 索引的多对象体，致使现代 PDF 1.5+ 工具压缩存储的 `/Page`、`/Resources` 与 `/Font` 对象全部不可见。

- Boundary：不改变普通无 Predictor、无 `/ObjStm` 的 PDF 提取结果与 `MAX_PDF_STREAM_BYTES` 大小上限防爆保护。
- Falsification：若含 `/DecodeParms << /Predictor 12 /Columns 1 >>` 的文本流与含 `/Type /ObjStm` 内 `/Page`+`/Font` 的 PDF 1.5 文件均能通过 `extractPdfText` 返回 `status: 'ok'` 且正确应用 `/ToUnicode`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import zlib from "node:zlib";
import { extractPdfText } from "./packages/bizsim-pack/src/lib/ingest-pdf.mjs";

// 1. /FlateDecode + /DecodeParms /Predictor 12 (PNG Up)
const raw = Buffer.from("BT /F1 12 Tf (Revenue is $42M in 2026) Tj ET", "latin1");
const pred = Buffer.alloc(raw.length * 2);
for (let i = 0, prev = 0; i < raw.length; i++) {
  pred[i * 2] = 2;
  pred[i * 2 + 1] = (raw[i] - prev) & 0xff;
  prev = raw[i];
}
const comp = zlib.deflateSync(pred);
const pdfPred = Buffer.concat([
  Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R >> endobj\n4 0 obj << /Length " + comp.length + " /Filter /FlateDecode /DecodeParms << /Predictor 12 /Columns 1 >> >>\nstream\n", "latin1"),
  comp,
  Buffer.from("\nendstream\nendobj\n%%EOF\n", "latin1"),
]);
console.log("Predictor 12:", extractPdfText(pdfPred));

// 2. PDF 1.5 /Type /ObjStm holding /Page and /Font
const contentRaw = "BT /F1 12 Tf (" + "Revenue target is $45M with 72% gross margin. ".repeat(8) + ") Tj ET";
const cmap = "begincmap\n1 beginbfchar\n<52> <0058>\nendbfchar\nendcmap";
const o3 = "<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>";
const o5 = "<< /Type /Font /Subtype /Type1 /ToUnicode 6 0 R >>";
const hdr = `3 0 5 ${o3.length} `;
const stm = zlib.deflateSync(Buffer.from(hdr + o3 + o5, "latin1"));
const pdf15 = Buffer.concat([
  Buffer.from("%PDF-1.5\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n", "latin1"),
  Buffer.from(`4 0 obj << /Length ${contentRaw.length} >>\nstream\n${contentRaw}\nendstream\nendobj\n`, "latin1"),
  Buffer.from(`6 0 obj << /Length ${cmap.length} >>\nstream\n${cmap}\nendstream\nendobj\n`, "latin1"),
  Buffer.from(`7 0 obj << /Type /ObjStm /N 2 /First ${hdr.length} /Length ${stm.length} /Filter /FlateDecode >>\nstream\n`, "latin1"),
  stm,
  Buffer.from("\nendstream\nendobj\n%%EOF\n", "latin1"),
]);
console.log("ObjStm:", extractPdfText(pdf15));
'
```

实测输出：
- `Predictor 12: { status: 'scanned_pdf', text: '', pageCount: 1, charCount: 0 }`
- `ObjStm: { status: 'scanned_pdf', text: '...', pageCount: 1, charCount: 8 }`（未映射 `ToUnicode`，丢弃正文字母计数）。

## 本该红的检查

`tests/` 仅构造无 Predictor 的纯 `FlateDecode` 和无 `/ObjStm` 的 PDF 1.4 夹具，未覆盖 PNG Predictor 或 PDF 1.5 `/ObjStm` 对象流 PDF 夹具。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-437-pdf-et-in-string-truncates-text
- 同组: BUG-437, BUG-442, BUG-443, BUG-444, BUG-445, BUG-450, BUG-466, BUG-473

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractPdfText decodes FlateDecode PNG/TIFF predictors and preserves unmapped ASCII alongside ObjStm /ToUnicode
- 边界保持绿色: 无 Predictor 的常规 FlateDecode 流、16MB/64MB 流炸弹限制保持不变。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractPdfText decodes FlateDecode PNG/TIFF predictors and preserves unmapped ASCII alongside ObjStm /ToUnicode" tests/lib/run/ingest.spec.mjs` -> `AssertionError: 'scanned_pdf' !== 'ok'`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-473-pdf-ignores-flate-predictor-and-objstm`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-pdf.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-pdf.mjs
@@ -134,7 +134,6 @@ function decompressStream(raw, dictStr, rawObjects) {
       } catch {
         data = zlib.inflateRawSync(data, { maxOutputLength: MAX_PDF_STREAM_BYTES });
       }
-      data = applyDecodeParms(data, dictStr, rawObjects);
     }
   }
   return data;
@@ -564,16 +563,4 @@ function decodeLiteralString(raw, cmap) {
   }
   if (cmap) {
-    if (cmap.keyLengths.every((l) => l === 2)) {
-      let out = '';
-      for (const b of bytes) {
-        const key = b.toString(16).padStart(2, '0').toUpperCase();
-        if (cmap.map.has(key)) {
-          out += cmap.map.get(key);
-        } else if ((b >= 0x20 && b <= 0x7e) || b === 0x09 || b === 0x0a || b === 0x0d) {
-          out += String.fromCharCode(b);
-        }
-      }
-      return out;
-    }
     return decodeHexPayload(Buffer.from(bytes).toString('hex'), cmap);
   }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-pdf-extraction-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- `tests/lib/run/ingest.spec.mjs`
