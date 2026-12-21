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
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-860-zstd-multiframe-total-budget RED then GREEN
---

# BUG-860: zstd bound is per-frame only: concatenated frames decompress without a total budget

## 症状

一份 4 帧、5,196 字节的 zstd 会话日志经 `readSessionText` 解出 **167,772,160 字符**（约 160 MiB）并在约 0.2 s 内返回；`--max-old-space-size=128` 下进程 exit 134（OOM）。`forEachSessionEvent` 同样消费 4 个 40 MiB 帧（events 0, skipped 0）。Round 1 的「每个 untrusted 解码器有固定预算」只把单帧上限设为 64 MiB，没有任何跨帧总量上限。

## 根因

`session-log.ts` 的 `MAX_ZSTD_FRAME_BYTES = 64 MiB` 只作为每一帧 `zstdDecompressSync` 的 `maxOutputLength` 传入 `decompressZstdFrames()` / `forEachSessionEvent()`；N 个各 ≤64 MiB 的帧被逐帧全部解压并 `Buffer.concat`（或累积进 `carry`），总输出无上限。boundary: 单帧超限仍必须拒绝，合法多帧日志的完整内容必须保持可读。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-02-zstd-multiframe-total.ts 4`

```text
frames 4 compressedBytes 5196 expectedDecompressed 167772160
readSessionText chars 167772160 ms 183
node --max-old-space-size=128 ... 4  -> exit 134 (OOM)
```

## 本该红的检查

Round 1 回归只断言「单帧 >64 MiB 抛错」；没有「两帧 40 MiB 的总预算必须失败或截断」的聚合断言。缺的是跨帧总预算（aggregate budget）这一检查面。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: `concatenated zstd frames share one output budget`
- 必须保持：单帧超限拒绝、合法多帧的尾部窗口读取。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "concatenated zstd frames share one output budget" tests/lib/run/round2-parser-budgets.e2e.ts` -> Missing expected exception: four 40 MiB frames must share one aggregate budget
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-860-zstd-multiframe-total-budget` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/session-log.ts a/packages/bizsim-pack/src/lib/session-log.ts
index 1a5a0e98..210e36d9 100644
--- b/packages/bizsim-pack/src/lib/session-log.ts
+++ a/packages/bizsim-pack/src/lib/session-log.ts
@@ -241,8 +241,6 @@ export function describeSessionLookup(sessionId: string): SessionLookupDescripti
 
 const ZSTD_MAGIC = 0xfd2fb528
 const MAX_ZSTD_FRAME_BYTES = 64 * 1024 * 1024
-/** One log may not decompress past this total, no matter how many frames it holds. */
-const MAX_ZSTD_TOTAL_BYTES = 64 * 1024 * 1024
 
 function zstdDecompressBounded(frame: Buffer, maxOutputLength: number): Buffer | null {
   try {
@@ -253,15 +251,6 @@ function zstdDecompressBounded(frame: Buffer, maxOutputLength: number): Buffer |
   }
 }
 
-/** Decompress one frame under both the per-frame cap and the shared total budget. */
-function decompressFrameWithinBudget(raw: Buffer, start: number, end: number, total: number): Buffer {
-  const remaining = MAX_ZSTD_TOTAL_BYTES - total
-  if (remaining <= 0) throw new Error('session log exceeds decompressed size limit')
-  const part = zstdDecompressBounded(raw.subarray(start, end), Math.min(MAX_ZSTD_FRAME_BYTES, remaining))
-  if (part === null) throw new Error('session log exceeds decompressed size limit')
-  return part
-}
-
 /**
  * Frame offsets over `buf`. A head-only reader passes a prefix of the file, so the
  * last frame it holds may be cut in half: `allowTruncated` keeps the frames that are
@@ -305,10 +294,9 @@ function scanFrames(buf: Buffer, { allowTruncated = false } = {}): (readonly [nu
 
 function decompressZstdFrames(raw: Buffer, frames: readonly (readonly [number, number])[]): Buffer {
   const parts: Buffer[] = []
-  let total = 0
   for (const [start, end] of frames) {
-    const part = decompressFrameWithinBudget(raw, start, end, total)
-    total += part.length
+    const part = zstdDecompressBounded(raw.subarray(start, end), MAX_ZSTD_FRAME_BYTES)
+    if (part === null) throw new Error('session log exceeds decompressed size limit')
     parts.push(part)
   }
   return Buffer.concat(parts)
@@ -349,14 +337,8 @@ export function readSessionTailText(logPath: string, windowBytes = 128 * 1024):
     let frame = buf.subarray(last)
     // The tail may be cut by a crash: keep the longest prefix that decompresses.
     for (let attempt = 0; attempt < 4 && frame.length > 8; attempt += 1) {
-      // A frame is one durable event batch, so it may decompress larger than the
-      // tail window. Bound the decode by the frame ceiling, then keep only the
-      // last `windowBytes` of the committed text.
-      const decoded = zstdDecompressBounded(frame, MAX_ZSTD_FRAME_BYTES)
-      if (decoded !== null) {
-        const tail = decoded.length > windowBytes ? decoded.subarray(decoded.length - windowBytes) : decoded
-        return tail.toString('utf8')
-      }
+      const decoded = zstdDecompressBounded(frame, windowBytes)
+      if (decoded !== null) return decoded.toString('utf8')
       frame = frame.subarray(0, frame.length - 1)
     }
     return ''
@@ -450,10 +432,9 @@ export function forEachSessionEvent(logPath: string, visit: SessionEventVisitor)
     const frames = scanFrames(raw, { allowTruncated: true })
     if (!frames) throw new Error('bad zstd framing')
     const decoder = new StringDecoder('utf8')
-    let total = 0
     for (const [start, end] of frames) {
-      const part = decompressFrameWithinBudget(raw, start, end, total)
-      total += part.length
+      const part = zstdDecompressBounded(raw.subarray(start, end), MAX_ZSTD_FRAME_BYTES)
+      if (part === null) throw new Error('session log exceeds decompressed size limit')
       feeder.feed(decoder.write(part))
       if (feeder.stats().stopped) break
     }
```

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.ts`（`decompressZstdFrames` / `forEachSessionEvent` / `readSessionText` / `readSessionTailText`）
- 契约：`openspec/changes/archive/2026-12-20-bounded-untrusted-parsing/proposal.md`「每一个 untrusted input 解码器都有固定预算」
