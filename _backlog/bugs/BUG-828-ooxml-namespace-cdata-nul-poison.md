---
status: 已落修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-bounded-untrusted-parsing
family: bounded-untrusted-parsing
---

# BUG-828: `ingest-ooxml.ts` 忽略命名空间前缀 XLSX、泄漏 CDATA 并允许 NUL 字节毒化 `BP.md`

## 症状

`ingestToInbox` 产物应可直接交给 `bsim init --inbox`。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`<x:worksheet>` 返回空 Markdown；DOCX CDATA 原始标记被泄漏且实体被局部解码；含 `\x00` 的 CSV 被摄入写入 `BP.md` 与 `extracted/02-notes.md`，导致下游 `initRun` 拒绝执行。

定位：[ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L581)（`extractXlsxMarkdown`）· [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L317)（`extractDocxMarkdown`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C4` — 解析器资源上限与无损提取。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-19 [P1] nsXlsx={"markdown":"","sheetCount":1} cdata="<![CDATA[Margin < 20% & Revenue > $10M]]>\n" csvHasNul=true bpHasNul=true initErr="BP.md appears to be a binary document..."`。
```

## 本该红的检查

- 现有 ingest / session-log / ooxml / pdf 测试只覆盖正常样本，缺 `maxOutputLength`、资源放大或畸形编码的预算断言；旧实现能正常跑完，未变红。
- 修就绪时须先在建议泳道（`tests/lib/run/ingest-pdf.e2e.ts / tests/lib/run/ingest-ooxml.e2e.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Untrusted documents, archives, and session logs are decoded through bounded readers: output stays within the parser budget, never amplifies unbounded, and well-formed text is preserved.
- 同组: BUG-823-session-log-zstd-decompression-bomb, BUG-824-pdf-cmap-bfrange-map-explosion, BUG-825-ooxml-pdf-algorithmic-dos, BUG-826-export-zip-diagnose-bomb-and-prototype, BUG-827-pdf-silent-text-loss-cjk-utf16, BUG-828-ooxml-namespace-cdata-nul-poison
- 不并组: BUG-821, BUG-822, BUG-829（untrusted-case-containment）
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/round1-untrusted-input-containment.spec.ts` :: OOXML prefixed namespaces, CDATA, and NUL-bearing CSV are handled without poisoning init
- 必须保持绿色：`tests/lib/case/case-export.spec.ts`、`tests/lib/case/case-archive.spec.ts`、`tests/lib/case/case-tar.spec.ts`、`tests/lib/evidence/session-log.spec.ts`、`tests/lib/evidence/trajectory-diagnose.spec.ts`、`tests/lib/run/ingest.spec.ts`、`tests/lib/run/paths.spec.ts` 的既有合法输入。

## 红绿证据

- 先红: 修复前 <x:worksheet> 返回空 markdown，CDATA 原始标记泄漏，带 NUL 的 CSV 被写入 BP.md 使 init 报 binary_bp；首轮该文件 9/9 失败。
- 后绿: 修复后该命名回归通过；`tests/lib/round1-untrusted-input-containment.spec.ts` 9/9 通过，`tests/hitl` + `tests/lib/host` 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-828-ooxml-namespace-cdata-nul-poison` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/ingest-ooxml.ts b/packages/bizsim-pack/src/lib/ingest-ooxml.ts
index 066cc868..4fe937a2 100644
--- a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
+++ b/packages/bizsim-pack/src/lib/ingest-ooxml.ts
@@ -22,24 +22,7 @@ export interface XlsxExtractionResult {
 }
 
 export function decodeXmlEntities(text: unknown): string {
-  const raw = asText(text)
-  if (!raw.includes('<![CDATA[')) return decodeXmlEntitiesPlain(raw)
-  let out = ''
-  let cursor = 0
-  while (cursor < raw.length) {
-    const start = raw.indexOf('<![CDATA[', cursor)
-    if (start < 0) { out += decodeXmlEntitiesPlain(raw.slice(cursor)); break }
-    out += decodeXmlEntitiesPlain(raw.slice(cursor, start))
-    const end = raw.indexOf(']]>', start + 9)
-    if (end < 0) { out += raw.slice(start); break }
-    out += raw.slice(start + 9, end)
-    cursor = end + 3
-  }
-  return out
-}
-
-function decodeXmlEntitiesPlain(raw: string): string {
-  return raw.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, entity: string) => {
+  return asText(text).replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, entity: string) => {
     if (entity.startsWith('#x') || entity.startsWith('#X')) {
       const code = Number.parseInt(entity.slice(2), 16)
       return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
@@ -52,22 +35,8 @@ function decodeXmlEntitiesPlain(raw: string): string {
   })
 }
 
-function stripXmlTagPrefixes(xml: string): string {
-  return xml.replace(/<(\/?)[A-Za-z_][A-Za-z0-9_.-]*:/g, '<$1')
-}
-
 function stripXmlComments(xml: string): string {
-  let out = ''
-  let cursor = 0
-  while (cursor < xml.length) {
-    const start = xml.indexOf('<!--', cursor)
-    if (start < 0) { out += xml.slice(cursor); break }
-    out += xml.slice(cursor, start)
-    const end = xml.indexOf('-->', start + 4)
-    if (end < 0) break
-    cursor = end + 3
-  }
-  return out
+  return xml.replace(/<!--[\s\S]*?-->/g, '')
 }
 
 function unwrapOuterTag(tagXml: string): string {
@@ -470,7 +474,7 @@ const XLSX_MAX_ROWS = 200
 const XLSX_MAX_COLS = 64
 
 function parseSharedStringsXml(xml: string): string[] {
-  const clean = stripXmlComments(stripXmlTagPrefixes(xml))
+  const clean = stripXmlComments(xml)
   const strings: string[] = []
   for (const si of clean.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
     const withoutPhonetic = (si[1] ?? '').replace(/<rPh\b[^>]*>[\s\S]*?<\/rPh>/g, '')
@@ -517,7 +521,7 @@ function parseXlsxCellValue(attrs: string, body: string, sharedStrings: readonly
 }
 
 function parseXlsxSheetRows(xml: string, sharedStrings: readonly string[]): { rows: string[][]; truncated: boolean } {
-  const clean = stripXmlComments(stripXmlTagPrefixes(xml))
+  const clean = stripXmlComments(xml)
   const rows: string[][] = []
   let truncated = false
   for (const rowXml of extractBalancedTags(clean, 'row')) {
@@ -546,10 +550,9 @@ function orderedXlsxSheets(entries: ReadonlyMap<string, Buffer>): { name: string
   const wbBuf = entries.get('xl/workbook.xml')
   const relsBuf = entries.get('xl/_rels/workbook.xml.rels')
   const sheets: { name: string; buf: Buffer }[] = []
-  const seenSheets = new Set<string>()
   if (wbBuf && relsBuf) {
-    const rels = parseRelsMap(stripXmlComments(stripXmlTagPrefixes(relsBuf.toString('utf8'))))
-    for (const m of stripXmlComments(stripXmlTagPrefixes(wbBuf.toString('utf8'))).matchAll(/<sheet\b([^>]+)\/?>/g)) {
+    const rels = parseRelsMap(stripXmlComments(relsBuf.toString('utf8')))
+    for (const m of stripXmlComments(wbBuf.toString('utf8')).matchAll(/<sheet\b([^>]+)\/?>/g)) {
       const attrs = m[1] ?? ''
       const name = decodeXmlEntities(/\bname=["']([^"']+)["']/.exec(attrs)?.[1] ?? `Sheet ${sheets.length + 1}`)
       const rid = /\br:id=["']([^"']+)["']/.exec(attrs)?.[1]
@@ -557,17 +560,12 @@ function orderedXlsxSheets(entries: ReadonlyMap<string, Buffer>): { name: string
       if (!rel) continue
       const target = resolveZipRelPath('xl', rel.target)
       const buf = entries.get(target)
-      if (buf && !seenSheets.has(target)) {
-        seenSheets.add(target)
-        sheets.push({ name, buf })
-      }
+      if (buf) sheets.push({ name, buf })
     }
   }
   if (sheets.length === 0) {
     for (const [entryName, buf] of [...entries.entries()].sort(([a], [b]) => a.localeCompare(b))) {
       if (/^xl\/worksheets\/sheet\d+\.xml$/.test(entryName)) {
-        if (seenSheets.has(entryName)) continue
-        seenSheets.add(entryName)
         sheets.push({ name: path.posix.basename(entryName, '.xml'), buf })
       }
     }
diff --git a/packages/bizsim-pack/src/lib/ingest.ts b/packages/bizsim-pack/src/lib/ingest.ts
index 06564664..98f07d9a 100644
--- a/packages/bizsim-pack/src/lib/ingest.ts
+++ b/packages/bizsim-pack/src/lib/ingest.ts
@@ -311,7 +311,7 @@ function convertFolderSpreadsheetBuffer(buf: Buffer, ext: string, relPath: strin
       : { status: 'converted', format: ext.slice(1), markdown, meta: { sheetCount } }
   }
   if (ext === '.csv' || ext === '.tsv') {
-    const rawText = assertSafeTextBpBuffer(buf, relPath)
+    const rawText = UTF8_STRICT.decode(buf)
     const rows = parseDelimitedTextRows(rawText, ext === '.tsv' ? '\t' : ',')
     const headerRow = rows[0]
     if (!headerRow) return { status: 'empty_document', format: ext.slice(1), markdown: '', meta: {} }
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L581)（`extractXlsxMarkdown`）· [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L317)（`extractDocxMarkdown`）
- 永久回归落点：`tests/lib/round1-untrusted-input-containment.spec.ts` :: OOXML prefixed namespaces, CDATA, and NUL-bearing CSV are handled without poisoning init
