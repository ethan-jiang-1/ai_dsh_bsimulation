---
status: 已修
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round3-untrusted-parser-bounds
family: round3-untrusted-parser-bounds
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-parser
review_note: independent review (subagent:r3-reviewer-parser) round 1 requested changes; functional findings fixed; backlog:prove-red BUG-928-pdf-overlap-bfrange-quadratic RED then GREEN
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
diff --git b/packages/bizsim-pack/src/lib/ingest-pdf.ts a/packages/bizsim-pack/src/lib/ingest-pdf.ts
index d942b185..82972e2f 100644
--- b/packages/bizsim-pack/src/lib/ingest-pdf.ts
+++ a/packages/bizsim-pack/src/lib/ingest-pdf.ts
@@ -5,4 +5,2 @@ const MAX_PDF_STREAM_BYTES = 16 * 1024 * 1024
 const MAX_PDF_TOTAL_STREAM_BYTES = 64 * 1024 * 1024
-const MAX_PDF_TEXT_CHARS = MAX_PDF_STREAM_BYTES
-const MAX_TRAILER_DICT_CHARS = 4096
 const MIN_TOTAL_CHARS = 40
@@ -38,11 +36,6 @@ interface CMapRangeMapping {
 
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
@@ -52,3 +45,2 @@ interface PdfTextState {
   readonly numStack: number[]
-  readonly budget: PdfTextBudget
   lastTmX: number | null
@@ -61,14 +53,2 @@ interface PdfTextState {
 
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
 export interface PdfExtractionResult {
@@ -443,3 +423,2 @@ function hasEncryptedTrailerOrDict(
   }
-  const merged = mergeStreamRanges(streamRanges)
   const trailerRe = /\btrailer\b/g
@@ -448,9 +427,7 @@ function hasEncryptedTrailerOrDict(
     const pos = m.index
-    if (insideStreamRange(merged, pos)) continue
-    // Only a dict that starts within 64 chars counts (offset 63 is the last
-    // accepted start, so the lookahead includes it). The dict read is bounded:
-    // an unterminated `<<` must not scan to EOF once per trailer token.
-    const dictAt = latin.slice(pos, pos + 65).indexOf('<<')
-    if (dictAt >= 0 && dictAt < 64) {
-      const dict = readBalancedDict(latin.slice(pos + dictAt, pos + dictAt + MAX_TRAILER_DICT_CHARS), 0).text
+    const insideStream = streamRanges.some(([s, e]) => pos >= s && pos < e)
+    if (insideStream) continue
+    const dictStart = latin.indexOf('<<', pos)
+    if (dictStart >= 0 && dictStart - pos < 64) {
+      const dict = readBalancedDict(latin, dictStart).text
       if (/\/Encrypt\s+(?:\d+\s+\d+\s+R|<<)/.test(dict)) return true
@@ -461,34 +438,2 @@ function hasEncryptedTrailerOrDict(
 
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
@@ -514,70 +459,5 @@ function incrementCMapTarget(hex: string, delta: number): string {
 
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
@@ -586,5 +466,7 @@ function lookupFontCMap(cmap: FontCMap, key: string, budget: PdfTextBudget): str
   if (!index) return undefined
-  // The rightmost disjoint interval whose start is at or below the code.
+  // Rightmost range whose start is at or below the code; prefix maxima tell us
+  // how far back a still-covering range can be. Non-overlapping ranges (the
+  // normal CMap shape) resolve in one step.
   let low = 0
-  let high = index.intervals.length - 1
+  let high = index.ranges.length - 1
   let at = -1
@@ -592,3 +474,3 @@ function lookupFontCMap(cmap: FontCMap, key: string, budget: PdfTextBudget): str
     const mid = (low + high) >>> 1
-    if ((index.intervals[mid]?.min ?? 0) <= code) {
+    if ((index.ranges[mid]?.min ?? 0) <= code) {
       at = mid
@@ -599,22 +481,11 @@ function lookupFontCMap(cmap: FontCMap, key: string, budget: PdfTextBudget): str
   }
-  const interval = index.intervals[at]
-  if (!interval || code > interval.max) return undefined
-  const range = interval.range
-  const mapped = hexToUtf16String(incrementCMapTarget(range.target, code - range.min))
-  chargePdfText(budget, mapped.length)
-  return mapped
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
@@ -631,4 +502,4 @@ function parseToUnicodeCMap(text: string): FontCMap | null {
   }
-  for (const body of cmapBlocks(text, 'begincodespacerange', 'endcodespacerange')) {
-    for (const pair of body.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
+  for (const block of text.matchAll(/begincodespacerange([\s\S]*?)endcodespacerange/g)) {
+    for (const pair of (block[1] ?? '').matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
       const loHex = pair[1] ?? ''
@@ -642,4 +513,4 @@ function parseToUnicodeCMap(text: string): FontCMap | null {
   }
-  for (const body of cmapBlocks(text, 'beginbfchar', 'endbfchar')) {
-    for (const pair of body.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
+  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
+    for (const pair of (block[1] ?? '').matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
       record(pair[1] ?? '', pair[2] ?? '')
@@ -647,5 +518,5 @@ function parseToUnicodeCMap(text: string): FontCMap | null {
   }
-  for (const body of cmapBlocks(text, 'beginbfrange', 'endbfrange')) {
+  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
     const rangeRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:\[([\s\S]*?)\]|<([0-9a-fA-F]+)>)/g
-    for (const m of body.matchAll(rangeRe)) {
+    for (const m of (block[1] ?? '').matchAll(rangeRe)) {
       const startHex = m[1] ?? ''
@@ -678,3 +549,10 @@ function parseToUnicodeCMap(text: string): FontCMap | null {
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
@@ -863,3 +741,3 @@ function unmappedStride(hex: string, offset: number, cmap: FontCMap): number {
 
-function decodeHexPayload(hexRaw: string, cmap: FontCMap | null, budget: PdfTextBudget): string {
+function decodeHexPayload(hexRaw: string, cmap: FontCMap | null): string {
   const hex = hexRaw.replace(/\s+/g, '').toUpperCase()
@@ -873,3 +751,3 @@ function decodeHexPayload(hexRaw: string, cmap: FontCMap | null, budget: PdfText
         const chunk = hex.slice(i, i + len)
-        const mapped = chunk.length === len ? lookupFontCMap(cmap, chunk, budget) : undefined
+        const mapped = chunk.length === len ? lookupFontCMap(cmap, chunk) : undefined
         if (mapped !== undefined) {
@@ -885,7 +763,7 @@ function decodeHexPayload(hexRaw: string, cmap: FontCMap | null, budget: PdfText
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
@@ -922,3 +800,3 @@ function parseLiteralBytes(raw: string): number[] {
 
-function decodeLiteralString(raw: string, cmap: FontCMap | null, budget: PdfTextBudget): string {
+function decodeLiteralString(raw: string, cmap: FontCMap | null): string {
   const bytes = parseLiteralBytes(raw)
@@ -929,3 +807,3 @@ function decodeLiteralString(raw: string, cmap: FontCMap | null, budget: PdfText
         const key = b.toString(16).padStart(2, '0').toUpperCase()
-        const mapped = lookupFontCMap(cmap, key, budget)
+        const mapped = lookupFontCMap(cmap, key)
         if (mapped !== undefined) {
@@ -934,3 +812,2 @@ function decodeLiteralString(raw: string, cmap: FontCMap | null, budget: PdfText
           out += String.fromCharCode(b)
-          chargePdfText(budget, 1)
         }
@@ -939,9 +816,8 @@ function decodeLiteralString(raw: string, cmap: FontCMap | null, budget: PdfText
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
@@ -969,5 +845,5 @@ function readBalancedLiteral(src: string, startIdx: number): { text: string; end
 
-function decodeActualTextFromDict(dictText: string, budget: PdfTextBudget): string | null {
+function decodeActualTextFromDict(dictText: string): string | null {
   const hexMatch = /\/ActualText\s*<([0-9a-fA-F\s]+)>/.exec(dictText)
-  if (hexMatch?.[1]) return decodeHexPayload(hexMatch[1], null, budget)
+  if (hexMatch?.[1]) return decodeHexPayload(hexMatch[1], null)
   const litMatch = /\/ActualText\s*\(/.exec(dictText)
@@ -975,3 +851,3 @@ function decodeActualTextFromDict(dictText: string, budget: PdfTextBudget): stri
     const lit = readBalancedLiteral(dictText, litMatch.index + litMatch[0].length - 1)
-    return decodeLiteralString(lit.text, null, budget)
+    return decodeLiteralString(lit.text, null)
   }
@@ -1023,3 +899,3 @@ function decodeTjArray(arrBody: string, activeCMap: FontCMap | null, state: PdfT
       const lit = readBalancedLiteral(arrBody, j)
-      appendEmittedText(state, decodeLiteralString(lit.text, activeCMap, state.budget))
+      appendEmittedText(state, decodeLiteralString(lit.text, activeCMap))
       j = lit.end
@@ -1028,3 +904,3 @@ function decodeTjArray(arrBody: string, activeCMap: FontCMap | null, state: PdfT
       if (hexEnd < 0) break
-      appendEmittedText(state, decodeHexPayload(arrBody.slice(j + 1, hexEnd), activeCMap, state.budget))
+      appendEmittedText(state, decodeHexPayload(arrBody.slice(j + 1, hexEnd), activeCMap))
       j = hexEnd + 1
@@ -1118,3 +994,3 @@ function consumeTextOperand(block: string, i: number, state: PdfTextState, activ
     const lit = readBalancedLiteral(block, i)
-    return consumeSingleTextOperator(block, lit.end, state, () => decodeLiteralString(lit.text, activeCMap, state.budget))
+    return consumeSingleTextOperator(block, lit.end, state, () => decodeLiteralString(lit.text, activeCMap))
   }
@@ -1124,3 +1000,3 @@ function consumeTextOperand(block: string, i: number, state: PdfTextState, activ
     const hex = block.slice(i + 1, close)
-    return consumeSingleTextOperator(block, close + 1, state, () => decodeHexPayload(hex, activeCMap, state.budget))
+    return consumeSingleTextOperator(block, close + 1, state, () => decodeHexPayload(hex, activeCMap))
   }
@@ -1137,3 +1013,3 @@ function consumeTextOperand(block: string, i: number, state: PdfTextState, activ
 
-function freshTextState(budget: PdfTextBudget): PdfTextState {
+function freshTextState(): PdfTextState {
   return {
@@ -1141,3 +1017,2 @@ function freshTextState(budget: PdfTextBudget): PdfTextState {
     numStack: [],
-    budget,
     lastTmX: null,
@@ -1198,3 +1073,3 @@ function consumeInlineDictBdc(content: string, i: number, state: PdfTextState):
     } else {
-      const actual = decodeActualTextFromDict(dict.text, state.budget)
+      const actual = decodeActualTextFromDict(dict.text)
       if (actual) {
@@ -1208,3 +1083,3 @@ function consumeInlineDictBdc(content: string, i: number, state: PdfTextState):
 
-function extractTextFromContentStream(content: string, fontCMaps: ReadonlyMap<string, FontCMap>, budget: PdfTextBudget): string {
+function extractTextFromContentStream(content: string, fontCMaps: ReadonlyMap<string, FontCMap>): string {
   const chunks: string[] = []
@@ -1212,3 +1087,3 @@ function extractTextFromContentStream(content: string, fontCMaps: ReadonlyMap<st
   let inText = false
-  let state = freshTextState(budget)
+  let state = freshTextState()
   let i = 0
@@ -1230,3 +1105,3 @@ function extractTextFromContentStream(content: string, fontCMaps: ReadonlyMap<st
         inText = true
-        state = freshTextState(budget)
+        state = freshTextState()
         i += 2
@@ -1304,3 +1179,2 @@ export function extractPdfText(buf: Buffer): PdfExtractionResult {
   const pieces: string[] = []
-  const budget: PdfTextBudget = { used: 0 }
   const visitedStreams = new Set<number>()
@@ -1311,3 +1185,3 @@ export function extractPdfText(buf: Buffer): PdfExtractionResult {
     if (!/\bBT\b/.test(raw)) return
-    const extracted = extractTextFromContentStream(raw, cmaps, budget)
+    const extracted = extractTextFromContentStream(raw, cmaps)
     if (extracted) pieces.push(extracted)
````

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts` (`lookupFontCMap`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

