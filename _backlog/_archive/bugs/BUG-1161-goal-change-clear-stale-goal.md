---
status: 已修
opened: 2026-12-25
severity: P1
source: gate
fix: round8-ingest-truth
family: session-trace-read-fidelity
review: agent
reviewed: 2026-12-25
reviewer: subagent:review-ingest
review_note: backlog:prove-red BUG-1161-goal-change-clear-stale-goal RED -> GREEN (batch 8/8 at 625b9231); independent review APPROVED for round8-ingest-truth; ingest/evidence suites 161 passed; verify:fast PASS.
---

# BUG-1161: goal/change clear leaves the cleared goal in summarizeSessionLog, so trace passes a cleared goal

## 症状

DSH `goal/change` 的 tombstone 形状（`operation:'clear'`，带 `cleared`，无 `goal`）被 pack 忽略：
`goalState.current = data.goal` 把 undefined 当成没变，之前的 goal 仍 current。Lead log 的 goal 先
complete 再 clear 后仍报 `goal.phase='complete'`，对已 closed 的 quick_review run 跑
`runGate(runDir,'trace')` 返回 `ok:true, errors:[]`；no-goal 对照则报 `no run goal recorded in the Lead log`。
契约 `openspec/specs/run/gates/spec.md` 要求终态必须有一个当前 `goal/change` goal 且 phase complete。

```text
complete => {"ok":true,"errors":[]}
none => {"ok":false,"errors":["no run goal recorded in the Lead log"]}
complete-then-clear => {"ok":true,"errors":[]}   ← 应等同 none
goal after clear: {"id":"g1","objective":"Ship it","phase":"complete",...}
```

## 根因

`lib/session-log.ts` 的 goal fold 没有处理 `operation:'clear'`，陈旧快照与 `roundsStarted` 都存活。
边界：create/edit/complete 与无 goal 路径是对的。

owner: `packages/bizsim-pack/src/lib/session-log.ts`（goal/change fold）→ `lib/gates/trace.ts`（`checkRunGoal`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/ingest-parsers/t-goal-clear-gate-control.ts
# actual: complete-then-clear => ok:true errors:[]（应如 none 一样红）
```

## 本该红的检查

`tests/lib/evidence/trace.spec.ts` 的 “trace gate requires a completed run goal at close” 只测
missing/active/complete，没有 clear tombstone fixture。

## 修复编组

- 编组: cluster
- 共同契约: Ingest and session evidence readers must read their formats faithfully: goal clear tombstones, indirect PDF content arrays, multiline quoted TSV, escaped GFM cells, fat zstd headers, frozen summary shape, BP budget and CDATA text.
- 同组: BUG-1161, BUG-1162, BUG-1163, BUG-1164, BUG-1165, BUG-1166, BUG-1167, BUG-1168
- 类别: session-trace-read-fidelity
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/lib/run/round8-ingest-truth.spec.ts

## 修好判据

- 永久回归: `tests/lib/run/round8-ingest-truth.spec.ts` :: `goal/change clear tombstones clear the summary goal`
## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "goal/change clear tombstones clear the summary goal" tests/lib/run/round8-ingest-truth.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1161-goal-change-clear-stale-goal` → RED → GREEN (batch, 2026-12-25)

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

- `packages/bizsim-pack/src/lib/session-log.ts`
- `packages/bizsim-pack/src/lib/gates/trace.ts`
- 来源：Round 8 ingest-parsers hunter。
- 回归: `tests/lib/run/round8-ingest-truth.spec.ts`
