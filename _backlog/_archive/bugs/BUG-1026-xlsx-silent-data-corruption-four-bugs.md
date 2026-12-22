---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-parser-and-math-hardening
family: round6-ooxml-zip-ingest
review: agent
reviewed: 2026-12-22
reviewer: subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
review_note: pnpm backlog:prove-red BUG-1026-xlsx-silent-data-corruption-four-bugs: RED (× XLSX strips inlineStr rPh, keeps formula on empty v, preserves sparse col cursor, resolves SharedStrings case-insensitively 12ms) / prove-red BUG-1026-xlsx-silent-data-corruption-four-bugs: GREEN (tests/lib/run/ingest.spec.ts :: XLSX strips inlineStr rPh, keeps formula on empty v, preserves sparse col cursor, resolves SharedStrings case-insensitively); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
---

# BUG-1026: Four XLSX silent data-corruption bugs in `ingest-ooxml.ts` (`rPh`, empty `<v>`, sparse `<c/>`, `SharedStrings.xml` case)

## 症状

解析包含 `inlineStr` 注音、空 `<v></v>` 公式、无 `r=` 稀疏单元格及大写 `xl/SharedStrings.xml` 的合法 `.xlsx` 时，四处静默损坏数据：
1. `inlineStr` 未剥离 `<rPh>` 注音/假名：`東京` + `<rPh><t>トウキョウ</t></rPh>` 输出 `東京トウキョウ`。
2. `<c r="B1"><f>SUM(A2:A5)</f><v></v></c>` 空 `<v></v>` 丢弃公式，输出 `''` 而非 `=SUM(A2:A5)`。
3. `<c/><c><v>99</v></c>` 跳过空 `<c/>` 后，紧随其后的无 `r=` 单元格左移一列。
4. `xl/SharedStrings.xml`（大小写与硬编码不符）被忽略，导致所有字符串单元格退化为原始数字索引 `0`。

## 根因

均位于 `packages/bizsim-pack/src/lib/ingest-ooxml.ts`：
1. `parseXlsxCellValue` 的 `inlineStr` 分支未调用 `removeBalancedTagRanges(body, 'rPh')`（与 `parseSharedStringsXml` 不一致）。
2. `parseXlsxCellValue` 仅在 `v === undefined` 时回退到 `<f>`，未处理 `v === ''`。
3. `parseXlsxSheetRows` 在 `!body` 时直接 `continue`，未递增列游标，导致后续无 `r=` 单元格按 `row.length` 错位。
4. `extractXlsxMarkdown` 硬编码 `entries.get('xl/sharedStrings.xml')`，未按关系表或大小写不敏感匹配定位 shared strings。

边界：现有带正确 `r=` 属性、标准小写 `xl/sharedStrings.xml`、正常缓存值 `<v>123</v>` 与 `sharedStrings` 中 `<rPh>` 剥离行为必须保持不变。

## 复现

构造最小 `.xlsx` 包含：
- `<row r="1"><c r="A1" t="inlineStr"><is><r><t>東京</t></r><rPh sb="0" eb="2"><t>トウキョウ</t></rPh></is></c><c r="B1"><f>SUM(A2:A5)</f><v></v></c><c/><c><v>99</v></c></row>`
- `<row r="2"><c r="A2" t="s"><v>0</v></c></row>`
- `xl/SharedStrings.xml`: `<sst><si><t>Revenue</t></si></sst>`

调用 `extractXlsxMarkdown(buf)`：
- Observed:
  ```text
  ## Sheet: S1

  | 東京トウキョウ |  | 99 |
  | --- | --- | --- |
  | 0 |  |  |
  ```
- Expected: `東京`、`=SUM(A2:A5)`、空列、`99`，且第二行第一列为 `Revenue`。

## 本该红的检查

现有 XLSX 测试仅使用小写 `xl/sharedStrings.xml`、带 `r=` 的完整单元格、`sharedStrings`（而非 `inlineStr`）中的 `<rPh>` 以及无 `<v>`（而非 `<v></v>`）的公式单元格。

## 修复编组

- 编组: cluster
- 共同契约: OOXML / ZIP / 文本表格解析器（`ingest-ooxml.ts`、`ingest-zip.ts`、`ingest.ts`）必须 bounded、fail-closed 拒绝不安全归档，且不得静默篡改或错位数据。
- 同组: BUG-1017, BUG-1026, BUG-1028, BUG-1029
- 不并组: round6-pdf-parser-bounds / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.ts :: XLSX strips inlineStr rPh, keeps formula on empty v, preserves sparse col cursor, resolves SharedStrings case-insensitively
- 必须保持：带缓存值的公式优先输出缓存值，标准 `xl/sharedStrings.xml` 与 `r=` 稀疏表行为不变。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/run/ingest.spec.ts :: XLSX strips inlineStr rPh, keeps formula on empty v, preserves sparse col cursor, resolves SharedStrings case-insensitively` 失败（见 `pnpm backlog:prove-red BUG-1026-xlsx-silent-data-corruption-four-bugs`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1026-xlsx-silent-data-corruption-four-bugs`（反向补丁见下）。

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

- `packages/bizsim-pack/src/lib/ingest-ooxml.ts`（`parseXlsxCellValue`, `parseXlsxSheetRows`, `extractXlsxMarkdown`）
- 本轮来源：Round 6 Lane D（OOXML fuzzing）。
