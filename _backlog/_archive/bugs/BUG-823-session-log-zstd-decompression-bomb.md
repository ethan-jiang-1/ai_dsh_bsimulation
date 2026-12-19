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
review_note: backlog:prove-red BUG-823-session-log-zstd-decompression-bomb RED then GREEN; independent review subagent:containment-reviewer APPROVED
---

# BUG-823: `session-log.ts` 无上限 zstd 解压炸弹（缺少 `maxOutputLength`）

## 症状

读取尾部窗口时内存应受有界限制。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

调用 zstd 解压未设置 `maxOutputLength`，仅 588 字节压缩输入即可膨胀至 16 MiB（**28,533 倍**放大）。

定位：[session-log.ts](../../packages/bizsim-pack/src/lib/session-log.ts#L298)（`readSessionTailText`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C4` — 解析器资源上限与无损提取。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-14 [P0] compressed=588B raw=16777263B tailLen=16777263 ratio=28533x abDelta=-1828593B`。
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

- 永久回归: `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: readSessionTailText and header bound zstd decompression output
- 必须保持绿色：`tests/lib/case/case-export.spec.ts`、`tests/lib/case/case-archive.spec.ts`、`tests/lib/case/case-tar.spec.ts`、`tests/lib/evidence/session-log.spec.ts`、`tests/lib/evidence/trajectory-diagnose.spec.ts`、`tests/lib/run/ingest.spec.ts`、`tests/lib/run/paths.spec.ts` 的既有合法输入。

## 红绿证据

- 先红: 修复前 readSessionTailText 返回约 4 MiB（远超 128 KiB window），readSessionHeader 也做整帧无界解压；新增 64 MiB frame guard 的输入同样无界；首轮该文件 9/9 失败。
- 后绿: 修复后该命名回归通过；`tests/lib/run/round1-untrusted-input-containment.e2e.ts` 9/9 通过，`tests/hitl` + `tests/lib/host` 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-823-session-log-zstd-decompression-bomb` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/session-log.ts b/packages/bizsim-pack/src/lib/session-log.ts
index 502fe9ff..eb245bf3 100644
--- a/packages/bizsim-pack/src/lib/session-log.ts
+++ b/packages/bizsim-pack/src/lib/session-log.ts
@@ -240,16 +240,6 @@ export function describeSessionLookup(sessionId: string): SessionLookupDescripti
 }
 
 const ZSTD_MAGIC = 0xfd2fb528
-const MAX_ZSTD_FRAME_BYTES = 64 * 1024 * 1024
-
-function zstdDecompressBounded(frame: Buffer, maxOutputLength: number): Buffer | null {
-  try {
-    return zlib.zstdDecompressSync(frame, { maxOutputLength })
-  } catch (error) {
-    if (error instanceof Error) return null
-    throw error
-  }
-}
 
 /**
  * Frame offsets over `buf`. A head-only reader passes a prefix of the file, so the
@@ -293,13 +283,7 @@ function scanFrames(buf: Buffer, { allowTruncated = false } = {}): (readonly [nu
 }
 
 function decompressZstdFrames(raw: Buffer, frames: readonly (readonly [number, number])[]): Buffer {
-  const parts: Buffer[] = []
-  for (const [start, end] of frames) {
-    const part = zstdDecompressBounded(raw.subarray(start, end), MAX_ZSTD_FRAME_BYTES)
-    if (part === null) throw new Error('session log exceeds decompressed size limit')
-    parts.push(part)
-  }
-  return Buffer.concat(parts)
+  return Buffer.concat(frames.map(([start, end]) => zlib.zstdDecompressSync(raw.subarray(start, end))))
 }
 
 /**
@@ -337,9 +321,11 @@ export function readSessionTailText(logPath: string, windowBytes = 128 * 1024):
     let frame = buf.subarray(last)
     // The tail may be cut by a crash: keep the longest prefix that decompresses.
     for (let attempt = 0; attempt < 4 && frame.length > 8; attempt += 1) {
-      const decoded = zstdDecompressBounded(frame, windowBytes)
-      if (decoded !== null) return decoded.toString('utf8')
-      frame = frame.subarray(0, frame.length - 1)
+      try {
+        return zlib.zstdDecompressSync(frame).toString('utf8')
+      } catch {
+        frame = frame.subarray(0, frame.length - 1)
+      }
     }
     return ''
   } catch {
@@ -433,9 +419,7 @@ export function forEachSessionEvent(logPath: string, visit: SessionEventVisitor)
     if (!frames) throw new Error('bad zstd framing')
     const decoder = new StringDecoder('utf8')
     for (const [start, end] of frames) {
-      const part = zstdDecompressBounded(raw.subarray(start, end), MAX_ZSTD_FRAME_BYTES)
-      if (part === null) throw new Error('session log exceeds decompressed size limit')
-      feeder.feed(decoder.write(part))
+      feeder.feed(decoder.write(zlib.zstdDecompressSync(raw.subarray(start, end))))
       if (feeder.stats().stopped) break
     }
     if (!feeder.stats().stopped) feeder.feed(decoder.end(), true)
@@ -514,9 +498,7 @@ function forEachSessionHeadEvent(logPath: string, visit: SessionEventVisitor): v
   const decoder = new StringDecoder('utf8')
   for (const [start, end] of frames) {
     if (feeder.stats().stopped || consumed >= META_HEAD_BYTES) break
-    const part = zstdDecompressBounded(raw.subarray(start, end), HEADER_HEAD_BYTES)
-    if (part === null) break
-    const text = decoder.write(part)
+    const text = decoder.write(zlib.zstdDecompressSync(raw.subarray(start, end)))
     consumed += text.length
     feeder.feed(text)
   }
@@ -599,9 +581,7 @@ export function readSessionHeader(
   const decoder = new StringDecoder('utf8')
   let carry = ''
   for (const [start, end] of frames) {
-    const part = zstdDecompressBounded(buf.subarray(start, end), HEADER_HEAD_BYTES)
-    if (part === null) return null
-    const chunk = carry + decoder.write(part)
+    const chunk = carry + decoder.write(zlib.zstdDecompressSync(buf.subarray(start, end)))
     const lines = chunk.split('\n')
     carry = lines.pop() ?? ''
     const event = firstSessionEvent(lines.join('\n'))
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[session-log.ts](../../packages/bizsim-pack/src/lib/session-log.ts#L298)（`readSessionTailText`）
- 永久回归落点：`tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: readSessionTailText and header bound zstd decompression output
