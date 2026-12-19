---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-bounded-untrusted-parsing
family: bounded-untrusted-parsing
review: agent
reviewed: 2026-12-20
reviewer: subagent:containment-reviewer
review_note: backlog:prove-red BUG-824-pdf-cmap-bfrange-map-explosion RED then GREEN; independent review subagent:containment-reviewer APPROVED
---

# BUG-824: PDF CMap `beginbfrange` Map 爆炸与 `FlateDecode -> ASCII85Decode` 内存放大

## 症状

不可信 BP PDF 摄入必须在合理时间与内存上限内失败或截断。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

839 字节压缩 CMap 展开出 100×4097 = 409,700 个 Map 条目（仅需 ~4200 行即可冲破 V8 Map ~16.7M 上限崩溃）；`FlateDecode` 接 `ASCII85Decode` 2055 字节触发 99 MiB 堆增量。

定位：[ingest-pdf.ts](../../packages/bizsim-pack/src/lib/ingest-pdf.ts#L1019)（`extractPdfText`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C4` — 解析器资源上限与无损提取。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-15 [P0] cmapPdf=839B time=189.0ms heapDelta=25MiB (100x4097=409700 entries; 4200 lines -> >16.7M V8 Map crash); a85Pdf=2160B zComp=2055B a85HeapDelta=99MiB`。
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

- 永久回归: `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: PDF CMap ranges expand lazily and ASCII85 decoding stays memory-bounded
- 必须保持绿色：`tests/lib/case/case-export.spec.ts`、`tests/lib/case/case-archive.spec.ts`、`tests/lib/case/case-tar.spec.ts`、`tests/lib/evidence/session-log.spec.ts`、`tests/lib/evidence/trajectory-diagnose.spec.ts`、`tests/lib/run/ingest.spec.ts`、`tests/lib/run/paths.spec.ts` 的既有合法输入。

## 红绿证据

- 先红: 修复前 1000 条 bfrange 的 PDF 与 2 MiB ASCII85 PDF 在 --max-old-space-size=96 子进程中均 OOM（exit 134）；首轮该文件 9/9 失败。
- 后绿: 修复后该命名回归通过；`tests/lib/run/round1-untrusted-input-containment.e2e.ts` 9/9 通过，`tests/hitl` + `tests/lib/host` 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-824-pdf-cmap-bfrange-map-explosion` RED then GREEN（下方 reverse patch 只回退本卡修复）。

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
@@ -59,57 +51,33 @@ function decodeAsciiHex(data: Buffer): Buffer {
 
 function decodeAscii85(data: Buffer): Buffer {
   const src = data.toString('latin1').replace(/~>[\s\S]*$/, '').replace(/\s+/g, '')
-  let outLength = 0
-  let groupCount = 0
-  for (let i = 0; i < src.length; i += 1) {
-    const ch = src[i] ?? ''
-    if (ch === 'z' && groupCount === 0) {
-      outLength += 4
-      continue
-    }
-    const val = ch.charCodeAt(0) - 33
-    if (val < 0 || val > 84) continue
-    groupCount += 1
-    if (groupCount === 5) {
-      outLength += 4
-      groupCount = 0
-    }
-  }
-  if (groupCount > 1) outLength += groupCount - 1
-  if (outLength > MAX_PDF_STREAM_BYTES) {
-    throw Object.assign(new Error('PDF ASCII85 stream exceeds decompressed size limit'), { code: 'corrupt_pdf' })
-  }
-  const out = Buffer.allocUnsafe(outLength)
-  let pos = 0
-  groupCount = 0
-  let n = 0
+  const out: number[] = []
+  let group: number[] = []
   for (let i = 0; i < src.length; i += 1) {
     const ch = src[i] ?? ''
-    if (ch === 'z' && groupCount === 0) {
-      out.fill(0, pos, pos + 4)
-      pos += 4
+    if (ch === 'z' && group.length === 0) {
+      out.push(0, 0, 0, 0)
       continue
     }
     const val = ch.charCodeAt(0) - 33
     if (val < 0 || val > 84) continue
-    n = n * 85 + val
-    groupCount += 1
-    if (groupCount === 5) {
-      out.writeUInt32BE(n >>> 0, pos)
-      pos += 4
-      n = 0
-      groupCount = 0
+    group.push(val)
+    if (group.length === 5) {
+      let n = 0
+      for (const v of group) n = n * 85 + v
+      out.push((n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff)
+      group = []
     }
   }
-  if (groupCount > 1) {
-    const count = groupCount
-    for (let i = count; i < 5; i += 1) n = n * 85 + 84
-    const tail = Buffer.alloc(4)
-    tail.writeUInt32BE(n >>> 0)
-    tail.copy(out, pos, 0, count - 1)
-    pos += count - 1
+  if (group.length > 1) {
+    const count = group.length
+    while (group.length < 5) group.push(84)
+    let n = 0
+    for (const v of group) n = n * 85 + v
+    const bytes = [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]
+    out.push(...bytes.slice(0, count - 1))
   }
-  return out.subarray(0, pos)
+  return Buffer.from(out)
 }
 
 function paethPredictor(a: number, b: number, c: number): number {
@@ -208,9 +176,6 @@ function decompressStream(raw: Buffer, dictStr: string, rawObjects: ReadonlyMap<
       }
       data = applyDecodeParms(data, dictStr, rawObjects)
     }
-    if (data.length > MAX_PDF_STREAM_BYTES) {
-      throw Object.assign(new Error('PDF stream exceeds decompressed size limit'), { code: 'corrupt_pdf' })
-    }
   }
   return data
 }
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
- 永久回归落点：`tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: PDF CMap ranges expand lazily and ASCII85 decoding stays memory-bounded
