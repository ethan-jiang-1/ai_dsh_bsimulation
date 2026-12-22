---
status: 已修
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-mega
review_note: pnpm backlog:prove-red BUG-963-short-text-pdf-misclassified-scanned → RED then GREEN（反向补丁见下）。
---

# BUG-963: Short text-layer PDF is refused as an image-only scan

## 症状

一个合法的单页 PDF 含真实文本层，能实际抽取 `Hello world`（10 个非空白字符）。`extractPdfText` 返回 `status:"scanned_pdf", charCount:10, text:"Hello world"`；同一 CSV/PDF 经真实 `ingestToInbox` 的 standalone 路径被拒绝为 `code:"scanned_pdf"`，理由是 “appears to be an image-only scanned PDF with no extractable text layer”，没有生成 inbox。对照的 39 个非空白字符 PDF 仍被拒，40 个字符合法文本 PDF 和 64 字符长文本通过。即产品把有可提取文本层的短文档误判为 image-only scan。

违反 [Intake 合同：standalone `.pdf` 接受可读文本层 PDF（包含 CJK `/ToUnicode`），只拒绝 scanned 或 encrypted PDFs；`image-only scanned PDF` 才是被拒种类](../../openspec/specs/run/lifecycle/spec.md#L94-L111)。提取器已经读取到真实字符，错误却被归为“没有可提取文本层”。这是分类与可读文本的边界缺陷，不是要求接受空/纯图 PDF，也不是声称读取了加密文件。

## 根因

`ingest-pdf.ts` 的文本提取末尾把抽取的 `nonWs` 字符数与 `Math.max(MIN_TOTAL_CHARS=40, pageCount*MIN_CHARS_PER_PAGE=20)` 比较；只要低于阈值就返回 `status:'scanned_pdf'`，即使 `text` 非空且确由文本层解码得到。这个防噪声启发式被用作 image-only scan 的等价判据，导致真正的 text-layer 短文档（如短标题页、印章文字或简洁通知）在没有实质错误时被拒绝。调用方未看到 raw 文本存在，直接按 scanned 拒绝。

边界：没有可抽取文本的 image-only/空 PDF 仍应拒绝为 scanned；损坏/加密 PDF 的失败诊断必须保留；合法 40+ 字符与 CJK ToUnicode PDF 行为不能退步。不能为了短文本放宽接受垃圾乱码或把空字符串当有效内容。修复应分开“抽到真实文本”与“文本过少疑似扫描”的可观察状态，让只含真实可读文本的文档按合同转换并保留正文，不对阈值自行猜测或承诺 OCR。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针在隔离临时目录创建最小合法文本层 PDF（标准内容流含 `BT ... Hello world ... ET` 和字体/页面对象），分别直接调导出 `extractPdfText` 和实际 `ingestToInbox`，再创建 39/40/64 字符的阈值对照 PDF：

```sh
node --import tsx runtime/tmp/round4-hunt/readers2/probe-short-text-pdf.ts
```

`runtime/tmp/round4-hunt/readers2/probe-short-text-pdf.out.txt` 与 `runtime/tmp/round4-hunt/readers2/lead-short-text-pdf.log`：

```text
short "Hello world"  -> status=scanned_pdf, charCount=10, text included
39 chars             -> status=scanned_pdf, charCount=39, text included
40 chars             -> status=ok, charCount=40
long 64 chars        -> status=ok, charCount=64
ingestToInbox(short) -> ok:false, code:"scanned_pdf", "no extractable text layer"
```

可见原文本确实被解析，不是空 PDF 或扫描图误认为文字。fixtures 在系统临时目录，不触碰真实用户文档；未改产品文件。

## 本该红的检查

**缺失检查面：输入边界/断言**。现有 PDF 测试包括长文本、CJK ToUnicode、空/扫描件及解析预算，但文本层正控都较长，没有覆盖含真实但少于40字符合法文本的文档，所以阈值能错误落入 scanned 分类而全绿。回归应经实际提取+ingest，断言短真实文本保留并转换，而空/无文本/损坏/加密仍按各自类别拒绝；阈值周围 39/40 不应仅作为预期行为断言。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归: `tests/lib/run/ingest.spec.ts` :: `short text-layer PDF is not misclassified as an image-only scan`
- boundary：原有正控与负控由同名回归及现有 suites 覆盖，修复不改变已接受输入。

## 红绿证据

- 先红: 按本卡反向补丁回退生产修复后，`tests/lib/run/ingest.spec.ts` :: `short text-layer PDF is not misclassified as an image-only scan` 失败（断言非导入错误）。
- 后绿: 恢复修复后同一测试通过；类型检查与受影响套件通过。
- 变异: `pnpm backlog:prove-red BUG-963-short-text-pdf-misclassified-scanned` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/ingest-pdf.ts a/packages/bizsim-pack/src/lib/ingest-pdf.ts
index dcffdb57..d34513db 100644
--- b/packages/bizsim-pack/src/lib/ingest-pdf.ts
+++ a/packages/bizsim-pack/src/lib/ingest-pdf.ts
@@ -7,6 +7,8 @@ const MAX_PDF_TOTAL_STREAM_BYTES = 64 * 1024 * 1024
 const MAX_PDF_TEXT_CHARS = MAX_PDF_STREAM_BYTES
 const MAX_PDF_PARSE_STEPS = 500_000
 const MAX_TRAILER_DICT_CHARS = 4096
+const MIN_TOTAL_CHARS = 40
+const MIN_CHARS_PER_PAGE = 20
 
 interface PdfObject {
   readonly id: number
@@ -1347,8 +1349,9 @@ export function extractPdfText(buf: Buffer): PdfExtractionResult {
   }
   const text = cleanExtractedText(pieces.join('\n\n'))
   const nonWs = text.replace(/\s+/g, '').length
-  if (nonWs === 0) {
+  const threshold = Math.max(MIN_TOTAL_CHARS, pageCount * MIN_CHARS_PER_PAGE)
+  if (nonWs < threshold) {
     return { status: 'scanned_pdf', text, pageCount, charCount: nonWs }
   }
-  return { status: 'ok', text, pageCount, charCount: nonWs }
+  return { status: 'ok', text: `${text}\n`, pageCount, charCount: nonWs }
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts` 的 `extractPdfText` 文本阈值与 scanned 分类，`packages/bizsim-pack/src/lib/ingest.ts` 的 standalone ingest 消费方；相关 PDF/ingest 既有测试是边界对照。fix change: `2026-12-22-round4-contract-truth-remediation`。
