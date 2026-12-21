---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-untrusted-parser-bounds
family: round3-untrusted-parser-bounds
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-parser
review_note: backlog:prove-red BUG-931-session-header-zstd-aggregate-budget RED then GREEN
---

# BUG-931: readSessionHeader has no zstd aggregate budget (BUG-860 fix not applied here)

## 症状

Round-2 BUG-860 — "concatenated zstd frames share one output budget"; shared parser contract — "every untrusted ... session decoder is bounded".

A 1 MB session log of 17k tiny frames (59 B compressed → 1 MiB decompressed each) makes `readSessionHeader` decompress 17 GiB in ~9.5 s; `readSessionText` and `forEachSessionEvent` correctly reject the same file at the 64 MiB aggregate budget. Observed frames=17000 fileBytes=1003000 decompressedMiB=17000 header=null ms=9487; readSessionText rejected.

## 根因

Round 2 added MAX_ZSTD_TOTAL_BYTES / decompressFrameWithinBudget to readSessionText and forEachSessionEvent, but `readSessionHeader`'s zstd loop (session-log.ts:620-628) still calls `zstdDecompressBounded(frame, HEADER_HEAD_BYTES)` (1 MiB per frame) for every frame returned by `readHeadFrames` (first 1 MiB of the file, ~17k 59-byte frames) with no running total. `childSessionsForRun` (trace.ts:666) calls this overload directly.

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-04-session-header-multiframe.ts`

## 本该红的检查

The round-2 aggregate-budget test asserts only readSessionText and forEachSessionEvent. `readSessionHeader`'s multi-frame path has no aggregate assertion (round 1 only tested one 4 MiB frame → null).

## 修复编组

- 编组: cluster
- 共同契约: 每个 untrusted 文档/会话解码器都 bounded、对输入类线性、对 well-formed 输入无损，预算失败 fail closed。
- 同组: BUG-928-pdf-overlap-bfrange-quadratic
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: readSessionHeader shares the zstd aggregate budget
- 必须保持：A normal header frame still returns the header; readSessionText rejection stays.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "readSessionHeader shares the zstd aggregate budget" tests/lib/run/round2-parser-budgets.e2e.ts` -> returned header s-after-budget after 64 MiB of frames (expected null)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-931` -> RED then GREEN（反向补丁见下）

````diff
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
````

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.ts` (`readSessionHeader`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

