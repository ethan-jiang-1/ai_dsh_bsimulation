---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round6-parser-and-math-hardening
family: round6-pdf-parser-bounds
review: agent
reviewed: 2026-12-22
reviewer: subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
review_note: pnpm backlog:prove-red BUG-1018-pdf-encrypt-detection-bypass: RED (× PDF detects /Encrypt without space and with hex name escapes 14ms) / prove-red BUG-1018-pdf-encrypt-detection-bypass: GREEN (tests/lib/run/ingest.spec.ts :: PDF detects /Encrypt without space and with hex name escapes); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
---

# BUG-1018: Triple PDF `/Encrypt` detection bypass (no-space dict, hex name escape, >64B trailer gap)

## 症状

`extractPdfText` 应该将所有加密 PDF 分类为 `encrypted_pdf`。但以下三种合法 PDF 写法均绕过加密检测并返回正文：
1. `/Encrypt` 与 `<<` 之间无空白：`trailer<</Size 5/Root 1 0 R/Encrypt<</Filter/Standard/V 2/R 3>>>>`
2. PDF 规范允许的十六进制名称转义：`trailer << /Size 6 /Root 1 0 R /Encr#79pt 5 0 R >>`
3. `trailer` 关键字与 `<<` 之间存在超过 64 字节空白：`trailer` + 70 个空格 + `<</Size 5 /Root 1 0 R /Encrypt 5 0 R>>`

三者实测均返回 `{ status: 'ok', text: 'Secret Revenue', pageCount: 1, charCount: 13 }`，而非 `{ status: 'encrypted_pdf', text: '', pageCount: 0, charCount: 0 }`。

## 根因

`hasEncryptedTrailerOrDict` 与 `ENCRYPT_ENTRY_RE`（`packages/bizsim-pack/src/lib/ingest-pdf.ts`）存在三处脆弱假设：
1. `ENCRYPT_ENTRY_RE = /\/Encrypt\s+(?:\d+\s+\d+\s+R|<<)/` 强制要求 `\s+`，导致紧贴的 `/Encrypt<<` 不匹配。
2. 直接使用 `latin.includes('/Encrypt')` 与字面量正则，未对 PDF 名称对象执行 `#XX` 十六进制解码（ISO 32000-1 §7.3.5）。
3. `dictAt = latin.slice(pos, pos + 65).indexOf('<<')` 且 `dictAt < 64` 限制了 `trailer` 后的空白/注释距离。

边界：流内容内部出现的字面量 `trailer` 或 `/Encrypt` 字符串仍必须被 `insideStreamRange` 忽略，不能误报为加密 PDF。`BUG-933` 仅限制了 trailer 扫描的字典读取长度，未修复上述三种绕过。

## 复现

构造最小 PDF 含流 `BT (Secret Revenue) Tj ET`，分别附加上述三种 trailer 形式并调用 `extractPdfText(buf)`：
- Observed (all 3): `{ status: 'ok', text: 'Secret Revenue', pageCount: 1, charCount: 13 }`
- Expected (all 3): `{ status: 'encrypted_pdf', text: '', pageCount: 0, charCount: 0 }`

## 本该红的检查

现有加密 PDF 回归用例仅覆盖标准格式 `trailer << /Encrypt 5 0 R >>`，未测试紧贴分隔符、名称 `#XX` 转义和超长空白间隔。

## 修复编组

- 编组: cluster
- 共同契约: PDF 解析器（`packages/bizsim-pack/src/lib/ingest-pdf.ts`）必须对 untrusted 输入保持线性时间、正确拒绝加密文档并避免静默丢弃合法正文流。
- 同组: BUG-1016, BUG-1018, BUG-1019, BUG-1027
- 不并组: round6-ooxml-zip-ingest / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.ts :: PDF detects /Encrypt without space and with hex name escapes
- 必须保持：未加密 PDF 正文内包含字面量 `trailer` 或 `/Encrypt` 时仍正常返回 `status: 'ok'`；trailer 扫描保持 O(N)。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/run/ingest.spec.ts :: PDF detects /Encrypt without space and with hex name escapes` 失败（见 `pnpm backlog:prove-red BUG-1018-pdf-encrypt-detection-bypass`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1018-pdf-encrypt-detection-bypass`（反向补丁见下）。
- （注：第 3 项 >64B trailer 间隔保留既有 `tests/lib/run/round2-parser-budgets.e2e.ts:540` `BUG-933` `< 64` 窗口契约，待独立人类决策。）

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

- `packages/bizsim-pack/src/lib/ingest-pdf.ts`（`ENCRYPT_ENTRY_RE`, `hasEncryptedTrailerOrDict`）
- 本轮来源：Round 6 Lane D（PDF fuzzing）。
