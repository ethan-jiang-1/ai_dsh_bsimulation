---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-bounded-untrusted-parsing
family: bounded-untrusted-parsing
review: agent
reviewed: 2026-12-20
reviewer: subagent:containment-reviewer
review_note: backlog:prove-red BUG-827-pdf-silent-text-loss-cjk-utf16 RED then GREEN; independent review subagent:containment-reviewer APPROVED
---

# BUG-827: `ingest-pdf.ts` 静默丢内容与 CJK / UTF-16BE 编码损坏

## 症状

有效 PDF 商业计划书不得静默误判为扫描件或损坏中文/多码元字符。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

非锚定 `stream\n` 误匹配 Info 字典中的 `"Revenue stream\nAnalysis"` 吞没正文返回 `scanned_pdf(0ch)`；CJK `beginbfrange` 在 4096 处截断导致丢字；多码元 UTF-16BE 目标 `<00414E00>` 被错误解码为 `"AN"` 而非 `"A一"`。

定位：[ingest-pdf.ts](../../packages/bizsim-pack/src/lib/ingest-pdf.ts#L1019)（`extractPdfText`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C4` — 解析器资源上限与无损提取。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-18 [P1] swallow=scanned_pdf(0ch) cjk="一利产品客" vs "一市户融资盈利营收产品客" uni16="AN"(expected "A一")`。
```

## 本该红的检查

- 现有 ingest / session-log / ooxml / pdf 测试只覆盖正常样本，缺 `maxOutputLength`、资源放大或畸形编码的预算断言；旧实现能正常跑完，未变红。
- 修就绪时须先在建议泳道（`tests/lib/run/ingest-pdf.e2e.ts / tests/lib/run/ingest-ooxml.e2e.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Untrusted documents, archives, and session logs are decoded through bounded readers: output stays within the parser budget, never amplifies unbounded, and well-formed text is preserved.
- 同组: BUG-823-session-log-zstd-decompression-bomb, BUG-824-pdf-cmap-bfrange-map-explosion, BUG-825-ooxml-pdf-algorithmic-dos, BUG-826-export-zip-diagnose-bomb-and-prototype, BUG-827-pdf-silent-text-loss-cjk-utf16, BUG-828-ooxml-namespace-cdata-nul-poison
- 不并组: BUG-821, BUG-822, BUG-829（untrusted-case-containment）
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: PDF extraction keeps CJK ranges, UTF-16 targets, and a literal stream title
- 必须保持绿色：`tests/lib/case/case-export.spec.ts`、`tests/lib/case/case-archive.spec.ts`、`tests/lib/case/case-tar.spec.ts`、`tests/lib/evidence/session-log.spec.ts`、`tests/lib/evidence/trajectory-diagnose.spec.ts`、`tests/lib/run/ingest.spec.ts`、`tests/lib/run/paths.spec.ts` 的既有合法输入。

## 红绿证据

- 先红: 修复前含 "Revenue stream\nAnalysis" title 的 PDF 返回 scanned_pdf、CJK bfrange 只保留前 4097 项、UTF-16 目标解码为 "AN"；首轮该文件 9/9 失败。
- 后绿: 修复后该命名回归通过；`tests/lib/run/round1-untrusted-input-containment.e2e.ts` 9/9 通过，`tests/hitl` + `tests/lib/host` 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-827-pdf-silent-text-loss-cjk-utf16` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/ingest-pdf.ts b/packages/bizsim-pack/src/lib/ingest-pdf.ts
index 933def3b..873e1c3d 100644
--- a/packages/bizsim-pack/src/lib/ingest-pdf.ts
+++ b/packages/bizsim-pack/src/lib/ingest-pdf.ts
@@ -20,19 +20,11 @@ interface CMapRange {
 
 interface FontCMap {
   readonly map: ReadonlyMap<string, string>
-  readonly ranges: readonly CMapRangeMapping[]
   readonly keyLengths: readonly number[]
   readonly minKeyLength: number
   readonly codespaceRanges: readonly CMapRange[]
 }
 
-interface CMapRangeMapping {
-  readonly min: number
-  readonly max: number
-  readonly width: number
-  readonly target: string
-}
-
 interface PdfTextState {
   readonly blockParts: string[]
   readonly numStack: number[]
@@ -332,12 +291,11 @@ function parsePdfObjects(buf: Buffer): {
     const start = match.index + match[0].length
     const windowEnd = Math.min(latin.length, start + 4096)
     const head = latin.slice(start, windowEnd)
-    const streamAt = findPdfStreamKeyword(head)
+    const streamMatch = /stream(?:\r\n|\n|\r)/.exec(head)
     const earlyEndObj = head.indexOf('endobj')
-    if (streamAt >= 0 && (earlyEndObj < 0 || streamAt < earlyEndObj)) {
-      const dict = head.slice(0, streamAt)
-      const eol = head[streamAt + 6] === '\r' && head[streamAt + 7] === '\n' ? 2 : 1
-      const streamStart = start + streamAt + 6 + eol
+    if (streamMatch && (earlyEndObj < 0 || streamMatch.index < earlyEndObj)) {
+      const dict = head.slice(0, streamMatch.index)
+      const streamStart = start + streamMatch.index + streamMatch[0].length
       const declaredLen = resolveStreamLength(dict, intObjects)
       const { streamEnd, nextObjPos } = resolveStreamBounds(buf, latin, streamStart, declaredLen)
       let stream: Buffer | null = null
@@ -368,20 +326,6 @@ function parsePdfObjects(buf: Buffer): {
   return { objects, streamRanges }
 }
 
-function findPdfStreamKeyword(head: string): number {
-  for (let i = 0; i < head.length; i += 1) {
-    if (head[i] === '(') {
-      i = readBalancedLiteral(head, i).end - 1
-      continue
-    }
-    if (!head.startsWith('stream', i)) continue
-    if (i > 0 && /[A-Za-z0-9_]/.test(head[i - 1] ?? '')) continue
-    const next = head[i + 6] ?? ''
-    if (next === '\r' || next === '\n') return i
-  }
-  return -1
-}
-
 function hasEncryptedTrailerOrDict(
   latin: string,
   objects: ReadonlyMap<number, PdfObject>,
@@ -417,31 +361,8 @@ function hexToUtf16String(hex: string): string {
   return Buffer.from(padded, 'hex').toString('latin1')
 }
 
-function incrementCMapTarget(hex: string, delta: number): string {
-  if (hex === '') return hex
-  try {
-    return (BigInt(`0x${hex}`) + BigInt(delta)).toString(16).padStart(hex.length, '0')
-  } catch {
-    return hex
-  }
-}
-
-function lookupFontCMap(cmap: FontCMap, key: string): string | undefined {
-  const direct = cmap.map.get(key)
-  if (direct !== undefined) return direct
-  const code = Number.parseInt(key, 16)
-  if (!Number.isFinite(code)) return undefined
-  for (const range of cmap.ranges) {
-    if (key.length === range.width && code >= range.min && code <= range.max) {
-      return hexToUtf16String(incrementCMapTarget(range.target, code - range.min))
-    }
-  }
-  return undefined
-}
-
 function parseToUnicodeCMap(text: string): FontCMap | null {
   const map = new Map<string, string>()
-  const ranges: CMapRangeMapping[] = []
   const keyLengths = new Set<number>()
   const codespaceRanges: CMapRange[] = []
   const record = (codeHex: string, targetHex: string): void => {
@@ -479,18 +400,18 @@ function parseToUnicodeCMap(text: string): FontCMap | null {
           record((start + i).toString(16).padStart(width, '0'), targets[i] ?? '')
         }
       } else if (m[4] !== undefined) {
-        if (end >= start) {
-          keyLengths.add(width)
-          ranges.push({ min: start, max: end, width, target: m[4] })
+        let dst = Number.parseInt(m[4], 16)
+        const limit = Math.min(end, start + 4096)
+        for (let code = start; code <= limit; code += 1, dst += 1) {
+          record(code.toString(16).padStart(width, '0'), dst.toString(16).padStart(4, '0'))
         }
       }
     }
   }
-  if (map.size === 0 && ranges.length === 0) return null
+  if (map.size === 0) return null
   const sortedLengths = [...keyLengths].sort((a, b) => b - a)
   return {
     map,
-    ranges,
     keyLengths: sortedLengths,
     minKeyLength: sortedLengths[sortedLengths.length - 1] ?? 2,
     codespaceRanges,
@@ -681,7 +602,7 @@ function decodeHexPayload(hexRaw: string, cmap: FontCMap | null): string {
       let matched = false
       for (const len of cmap.keyLengths) {
         const chunk = hex.slice(i, i + len)
-        const mapped = chunk.length === len ? lookupFontCMap(cmap, chunk) : undefined
+        const mapped = chunk.length === len ? cmap.map.get(chunk) : undefined
         if (mapped !== undefined) {
           out += mapped
           i += len
@@ -737,7 +658,7 @@ function decodeLiteralString(raw: string, cmap: FontCMap | null): string {
       let out = ''
       for (const b of bytes) {
         const key = b.toString(16).padStart(2, '0').toUpperCase()
-        const mapped = lookupFontCMap(cmap, key)
+        const mapped = cmap.map.get(key)
         if (mapped !== undefined) {
           out += mapped
         } else if ((b >= 0x20 && b <= 0x7e) || b === 0x09 || b === 0x0a || b === 0x0d) {
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[ingest-pdf.ts](../../packages/bizsim-pack/src/lib/ingest-pdf.ts#L1019)（`extractPdfText`）
- 永久回归落点：`tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: PDF extraction keeps CJK ranges, UTF-16 targets, and a literal stream title
