---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-parser-and-math-hardening
family: round6-session-trace-fidelity
review: agent
reviewed: 2026-12-22
reviewer: subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
review_note: pnpm backlog:prove-red BUG-1031-session-tail-zstd-magic-collision: RED (× readSessionTailText skips false ZSTD_MAGIC collisions inside frame payload 16ms) / prove-red BUG-1031-session-tail-zstd-magic-collision: GREEN (tests/lib/evidence/session-log.spec.ts :: readSessionTailText skips false ZSTD_MAGIC collisions inside frame payload); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
---

# BUG-1031: `readSessionTailText` zstd `lastFrameStart` false-matches `ZSTD_MAGIC` inside frame payload

## 症状

对于完全合法的 `.jsonl.zstd` 日志文件，只要最后一帧载荷 bytes 中恰好出现 `0x28 0xb5 0x2f 0xfd`（`ZSTD_MAGIC` 小端序），`forEachSessionEvent` 可以正常解析完整事件，但 `readSessionTailText` 静默返回空字符串 `""`，导致 `findWorkspaceSessions` 丢失尾部 `workspace-root/change` 绑定信息。

## 根因

`lastFrameStart`（`packages/bizsim-pack/src/lib/session-log.ts`）直接从尾部窗口反向扫描裸字节匹配 `ZSTD_MAGIC`，未验证帧边界与块结构，误将载荷内的魔数序列当作新帧起点，随后 4 次截断解压尝试全部失败并返回 `""`。

边界：真正多帧压缩且最后一帧大于初始窗口的场景（`BUG-932`）必须保持可读；常规截断尾部容错不变。

## 复现

构造一个合法单段 raw zstd 帧（`blockType=0`，`lastBlock=1`），载荷为：
`'{"type":"workspace-root/change","data":{"cwd":"/tmp/ws/runs/case-a"}}\n'` + `[0x28, 0xb5, 0x2f, 0xfd, 0x01, 0x02, 0x03, 0x04]` + `'\n'`。
写入 `magic-collision.v4.jsonl.zstd` 后同时调用 `forEachSessionEvent` 与 `readSessionTailText`：
- Observed: `fullRead events= 1`, `readSessionTailText= ""`
- Expected: `readSessionTailText` 正确识别真实帧头并解压返回尾部文本（含 `workspace-root/change`）。

## 本该红的检查

`BUG-932` 回归测试只构造了普通压缩文本帧，未覆盖载荷内出现 `ZSTD_MAGIC` 字节碰撞的回退继续查找/帧校验路径。

## 修复编组

- 编组: cluster
- 共同契约: 会话日志、trace 与轨迹诊断（`session-log.ts`、`trace.ts`、`trajectory-diagnose.ts`）必须容错解析边界输入、一致统计错误与时间指标，不得静默丢弃子会话故障。
- 同组: BUG-1020, BUG-1030, BUG-1031, BUG-1032, BUG-1033
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-whatif-math-parity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/evidence/session-log.spec.ts :: readSessionTailText skips false ZSTD_MAGIC collisions inside frame payload
- 必须保持：大压缩帧窗口扩容与尾部半帧容错（`BUG-932`）继续通过。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/evidence/session-log.spec.ts :: readSessionTailText skips false ZSTD_MAGIC collisions inside frame payload` 失败（见 `pnpm backlog:prove-red BUG-1031-session-tail-zstd-magic-collision`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1031-session-tail-zstd-magic-collision`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/session-log.ts a/packages/bizsim-pack/src/lib/session-log.ts
index 1b9e54b5..a5c57314 100644
--- b/packages/bizsim-pack/src/lib/session-log.ts
+++ a/packages/bizsim-pack/src/lib/session-log.ts
@@ -368,8 +368,8 @@ export function readSessionTailText(logPath: string, windowBytes = 128 * 1024):
     let length = Math.min(windowBytes, size)
     for (;;) {
       const buf = readTailBytes(fd, size, length)
-      const tailText = decodeLastValidTailFrame(buf, windowBytes)
-      if (tailText !== null) return tailText
+      const last = lastFrameStart(buf)
+      if (last !== undefined) return decompressTailFrame(buf.subarray(last), windowBytes)
       if (length >= maxLength) return ''
       length = Math.min(length * 2, maxLength)
     }
@@ -386,13 +386,11 @@ function readTailBytes(fd: number, size: number, length: number): Buffer {
   return buf
 }
 
-function decodeLastValidTailFrame(buf: Buffer, windowBytes: number): string | null {
+function lastFrameStart(buf: Buffer): number | undefined {
   for (let index = buf.length - 4; index >= 0; index -= 1) {
-    if (buf.readUInt32LE(index) !== ZSTD_MAGIC) continue
-    const decoded = decompressTailFrame(buf.subarray(index), windowBytes)
-    if (decoded !== '') return decoded
+    if (buf.readUInt32LE(index) === ZSTD_MAGIC) return index
   }
-  return null
+  return undefined
 }
 
 function decompressTailFrame(frame: Buffer, windowBytes: number): string {
@@ -435,8 +433,7 @@ function createEventLineFeeder(visit: SessionEventVisitor): {
     if (state.stopped) return
     const lines = (state.carry + text).split('\n')
     state.carry = final ? '' : (lines.pop() ?? '')
-    for (const rawLine of lines) {
-      const line = rawLine.replace(/^\uFEFF/, '')
+    for (const line of lines) {
       if (!line.trim()) continue
       let event: unknown
       try {
@@ -616,8 +613,7 @@ export function readEvents(logPath: string): SessionEventRecord[] {
 }
 
 function firstSessionEvent(text: string): SessionEventRecord | null {
-  for (const rawLine of text.split('\n')) {
-    const line = rawLine.replace(/^\uFEFF/, '')
+  for (const line of text.split('\n')) {
     if (!line.trim()) continue
     try {
       const event: unknown = JSON.parse(line)
@@ -786,8 +782,8 @@ export function sessionTimeline(logPath: string, { limit = 50 }: { readonly limi
       detail = input === undefined ? name : `${name} ${JSON.stringify(input).slice(0, 160)}`
     }
     if (type === 'tool/result') {
-      detail = (msg?.isError === true || data.isError === true)
-        ? `ERROR ${contentText(msg?.content ?? data.content).trim().slice(0, 160)}`
+      detail = msg?.isError === true
+        ? `ERROR ${contentText(msg.content ?? data.content).trim().slice(0, 160)}`
         : 'ok'
     }
     if (type === 'assistant/message') detail = contentText(data.message ?? data.content).trim().slice(0, 160)
@@ -905,9 +901,9 @@ export function summarizeSessionLog(logPath: string): SessionSummary {
       else counts.aborted += 1
     }
     const msg = isRecord(data.message) ? data.message : null
-    if (type === 'tool/result' && (msg?.isError === true || data.isError === true)) {
+    if (type === 'tool/result' && msg?.isError === true) {
       counts.toolErrors += 1
-      const text = contentText(msg?.content ?? data.content).trim()
+      const text = contentText(msg.content ?? data.content).trim()
       if (text) lastError = text.slice(0, 240)
     }
     if (type === 'llm/retry') counts.retries += 1
@@ -999,10 +995,7 @@ function readParentCatalog(dir: string): string[] {
  */
 export function childSessionCandidates(
   parentSessionId: unknown,
-  {
-    sessionsDir = configuredSessionsRoot(),
-    includeMissing = false,
-  }: { readonly sessionsDir?: string | null | undefined; readonly includeMissing?: boolean | undefined } = {},
+  { sessionsDir = configuredSessionsRoot() }: { readonly sessionsDir?: string | null | undefined } = {},
 ): { name: string; dir: string }[] {
   if (typeof parentSessionId !== 'string' || parentSessionId.trim() === '' || !sessionsDir) return []
   const parentDir = findSessionDir(parentSessionId, sessionsDir)
@@ -1011,7 +1004,6 @@ export function childSessionCandidates(
   for (const id of readParentCatalog(parentDir)) {
     const dir = findSessionDir(id, sessionsDir)
     if (dir) out.push({ name: id, dir })
-    else if (includeMissing) out.push({ name: id, dir: '' })
   }
   return out
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.ts`（`lastFrameStart`, `readSessionTailText`, `decompressTailFrame`）
- 本轮来源：Round 6 Lane D（zstd fuzzing）。
