---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round6-parser-and-math-hardening
family: round6-pdf-parser-bounds
review: agent
reviewed: 2026-12-23
reviewer: subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
review_note: pnpm backlog:prove-red BUG-1016-pdf-bfrange-unclosed-bracket-redos -> RED (PDF bfrange with repeated unclosed brackets stays linear 826ms) / GREEN (passed); test:spec 1748/1749 + build:pack client-modules 5/5; test:e2e 68/68 (646/646); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
---

# BUG-1016: PDF `bfrange` unclosed `[` regex triggers quadratic ReDoS bypassing `MAX_PDF_PARSE_STEPS`

## 症状

共享解析契约要求所有 untrusted 文档解码器对输入规模保持线性并在超预算时 fail closed。构造一个仅几百字节压缩流的 PDF ToUnicode CMap，在 `beginbfrange ... endbfrange` 内重复 `<0001> <0002> [` 时，`extractPdfText` 耗时随重复次数呈二次方增长且绕过 `MAX_PDF_PARSE_STEPS`：
- `n=1000` (103B compressed): `6.8ms`
- `n=2000` (132B compressed): `13.7ms`
- `n=4000` (188B compressed): `49.9ms`
- `n=8000` (305B compressed): `246.7ms`
- `n=16000` (537B compressed, 936B PDF): `818.1ms`

预期：解析耗时对输入线性，或在超出 `MAX_PDF_PARSE_STEPS` 时立即以 `corrupt_pdf` fail closed。

## 根因

`parseToUnicodeCMap`（`packages/bizsim-pack/src/lib/ingest-pdf.ts`）中的 `rangeRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:\[([\s\S]*?)\]|<([0-9a-fA-F]+)>)/g` 在遇到未闭合的 `[` 时，懒惰量词 `[\s\S]*?` 会回溯扫描至 `body` 末尾以确认不存在 `]`。该回溯完全发生在单次 `body.matchAll(rangeRe)` 正则引擎调用内部，不会触发 `budget.chargeSteps()`。

边界：正常闭合的 `bfrange` 数组形式（`[<0041> <0042>]`）和区间形式（`<0041>`）必须保持原有映射语义；`BUG-928`（重叠区间索引）、`BUG-929`（`cmapBlocks` 外层正则）、`BUG-930`（长目标字符串放大）未覆盖 `rangeRe` 内层 `[...]`。

## 复现

将以下内容经 FlateDecode 压缩作为字体的 `/ToUnicode` 流传入 `extractPdfText(pdf)`：

```text
begincmap
beginbfrange
<0001> <0002> [<0001> <0002> [...（重复 8000 或 16000 次）
endbfrange
endcmap
```

实测输出：
- Observed: `n=8000: 246.7ms (compressed=305B, totalPdf=704B)`；`n=16000: 818.1ms (compressed=537B, totalPdf=936B)`
- Expected: 线性耗时（< 5ms）或抛出 `corrupt_pdf` 预算错误。

## 本该红的检查

现有 `tests/lib/run/round2-parser-budgets.e2e.ts` 仅验证了重叠 `bfrange` 与外层 `cmapBlocks` 未闭合块，未对 `beginbfrange` 内重复未闭合 `[` 做时间缩放断言。

## 修复编组

- 编组: cluster
- 共同契约: PDF 解析器（`packages/bizsim-pack/src/lib/ingest-pdf.ts`）必须对 untrusted 输入保持线性时间、正确拒绝加密文档并避免静默丢弃合法正文流。
- 同组: BUG-1016, BUG-1018, BUG-1019, BUG-1027
- 不并组: round6-ooxml-zip-ingest / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: PDF bfrange with repeated unclosed brackets stays linear
- 必须保持：正常闭合的 array/range 形式 `bfrange` 映射结果不变，重叠区间仍为线性。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/run/round2-parser-budgets.e2e.ts :: PDF bfrange with repeated unclosed brackets stays linear` 失败（见 `pnpm backlog:prove-red BUG-1016-pdf-bfrange-unclosed-bracket-redos`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1016-pdf-bfrange-unclosed-bracket-redos`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/ingest-pdf.ts a/packages/bizsim-pack/src/lib/ingest-pdf.ts
index 9f264e4f..dcffdb57 100644
--- b/packages/bizsim-pack/src/lib/ingest-pdf.ts
+++ a/packages/bizsim-pack/src/lib/ingest-pdf.ts
@@ -57,7 +57,6 @@ interface PdfTextState {
   lastRunFontSize: number
   lastRunWidth: number
   actualTextDepth: number
-  readonly actualTextFallbackParts: string[]
 }
 
 function newPdfBudget(): ParseBudget {
@@ -386,13 +385,13 @@ function parsePdfObjects(buf: Buffer, budget: ParseBudget): {
     budget.chargeSteps()
     const id = Number.parseInt(match[1] ?? '0', 10)
     const start = match.index + match[0].length
-    const endIdx = nextOccurrence(endObjs, start)
-    const objEnd = endIdx >= 0 ? endIdx : latin.length
-    const body = latin.slice(start, objEnd)
-    const streamAt = findPdfStreamKeyword(body, budget)
-    if (streamAt >= 0) {
-      const dict = body.slice(0, streamAt)
-      const eol = body[streamAt + 6] === '\r' && body[streamAt + 7] === '\n' ? 2 : 1
+    const windowEnd = Math.min(latin.length, start + 4096)
+    const head = latin.slice(start, windowEnd)
+    const streamAt = findPdfStreamKeyword(head)
+    const earlyEndObj = head.indexOf('endobj')
+    if (streamAt >= 0 && (earlyEndObj < 0 || streamAt < earlyEndObj)) {
+      const dict = head.slice(0, streamAt)
+      const eol = head[streamAt + 6] === '\r' && head[streamAt + 7] === '\n' ? 2 : 1
       const streamStart = start + streamAt + 6 + eol
       const declaredLen = resolveStreamLength(dict, intObjects)
       const { streamEnd, nextObjPos } = resolveStreamBounds(buf, streamStart, declaredLen, endStreams, endObjs)
@@ -415,17 +414,17 @@ function parsePdfObjects(buf: Buffer, budget: ParseBudget): {
       if (nextObjPos > start) objRe.lastIndex = nextObjPos
       continue
     }
+    const endIdx = nextOccurrence(endObjs, start)
     if (endIdx < 0) break
-    objects.set(id, { id, dict: body, stream: null })
+    objects.set(id, { id, dict: latin.slice(start, endIdx), stream: null })
     objRe.lastIndex = endIdx + 6
   }
   unpackObjectStreams(objects, budget)
   return { objects, streamRanges }
 }
 
-function findPdfStreamKeyword(head: string, budget?: ParseBudget): number {
+function findPdfStreamKeyword(head: string): number {
   for (let i = 0; i < head.length; i += 1) {
-    if (budget && (i & 1023) === 0) budget.chargeSteps()
     if (head[i] === '(') {
       i = readBalancedLiteral(head, i).end - 1
       continue
@@ -438,12 +437,7 @@ function findPdfStreamKeyword(head: string, budget?: ParseBudget): number {
   return -1
 }
 
-function decodePdfNameHexEscapes(text: string): string {
-  if (!text.includes('#')) return text
-  return text.replace(/#([0-9a-fA-F]{2})/g, (_m, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
-}
-
-const ENCRYPT_ENTRY_RE = /\/Encrypt(?:\s+(?:\d+\s+\d+\s+R|<<)|<<)/
+const ENCRYPT_ENTRY_RE = /\/Encrypt\s+(?:\d+\s+\d+\s+R|<<)/
 
 function hasEncryptedTrailerOrDict(
   latin: string,
@@ -453,8 +447,9 @@ function hasEncryptedTrailerOrDict(
 ): boolean {
   for (const obj of objects.values()) {
     budget.chargeSteps()
-    if (ENCRYPT_ENTRY_RE.test(decodePdfNameHexEscapes(obj.dict))) return true
+    if (ENCRYPT_ENTRY_RE.test(obj.dict)) return true
   }
+  if (!latin.includes('/Encrypt')) return false
   const merged = mergeStreamRanges(streamRanges)
   const trailerRe = /\btrailer\b/g
   let m: RegExpExecArray | null
@@ -463,14 +458,14 @@ function hasEncryptedTrailerOrDict(
     const pos = m.index
     if (insideStreamRange(merged, pos)) continue
     // Only a dict that starts within 64 chars counts (offset 63 is the last
-    // accepted start — pinned by round2-parser-budgets.e2e.ts / BUG-933).
-    // Still decode PDF `#XX` name escapes and match `/Encrypt<<` without space (BUG-1018).
+    // accepted start, so the lookahead includes it). The dict read is bounded
+    // and skipped unless `/Encrypt` appears in the window, so unterminated `<<`
+    // tokens cannot force 4 KiB character scans per trailer token.
     const dictAt = latin.slice(pos, pos + 65).indexOf('<<')
     if (dictAt >= 0 && dictAt < 64) {
       const dictWindow = latin.slice(pos + dictAt, pos + dictAt + MAX_TRAILER_DICT_CHARS)
-      const normalizedWindow = decodePdfNameHexEscapes(dictWindow)
-      if (!ENCRYPT_ENTRY_RE.test(normalizedWindow)) continue
-      const dict = decodePdfNameHexEscapes(readBalancedDict(dictWindow, 0).text)
+      if (!ENCRYPT_ENTRY_RE.test(dictWindow)) continue
+      const dict = readBalancedDict(dictWindow, 0).text
       if (ENCRYPT_ENTRY_RE.test(dict)) return true
     }
   }
@@ -665,47 +660,24 @@ function parseToUnicodeCMap(text: string, budget: ParseBudget): FontCMap | null
     }
   }
   for (const body of cmapBlocks(text, 'beginbfrange', 'endbfrange')) {
-    let cursor = 0
-    while (cursor < body.length) {
-      budget.chargeSteps()
-      const pairRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*/y
-      pairRe.lastIndex = cursor
-      const openIdx = body.indexOf('<', cursor)
-      if (openIdx < 0) break
-      pairRe.lastIndex = openIdx
-      const m = pairRe.exec(body)
-      if (!m) {
-        cursor = openIdx + 1
-        continue
-      }
+    const rangeRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:\[([\s\S]*?)\]|<([0-9a-fA-F]+)>)/g
+    for (const m of body.matchAll(rangeRe)) {
       const startHex = m[1] ?? ''
       const endHex = m[2] ?? ''
       const start = Number.parseInt(startHex, 16)
       const end = Number.parseInt(endHex, 16)
       const width = startHex.length
-      const after = pairRe.lastIndex
-      const ch = body[after]
-      if (ch === '[') {
-        const closeIdx = body.indexOf(']', after + 1)
-        if (closeIdx < 0) break
-        const inner = body.slice(after + 1, closeIdx)
-        const targets = [...inner.matchAll(/<([0-9a-fA-F]+)>/g)].map(t => t[1] ?? '')
+      if (m[3] !== undefined) {
+        const targets = [...m[3].matchAll(/<([0-9a-fA-F]+)>/g)].map(t => t[1] ?? '')
         for (let i = 0; i < targets.length; i += 1) {
           record((start + i).toString(16).padStart(width, '0'), targets[i] ?? '')
         }
-        cursor = closeIdx + 1
-      } else if (ch === '<') {
-        const closeIdx = body.indexOf('>', after + 1)
-        if (closeIdx < 0) break
-        const targetHex = body.slice(after + 1, closeIdx)
-        if (/^[0-9a-fA-F]+$/.test(targetHex) && end >= start) {
+      } else if (m[4] !== undefined) {
+        if (end >= start) {
           budget.chargeSteps()
           keyLengths.add(width)
-          ranges.push({ min: start, max: end, width, target: targetHex, order: ranges.length })
+          ranges.push({ min: start, max: end, width, target: m[4], order: ranges.length })
         }
-        cursor = closeIdx + 1
-      } else {
-        cursor = after
       }
     }
   }
@@ -1129,10 +1101,7 @@ function applyTextOperator(op: string, state: PdfTextState): void {
   } else if (op === 'BDC' || op === 'BMC') {
     if (state.actualTextDepth > 0) state.actualTextDepth += 1
   } else if (op === 'EMC') {
-    if (state.actualTextDepth > 0) {
-      state.actualTextDepth -= 1
-      if (state.actualTextDepth === 0) state.actualTextFallbackParts.length = 0
-    }
+    if (state.actualTextDepth > 0) state.actualTextDepth -= 1
   }
   state.numStack.length = 0
 }
@@ -1147,17 +1116,13 @@ function consumeSingleTextOperator(
   const op = /^\s*(Tj|'|")/.exec(block.slice(next))
   if (op) {
     next += op[0].length
-    if (op[1] === '\'' || op[1] === '"') {
-      if (state.actualTextDepth === 0) {
+    if (state.actualTextDepth === 0) {
+      if (op[1] === '\'' || op[1] === '"') {
         state.blockParts.push('\n')
         state.lastRunWidth = 0
-      } else {
-        state.actualTextFallbackParts.push('\n')
       }
+      appendEmittedText(state, decode())
     }
-    const text = decode()
-    if (state.actualTextDepth === 0) appendEmittedText(state, text)
-    else if (text) state.actualTextFallbackParts.push(text)
   }
   state.numStack.length = 0
   return next
@@ -1181,13 +1146,7 @@ function consumeTextOperand(block: string, i: number, state: PdfTextState, activ
   let next = close + 1
   const tjOp = /^\s*TJ\b/.exec(block.slice(next))
   if (tjOp) next += tjOp[0].length
-  if (state.actualTextDepth === 0) {
-    decodeTjArray(arrBody, activeCMap, state)
-  } else {
-    const tmp = freshTextState(state.budget)
-    decodeTjArray(arrBody, activeCMap, tmp)
-    for (const part of tmp.blockParts) state.actualTextFallbackParts.push(part)
-  }
+  if (state.actualTextDepth === 0) decodeTjArray(arrBody, activeCMap, state)
   state.numStack.length = 0
   return next
 }
@@ -1203,7 +1162,6 @@ function freshTextState(budget: ParseBudget): PdfTextState {
     lastRunFontSize: 12,
     lastRunWidth: 0,
     actualTextDepth: 0,
-    actualTextFallbackParts: [],
   }
 }
 
@@ -1258,7 +1216,6 @@ function consumeInlineDictBdc(content: string, i: number, state: PdfTextState):
       if (actual) {
         appendEmittedText(state, actual)
         state.actualTextDepth = 1
-        state.actualTextFallbackParts.length = 0
       }
     }
   }
@@ -1321,10 +1278,6 @@ function extractTextFromContentStream(content: string, fontCMaps: ReadonlyMap<st
     if (opToken) {
       i += opToken[0].length
       if (opToken[0] === 'ET') {
-        if (state.actualTextDepth > 0 && state.actualTextFallbackParts.length > 0) {
-          for (const part of state.actualTextFallbackParts) state.blockParts.push(part)
-          state.actualTextFallbackParts.length = 0
-        }
         const joined = state.blockParts.join('').trim()
         if (joined) chunks.push(joined)
         inText = false
@@ -1365,23 +1318,13 @@ export function extractPdfText(buf: Buffer): PdfExtractionResult {
   const pageObjs = [...objects.values()].filter(obj => /\/Type\s*\/Page\b(?!s)/.test(obj.dict))
   const pageCount = Math.max(1, pageObjs.length, (latin.match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length)
   const { byObjId, cmapByStreamId, byFontName } = buildFontCMapIndex(objects, budget)
-  const toUnicodeStreamIds = new Set<number>(cmapByStreamId.keys())
-  for (const obj of objects.values()) {
-    const toUni = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(obj.dict)
-    if (toUni?.[1]) toUnicodeStreamIds.add(Number.parseInt(toUni[1], 10))
-  }
-  const pageContentIds = new Set<number>()
-  for (const page of pageObjs) {
-    for (const cid of resolvePageContentIds(page.dict)) pageContentIds.add(cid)
-  }
 
   const pieces: string[] = []
   const visitedStreams = new Set<number>()
   const extractStreamObj = (obj: PdfObject | undefined, cmaps: ReadonlyMap<string, FontCMap>): void => {
     if (!obj?.stream) return
-    if (toUnicodeStreamIds.has(obj.id) && !pageContentIds.has(obj.id)) return
     const raw = obj.stream.toString('latin1')
-    if (!pageContentIds.has(obj.id) && /\b(?:begincmap|beginbfchar|beginbfrange)\b/.test(raw) && !/\bBT\b/.test(raw)) return
+    if (raw.includes('begincmap') || raw.includes('beginbfchar')) return
     if (!/\bBT\b/.test(raw)) return
     const extracted = extractTextFromContentStream(raw, cmaps, budget)
     if (extracted) pieces.push(extracted)
```

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts`（`parseToUnicodeCMap`）
- `tests/lib/run/round2-parser-budgets.e2e.ts`
- 本轮来源：Round 6 Lane D（parser fuzzing）。
