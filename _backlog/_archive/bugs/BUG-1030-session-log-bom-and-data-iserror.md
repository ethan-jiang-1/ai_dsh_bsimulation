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
review_note: pnpm backlog:prove-red BUG-1030-session-log-bom-and-data-iserror: RED (× handles UTF-8 BOM header and flat data.isError tool results 28ms) / prove-red BUG-1030-session-log-bom-and-data-iserror: GREEN (tests/lib/evidence/session-log.spec.ts :: handles UTF-8 BOM header and flat data.isError tool results); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
---

# BUG-1030: `session-log.ts` UTF-8 BOM drops `session` header and misses `data.isError === true`

## 症状

1. 当 JSONL 会话日志首行以 UTF-8 BOM（`\uFEFF`）开头时，`session-log.ts` 静默丢弃 `session` 头事件：
   - `readSessionHeader(bomLog)` → `null`
   - `summarizeSessionLog(bomLog)` → `{ eventCount: 3, skippedLines: 1, cwd: null, agentPreset: null, ... }`
   （直接导致 `attachSession`、`findWorkspaceSessions`、`trace.childSessionsForRun` 丢失会话身份与 cwd。）
2. 当 `tool/result` 事件将 `isError: true` 直接放在 `data` 上（而非 `data.message`）时：
   - `summarizeSessionLog(bomLog)` → `{ toolErrors: 0, lastError: null }`
   - `sessionTimeline(bomLog)` → `[{ type: 'tool/result', time: 1500, detail: 'ok' }]`
   （与 `trajectory-diagnose.ts` 对 `msg.isError === true || data.isError === true` 的统计口径矛盾。）

## 根因

位于 `packages/bizsim-pack/src/lib/session-log.ts`：
1. `createEventLineFeeder` 对 `line.trim()` 判空后将**未 trim 的原始 `line`** 传入 `JSON.parse(line)`，`\uFEFF` 触发 `SyntaxError` 并计入 `skippedLines`。
2. `sessionTimeline` 与 `summarizeSessionLog` 仅检查 `msg?.isError === true`，忽略 `data.isError === true`。

边界：真正损坏的 JSON 行仍必须跳过并计入 `skippedLines`；正常无 BOM 日志与 `data.message.isError === true` 统计不变。

## 复现

写入包含以下 4 行的 `bom.jsonl` 并调用 `readSessionHeader`、`summarizeSessionLog`、`sessionTimeline`：

```text
\uFEFF{"type":"session","id":"session-1","cwd":"/tmp/ws","agentPreset":"lead"}
{"type":"tool/call","time":1000,"data":{"callId":"c1","name":"bash","arguments":{"command":"echo hi"}}}
{"type":"tool/result","time":1500,"data":{"callId":"c1","isError":true,"content":"BOOM"}}
{"type":"turn/end","time":2000,"data":{"reason":{"kind":"completed"}}}
```

- Observed: `readSessionHeader=null`; `summarizeSessionLog={ eventCount: 3, skippedLines: 1, cwd: null, agentPreset: null, toolErrors: 0, lastError: null }`; `sessionTimeline=[{ type: 'tool/result', time: 1500, detail: 'ok' }]`
- Expected: 正确解析 `session` 头（`cwd: '/tmp/ws'`, `agentPreset: 'lead'`, `skippedLines: 0`），且 `toolErrors: 1`, `lastError: 'BOOM'`, timeline 标记 `ERROR BOOM`。

## 本该红的检查

现有 `session-log` 测试未覆盖带 UTF-8 BOM 的日志首行，也未覆盖 `data.isError` 扁平形状的 `tool/result`。

## 修复编组

- 编组: cluster
- 共同契约: 会话日志、trace 与轨迹诊断（`session-log.ts`、`trace.ts`、`trajectory-diagnose.ts`）必须容错解析边界输入、一致统计错误与时间指标，不得静默丢弃子会话故障。
- 同组: BUG-1020, BUG-1030, BUG-1031, BUG-1032, BUG-1033
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-whatif-math-parity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/evidence/session-log.spec.ts :: handles UTF-8 BOM header and flat data.isError tool results
- 必须保持：无 BOM 日志、畸形 JSON 行跳过计数与 `data.message.isError` 行为不变。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/evidence/session-log.spec.ts :: handles UTF-8 BOM header and flat data.isError tool results` 失败（见 `pnpm backlog:prove-red BUG-1030-session-log-bom-and-data-iserror`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1030-session-log-bom-and-data-iserror`（反向补丁见下）。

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

- `packages/bizsim-pack/src/lib/session-log.ts`（`createEventLineFeeder`, `sessionTimeline`, `summarizeSessionLog`, `firstSessionEvent`）
- `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`（`applyToolEvent` 口径参考）
- 本轮来源：Round 6 Lane D（session-log fuzzing）。
