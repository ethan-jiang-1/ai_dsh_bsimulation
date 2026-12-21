---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-864-session-tail-frame-over-window RED then GREEN
---

# BUG-864: readSessionTailText returns empty for a valid frame larger than the 128 KiB window

## 症状

会话日志最后一个 zstd frame 解压后约 200 KiB（压缩后 180 B）时，`readSessionTailText` 返回 `''`；同日志 50 KiB 帧返回 51,313 字符。`tailWorkingDirectory()` 变 null，`findWorkspaceSessions` 回退到 head 的 cwd，丢掉「head 指向别的 run、tail 才指向本 run」的会话，`bsim trace --orphans` 漏报。把窗口放大到 1 MiB 后恢复正确。

## 根因

BUG-823 把 `windowBytes`（128 KiB）直接作为 `zstdDecompressSync` 的 `maxOutputLength`。DSH 一个 frame 是一次 durable event batch，单个大 tool result 可超过窗口；该帧解压抛错后重试循环把压缩字节裁掉 4×，最后返回空串。契约要求「the last committed lines … the last whole zstd frame」——超窗口的合法帧必须仍可得到其最后提交行（或至少正确的 cwd 判定），而不是当作无尾部。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-05-session-tail-frame-window.ts`

```text
last frame ~50KiB:  tail len 51313  hasMove true
last frame ~200KiB: tail len 0      hasMove false   (1MiB window -> true)
```

## 本该红的检查

Round 1 回归用 4 MiB 单帧断言 `tail.length <= 128*1024`，把 `''` 固化成了预期；没有「合法帧大于窗口仍返回最后提交行」的用例。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: `a valid zstd frame larger than the tail window still yields its last committed lines`
- 必须保持：单帧炸弹仍被拒绝；尾部窗口内存有界。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a valid zstd frame larger than the tail window still yields its last committed lines" tests/lib/run/round2-parser-budgets.e2e.ts` -> AssertionError: a valid over-window frame must not read as an empty tail
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-864-session-tail-frame-over-window` -> RED then GREEN（反向补丁见下）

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

- `packages/bizsim-pack/src/lib/session-log.ts`（`readSessionTailText` / `forEachSessionEvent`）
- `packages/bizsim-pack/src/lib/trace.ts`（`tailWorkingDirectory` / `findWorkspaceSessions`）
- 契约：`openspec/specs/run/evidence/spec.md` · `trace.ts`「The last committed working directory decides」
