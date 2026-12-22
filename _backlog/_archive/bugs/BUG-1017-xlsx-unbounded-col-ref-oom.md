---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round6-parser-and-math-hardening
family: round6-ooxml-zip-ingest
review: agent
reviewed: 2026-12-22
reviewer: subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
review_note: pnpm backlog:prove-red BUG-1017-xlsx-unbounded-col-ref-oom: RED (× XLSX rejects or truncates unbounded sparse column refs 147ms) / prove-red BUG-1017-xlsx-unbounded-col-ref-oom: GREEN (tests/lib/run/ingest.spec.ts :: XLSX rejects or truncates unbounded sparse column refs); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
---

# BUG-1017: Unbounded XLSX column-ref expansion allows tiny archive to trigger OOM/DoS

## 症状

`extractXlsxMarkdown` 解析仅包含两个单元格（`A1` 与 `ZZZZ1`）的 645B `.xlsx` 文件时，输出 4,277,306B Markdown（**6,631× 放大**）：
- `r="Z1"` (642B zip) → `254B` md
- `r="ZZ1"` (643B zip) → `6,338B` md
- `r="ZZZ1"` (644B zip) → `164,522B` md
- `r="ZZZZ1"` (645B zip) → `4,277,306B` md in `58.7ms`
- 若输入 `r="ZZZZZ1"`（约 646B zip），`colIndexFromCellRef` 返回 `12,356,630`，直接挂死/OOM。

预期：对单元格列索引设定显式上限（如 Excel 上限或受控宽表截断并附带截断说明），拒绝或截断超限稀疏列引用。

## 根因

`parseXlsxSheetRows`（`packages/bizsim-pack/src/lib/ingest-ooxml.ts`）中 `colIndexFromCellRef` 对列字母数量无上界，随后通过 `while (row.length <= col) row.push('')` 物化全部中间空列；`renderGfmTable` 再将每一行填充到最大列宽 `width`。`XLSX_MAX_ROWS = 200` 仅限制了行数，未限制列数。

边界：正常业务表格（几十列以内）与现有稀疏列对齐行为必须保持不变；`BUG-954` 仅处理列截断说明，未覆盖无界 `r=` 放大。

## 复现

构建最小 `.xlsx`（`xl/worksheets/sheet1.xml` 仅含 `<row r="1"><c r="A1"><v>1</v></c><c r="ZZZZ1"><v>2</v></c></row>`），调用 `extractXlsxMarkdown(buf)`。

- Observed: `ZZZZ1: zip=645B -> md=4277306B (6631x expansion!) in 58.7ms`
- Expected: 抛出受控错误或截断至受控最大列数并标记 `truncated: true`。

## 本该红的检查

现有 XLSX 测试只覆盖了正常窄表与超 200 行截断，缺少恶意大列引用（如 `XFD1` / `ZZZZ1` / `ZZZZZ1`）的预算断言。

## 修复编组

- 编组: cluster
- 共同契约: OOXML / ZIP / 文本表格解析器（`ingest-ooxml.ts`、`ingest-zip.ts`、`ingest.ts`）必须 bounded、fail-closed 拒绝不安全归档，且不得静默篡改或错位数据。
- 同组: BUG-1017, BUG-1026, BUG-1028, BUG-1029
- 不并组: round6-pdf-parser-bounds / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.ts :: XLSX rejects or truncates unbounded sparse column refs
- 必须保持：正常宽度的多列稀疏表（如 `A1`, `C1`, `F1`）列对齐保持准确。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/run/ingest.spec.ts :: XLSX rejects or truncates unbounded sparse column refs` 失败（见 `pnpm backlog:prove-red BUG-1017-xlsx-unbounded-col-ref-oom`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1017-xlsx-unbounded-col-ref-oom`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/ingest-ooxml.ts a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
index b135a7fc..d37bf5d3 100644
--- b/packages/bizsim-pack/src/lib/ingest-ooxml.ts
+++ a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
@@ -493,7 +493,6 @@ export function extractPptxMarkdown(buf: Buffer): PptxExtractionResult {
 }
 
 const XLSX_MAX_ROWS = 200
-const XLSX_MAX_COLS = 128
 
 function parseSharedStringsXml(xml: string): string[] {
   const clean = stripXmlComments(stripXmlTagPrefixes(xml))
@@ -516,7 +515,6 @@ function colIndexFromCellRef(ref: string | undefined): number {
   let col = 0
   for (let i = 0; i < letters.length; i += 1) {
     col = col * 26 + (letters.toUpperCase().charCodeAt(i) - 64)
-    if (col - 1 >= XLSX_MAX_COLS) return XLSX_MAX_COLS
   }
   return col - 1
 }
@@ -524,16 +522,15 @@ function colIndexFromCellRef(ref: string | undefined): number {
 function parseXlsxCellValue(attrs: string, body: string, sharedStrings: readonly string[]): string {
   const type = /\bt=["']([^"']+)["']/.exec(attrs)?.[1] ?? ''
   if (type === 'inlineStr') {
-    const withoutPhonetic = removeBalancedTagRanges(body, 'rPh')
     const parts: string[] = []
-    for (const [start, end] of collectBalancedTagRanges(withoutPhonetic, 't').ranges) {
-      parts.push(decodeXmlEntities(unwrapOuterTag(withoutPhonetic.slice(start, end))))
+    for (const [start, end] of collectBalancedTagRanges(body, 't').ranges) {
+      parts.push(decodeXmlEntities(unwrapOuterTag(body.slice(start, end))))
     }
     return parts.join('')
   }
   const vRange = collectBalancedTagRanges(body, 'v').ranges[0]
   const v = vRange ? unwrapOuterTag(body.slice(vRange[0], vRange[1])) : undefined
-  if (v === undefined || v === '') {
+  if (v === undefined) {
     const fRange = collectBalancedTagRanges(body, 'f').ranges[0]
     const f = fRange ? unwrapOuterTag(body.slice(fRange[0], fRange[1])) : undefined
     return f ? `=${decodeXmlEntities(f)}` : ''
@@ -557,52 +554,17 @@ function parseXlsxSheetRows(xml: string, sharedStrings: readonly string[]): { ro
       break
     }
     const row: string[] = []
-    let cursor = 0
-    let depth = 0
-    let openStart = -1
-    let openEnd = -1
-    let openAttrs = ''
-    const cellTagRe = /<(\/?)c(?=[\s/>])([^>]*)>/g
-    let match: RegExpExecArray | null
-    while ((match = cellTagRe.exec(rowXml))) {
-      const isClose = match[1] === '/'
-      const rawAttrs = match[2] ?? ''
-      const isSelfClose = !isClose && rawAttrs.trimEnd().endsWith('/')
-      if (isSelfClose) {
-        if (depth === 0) {
-          const ref = /\br=["']([^"']+)["']/.exec(rawAttrs)?.[1]
-          const idx = colIndexFromCellRef(ref)
-          const col = idx >= 0 ? idx : cursor
-          if (col >= XLSX_MAX_COLS) truncated = true
-          else while (row.length <= col) row.push('')
-          cursor = col + 1
-        }
-        continue
-      }
-      if (!isClose) {
-        if (depth === 0) {
-          openStart = match.index
-          openEnd = cellTagRe.lastIndex
-          openAttrs = rawAttrs
-        }
-        depth += 1
-      } else if (depth > 0) {
-        depth -= 1
-        if (depth === 0 && openStart >= 0) {
-          const body = rowXml.slice(openEnd, match.index)
-          const ref = /\br=["']([^"']+)["']/.exec(openAttrs)?.[1]
-          const idx = colIndexFromCellRef(ref)
-          const col = idx >= 0 ? idx : cursor
-          if (col >= XLSX_MAX_COLS) {
-            truncated = true
-          } else {
-            while (row.length <= col) row.push('')
-            if (body) row[col] = parseXlsxCellValue(openAttrs, body, sharedStrings)
-          }
-          cursor = col + 1
-          openStart = -1
-        }
-      }
+    for (const [cellStart, cellEnd] of collectBalancedTagRanges(rowXml, 'c').ranges) {
+      const cell = rowXml.slice(cellStart, cellEnd)
+      const openEnd = cell.indexOf('>')
+      const attrs = cell.slice(0, openEnd)
+      const body = cell.slice(openEnd + 1, cell.lastIndexOf('</'))
+      if (!body) continue
+      const ref = /\br=["']([^"']+)["']/.exec(attrs)?.[1]
+      const idx = colIndexFromCellRef(ref)
+      const col = idx >= 0 ? idx : row.length
+      while (row.length <= col) row.push('')
+      row[col] = parseXlsxCellValue(attrs, body, sharedStrings)
     }
     if (row.some(cell => cell.trim() !== '')) rows.push(row)
   }
@@ -653,15 +615,7 @@ export function extractXlsxMarkdown(buf: Buffer): XlsxExtractionResult {
   if (sheets.length === 0) {
     throw Object.assign(new Error('XLSX archive contains no readable worksheets'), { code: 'corrupt_archive' })
   }
-  let sstBuf = entries.get('xl/sharedStrings.xml')
-  if (!sstBuf) {
-    for (const [name, buf] of entries) {
-      if (name.toLowerCase() === 'xl/sharedstrings.xml') {
-        sstBuf = buf
-        break
-      }
-    }
-  }
+  const sstBuf = entries.get('xl/sharedStrings.xml')
   const sharedStrings = sstBuf ? parseSharedStringsXml(sstBuf.toString('utf8')) : []
   const sections: string[] = []
   let truncatedAny = false
```

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-ooxml.ts`（`parseXlsxSheetRows`, `colIndexFromCellRef`, `renderGfmTable`）
- 本轮来源：Round 6 Lane D（OOXML fuzzing）。
