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
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-861-pdf-bfrange-lazy-quadratic RED then GREEN
---

# BUG-861: PDF lazy bfrange lookup is O(ranges × codes)

## 症状

`extractPdfText` 的 CMap 查询在 ranges 与 content codes 同时翻倍时耗时约 4 倍：2,000×10,000 → 40 ms，4,000×20,000 → 307 ms，8,000×40,000 → 916 ms，16,000×80,000 → 5,596 ms（PDF 656,444 B）。按 64 MiB 预算外推可到小时级。Round 1 只把 Map 枚举改成懒范围，未消除线性扫描。

## 根因

BUG-824 把 `CMap` 的 `bfrange` 改成 `CMapRangeMapping[]` 懒存储，但 `lookupFontCMap()` 对每个未命中的 code chunk 线性扫描 `cmap.ranges`（`decodeHexPayload` 对每个 key 调用）。ranges 覆盖 0..N-1 而 content 全是 `FFFF` 永不命中时，每次查询扫完全部 ranges → O(ranges × codes)。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-03-pdf-lazy-range-quadratic.ts`

```text
2000×10000=40ms  4000×20000=307ms  8000×40000=916ms  16000×80000=5596ms
```

## 本该红的检查

Round 1 的 CMap 回归只测 1,000 ranges 的堆/OOM；没有「ranges 与 codes 同时翻倍，耗时增长应受控」的时间缩放断言，也没有永不命中 code 的用例。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: `PDF bfrange lookup stays linear in ranges and codes`
- 必须保持：合法 CMap（含 CJK、UTF-16）的解码结果。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "PDF bfrange lookup stays linear in ranges and codes" tests/lib/run/round2-parser-budgets.e2e.ts` -> child timed out at 15s on 64000 ranges × 320000 codes (quadratic lookup)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-861-pdf-bfrange-lazy-quadratic` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/ingest-pdf.ts a/packages/bizsim-pack/src/lib/ingest-pdf.ts
index 82972e2f..933def3b 100644
--- b/packages/bizsim-pack/src/lib/ingest-pdf.ts
+++ a/packages/bizsim-pack/src/lib/ingest-pdf.ts
@@ -20,7 +20,7 @@ interface CMapRange {
 
 interface FontCMap {
   readonly map: ReadonlyMap<string, string>
-  readonly rangesByWidth: ReadonlyMap<number, CMapRangeIndex>
+  readonly ranges: readonly CMapRangeMapping[]
   readonly keyLengths: readonly number[]
   readonly minKeyLength: number
   readonly codespaceRanges: readonly CMapRange[]
@@ -31,13 +31,6 @@ interface CMapRangeMapping {
   readonly max: number
   readonly width: number
   readonly target: string
-  readonly order: number
-}
-
-interface CMapRangeIndex {
-  /** Sorted by `min`; `prefixMax[i]` is the greatest `max` in `[0, i]`. */
-  readonly ranges: readonly CMapRangeMapping[]
-  readonly prefixMax: readonly number[]
 }
 
 interface PdfTextState {
@@ -244,28 +237,7 @@ function trimTrailingEol(buf: Buffer, streamStart: number, streamEnd: number): n
   return end
 }
 
-function occurrenceIndex(text: string, needle: string): number[] {
-  const positions: number[] = []
-  let at = text.indexOf(needle)
-  while (at >= 0) {
-    positions.push(at)
-    at = text.indexOf(needle, at + needle.length)
-  }
-  return positions
-}
-
-function nextOccurrence(positions: readonly number[], from: number): number {
-  let low = 0
-  let high = positions.length
-  while (low < high) {
-    const mid = (low + high) >>> 1
-    if ((positions[mid] ?? 0) < from) low = mid + 1
-    else high = mid
-  }
-  return positions[low] ?? -1
-}
-
-function collectPreScanObjects(latin: string, endObjs: readonly number[]): {
+function collectPreScanObjects(latin: string): {
   intObjects: Map<number, number>
   rawObjects: Map<number, string>
 } {
@@ -276,7 +248,7 @@ function collectPreScanObjects(latin: string, endObjs: readonly number[]): {
   while ((m = re.exec(latin))) {
     const id = Number.parseInt(m[1] ?? '0', 10)
     const bodyStart = re.lastIndex
-    const end = nextOccurrence(endObjs, bodyStart)
+    const end = latin.indexOf('endobj', bodyStart)
     if (end < 0) break
     const body = latin.slice(bodyStart, end)
     rawObjects.set(id, body)
@@ -289,21 +261,20 @@ function collectPreScanObjects(latin: string, endObjs: readonly number[]): {
 
 function resolveStreamBounds(
   buf: Buffer,
+  latin: string,
   streamStart: number,
   declaredLen: number,
-  endStreams: readonly number[],
-  endObjs: readonly number[],
 ): { streamEnd: number; nextObjPos: number } {
   if (declaredLen >= 0 && streamStart + declaredLen <= buf.length) {
     const streamEnd = streamStart + declaredLen
-    const afterEndStream = nextOccurrence(endStreams, streamEnd)
-    const afterEndObj = afterEndStream >= 0 ? nextOccurrence(endObjs, afterEndStream + 9) : nextOccurrence(endObjs, streamEnd)
+    const afterEndStream = latin.indexOf('endstream', streamEnd)
+    const afterEndObj = afterEndStream >= 0 ? latin.indexOf('endobj', afterEndStream + 9) : latin.indexOf('endobj', streamEnd)
     return { streamEnd, nextObjPos: afterEndObj >= 0 ? afterEndObj + 6 : streamEnd }
   }
-  const endStreamAbs = nextOccurrence(endStreams, streamStart)
+  const endStreamAbs = latin.indexOf('endstream', streamStart)
   if (endStreamAbs >= 0) {
     const streamEnd = trimTrailingEol(buf, streamStart, endStreamAbs)
-    const afterEndObj = nextOccurrence(endObjs, endStreamAbs + 9)
+    const afterEndObj = latin.indexOf('endobj', endStreamAbs + 9)
     return { streamEnd, nextObjPos: afterEndObj >= 0 ? afterEndObj + 6 : endStreamAbs + 9 }
   }
   return { streamEnd: -1, nextObjPos: -1 }
@@ -350,9 +321,7 @@ function parsePdfObjects(buf: Buffer): {
   streamRanges: [number, number][]
 } {
   const latin = buf.toString('latin1')
-  const endStreams = occurrenceIndex(latin, 'endstream')
-  const endObjs = occurrenceIndex(latin, 'endobj')
-  const { intObjects, rawObjects } = collectPreScanObjects(latin, endObjs)
+  const { intObjects, rawObjects } = collectPreScanObjects(latin)
   const objects = new Map<number, PdfObject>()
   const streamRanges: [number, number][] = []
   const objRe = /(\d+)\s+(\d+)\s+obj\b/g
@@ -370,7 +339,7 @@ function parsePdfObjects(buf: Buffer): {
       const eol = head[streamAt + 6] === '\r' && head[streamAt + 7] === '\n' ? 2 : 1
       const streamStart = start + streamAt + 6 + eol
       const declaredLen = resolveStreamLength(dict, intObjects)
-      const { streamEnd, nextObjPos } = resolveStreamBounds(buf, streamStart, declaredLen, endStreams, endObjs)
+      const { streamEnd, nextObjPos } = resolveStreamBounds(buf, latin, streamStart, declaredLen)
       let stream: Buffer | null = null
       if (streamEnd >= streamStart) {
         streamRanges.push([streamStart, streamEnd])
@@ -390,7 +359,7 @@ function parsePdfObjects(buf: Buffer): {
       if (nextObjPos > start) objRe.lastIndex = nextObjPos
       continue
     }
-    const endIdx = nextOccurrence(endObjs, start)
+    const endIdx = latin.indexOf('endobj', start)
     if (endIdx < 0) break
     objects.set(id, { id, dict: latin.slice(start, endIdx), stream: null })
     objRe.lastIndex = endIdx + 6
@@ -462,31 +431,11 @@ function lookupFontCMap(cmap: FontCMap, key: string): string | undefined {
   if (direct !== undefined) return direct
   const code = Number.parseInt(key, 16)
   if (!Number.isFinite(code)) return undefined
-  const index = cmap.rangesByWidth.get(key.length)
-  if (!index) return undefined
-  // Rightmost range whose start is at or below the code; prefix maxima tell us
-  // how far back a still-covering range can be. Non-overlapping ranges (the
-  // normal CMap shape) resolve in one step.
-  let low = 0
-  let high = index.ranges.length - 1
-  let at = -1
-  while (low <= high) {
-    const mid = (low + high) >>> 1
-    if ((index.ranges[mid]?.min ?? 0) <= code) {
-      at = mid
-      low = mid + 1
-    } else {
-      high = mid - 1
+  for (const range of cmap.ranges) {
+    if (key.length === range.width && code >= range.min && code <= range.max) {
+      return hexToUtf16String(incrementCMapTarget(range.target, code - range.min))
     }
   }
-  let found: CMapRangeMapping | undefined
-  for (let i = at; i >= 0 && (index.prefixMax[i] ?? -1) >= code; i -= 1) {
-    const range = index.ranges[i]
-    if (range && code <= range.max && (found === undefined || range.order < found.order)) found = range
-  }
-  if (found) {
-    return hexToUtf16String(incrementCMapTarget(found.target, code - found.min))
-  }
   return undefined
 }
 
@@ -532,33 +481,16 @@ function parseToUnicodeCMap(text: string): FontCMap | null {
       } else if (m[4] !== undefined) {
         if (end >= start) {
           keyLengths.add(width)
-          ranges.push({ min: start, max: end, width, target: m[4], order: ranges.length })
+          ranges.push({ min: start, max: end, width, target: m[4] })
         }
       }
     }
   }
   if (map.size === 0 && ranges.length === 0) return null
   const sortedLengths = [...keyLengths].sort((a, b) => b - a)
-  const byWidth = new Map<number, CMapRangeMapping[]>()
-  for (const range of ranges) {
-    const list = byWidth.get(range.width)
-    if (list) list.push(range)
-    else byWidth.set(range.width, [range])
-  }
-  const rangesByWidth = new Map<number, CMapRangeIndex>()
-  for (const [width, list] of byWidth) {
-    list.sort((a, b) => a.min - b.min)
-    const prefixMax: number[] = []
-    let running = -1
-    for (const range of list) {
-      running = Math.max(running, range.max)
-      prefixMax.push(running)
-    }
-    rangesByWidth.set(width, { ranges: list, prefixMax })
-  }
   return {
     map,
-    rangesByWidth,
+    ranges,
     keyLengths: sortedLengths,
     minKeyLength: sortedLengths[sortedLengths.length - 1] ?? 2,
     codespaceRanges,
```

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts`（`lookupFontCMap` / `decodeHexPayload` / `CMapRangeMapping`）
- 契约：`openspec/changes/archive/2026-12-20-bounded-untrusted-parsing/proposal.md`「固定预算、线性」
