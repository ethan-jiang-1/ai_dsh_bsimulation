---
status: 已落修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-bounded-untrusted-parsing
family: bounded-untrusted-parsing
---

# BUG-825: OOXML 与 PDF 算法复杂度 DoS 三联（立方递归、引用放大、二次方 ReDoS）

## 症状

BP 解析服务抗畸形输入可用性。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

嵌套 `mc:AlternateContent` 呈 $O(n^3)$（深度 250/500/1000 耗时 52.5→339→2454.1 ms，且自闭合标签导致 Choice+Fallback 重复输出）；500 个重复 `sldId` 从 1,739 B 膨胀到 5,007,891 字符；300 个重复 sheet 从 2,090 B 膨胀到 608,889 字符；DOCX `<!--` 与 PDF `1 0 obj ` 均呈二次方 ReDoS。

定位：[ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L317)（`extractDocxMarkdown`）· [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L451)（`extractPptxMarkdown`）· [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L581)（`extractXlsxMarkdown`）· [ingest-pdf.ts](../../packages/bizsim-pack/src/lib/ingest-pdf.ts#L1019)（`extractPdfText`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C4` — 解析器资源上限与无损提取。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-16 [P0] cubic(250/500/1000ms)=[52.5,339,2454.1] fallbackDup=true pptx=1739B->5007891ch xlsx=2090B->608889ch redosDocx=[9.6,37.8,253] redosPdf=[16.3,70.2,272.7]`。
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

- 永久回归: `tests/lib/round1-untrusted-input-containment.spec.ts` :: OOXML nesting, repeated slide/sheet ids, and ReDoS prefixes stay bounded
- 必须保持绿色：`tests/lib/case/case-export.spec.ts`、`tests/lib/case/case-archive.spec.ts`、`tests/lib/case/case-tar.spec.ts`、`tests/lib/evidence/session-log.spec.ts`、`tests/lib/evidence/trajectory-diagnose.spec.ts`、`tests/lib/run/ingest.spec.ts`、`tests/lib/run/paths.spec.ts` 的既有合法输入。

## 红绿证据

- 先红: 修复前 AlternateContent depth 500 未触发异常，重复 sldId/sheet 放大，`<!--` 与 `1 0 obj ` 前缀呈二次方耗时；首轮该文件 9/9 失败。
- 后绿: 修复后该命名回归通过；`tests/lib/round1-untrusted-input-containment.spec.ts` 9/9 通过，`tests/hitl` + `tests/lib/host` 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-825-ooxml-pdf-algorithmic-dos` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/ingest-pdf.ts b/packages/bizsim-pack/src/lib/ingest-pdf.ts
index 933def3b..873e1c3d 100644
--- a/packages/bizsim-pack/src/lib/ingest-pdf.ts
+++ b/packages/bizsim-pack/src/lib/ingest-pdf.ts
@@ -243,18 +208,12 @@ function collectPreScanObjects(latin: string): {
 } {
   const intObjects = new Map<number, number>()
   const rawObjects = new Map<number, string>()
-  const re = /(\d+)\s+\d+\s+obj\b/g
-  let m: RegExpExecArray | null
-  while ((m = re.exec(latin))) {
+  for (const m of latin.matchAll(/(\d+)\s+\d+\s+obj\b([\s\S]*?)\bendobj\b/g)) {
     const id = Number.parseInt(m[1] ?? '0', 10)
-    const bodyStart = re.lastIndex
-    const end = latin.indexOf('endobj', bodyStart)
-    if (end < 0) break
-    const body = latin.slice(bodyStart, end)
+    const body = m[2] ?? ''
     rawObjects.set(id, body)
     const trimmed = body.trim()
     if (/^\d+$/.test(trimmed)) intObjects.set(id, Number.parseInt(trimmed, 10))
-    re.lastIndex = end + 6
   }
   return { intObjects, rawObjects }
 }
diff --git a/packages/bizsim-pack/src/lib/ingest-ooxml.ts b/packages/bizsim-pack/src/lib/ingest-ooxml.ts
index 066cc868..4fe937a2 100644
--- a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
+++ b/packages/bizsim-pack/src/lib/ingest-ooxml.ts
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
@@ -120,25 +89,65 @@ function stripBalancedTagBlocks(xml: string, tagName: string): string {
   return out
 }
 
-function unwrapAlternateContent(xml: string, depth = 0): string {
-  if (depth > 64) throw new Error('OOXML AlternateContent nesting exceeds depth limit')
-  const { ranges } = collectBalancedTagRanges(xml, 'mc:AlternateContent')
-  if (ranges.length === 0) return xml
+function unwrapAlternateContent(xml: string): string {
   let result = ''
   let cursor = 0
-  for (const [start, end] of ranges) {
+  const openTag = '<mc:AlternateContent'
+  const closeTag = '</mc:AlternateContent>'
+  while (cursor < xml.length) {
+    const start = xml.indexOf(openTag, cursor)
+    if (start < 0) {
+      result += xml.slice(cursor)
+      break
+    }
+    const nextChar = xml[start + openTag.length]
+    if (nextChar && !/[\s/>]/.test(nextChar)) {
+      result += xml.slice(cursor, start + openTag.length)
+      cursor = start + openTag.length
+      continue
+    }
     result += xml.slice(cursor, start)
-    const inner = unwrapOuterTag(xml.slice(start, end))
+    const gt = xml.indexOf('>', start)
+    if (gt < 0) {
+      result += xml.slice(start)
+      break
+    }
+    if (xml[gt - 1] === '/') {
+      cursor = gt + 1
+      continue
+    }
+    let depth = 1
+    let scan = gt + 1
+    let end = -1
+    while (scan < xml.length && depth > 0) {
+      const nextOpen = xml.indexOf(openTag, scan)
+      const nextClose = xml.indexOf(closeTag, scan)
+      if (nextClose < 0) break
+      if (nextOpen >= 0 && nextOpen < nextClose) {
+        const ch = xml[nextOpen + openTag.length]
+        if (!ch || /[\s/>]/.test(ch)) depth += 1
+        scan = nextOpen + openTag.length
+      } else {
+        depth -= 1
+        scan = nextClose + closeTag.length
+        if (depth === 0) end = scan
+      }
+    }
+    if (end < 0) {
+      result += xml.slice(start)
+      break
+    }
+    const inner = xml.slice(gt + 1, end - closeTag.length)
     const choices = extractBalancedTags(inner, 'mc:Choice').map(unwrapOuterTag)
     if (choices.length > 0) {
-      result += unwrapAlternateContent(choices.join(''), depth + 1)
+      result += unwrapAlternateContent(choices.join(''))
     } else {
       const fallbacks = extractBalancedTags(inner, 'mc:Fallback').map(unwrapOuterTag)
-      result += unwrapAlternateContent(fallbacks.join(''), depth + 1)
+      result += unwrapAlternateContent(fallbacks.join(''))
     }
     cursor = end
   }
-  return result + xml.slice(cursor)
+  return result
 }
 
 const TRACKED_DELETION_TAGS = ['w:del', 'w:moveFrom', 'w:rPrChange', 'w:pPrChange', 'w:tblPrChange', 'w:trPrChange', 'w:tcPrChange', 'w:sectPrChange']
@@ -363,7 +372,6 @@ function orderedSlides(entries: ReadonlyMap<string, Buffer>): {
   const presBuf = entries.get('ppt/presentation.xml')
   const relsBuf = entries.get('ppt/_rels/presentation.xml.rels')
   let rawSlides: { path: string; buf: Buffer }[] = []
-  const seenSlides = new Set<string>()
   if (presBuf && relsBuf) {
     const rels = parseRelsMap(stripXmlComments(relsBuf.toString('utf8')))
     for (const match of stripXmlComments(presBuf.toString('utf8')).matchAll(/<p:sldId\b[^>]*\br:id=["']([^"']+)["']/g)) {
@@ -371,17 +379,13 @@ function orderedSlides(entries: ReadonlyMap<string, Buffer>): {
       if (!rel) continue
       const target = resolveZipRelPath('ppt', rel.target)
       const slideBuf = entries.get(target)
-      if (slideBuf && !seenSlides.has(target)) {
-        seenSlides.add(target)
-        rawSlides.push({ path: target, buf: slideBuf })
-      }
+      if (slideBuf) rawSlides.push({ path: target, buf: slideBuf })
     }
   }
   if (rawSlides.length === 0) {
     rawSlides = [...entries.entries()]
       .filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
       .sort(([a], [b]) => Number.parseInt(a.match(/\d+/)?.[0] ?? '0', 10) - Number.parseInt(b.match(/\d+/)?.[0] ?? '0', 10))
-      .filter(([slidePath]) => !seenSlides.has(slidePath))
       .map(([slidePath, buf]) => ({ path: slidePath, buf }))
   }
   const visible = rawSlides.filter(s => !isHiddenSlideXml(s.buf.toString('utf8')))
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
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L317)（`extractDocxMarkdown`）· [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L451)（`extractPptxMarkdown`）· [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L581)（`extractXlsxMarkdown`）· [ingest-pdf.ts](../../packages/bizsim-pack/src/lib/ingest-pdf.ts#L1019)（`extractPdfText`）
- 永久回归落点：`tests/lib/round1-untrusted-input-containment.spec.ts` :: OOXML nesting, repeated slide/sheet ids, and ReDoS prefixes stay bounded
