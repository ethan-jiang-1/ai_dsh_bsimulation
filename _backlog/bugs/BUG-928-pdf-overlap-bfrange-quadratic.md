---
status: 已落修
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round3-untrusted-parser-bounds
family: round3-untrusted-parser-bounds
---

# BUG-928: PDF overlapping bfrange ranges re-open O(ranges × codes) lookup

## 症状

BUG-861 accepted requirement — "PDF bfrange lookup stays linear in ranges and codes"; shared parser contract — "every untrusted document/archive/session decoder is bounded, linear in its input class" (bounded-untrusted-parsing change).

Syntactically valid CMap with overlapping ranges (every line `<0000> <FFFF> <0041>`): 8k ranges × 40k codes = 548 ms; the same 64k×320k shape as the Round-2 regression test passes in 35 ms non-overlapping but is still running at the 20 s child timeout when overlapping (SIGTERM). Observed.

## 根因

BUG-861 replaced the linear scan with a per-width index sorted by min plus `prefixMax` (max max seen so far). `lookupFontCMap` (ingest-pdf.ts:483) walks backwards from the rightmost min <= code while `prefixMax[i] >= code`. With overlapping ranges `prefixMax` stays FFFF for the whole list, so every code scans all ranges: O(ranges × codes) again.

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-01-pdf-overlap-bfrange.ts`

## 本该红的检查

`tests/lib/run/round2-parser-budgets.e2e.ts :: PDF bfrange lookup stays linear in ranges and codes` builds only non-overlapping ranges. No time-scaling/red case with overlapping ranges (the prefixMax backward scan is never exercised beyond one step).

## 修复编组

- 编组: cluster
- 共同契约: 每个 untrusted 文档/会话解码器都 bounded、对输入类线性、对 well-formed 输入无损，预算失败 fail closed。
- 同组: BUG-928-pdf-overlap-bfrange-quadratic, BUG-929-pdf-cmap-block-regex-quadratic, BUG-930-pdf-long-bfrange-target-amplification, BUG-931-session-header-zstd-aggregate-budget, BUG-932-session-tail-compressed-window-empty, BUG-933-pdf-trailer-scan-quadratic, BUG-934-tar-dotless-i-overfold, BUG-935-export-zip-attachment-cap, BUG-936-csv-tsv-truncation-no-note, BUG-937-docx-multiple-choice-duplicated-text
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: overlapping PDF bfrange ranges keep lookup linear
- 必须保持：Non-overlapping 64k×320k stays ~35 ms and parses the same text.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "overlapping PDF bfrange ranges keep lookup linear" tests/lib/run/round2-parser-budgets.e2e.ts` -> child ETIMEDOUT/SIGTERM at 15 s（64k overlapping ranges × 320k codes）
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-928` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/lib/case-tar.ts a/packages/bizsim-pack/src/lib/case-tar.ts
index dc15cb5f..30c3fee2 100644
--- b/packages/bizsim-pack/src/lib/case-tar.ts
+++ a/packages/bizsim-pack/src/lib/case-tar.ts
@@ -127,18 +127,10 @@ export function safeArchivePath(rel: unknown): boolean {
 /**
  * Fold a path the way a case-insensitive host compares it. Plain `toLowerCase`
  * leaves ß/ss, ς/σ and ẞ/ss distinct, so round-trip through upper case to catch
- * full Unicode case folding (the host folds those names onto one inode). Dotless
- * `ı` (U+0131) is an exception: the host keeps it distinct from `i`, but the
- * upper-case round trip would map it to `I` -> `i`, so fold around it.
+ * full Unicode case folding (the host folds those names onto one inode).
  */
 function foldArchiveCase(rel: string): string {
-  const normalized = rel.normalize('NFC')
-  if (!normalized.includes('\u0131')) return normalized.toLowerCase().toUpperCase().toLowerCase().normalize('NFC')
-  return normalized
-    .split('\u0131')
-    .map(part => part.toLowerCase().toUpperCase().toLowerCase())
-    .join('\u0131')
-    .normalize('NFC')
+  return rel.normalize('NFC').toLowerCase().toUpperCase().toLowerCase().normalize('NFC')
 }
 
 /** Build a deterministic USTAR archive buffer. `entries` is [{path, data}] in final order. */
diff --git b/packages/bizsim-pack/src/lib/ingest-ooxml.ts a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
index 2e8a1fad..69b662ff 100644
--- b/packages/bizsim-pack/src/lib/ingest-ooxml.ts
+++ a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
@@ -19,7 +19,6 @@ export interface PptxExtractionResult {
 export interface XlsxExtractionResult {
   readonly markdown: string
   readonly sheetCount: number
-  readonly truncated: boolean
 }
 
 export function decodeXmlEntities(text: unknown): string {
@@ -145,9 +144,7 @@ function unwrapAlternateContent(xml: string, depth = 0): string {
     const inner = unwrapOuterTag(xml.slice(start, end))
     const choices = extractBalancedTags(inner, 'mc:Choice').map(unwrapOuterTag)
     if (choices.length > 0) {
-      // OOXML: a consumer processes the first Choice it understands. This parser
-      // has no namespace-preference table, so the first Choice is the understood one.
-      result += unwrapAlternateContent(choices[0] ?? '', depth + 1)
+      result += unwrapAlternateContent(choices.join(''), depth + 1)
     } else {
       const fallbacks = extractBalancedTags(inner, 'mc:Fallback').map(unwrapOuterTag)
       result += unwrapAlternateContent(fallbacks.join(''), depth + 1)
@@ -620,21 +617,16 @@ export function extractXlsxMarkdown(buf: Buffer): XlsxExtractionResult {
   const sstBuf = entries.get('xl/sharedStrings.xml')
   const sharedStrings = sstBuf ? parseSharedStringsXml(sstBuf.toString('utf8')) : []
   const sections: string[] = []
-  let truncatedAny = false
   for (const sheet of sheets) {
     const { rows, truncated } = parseXlsxSheetRows(sheet.buf.toString('utf8'), sharedStrings)
     const table = renderGfmTable(rows)
     if (!table) continue
     const part = [`## Sheet: ${sheet.name}`, '', table]
-    if (truncated) {
-      truncatedAny = true
-      part.push('', `> Truncated to first ${XLSX_MAX_ROWS} rows; full workbook preserved in raw/.`)
-    }
+    if (truncated) part.push('', `> Truncated to first ${XLSX_MAX_ROWS} rows; full workbook preserved in raw/.`)
     sections.push(part.join('\n'))
   }
   return {
     markdown: sections.length > 0 ? `${sections.join('\n\n').trim()}\n` : '',
     sheetCount: sheets.length,
-    truncated: truncatedAny,
   }
 }
diff --git b/packages/bizsim-pack/src/lib/ingest-pdf.ts a/packages/bizsim-pack/src/lib/ingest-pdf.ts
index 5e4e5fb6..82972e2f 100644
--- b/packages/bizsim-pack/src/lib/ingest-pdf.ts
+++ a/packages/bizsim-pack/src/lib/ingest-pdf.ts
@@ -3,7 +3,6 @@ import { errorCodeOf } from './value.ts'
 
 const MAX_PDF_STREAM_BYTES = 16 * 1024 * 1024
 const MAX_PDF_TOTAL_STREAM_BYTES = 64 * 1024 * 1024
-const MAX_PDF_TEXT_CHARS = MAX_PDF_STREAM_BYTES
 const MIN_TOTAL_CHARS = 40
 const MIN_CHARS_PER_PAGE = 20
 
@@ -35,21 +34,15 @@ interface CMapRangeMapping {
   readonly order: number
 }
 
-interface CMapRangeInterval {
-  readonly min: number
-  readonly max: number
-  readonly range: CMapRangeMapping
-}
-
 interface CMapRangeIndex {
-  /** Disjoint and sorted by `min`; each interval names the winning (first-declared) range. */
-  readonly intervals: readonly CMapRangeInterval[]
+  /** Sorted by `min`; `prefixMax[i]` is the greatest `max` in `[0, i]`. */
+  readonly ranges: readonly CMapRangeMapping[]
+  readonly prefixMax: readonly number[]
 }
 
 interface PdfTextState {
   readonly blockParts: string[]
   readonly numStack: number[]
-  readonly budget: PdfTextBudget
   lastTmX: number | null
   lastTmY: number | null
   fontSize: number
@@ -58,26 +51,6 @@ interface PdfTextState {
   actualTextDepth: number
 }
 
-interface PdfTextBudget {
-  used: number
-}
-
-function chargePdfText(budget: PdfTextBudget, chars: number): void {
-  if (chars <= 0) return
-  budget.used += chars
-  if (budget.used > MAX_PDF_TEXT_CHARS) {
-    throw Object.assign(new Error('PDF decoded text exceeds size limit'), { code: 'corrupt_pdf' })
-  }
-}
-
-/** UTF-16 code units `hexToUtf16String` will produce for a CMap target. */
-function hexDecodedLength(hex: string): number {
-  const digits = hex.replace(/[^0-9a-fA-F]/g, '').length
-  if (digits === 0) return 0
-  const padded = digits % 2 === 1 ? digits + 1 : digits
-  return padded >= 4 && padded % 4 === 0 ? padded / 4 : padded / 2
-}
-
 export interface PdfExtractionResult {
   readonly status: 'ok' | 'scanned_pdf' | 'encrypted_pdf'
   readonly text: string
@@ -448,55 +421,21 @@ function hasEncryptedTrailerOrDict(
   for (const obj of objects.values()) {
     if (/\/Encrypt\s+(?:\d+\s+\d+\s+R|<<)/.test(obj.dict)) return true
   }
-  const merged = mergeStreamRanges(streamRanges)
   const trailerRe = /\btrailer\b/g
   let m: RegExpExecArray | null
   while ((m = trailerRe.exec(latin))) {
     const pos = m.index
-    if (insideStreamRange(merged, pos)) continue
-    // Only a dict that starts within 64 chars counts; look no further than that
-    // window so a stream of trailer tokens cannot rescan the rest of the file.
-    const dictAt = latin.slice(pos, pos + 64).indexOf('<<')
-    if (dictAt >= 0) {
-      const dict = readBalancedDict(latin, pos + dictAt).text
+    const insideStream = streamRanges.some(([s, e]) => pos >= s && pos < e)
+    if (insideStream) continue
+    const dictStart = latin.indexOf('<<', pos)
+    if (dictStart >= 0 && dictStart - pos < 64) {
+      const dict = readBalancedDict(latin, dictStart).text
       if (/\/Encrypt\s+(?:\d+\s+\d+\s+R|<<)/.test(dict)) return true
     }
   }
   return false
 }
 
-/** Sorted, merged stream intervals; a trailer token is in a stream when a merged interval covers it. */
-function mergeStreamRanges(streamRanges: readonly [number, number][]): [number, number][] {
-  const sorted = [...streamRanges].sort((a, b) => a[0] - b[0])
-  const merged: [number, number][] = []
-  for (const [start, end] of sorted) {
-    const last = merged[merged.length - 1]
-    if (last && start <= last[1]) {
-      if (end > last[1]) last[1] = end
-    } else {
-      merged.push([start, end])
-    }
-  }
-  return merged
-}
-
-function insideStreamRange(merged: readonly (readonly [number, number])[], pos: number): boolean {
-  let low = 0
-  let high = merged.length - 1
-  let at = -1
-  while (low <= high) {
-    const mid = (low + high) >>> 1
-    if ((merged[mid]?.[0] ?? 0) <= pos) {
-      at = mid
-      low = mid + 1
-    } else {
-      high = mid - 1
-    }
-  }
-  const range = merged[at]
-  return range !== undefined && pos < range[1]
-}
-
 function hexToUtf16String(hex: string): string {
   const clean = hex.replace(/[^0-9a-fA-F]/g, '')
   if (clean.length === 0) return ''
@@ -518,110 +457,37 @@ function incrementCMapTarget(hex: string, delta: number): string {
   }
 }
 
-function lowerBound(values: readonly number[], target: number): number {
-  let low = 0
-  let high = values.length
-  while (low < high) {
-    const mid = (low + high) >>> 1
-    if ((values[mid] ?? 0) < target) low = mid + 1
-    else high = mid
-  }
-  return low
-}
-
-/**
- * Merge overlapping bfrange intervals into disjoint winning intervals. Where ranges
- * overlap, the first declared one wins (the old backwards scan's rule). Painting
- * each code cell once keeps the index O(ranges log ranges) even when every range
- * covers the same codes.
- */
-function buildCMapRangeIndex(list: readonly CMapRangeMapping[]): CMapRangeInterval[] {
-  const coords: number[] = []
-  for (const range of list) coords.push(range.min, range.max + 1)
-  coords.sort((a, b) => a - b)
-  const unique: number[] = []
-  for (const coord of coords) {
-    if (unique[unique.length - 1] !== coord) unique.push(coord)
-  }
-  const cellCount = Math.max(0, unique.length - 1)
-  const winner: (CMapRangeMapping | null)[] = Array.from({ length: cellCount }, () => null)
-  const next: number[] = Array.from({ length: cellCount + 1 }, (_, index) => index)
-  const findNext = (start: number): number => {
-    let at = start
-    while (at < cellCount && (next[at] ?? at) !== at) at = next[at] ?? at
-    let cursor = start
-    while (cursor < cellCount && (next[cursor] ?? cursor) !== cursor) {
-      const following = next[cursor] ?? cursor
-      next[cursor] = at
-      cursor = following
-    }
-    return at
-  }
-  for (const range of [...list].sort((a, b) => a.order - b.order)) {
-    const end = lowerBound(unique, range.max + 1)
-    for (let cell = findNext(lowerBound(unique, range.min)); cell < end; cell = findNext(cell)) {
-      winner[cell] = range
-      next[cell] = findNext(cell + 1)
-    }
-  }
-  const intervals: CMapRangeInterval[] = []
-  for (let cell = 0; cell < cellCount; cell += 1) {
-    const range = winner[cell]
-    if (!range) continue
-    const min = unique[cell] ?? 0
-    const max = (unique[cell + 1] ?? min) - 1
-    const last = intervals[intervals.length - 1]
-    if (last && last.range === range && last.max + 1 === min) {
-      intervals[intervals.length - 1] = { min: last.min, max, range }
-    } else {
-      intervals.push({ min, max, range })
-    }
-  }
-  return intervals
-}
-
-function lookupFontCMap(cmap: FontCMap, key: string, budget: PdfTextBudget): string | undefined {
+function lookupFontCMap(cmap: FontCMap, key: string): string | undefined {
   const direct = cmap.map.get(key)
-  if (direct !== undefined) {
-    chargePdfText(budget, direct.length)
-    return direct
-  }
+  if (direct !== undefined) return direct
   const code = Number.parseInt(key, 16)
   if (!Number.isFinite(code)) return undefined
   const index = cmap.rangesByWidth.get(key.length)
   if (!index) return undefined
-  // The rightmost disjoint interval whose start is at or below the code.
+  // Rightmost range whose start is at or below the code; prefix maxima tell us
+  // how far back a still-covering range can be. Non-overlapping ranges (the
+  // normal CMap shape) resolve in one step.
   let low = 0
-  let high = index.intervals.length - 1
+  let high = index.ranges.length - 1
   let at = -1
   while (low <= high) {
     const mid = (low + high) >>> 1
-    if ((index.intervals[mid]?.min ?? 0) <= code) {
+    if ((index.ranges[mid]?.min ?? 0) <= code) {
       at = mid
       low = mid + 1
     } else {
       high = mid - 1
     }
   }
-  const interval = index.intervals[at]
-  if (!interval || code > interval.max) return undefined
-  const range = interval.range
-  chargePdfText(budget, hexDecodedLength(range.target))
-  return hexToUtf16String(incrementCMapTarget(range.target, code - range.min))
-}
-
-/** Bodies of `opener ... closer` blocks in one left-to-right pass (an unterminated opener ends the scan). */
-function* cmapBlocks(text: string, opener: string, closer: string): Generator<string> {
-  let from = 0
-  for (;;) {
-    const start = text.indexOf(opener, from)
-    if (start < 0) return
-    const bodyStart = start + opener.length
-    const end = text.indexOf(closer, bodyStart)
-    if (end < 0) return
-    yield text.slice(bodyStart, end)
-    from = end + closer.length
+  let found: CMapRangeMapping | undefined
+  for (let i = at; i >= 0 && (index.prefixMax[i] ?? -1) >= code; i -= 1) {
+    const range = index.ranges[i]
+    if (range && code <= range.max && (found === undefined || range.order < found.order)) found = range
+  }
+  if (found) {
+    return hexToUtf16String(incrementCMapTarget(found.target, code - found.min))
   }
+  return undefined
 }
 
 function parseToUnicodeCMap(text: string): FontCMap | null {
@@ -634,8 +500,8 @@ function parseToUnicodeCMap(text: string): FontCMap | null {
     keyLengths.add(key.length)
     map.set(key, hexToUtf16String(targetHex))
   }
-  for (const body of cmapBlocks(text, 'begincodespacerange', 'endcodespacerange')) {
-    for (const pair of body.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
+  for (const block of text.matchAll(/begincodespacerange([\s\S]*?)endcodespacerange/g)) {
+    for (const pair of (block[1] ?? '').matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
       const loHex = pair[1] ?? ''
       const hiHex = pair[2] ?? ''
       const lo = Number.parseInt(loHex, 16)
@@ -645,14 +511,14 @@ function parseToUnicodeCMap(text: string): FontCMap | null {
       }
     }
   }
-  for (const body of cmapBlocks(text, 'beginbfchar', 'endbfchar')) {
-    for (const pair of body.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
+  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
+    for (const pair of (block[1] ?? '').matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
       record(pair[1] ?? '', pair[2] ?? '')
     }
   }
-  for (const body of cmapBlocks(text, 'beginbfrange', 'endbfrange')) {
+  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
     const rangeRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:\[([\s\S]*?)\]|<([0-9a-fA-F]+)>)/g
-    for (const m of body.matchAll(rangeRe)) {
+    for (const m of (block[1] ?? '').matchAll(rangeRe)) {
       const startHex = m[1] ?? ''
       const endHex = m[2] ?? ''
       const start = Number.parseInt(startHex, 16)
@@ -681,7 +547,14 @@ function parseToUnicodeCMap(text: string): FontCMap | null {
   }
   const rangesByWidth = new Map<number, CMapRangeIndex>()
   for (const [width, list] of byWidth) {
-    rangesByWidth.set(width, { intervals: buildCMapRangeIndex(list) })
+    list.sort((a, b) => a.min - b.min)
+    const prefixMax: number[] = []
+    let running = -1
+    for (const range of list) {
+      running = Math.max(running, range.max)
+      prefixMax.push(running)
+    }
+    rangesByWidth.set(width, { ranges: list, prefixMax })
   }
   return {
     map,
@@ -866,7 +739,7 @@ function unmappedStride(hex: string, offset: number, cmap: FontCMap): number {
   return cmap.minKeyLength || 2
 }
 
-function decodeHexPayload(hexRaw: string, cmap: FontCMap | null, budget: PdfTextBudget): string {
+function decodeHexPayload(hexRaw: string, cmap: FontCMap | null): string {
   const hex = hexRaw.replace(/\s+/g, '').toUpperCase()
   if (hex.length === 0) return ''
   if (cmap) {
@@ -876,7 +749,7 @@ function decodeHexPayload(hexRaw: string, cmap: FontCMap | null, budget: PdfText
       let matched = false
       for (const len of cmap.keyLengths) {
         const chunk = hex.slice(i, i + len)
-        const mapped = chunk.length === len ? lookupFontCMap(cmap, chunk, budget) : undefined
+        const mapped = chunk.length === len ? lookupFontCMap(cmap, chunk) : undefined
         if (mapped !== undefined) {
           out += mapped
           i += len
@@ -888,11 +761,11 @@ function decodeHexPayload(hexRaw: string, cmap: FontCMap | null, budget: PdfText
     }
     return out
   }
-  const decoded = hex.startsWith('FEFF') && hex.length % 4 === 0
-    ? hexToUtf16String(hex.slice(4))
-    : Buffer.from(hex.length % 2 === 1 ? `${hex}0` : hex, 'hex').toString('latin1')
-  chargePdfText(budget, decoded.length)
-  return decoded
+  if (hex.startsWith('FEFF') && hex.length % 4 === 0) {
+    return hexToUtf16String(hex.slice(4))
+  }
+  const even = hex.length % 2 === 1 ? `${hex}0` : hex
+  return Buffer.from(even, 'hex').toString('latin1')
 }
 
 function parseLiteralBytes(raw: string): number[] {
@@ -925,30 +798,28 @@ function parseLiteralBytes(raw: string): number[] {
   return bytes
 }
 
-function decodeLiteralString(raw: string, cmap: FontCMap | null, budget: PdfTextBudget): string {
+function decodeLiteralString(raw: string, cmap: FontCMap | null): string {
   const bytes = parseLiteralBytes(raw)
   if (cmap) {
     if (cmap.keyLengths.every(l => l === 2)) {
       let out = ''
       for (const b of bytes) {
         const key = b.toString(16).padStart(2, '0').toUpperCase()
-        const mapped = lookupFontCMap(cmap, key, budget)
+        const mapped = lookupFontCMap(cmap, key)
         if (mapped !== undefined) {
           out += mapped
         } else if ((b >= 0x20 && b <= 0x7e) || b === 0x09 || b === 0x0a || b === 0x0d) {
           out += String.fromCharCode(b)
-          chargePdfText(budget, 1)
         }
       }
       return out
     }
-    return decodeHexPayload(Buffer.from(bytes).toString('hex'), cmap, budget)
+    return decodeHexPayload(Buffer.from(bytes).toString('hex'), cmap)
+  }
+  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
+    return hexToUtf16String(Buffer.from(bytes.slice(2)).toString('hex'))
   }
-  const decoded = bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff
-    ? hexToUtf16String(Buffer.from(bytes.slice(2)).toString('hex'))
-    : Buffer.from(bytes).toString('latin1')
-  chargePdfText(budget, decoded.length)
-  return decoded
+  return Buffer.from(bytes).toString('latin1')
 }
 
 function readBalancedLiteral(src: string, startIdx: number): { text: string; end: number } {
@@ -972,13 +843,13 @@ function readBalancedLiteral(src: string, startIdx: number): { text: string; end
   return { text: out, end: src.length }
 }
 
-function decodeActualTextFromDict(dictText: string, budget: PdfTextBudget): string | null {
+function decodeActualTextFromDict(dictText: string): string | null {
   const hexMatch = /\/ActualText\s*<([0-9a-fA-F\s]+)>/.exec(dictText)
-  if (hexMatch?.[1]) return decodeHexPayload(hexMatch[1], null, budget)
+  if (hexMatch?.[1]) return decodeHexPayload(hexMatch[1], null)
   const litMatch = /\/ActualText\s*\(/.exec(dictText)
   if (litMatch) {
     const lit = readBalancedLiteral(dictText, litMatch.index + litMatch[0].length - 1)
-    return decodeLiteralString(lit.text, null, budget)
+    return decodeLiteralString(lit.text, null)
   }
   return null
 }
@@ -1026,12 +897,12 @@ function decodeTjArray(arrBody: string, activeCMap: FontCMap | null, state: PdfT
   while (j < arrBody.length) {
     if (arrBody[j] === '(') {
       const lit = readBalancedLiteral(arrBody, j)
-      appendEmittedText(state, decodeLiteralString(lit.text, activeCMap, state.budget))
+      appendEmittedText(state, decodeLiteralString(lit.text, activeCMap))
       j = lit.end
     } else if (arrBody[j] === '<') {
       const hexEnd = arrBody.indexOf('>', j + 1)
       if (hexEnd < 0) break
-      appendEmittedText(state, decodeHexPayload(arrBody.slice(j + 1, hexEnd), activeCMap, state.budget))
+      appendEmittedText(state, decodeHexPayload(arrBody.slice(j + 1, hexEnd), activeCMap))
       j = hexEnd + 1
     } else {
       const num = /^-?\d+(?:\.\d+)?/.exec(arrBody.slice(j))
@@ -1121,13 +992,13 @@ function consumeTextOperand(block: string, i: number, state: PdfTextState, activ
   const ch = block[i]
   if (ch === '(') {
     const lit = readBalancedLiteral(block, i)
-    return consumeSingleTextOperator(block, lit.end, state, () => decodeLiteralString(lit.text, activeCMap, state.budget))
+    return consumeSingleTextOperator(block, lit.end, state, () => decodeLiteralString(lit.text, activeCMap))
   }
   if (ch === '<') {
     const close = block.indexOf('>', i + 1)
     if (close < 0) return block.length
     const hex = block.slice(i + 1, close)
-    return consumeSingleTextOperator(block, close + 1, state, () => decodeHexPayload(hex, activeCMap, state.budget))
+    return consumeSingleTextOperator(block, close + 1, state, () => decodeHexPayload(hex, activeCMap))
   }
   const close = findArrayEnd(block, i)
   if (close < 0) return block.length
@@ -1140,11 +1011,10 @@ function consumeTextOperand(block: string, i: number, state: PdfTextState, activ
   return next
 }
 
-function freshTextState(budget: PdfTextBudget): PdfTextState {
+function freshTextState(): PdfTextState {
   return {
     blockParts: [],
     numStack: [],
-    budget,
     lastTmX: null,
     lastTmY: null,
     fontSize: 12,
@@ -1201,7 +1071,7 @@ function consumeInlineDictBdc(content: string, i: number, state: PdfTextState):
     if (state.actualTextDepth > 0) {
       state.actualTextDepth += 1
     } else {
-      const actual = decodeActualTextFromDict(dict.text, state.budget)
+      const actual = decodeActualTextFromDict(dict.text)
       if (actual) {
         appendEmittedText(state, actual)
         state.actualTextDepth = 1
@@ -1211,11 +1081,11 @@ function consumeInlineDictBdc(content: string, i: number, state: PdfTextState):
   return next
 }
 
-function extractTextFromContentStream(content: string, fontCMaps: ReadonlyMap<string, FontCMap>, budget: PdfTextBudget): string {
+function extractTextFromContentStream(content: string, fontCMaps: ReadonlyMap<string, FontCMap>): string {
   const chunks: string[] = []
   let activeCMap: FontCMap | null = null
   let inText = false
-  let state = freshTextState(budget)
+  let state = freshTextState()
   let i = 0
   while (i < content.length) {
     const ch = content[i]
@@ -1233,7 +1103,7 @@ function extractTextFromContentStream(content: string, fontCMaps: ReadonlyMap<st
       const bt = /^BT(?=$|[\s/%<(\[])/.exec(content.slice(i))
       if (bt) {
         inText = true
-        state = freshTextState(budget)
+        state = freshTextState()
         i += 2
         continue
       }
@@ -1307,14 +1177,13 @@ export function extractPdfText(buf: Buffer): PdfExtractionResult {
   const { byObjId, cmapByStreamId, byFontName } = buildFontCMapIndex(objects)
 
   const pieces: string[] = []
-  const budget: PdfTextBudget = { used: 0 }
   const visitedStreams = new Set<number>()
   const extractStreamObj = (obj: PdfObject | undefined, cmaps: ReadonlyMap<string, FontCMap>): void => {
     if (!obj?.stream) return
     const raw = obj.stream.toString('latin1')
     if (raw.includes('begincmap') || raw.includes('beginbfchar')) return
     if (!/\bBT\b/.test(raw)) return
-    const extracted = extractTextFromContentStream(raw, cmaps, budget)
+    const extracted = extractTextFromContentStream(raw, cmaps)
     if (extracted) pieces.push(extracted)
   }
 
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
diff --git b/packages/bizsim-pack/src/lib/session-log.ts a/packages/bizsim-pack/src/lib/session-log.ts
index 8e7cf453..1a5a0e98 100644
--- b/packages/bizsim-pack/src/lib/session-log.ts
+++ a/packages/bizsim-pack/src/lib/session-log.ts
@@ -332,22 +332,34 @@ export function readSessionTailText(logPath: string, windowBytes = 128 * 1024):
   }
   try {
     const size = fs.fstatSync(fd).size
-    if (size <= 0 || windowBytes <= 0) return ''
-    if (!/\.zstd$/.test(logPath)) return readTailBytes(fd, size, Math.min(windowBytes, size)).toString('utf8')
+    const length = Math.min(windowBytes, size)
+    if (length <= 0) return ''
+    const start = size - length
+    const buf = Buffer.alloc(length)
+    fs.readSync(fd, buf, 0, length, start)
+    if (!/\.zstd$/.test(logPath)) return buf.toString('utf8')
     if (typeof zlib.zstdDecompressSync !== 'function') return ''
     // The window may start mid-frame; a zstd frame always starts with its magic.
-    // When the last valid frame is compressed larger than the window its start
-    // is before the window: grow the read (bounded by the frame ceiling) until
-    // the frame start is in view.
-    const maxLength = Math.min(size, Math.max(windowBytes, MAX_ZSTD_FRAME_BYTES))
-    let length = Math.min(windowBytes, size)
-    for (;;) {
-      const buf = readTailBytes(fd, size, length)
-      const last = lastFrameStart(buf)
-      if (last !== undefined) return decompressTailFrame(buf.subarray(last), windowBytes)
-      if (length >= maxLength) return ''
-      length = Math.min(length * 2, maxLength)
+    const starts: number[] = []
+    for (let index = 0; index + 4 <= buf.length; index += 1) {
+      if (buf.readUInt32LE(index) === ZSTD_MAGIC) starts.push(index)
     }
+    const last = starts.at(-1)
+    if (last === undefined) return ''
+    let frame = buf.subarray(last)
+    // The tail may be cut by a crash: keep the longest prefix that decompresses.
+    for (let attempt = 0; attempt < 4 && frame.length > 8; attempt += 1) {
+      // A frame is one durable event batch, so it may decompress larger than the
+      // tail window. Bound the decode by the frame ceiling, then keep only the
+      // last `windowBytes` of the committed text.
+      const decoded = zstdDecompressBounded(frame, MAX_ZSTD_FRAME_BYTES)
+      if (decoded !== null) {
+        const tail = decoded.length > windowBytes ? decoded.subarray(decoded.length - windowBytes) : decoded
+        return tail.toString('utf8')
+      }
+      frame = frame.subarray(0, frame.length - 1)
+    }
+    return ''
   } catch {
     return ''
   } finally {
@@ -355,35 +367,6 @@ export function readSessionTailText(logPath: string, windowBytes = 128 * 1024):
   }
 }
 
-function readTailBytes(fd: number, size: number, length: number): Buffer {
-  const buf = Buffer.alloc(length)
-  fs.readSync(fd, buf, 0, length, size - length)
-  return buf
-}
-
-function lastFrameStart(buf: Buffer): number | undefined {
-  for (let index = buf.length - 4; index >= 0; index -= 1) {
-    if (buf.readUInt32LE(index) === ZSTD_MAGIC) return index
-  }
-  return undefined
-}
-
-function decompressTailFrame(frame: Buffer, windowBytes: number): string {
-  // The tail may be cut by a crash: keep the longest prefix that decompresses.
-  for (let attempt = 0; attempt < 4 && frame.length > 8; attempt += 1) {
-    // A frame is one durable event batch, so it may decompress larger than the
-    // tail window. Bound the decode by the frame ceiling, then keep only the
-    // last `windowBytes` of the committed text.
-    const decoded = zstdDecompressBounded(frame, MAX_ZSTD_FRAME_BYTES)
-    if (decoded !== null) {
-      const tail = decoded.length > windowBytes ? decoded.subarray(decoded.length - windowBytes) : decoded
-      return tail.toString('utf8')
-    }
-    frame = frame.subarray(0, frame.length - 1)
-  }
-  return ''
-}
-
 export function readSessionText(logPath: string): string {
   const raw = fs.readFileSync(logPath)
   if (!/\.zstd$/.test(logPath)) return raw.toString('utf8')
@@ -634,13 +617,9 @@ export function readSessionHeader(
   if (!frames) throw new Error('bad zstd framing')
   const decoder = new StringDecoder('utf8')
   let carry = ''
-  let total = 0
   for (const [start, end] of frames) {
-    const remaining = MAX_ZSTD_TOTAL_BYTES - total
-    if (remaining <= 0) return null
-    const part = zstdDecompressBounded(buf.subarray(start, end), Math.min(HEADER_HEAD_BYTES, remaining))
+    const part = zstdDecompressBounded(buf.subarray(start, end), HEADER_HEAD_BYTES)
     if (part === null) return null
-    total += part.length
     const chunk = carry + decoder.write(part)
     const lines = chunk.split('\n')
     carry = lines.pop() ?? ''
diff --git b/packages/bizsim-pack/src/lib/trajectory-diagnose.ts a/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
index d4dd8bf2..fe9a614b 100644
--- b/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
+++ a/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
@@ -245,10 +245,10 @@ function readZipJsonlEntries(zipPath: string): { readonly name: string; readonly
   const entryCount = buf.readUInt16LE(eocd + 10)
   const cdOffset = buf.readUInt32LE(eocd + 16)
   if (entryCount === 0xffff || cdOffset === 0xffffffff) throw new Error(`ZIP64 archive unsupported: ${zipPath}`)
+  if (entryCount > MAX_EXPORT_LOG_ENTRIES) throw new Error(`ZIP contains too many entries for trajectory diagnosis: ${entryCount}`)
   const entries: { readonly name: string; readonly text: string }[] = []
   const seenLocalOffsets = new Set<number>()
   let totalLogBytes = 0
-  let logEntries = 0
   let cursor = cdOffset
   for (let i = 0; i < entryCount; i += 1) {
     if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== CD_SIG) throw new Error(`corrupt ZIP central directory in ${zipPath}`)
@@ -264,8 +264,6 @@ function readZipJsonlEntries(zipPath: string): { readonly name: string; readonly
     const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8')
     cursor = nextCursor
     if (!EXPORT_LOG_RE.test(name) || name.includes('..')) continue
-    logEntries += 1
-    if (logEntries > MAX_EXPORT_LOG_ENTRIES) throw new Error(`ZIP contains too many entries for trajectory diagnosis: ${logEntries}`)
     if (seenLocalOffsets.has(localOffset)) throw new Error(`duplicate ZIP entry payload: ${name}`)
     seenLocalOffsets.add(localOffset)
     const text = extractZipEntry(buf, { name, method, compSize, rawSize, localOffset })
````

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts` (`lookupFontCMap`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

