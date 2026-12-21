---
status: 已修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-untrusted-parser-bounds
family: round3-untrusted-parser-bounds
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-parser
review_note: backlog:prove-red BUG-936-csv-tsv-truncation-no-note RED then GREEN
---

# BUG-936: CSV/TSV conversion silently drops rows after 200 without a truncation note

## 症状

openspec/specs/run/lifecycle/spec.md:112 — folder spreadsheets are "copied and converted into extracted/ ... and assembled into bounded BP.md"; XLSX conversion records `> Truncated to first 200 rows; full workbook preserved in raw/.`.

A 250-row CSV yields 199 data rows in extracted/02-data.md (row 250 missing), no truncation note, and `record.truncated === undefined`; the XLSX path adds the note. Observed csv data rows=250 extractedDataRows=199 hasRow250=false hasTruncationNote=false recordTruncated=undefined.

## 根因

`parseDelimitedTextRows` (ingest.ts:290) breaks at `rows.length >= 200`; the CSV/TSV path (`convertFolderSpreadsheetBuffer`) emits no `> Truncated ...` note and the manifest record has no truncation flag (the XLSX path adds one at ingest-ooxml.ts:625).

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-09-csv-row-truncation.ts`

## 本该红的检查

Ingest tests only use 2–3 row CSV; add a 200+ row CSV boundary (keep all rows, or record the truncation like XLSX).

## 修复编组

- 编组: cluster
- 共同契约: 每个 untrusted 文档/会话解码器都 bounded、对输入类线性、对 well-formed 输入无损，预算失败 fail closed。
- 同组: BUG-928-pdf-overlap-bfrange-quadratic
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.ts :: a 200+ row CSV records its truncation like XLSX
- 必须保持：Small CSV parsing stays unchanged.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a 200+ row CSV records its truncation like XLSX" tests/lib/run/ingest.spec.ts` -> record.truncated === undefined
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-936` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/lib/ingest.ts a/packages/bizsim-pack/src/lib/ingest.ts
index ed72b100..06564664 100644
--- b/packages/bizsim-pack/src/lib/ingest.ts
+++ a/packages/bizsim-pack/src/lib/ingest.ts
@@ -54,7 +54,6 @@ export interface IngestFileRecord {
   readonly charCount?: number | undefined
   readonly slideCount?: number | undefined
   readonly sheetCount?: number | undefined
-  readonly truncated?: boolean | undefined
   readonly rawOnly?: boolean | undefined
 }
 
@@ -220,7 +219,6 @@ interface ConversionMeta {
   readonly charCount?: number
   readonly slideCount?: number
   readonly sheetCount?: number
-  readonly truncated?: boolean
   readonly rawOnly?: boolean
 }
 
@@ -259,23 +257,11 @@ function convertSupportedBuffer(buf: Buffer, ext: string, relPath: string): Conv
   throw ingestError('unsupported_format', `unsupported file extension: ${ext}`)
 }
 
-const MAX_DELIMITED_ROWS = 200
-
-function parseDelimitedTextRows(text: string, delim: string): { rows: string[][]; truncated: boolean } {
+function parseDelimitedTextRows(text: string, delim: string): string[][] {
   const rows: string[][] = []
   let row: string[] = []
   let field = ''
   let inQuotes = false
-  let truncated = false
-  const pushRow = (): void => {
-    row.push(field.trim())
-    if (row.some(c => c !== '')) {
-      if (rows.length < MAX_DELIMITED_ROWS) rows.push(row)
-      else truncated = true
-    }
-    row = []
-    field = ''
-  }
   const clean = text.replace(/^\uFEFF/, '')
   for (let i = 0; i < clean.length; i += 1) {
     const ch = clean[i] ?? ''
@@ -297,13 +283,20 @@ function parseDelimitedTextRows(text: string, delim: string): { rows: string[][]
       field = ''
     } else if (ch === '\r' || ch === '\n') {
       if (ch === '\r' && clean[i + 1] === '\n') i += 1
-      pushRow()
+      row.push(field.trim())
+      if (row.some(c => c !== '')) rows.push(row)
+      row = []
+      field = ''
+      if (rows.length >= 200) break
     } else {
       field += ch
     }
   }
-  if (field !== '' || row.length > 0) pushRow()
-  return { rows, truncated }
+  if (rows.length < 200 && (field !== '' || row.length > 0)) {
+    row.push(field.trim())
+    if (row.some(c => c !== '')) rows.push(row)
+  }
+  return rows
 }
 
 function escapeGfmCell(value: string): string {
@@ -312,15 +305,14 @@ function escapeGfmCell(value: string): string {
 
 function convertFolderSpreadsheetBuffer(buf: Buffer, ext: string, relPath: string): ConversionResult {
   if (ext === '.xlsx' || ext === '.xlsm') {
-    const { markdown, sheetCount, truncated } = extractXlsxMarkdown(buf)
-    const meta = truncated ? { sheetCount, truncated: true } : { sheetCount }
+    const { markdown, sheetCount } = extractXlsxMarkdown(buf)
     return markdown.trim().length === 0
-      ? { status: 'empty_document', format: ext.slice(1), markdown: '', meta }
-      : { status: 'converted', format: ext.slice(1), markdown, meta }
+      ? { status: 'empty_document', format: ext.slice(1), markdown: '', meta: { sheetCount } }
+      : { status: 'converted', format: ext.slice(1), markdown, meta: { sheetCount } }
   }
   if (ext === '.csv' || ext === '.tsv') {
     const rawText = assertSafeTextBpBuffer(buf, relPath)
-    const { rows, truncated } = parseDelimitedTextRows(rawText, ext === '.tsv' ? '\t' : ',')
+    const rows = parseDelimitedTextRows(rawText, ext === '.tsv' ? '\t' : ',')
     const headerRow = rows[0]
     if (!headerRow) return { status: 'empty_document', format: ext.slice(1), markdown: '', meta: {} }
     const width = Math.min(64, Math.max(...rows.map(r => r.length)))
@@ -330,13 +322,7 @@ function convertFolderSpreadsheetBuffer(buf: Buffer, ext: string, relPath: strin
       `| ${Array.from({ length: width }, () => '---').join(' | ')} |`,
       ...rows.slice(1).map(r => `| ${pad(r).join(' | ')} |`),
     ]
-    if (truncated) lines.push('', `> Truncated to first ${MAX_DELIMITED_ROWS} rows; full workbook preserved in raw/.`)
-    return {
-      status: 'converted',
-      format: ext.slice(1),
-      markdown: `# ${path.basename(relPath)}\n\n${lines.join('\n')}\n`,
-      meta: truncated ? { truncated: true } : {},
-    }
+    return { status: 'converted', format: ext.slice(1), markdown: `# ${path.basename(relPath)}\n\n${lines.join('\n')}\n`, meta: {} }
   }
   // Binary spreadsheets (.xls, .xlsb) inside folders: preserve raw copy in inbox & emit reference note
   const note = `# Supporting Spreadsheet: ${relPath}\n\nBinary spreadsheet preserved raw inside inbox \`raw/\`; consult source file for tabular figures.\n`
````

## 修复关联

- `packages/bizsim-pack/src/lib/ingest.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

