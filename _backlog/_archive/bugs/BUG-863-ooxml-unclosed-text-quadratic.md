---
status: 已修
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-863-ooxml-unclosed-text-quadratic RED then GREEN
---

# BUG-863: OOXML extractInlineText lazy closing-tag regex is O(n²) on unclosed <w:t>

## 症状

一个 1,353 字节的 `.docx`（解压后 800,053 B XML：`<w:document><w:body><w:p>` + `<w:t>`×N + `</w:p></w:body></w:document>`，没有 `</w:t>`）让 `extractDocxMarkdown` 跑 15.9 秒：20k → 239 ms，40k → 1,173 ms，80k → 4,147 ms，160k → 15,868 ms。输入在预算内，但 CPU 二次方。

## 根因

`extractInlineText` 的 `openCloseText` 及同类 `<si>`、`<c>`、`<a:tbl>` 使用 lazy `[\s\S]*?` 闭合标签正则。缺少闭合标签时，每个 `<w:t>` 都向后扫到 XML 末尾才失败，N 个标签 = O(n²)。Round 1 修了 `<!--` 注释扫描与 AlternateContent 递归，但没修这组正则。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-07-docx-unclosed-text-quadratic.ts`

```text
20000=239ms 40000=1173ms 80000=4147ms 160000=15868ms  (docx 1353B / XML 800053B)
```

## 本该红的检查

Round 1 OOXML 回归只覆盖 `<!--` 与深嵌套 AlternateContent；没有未闭合标签的时间缩放用例（该 docx 被 `extractDocxMarkdown` 接受并返回 `\n`）。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: `unclosed OOXML inline tags do not scan to EOF per tag`
- 必须保持：合法 DOCX/PPTX/XLSX 文本抽取。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "unclosed OOXML inline tags do not scan to EOF per tag" tests/lib/run/round2-parser-budgets.e2e.ts` -> child timed out at 15s on 160000 unclosed <w:t> (quadratic lazy regex)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-863-ooxml-unclosed-text-quadratic` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/ingest-ooxml.ts a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
index 69b662ff..066cc868 100644
--- b/packages/bizsim-pack/src/lib/ingest-ooxml.ts
+++ a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
@@ -120,19 +120,6 @@ function stripBalancedTagBlocks(xml: string, tagName: string): string {
   return out
 }
 
-/** Drop balanced tag blocks, leaving an unclosed tail in place (a lazy regex would not match it). */
-function removeBalancedTagRanges(xml: string, tagName: string): string {
-  const { ranges } = collectBalancedTagRanges(xml, tagName)
-  if (ranges.length === 0) return xml
-  let out = ''
-  let lastKept = 0
-  for (const [start, end] of ranges) {
-    out += xml.slice(lastKept, start)
-    lastKept = end
-  }
-  return out + xml.slice(lastKept)
-}
-
 function unwrapAlternateContent(xml: string, depth = 0): string {
   if (depth > 64) throw new Error('OOXML AlternateContent nesting exceeds depth limit')
   const { ranges } = collectBalancedTagRanges(xml, 'mc:AlternateContent')
@@ -169,26 +156,23 @@ function preprocessPptxXml(xml: string): string {
 }
 
 function extractInlineText(xml: string, textTag: string, breakTag: string | null = null): string {
-  // A linear scan: a lazy `[\s\S]*?` closing-tag regex retries to EOF for every
-  // unclosed tag. Balanced ranges are found in one pass and unclosed tags emit
-  // nothing, which is what the old regex did.
-  const parts: { readonly start: number; readonly text: string }[] = []
-  for (const [start, end] of collectBalancedTagRanges(xml, textTag).ranges) {
-    parts.push({ start, text: decodeXmlEntities(unwrapOuterTag(xml.slice(start, end))) })
-  }
-  if (breakTag) {
-    for (const [start] of collectBalancedTagRanges(xml, breakTag).ranges) {
-      parts.push({ start, text: '\n' })
-    }
-    for (const match of xml.matchAll(new RegExp(`<${breakTag}(?:\\s[^>]*)?\\/>`, 'g'))) {
-      parts.push({ start: match.index, text: '\n' })
-    }
-    for (const match of xml.matchAll(/<w:tab(?:\s[^>]*)?\/>/g)) {
-      parts.push({ start: match.index, text: '\t' })
+  const selfCloseText = `<${textTag}(?:\\s[^>]*)?\\/>`
+  const openCloseText = `<${textTag}(?:\\s[^>]*)?>(?<text>[\\s\\S]*?)<\\/${textTag}>`
+  const pattern = breakTag
+    ? `${selfCloseText}|${openCloseText}|(?<br><${breakTag}(?:\\s[^>]*)?(?:\\/>|>[\\s\\S]*?<\\/${breakTag}>))|(?<tab><w:tab(?:\\s[^>]*)?\\/>)`
+    : `${selfCloseText}|${openCloseText}`
+  const tokenRe = new RegExp(pattern, 'g')
+  const parts: string[] = []
+  for (const match of xml.matchAll(tokenRe)) {
+    if (match.groups?.text !== undefined) {
+      parts.push(decodeXmlEntities(match.groups.text))
+    } else if (match.groups?.tab) {
+      parts.push('\t')
+    } else if (match.groups?.br) {
+      parts.push('\n')
     }
   }
-  parts.sort((a, b) => a.start - b.start)
-  return parts.map(part => part.text).join('').replace(/[ \t]+\n/g, '\n').trim()
+  return parts.join('').replace(/[ \t]+\n/g, '\n').trim()
 }
 
 function headingLevelOf(paragraphXml: string): number {
@@ -328,11 +312,8 @@ export function extractDocxMarkdown(buf: Buffer): string {
     throw Object.assign(new Error('DOCX archive is missing word/document.xml'), { code: 'corrupt_archive' })
   }
   const xml = preprocessDocxXml(docBuf.toString('utf8'))
-  const bodyOpen = /<w:body\b[^>]*>/.exec(xml)
-  const bodyClose = bodyOpen ? xml.indexOf('</w:body>', bodyOpen.index + bodyOpen[0].length) : -1
-  const body = bodyOpen && bodyClose >= 0
-    ? xml.slice(bodyOpen.index + bodyOpen[0].length, bodyClose)
-    : xml
+  const bodyMatch = /<w:body\b[^>]*>([\s\S]*?)<\/w:body>/.exec(xml)
+  const body = bodyMatch?.[1] ?? xml
 
   const blocks: string[] = []
   for (const item of extractTopLevelDocxBlocks(body)) {
@@ -424,15 +405,11 @@ function extractDrawingTable(tblXml: string): string {
 
 function extractSlideContent(slideXml: string): string {
   const blocks: string[] = []
-  let withoutTables = ''
-  let cursor = 0
-  for (const [start, end] of collectBalancedTagRanges(slideXml, 'a:tbl').ranges) {
-    withoutTables += slideXml.slice(cursor, start)
-    const md = extractDrawingTable(slideXml.slice(start, end))
+  const withoutTables = slideXml.replace(/<a:tbl\b[^>]*>[\s\S]*?<\/a:tbl>/g, (tbl) => {
+    const md = extractDrawingTable(tbl)
     if (md) blocks.push(md)
-    cursor = end
-  }
-  withoutTables += slideXml.slice(cursor)
+    return ''
+  })
   const lines: string[] = []
   for (const para of extractBalancedTags(withoutTables, 'a:p')) {
     const text = extractInlineText(para, 'a:t', 'a:br')
@@ -495,12 +472,11 @@ const XLSX_MAX_COLS = 64
 function parseSharedStringsXml(xml: string): string[] {
   const clean = stripXmlComments(stripXmlTagPrefixes(xml))
   const strings: string[] = []
-  for (const [siStart, siEnd] of collectBalancedTagRanges(clean, 'si').ranges) {
-    const si = clean.slice(siStart, siEnd)
-    const withoutPhonetic = removeBalancedTagRanges(si, 'rPh')
+  for (const si of clean.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
+    const withoutPhonetic = (si[1] ?? '').replace(/<rPh\b[^>]*>[\s\S]*?<\/rPh>/g, '')
     const parts: string[] = []
-    for (const [tStart, tEnd] of collectBalancedTagRanges(withoutPhonetic, 't').ranges) {
-      parts.push(decodeXmlEntities(unwrapOuterTag(withoutPhonetic.slice(tStart, tEnd))))
+    for (const t of withoutPhonetic.matchAll(/<t(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/t>)/g)) {
+      if (t[1] !== undefined) parts.push(decodeXmlEntities(t[1]))
     }
     strings.push(parts.join(''))
   }
@@ -521,16 +497,14 @@ function parseXlsxCellValue(attrs: string, body: string, sharedStrings: readonly
   const type = /\bt=["']([^"']+)["']/.exec(attrs)?.[1] ?? ''
   if (type === 'inlineStr') {
     const parts: string[] = []
-    for (const [start, end] of collectBalancedTagRanges(body, 't').ranges) {
-      parts.push(decodeXmlEntities(unwrapOuterTag(body.slice(start, end))))
+    for (const t of body.matchAll(/<t(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/t>)/g)) {
+      if (t[1] !== undefined) parts.push(decodeXmlEntities(t[1]))
     }
     return parts.join('')
   }
-  const vRange = collectBalancedTagRanges(body, 'v').ranges[0]
-  const v = vRange ? unwrapOuterTag(body.slice(vRange[0], vRange[1])) : undefined
+  const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1]
   if (v === undefined) {
-    const fRange = collectBalancedTagRanges(body, 'f').ranges[0]
-    const f = fRange ? unwrapOuterTag(body.slice(fRange[0], fRange[1])) : undefined
+    const f = /<f\b[^>]*>([\s\S]*?)<\/f>/.exec(body)?.[1]
     return f ? `=${decodeXmlEntities(f)}` : ''
   }
   const decoded = decodeXmlEntities(v)
@@ -552,11 +526,9 @@ function parseXlsxSheetRows(xml: string, sharedStrings: readonly string[]): { ro
       break
     }
     const row: string[] = []
-    for (const [cellStart, cellEnd] of collectBalancedTagRanges(rowXml, 'c').ranges) {
-      const cell = rowXml.slice(cellStart, cellEnd)
-      const openEnd = cell.indexOf('>')
-      const attrs = cell.slice(0, openEnd)
-      const body = cell.slice(openEnd + 1, cell.lastIndexOf('</'))
+    for (const cell of rowXml.matchAll(/<c(?:\s([^>]*))?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
+      const attrs = cell[1] ?? ''
+      const body = cell[2] ?? ''
       if (!body) continue
       const ref = /\br=["']([^"']+)["']/.exec(attrs)?.[1]
       const idx = colIndexFromCellRef(ref)
```

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-ooxml.ts`（`extractInlineText` / `openCloseText` 及 `<si>`、`<c>`、`<a:tbl>` 路径）
- 契约：`openspec/changes/archive/2026-12-20-bounded-untrusted-parsing/proposal.md`
