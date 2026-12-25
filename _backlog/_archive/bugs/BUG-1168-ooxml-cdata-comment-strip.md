---
status: 已修
opened: 2026-12-25
severity: P2
source: contract
fix: round8-ingest-truth
family: hostile-format-heuristic-parse
review: agent
reviewed: 2026-12-25
reviewer: subagent:review-ingest
review_note: pnpm backlog:prove-red BUG-1168-ooxml-cdata-comment-strip → RED → GREEN (batch, 2026-12-25)
---

# BUG-1168: stripXmlComments deletes <!-- --> inside CDATA before CDATA-aware entity decoding runs

## 症状

`<w:t><![CDATA[Revenue <!-- prior year --> 10]]></w:t>` 被抽成 `Revenue  10`（CDATA 里的字面文本丢失）。
期望保留 `Revenue <!-- prior year --> 10`。对照 `<![CDATA[Next line &amp; untouched]]>` 正确保持字面。
契约 lifecycle spec:101-103（“without XML comments”指真 XML 注释，不是 CDATA 文本）。

```text
"Revenue  10\n\nNext line &amp; untouched\n"
```

## 根因

`ingest-ooxml.ts` 的 `stripXmlComments` 在 raw XML 上扫描、不认识 CDATA；CDATA 感知的 branch 只在后面的
`decodeXmlEntities` 里。`preprocessDocxXml` 先调 `stripXmlComments`。

owner: `packages/bizsim-pack/src/lib/ingest-ooxml.ts`（`stripXmlComments`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/ingest-parsers/t-cdata-comment.ts
```

## 本该红的检查

没有 DOCX fixture 用 CDATA。

## 修复编组

- 编组: cluster
- 共同契约: Ingest and session evidence readers must read their formats faithfully: goal clear tombstones, indirect PDF content arrays, multiline quoted TSV, escaped GFM cells, fat zstd headers, frozen summary shape, BP budget and CDATA text.
- 同组: BUG-1161, BUG-1162, BUG-1163, BUG-1164, BUG-1165, BUG-1166, BUG-1167, BUG-1168
- 类别: hostile-format-heuristic-parse
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/lib/run/round8-ingest-truth.spec.ts

## 修好判据

- 永久回归: `tests/lib/run/round8-ingest-truth.spec.ts` :: `CDATA text keeps a literal comment marker after XML comment stripping`
## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "CDATA text keeps a literal comment marker after XML comment stripping" tests/lib/run/round8-ingest-truth.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1168-ooxml-cdata-comment-strip` → RED → GREEN (batch, 2026-12-25)

```diff
diff --git b/packages/bizsim-pack/src/lib/ingest-ooxml.ts a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
index 971a9bd4..b135a7fc 100644
--- b/packages/bizsim-pack/src/lib/ingest-ooxml.ts
+++ a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
@@ -62,14 +62,6 @@ function stripXmlComments(xml: string): string {
   let cursor = 0
   while (cursor < xml.length) {
     const start = xml.indexOf('<!--', cursor)
-    const cdata = xml.indexOf('<![CDATA[', cursor)
-    if (cdata >= 0 && (start < 0 || cdata < start)) {
-      const end = xml.indexOf(']]>', cdata + 9)
-      if (end < 0) { out += xml.slice(cursor); break }
-      out += xml.slice(cursor, end + 3)
-      cursor = end + 3
-      continue
-    }
     if (start < 0) { out += xml.slice(cursor); break }
     out += xml.slice(cursor, start)
     const end = xml.indexOf('-->', start + 4)
@@ -215,22 +207,12 @@ function headingLevelOf(paragraphXml: string): number {
   return 0
 }
 
-function escapeGfmCell(value: string): string {
-  return value
-    .replaceAll('\\', '\\\\')
-    .replaceAll('|', '\\|')
-    .replaceAll('`', '\\`')
-    .replaceAll('<!--', '&lt;!--')
-    .replaceAll('-->', '--&gt;')
-    .replace(/[\r\n]+/g, ' ')
-}
-
 function renderGfmTable(rows: readonly (readonly string[])[]): string {
   if (rows.length === 0) return ''
   const width = Math.max(...rows.map(r => r.length))
   if (width === 0) return ''
   const padRow = (row: readonly string[]): string[] =>
-    Array.from({ length: width }, (_, idx) => escapeGfmCell(row[idx] ?? '').trim())
+    Array.from({ length: width }, (_, idx) => (row[idx] ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim())
   const header = padRow(rows[0] ?? [])
   const sep = Array.from({ length: width }, () => '---')
   const body = rows.slice(1).map(padRow)
diff --git b/packages/bizsim-pack/src/lib/ingest-pdf.ts a/packages/bizsim-pack/src/lib/ingest-pdf.ts
index 9034a6c6..9f264e4f 100644
--- b/packages/bizsim-pack/src/lib/ingest-pdf.ts
+++ a/packages/bizsim-pack/src/lib/ingest-pdf.ts
@@ -883,22 +883,9 @@ function resolvePageFontCMaps(
   return { pageMap, hasFontResources }
 }
 
-function resolvePageContentIds(pageDict: string, objects: ReadonlyMap<number, PdfObject>): number[] {
+function resolvePageContentIds(pageDict: string): number[] {
   const single = /\/Contents\s+(\d+)\s+\d+\s+R/.exec(pageDict)
-  if (single?.[1]) {
-    const id = Number.parseInt(single[1], 10)
-    const obj = objects.get(id)
-    // A `/Contents 20 0 R` may point at an array object (`20 0 obj [22 0 R]`),
-    // not only at a stream; that is legal PDF and must keep page-local maps.
-    if (obj && obj.stream === null) {
-      const indirect = /^\s*\[([\s\S]*?)\]/.exec(obj.dict)
-      if (indirect?.[1]) {
-        const ids = [...indirect[1].matchAll(/(\d+)\s+\d+\s+R/g)].map(m => Number.parseInt(m[1] ?? '0', 10))
-        if (ids.length > 0) return ids
-      }
-    }
-    return [id]
-  }
+  if (single?.[1]) return [Number.parseInt(single[1], 10)]
   const arr = /\/Contents\s*\[([^\]]+)\]/.exec(pageDict)
   if (arr?.[1]) {
     return [...arr[1].matchAll(/(\d+)\s+\d+\s+R/g)].map(m => Number.parseInt(m[1] ?? '0', 10))
@@ -1385,7 +1372,7 @@ export function extractPdfText(buf: Buffer): PdfExtractionResult {
   }
   const pageContentIds = new Set<number>()
   for (const page of pageObjs) {
-    for (const cid of resolvePageContentIds(page.dict, objects)) pageContentIds.add(cid)
+    for (const cid of resolvePageContentIds(page.dict)) pageContentIds.add(cid)
   }
 
   const pieces: string[] = []
@@ -1401,7 +1388,7 @@ export function extractPdfText(buf: Buffer): PdfExtractionResult {
   }
 
   for (const page of pageObjs) {
-    const contentIds = resolvePageContentIds(page.dict, objects)
+    const contentIds = resolvePageContentIds(page.dict)
     if (contentIds.length === 0) continue
     const { pageMap, hasFontResources } = resolvePageFontCMaps(page.dict, objects, byObjId, cmapByStreamId)
     const effectiveCMaps = hasFontResources ? pageMap : byFontName
diff --git b/packages/bizsim-pack/src/lib/ingest.ts a/packages/bizsim-pack/src/lib/ingest.ts
index 9ffba0f2..7498b38d 100644
--- b/packages/bizsim-pack/src/lib/ingest.ts
+++ a/packages/bizsim-pack/src/lib/ingest.ts
@@ -293,18 +293,15 @@ function parseDelimitedTextRows(text: string, delim: string): { rows: string[][]
     }
     if (ch === '"' && (field === '' || (!isTsv && field.trim() === ''))) {
       if (isTsv) {
-        // Recover from an unclosed leading quote in TSV without swallowing the
-        // remaining rows (BUG-1028), while allowing a legitimate quoted field
-        // to span a newline: its closing quote is followed by delim or EOL.
-        let closes = false
+        // Recover from an unclosed leading quote in TSV in O(field) without
+        // scanning to EOF or swallowing remaining rows (BUG-1028).
+        let hasCloseOnLine = false
         for (let j = i + 1; j < clean.length; j += 1) {
-          if (clean[j] !== '"') continue
-          if (clean[j + 1] === '"') { j += 1; continue }
-          const after = clean[j + 1]
-          closes = after === undefined || after === delim || after === '\n' || after === '\r'
-          break
+          const c = clean[j]
+          if (c === '\r' || c === '\n') break
+          if (c === '"') { hasCloseOnLine = true; break }
         }
-        if (!closes) {
+        if (!hasCloseOnLine) {
           field += ch
           continue
         }
@@ -326,13 +323,7 @@ function parseDelimitedTextRows(text: string, delim: string): { rows: string[][]
 }
 
 function escapeGfmCell(value: string): string {
-  return value
-    .replaceAll('\\', '\\\\')
-    .replaceAll('|', '\\|')
-    .replaceAll('`', '\\`')
-    .replaceAll('<!--', '&lt;!--')
-    .replaceAll('-->', '--&gt;')
-    .replace(/[\r\n]+/g, ' ')
+  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
 }
 
 function convertFolderSpreadsheetBuffer(buf: Buffer, ext: string, relPath: string): ConversionResult {
@@ -449,28 +440,15 @@ function buildDirectoryBpMarkdown(convertedFiles: readonly ConvertedItem[], warn
     const header = `---\n\n## Source: ${file.relPath}\n\n`
     const remaining = maxChars - body.length - header.length
     if (remaining <= 200) {
-      const note = `\n> [Truncated for summary budget; read full converted text at \`input/materials/${file.extractedRel}\`]\n`
-      if (body.length + note.length <= maxChars) body += note
-      else if (note.length < maxChars) body = `${body.slice(0, maxChars - note.length).trimEnd()}${note}`
+      body += `\n> [Truncated for summary budget; read full converted text at \`input/materials/${file.extractedRel}\`]\n`
       break
     }
-    const truncatedNote = `\n\n> [Truncated; see full text in \`input/materials/${file.extractedRel}\`]`
-    // `content.trim()` drops the note's trailing blank and the piece appends two
-    // newlines, so reserve that exact suffix before slicing (BUG-1167 review).
-    const contentBudget = Math.max(0, remaining - 2)
-    const content = file.markdown.length > contentBudget
-      ? `${file.markdown.slice(0, Math.max(0, contentBudget - truncatedNote.length))}${truncatedNote}`
+    const content = file.markdown.length > remaining
+      ? `${file.markdown.slice(0, remaining)}\n\n> [Truncated; see full text in \`input/materials/${file.extractedRel}\`]\n`
       : file.markdown
-    const piece = `${header}${content.trim()}\n\n`
-    if (body.length + piece.length > maxChars) {
-      const note = `\n> [Truncated for summary budget; read full converted text at \`input/materials/${file.extractedRel}\`]\n`
-      if (body.length + note.length <= maxChars) body += note
-      break
-    }
-    body += piece
+    body += `${header}${content.trim()}\n\n`
   }
-  const out = `${body.trim()}\n`
-  return out.length <= maxChars ? out : out.slice(0, maxChars)
+  return `${body.trim()}\n`
 }
 
 interface ProcessOutcome {
diff --git b/packages/bizsim-pack/src/lib/session-log.ts a/packages/bizsim-pack/src/lib/session-log.ts
index cba6916e..1b9e54b5 100644
--- b/packages/bizsim-pack/src/lib/session-log.ts
+++ a/packages/bizsim-pack/src/lib/session-log.ts
@@ -581,7 +581,7 @@ function forEachSessionHeadEvent(logPath: string, visit: SessionEventVisitor): v
   forEachBoundedZstdFrame(
     raw,
     frames,
-    { maxFrameBytes: MAX_HEAD_BYTES, maxTotalBytes: MAX_ZSTD_TOTAL_BYTES, throwOnOverflow: false },
+    { maxFrameBytes: HEADER_HEAD_BYTES, maxTotalBytes: MAX_ZSTD_TOTAL_BYTES, throwOnOverflow: false },
     (part) => {
       const text = decoder.write(part)
       consumed += text.length
@@ -672,7 +672,7 @@ export function readSessionHeader(
   const completed = forEachBoundedZstdFrame(
     buf,
     frames,
-    { maxFrameBytes: MAX_HEAD_BYTES, maxTotalBytes: MAX_ZSTD_TOTAL_BYTES, throwOnOverflow: false },
+    { maxFrameBytes: HEADER_HEAD_BYTES, maxTotalBytes: MAX_ZSTD_TOTAL_BYTES, throwOnOverflow: false },
     (part) => {
       const chunk = carry + decoder.write(part)
       const lines = chunk.split('\n')
@@ -917,14 +917,9 @@ export function summarizeSessionLog(logPath: string): SessionSummary {
     if (type === 'team/member') counts.teamMembers += 1
     recordCatalogChild(type, data, catalogChildren)
     if (type === 'goal/change') {
-      if (data.operation === 'clear') {
-        goalState.current = null
-        goalState.rounds = 0
-      } else {
-        if (isRecord(data.goal)) goalState.current = data.goal
-        if (typeof data.roundsStarted === 'number' && Number.isInteger(data.roundsStarted)) {
-          goalState.rounds = data.roundsStarted
-        }
+      if (isRecord(data.goal)) goalState.current = data.goal
+      if (typeof data.roundsStarted === 'number' && Number.isInteger(data.roundsStarted)) {
+        goalState.rounds = data.roundsStarted
       }
     }
   })
diff --git b/packages/bizsim-pack/src/lib/trace.ts a/packages/bizsim-pack/src/lib/trace.ts
index b0cbaa97..7586f700 100644
--- b/packages/bizsim-pack/src/lib/trace.ts
+++ a/packages/bizsim-pack/src/lib/trace.ts
@@ -787,11 +787,7 @@ export function freezeTraceSummary(runDir: string): string | null {
 }
 
 function isFrozenTraceRecord(record: Record<string, unknown>): record is Record<string, unknown> & FrozenTraceRecord {
-  if (record.schema !== 1 || !isRecord(record.summary)) return false
-  const summary = record.summary
-  if (typeof summary.eventCount !== 'number' || typeof summary.skippedLines !== 'number') return false
-  if (!isRecord(summary.counts)) return false
-  return typeof summary.counts.turns === 'number' && typeof summary.counts.steps === 'number'
+  return record.schema === 1 && isRecord(record.summary)
 }
 
 /** The frozen summary of a closed run, or null when none was taken. */
```

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-ooxml.ts`
- 来源：Round 8 ingest-parsers hunter。
- 回归: `tests/lib/run/round8-ingest-truth.spec.ts`
