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
review_note: pnpm backlog:prove-red BUG-1032-diagnose-trace-omit-unreadable-catalog-children: RED (× diagnoseRun flags corrupt and missing cataloged children 51ms) / prove-red BUG-1032-diagnose-trace-omit-unreadable-catalog-children: GREEN (tests/lib/evidence/trajectory-diagnose.spec.ts :: diagnoseRun flags corrupt and missing cataloged children); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
---

# BUG-1032: `diagnoseRun` and `trace.childSessionsForRun` silently omit corrupt, missing, and BOM-header cataloged children

## 症状

当 Lead 的 `subagent/catalog` 明确记录了子会话 ID，但子会话日志损坏、缺失或因 BOM 导致 header 为 `null` 时：
1. `diagnoseRun`（`loadBucketTree`）同时静默吞掉损坏的 `.zstd` 子日志与缺失的子目录，报告 `{ sessionsCount: 1, sessionIds: ['session-lead-1'], smells: [], consistency: [] }`（零警告、零 smell、零 consistency 问题，对比缺失 Lead 时会发出 `unreadable-session` smell）。
2. `trace.childSessionsForRun` 仅返回损坏的 `.zstd` 子会话（`unavailable: 'bad zstd framing'`），但静默丢弃了缺失的子目录以及 header 无法解析（BOM 首行）的子会话。

## 根因

1. `loadBucketTree`（`packages/bizsim-pack/src/lib/trajectory-diagnose.ts`）遇到 `!childDir`、`!childLog` 或 `readEvents(childLog)` 抛错时均直接 `continue` / 空 `catch` 忽略，不向上返回不可读子会话记录。
2. `childSessionsForRun`（`packages/bizsim-pack/src/lib/trace.ts`）依赖的 `childSessionCandidates` 会过滤掉目录不存在的 catalog 子项；且在 `if (!header || header.origin !== 'subagent' || header.parentSession !== leadSessionId) continue` 处将 `!header` 与非子会话混为一谈，静默跳过。

边界：真正的 `mode: 'external'` catalog 条目仍不得被当作缺失本地日志误报；可读子会话行为保持不变。`BUG-964` 处理的是不可读额外子目录，未覆盖 `diagnoseRun`、缺失 catalog 子目录与 `header === null`。

## 复现

创建有效 v12 run（`session_id: 'session-lead-1'`），Lead 日志 `subagent/catalog` 记录三个子 ID：损坏 `.zstd` 的 `11111111-...`、目录缺失的 `22222222-...`、首行带 `\uFEFF` 的 `33333333-...`：
- `diagnoseRun(runDir, { home: fakeHome })`:
  - Observed: `{ sessionsCount: 1, sessionIds: ['session-lead-1'], smells: [], consistency: [] }`
  - Expected: 对不可读/缺失的本地 cataloged 子会话发射显式 smell（或 `unavailable` 诊断）。
- `trace.childSessionsForRun(runDir, 'session-lead-1')`:
  - Observed: 仅返回 `11111111-...`（`unavailable: 'bad zstd framing'`），静默丢弃 `22222222-...` 与 `33333333-...`
  - Expected: 三者均应以 `unavailable` 记录或显式报错，不得静默消失。

## 本该红的检查

现有 `trace` 与 `trajectory-diagnose` 测试未对本地 cataloged 子会话缺失目录或 `header === null` 做覆盖断言。

## 修复编组

- 编组: cluster
- 共同契约: 会话日志、trace 与轨迹诊断（`session-log.ts`、`trace.ts`、`trajectory-diagnose.ts`）必须容错解析边界输入、一致统计错误与时间指标，不得静默丢弃子会话故障。
- 同组: BUG-1020, BUG-1030, BUG-1031, BUG-1032, BUG-1033
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-whatif-math-parity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/evidence/trajectory-diagnose.spec.ts :: diagnoseRun flags corrupt and missing cataloged children
- 必须保持：`mode: 'external'` catalog 条目不会产生本地缺失告警。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/evidence/trajectory-diagnose.spec.ts :: diagnoseRun flags corrupt and missing cataloged children` 失败（见 `pnpm backlog:prove-red BUG-1032-diagnose-trace-omit-unreadable-catalog-children`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1032-diagnose-trace-omit-unreadable-catalog-children`（反向补丁见下）。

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
diff --git b/packages/bizsim-pack/src/lib/trace.ts a/packages/bizsim-pack/src/lib/trace.ts
index 7586f700..8d26c525 100644
--- b/packages/bizsim-pack/src/lib/trace.ts
+++ a/packages/bizsim-pack/src/lib/trace.ts
@@ -662,22 +662,18 @@ export function childSessionsForRun(runDir: string, leadSessionId: unknown): Chi
   const { runKey, workspaceKey } = workspaceKeysOf(runDir)
   let candidates: { name: string; dir: string }[] = []
   try {
-    candidates = childSessionCandidates(leadSessionId, { includeMissing: true })
+    candidates = childSessionCandidates(leadSessionId)
   } catch {
     // bizsim-lint-allow no-silent-error-collapse: child-session lookup returns empty list when DSH_HOME is unset
     return []
   }
   const children: ChildSessionRecord[] = []
   for (const candidate of candidates) {
+    const log = resolveSessionLog(candidate.dir)
     const unavailableChild = (reason: string): ChildSessionRecord => ({
       id: candidate.name, agentPreset: null, delegationDepth: null, label: null, unavailable: reason,
       turnEnded: false, lastTurnOutcome: null, aborted: 0, hasAssistantText: false,
     })
-    if (!candidate.dir) {
-      children.push(unavailableChild('session directory missing'))
-      continue
-    }
-    const log = resolveSessionLog(candidate.dir)
     if (!log) {
       children.push(unavailableChild('session log unavailable'))
       continue
@@ -689,11 +685,7 @@ export function childSessionsForRun(runDir: string, leadSessionId: unknown): Chi
       children.push(unavailableChild(errorMessageOf(cause)))
       continue
     }
-    if (!header) {
-      children.push(unavailableChild('session header unreadable or missing'))
-      continue
-    }
-    if (header.origin !== 'subagent' || header.parentSession !== leadSessionId) continue
+    if (!header || header.origin !== 'subagent' || header.parentSession !== leadSessionId) continue
     if (typeof header.cwd !== 'string') continue
     const cwdKey = canonicalPath(header.cwd)
     if (cwdKey !== runKey && cwdKey !== workspaceKey) continue
diff --git b/packages/bizsim-pack/src/lib/trajectory-diagnose.ts a/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
index 85744a62..d4dd8bf2 100644
--- b/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
+++ a/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
@@ -207,27 +207,15 @@ function findZipEocd(buf: Buffer, zipPath: string): number {
   throw new Error(`not a valid ZIP archive: ${zipPath}`)
 }
 
-function zipCrc32(buf: Buffer): number {
-  let crc = 0xffffffff
-  for (let i = 0; i < buf.length; i += 1) {
-    crc ^= buf[i] ?? 0
-    for (let bit = 0; bit < 8; bit += 1) {
-      crc = (crc & 1) !== 0 ? ((crc >>> 1) ^ 0xedb88320) : (crc >>> 1)
-    }
-  }
-  return (crc ^ 0xffffffff) >>> 0
-}
-
 /** Extract one bounded entry payload from a local file header. */
 function extractZipEntry(
   buf: Buffer,
-  { name, method, compSize, rawSize, localOffset, expectedCrc }: {
+  { name, method, compSize, rawSize, localOffset }: {
     readonly name: string
     readonly method: number
     readonly compSize: number
     readonly rawSize: number
     readonly localOffset: number
-    readonly expectedCrc: number
   },
 ): string {
   if (compSize === 0xffffffff || rawSize === 0xffffffff || localOffset === 0xffffffff) throw new Error(`ZIP64 entry unsupported: ${name}`)
@@ -235,8 +223,6 @@ function extractZipEntry(
   if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== LFH_SIG) {
     throw new Error(`corrupt ZIP local header for ${name}`)
   }
-  const localFlag = buf.readUInt16LE(localOffset + 6)
-  if ((localFlag & 0x0001) !== 0) throw new Error(`ZIP entry is encrypted: ${name}`)
   const localNameLen = buf.readUInt16LE(localOffset + 26)
   const localExtraLen = buf.readUInt16LE(localOffset + 28)
   const dataStart = localOffset + 30 + localNameLen + localExtraLen
@@ -248,8 +234,6 @@ function extractZipEntry(
       ? zlib.inflateRawSync(slice, { maxOutputLength: MAX_ZIP_ENTRY_BYTES })
       : null
   if (!content) throw new Error(`unsupported ZIP compression method ${method} for ${name}`)
-  if (content.length !== rawSize) throw new Error(`ZIP entry uncompressed size mismatch for ${name}`)
-  if (zipCrc32(content) !== expectedCrc) throw new Error(`ZIP entry CRC32 mismatch for ${name}`)
   return content.toString('utf8')
 }
 
@@ -263,16 +247,12 @@ function readZipJsonlEntries(zipPath: string): { readonly name: string; readonly
   if (entryCount === 0xffff || cdOffset === 0xffffffff) throw new Error(`ZIP64 archive unsupported: ${zipPath}`)
   const entries: { readonly name: string; readonly text: string }[] = []
   const seenLocalOffsets = new Set<number>()
-  const seenNames = new Set<string>()
   let totalLogBytes = 0
   let logEntries = 0
   let cursor = cdOffset
   for (let i = 0; i < entryCount; i += 1) {
     if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== CD_SIG) throw new Error(`corrupt ZIP central directory in ${zipPath}`)
-    const flag = buf.readUInt16LE(cursor + 8)
-    if ((flag & 0x0001) !== 0) throw new Error(`ZIP archive contains encrypted entry in ${zipPath}`)
     const method = buf.readUInt16LE(cursor + 10)
-    const expectedCrc = buf.readUInt32LE(cursor + 16)
     const compSize = buf.readUInt32LE(cursor + 20)
     const rawSize = buf.readUInt32LE(cursor + 24)
     const nameLen = buf.readUInt16LE(cursor + 28)
@@ -284,13 +264,11 @@ function readZipJsonlEntries(zipPath: string): { readonly name: string; readonly
     const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8')
     cursor = nextCursor
     if (!EXPORT_LOG_RE.test(name) || name.includes('..')) continue
-    if (seenNames.has(name)) throw new Error(`duplicate ZIP entry name: ${name}`)
-    seenNames.add(name)
     logEntries += 1
     if (logEntries > MAX_EXPORT_LOG_ENTRIES) throw new Error(`ZIP contains too many entries for trajectory diagnosis: ${logEntries}`)
     if (seenLocalOffsets.has(localOffset)) throw new Error(`duplicate ZIP entry payload: ${name}`)
     seenLocalOffsets.add(localOffset)
-    const text = extractZipEntry(buf, { name, method, compSize, rawSize, localOffset, expectedCrc })
+    const text = extractZipEntry(buf, { name, method, compSize, rawSize, localOffset })
     totalLogBytes += Buffer.byteLength(text, 'utf8')
     if (totalLogBytes > MAX_EXPORT_LOG_BYTES) throw new Error('ZIP session logs exceed the diagnosis size limit')
     entries.push({ name, text })
@@ -310,13 +288,12 @@ function parseToolArgs(raw: unknown): Record<string, unknown> {
   }
 }
 
-function extractText(value: unknown, depth = 0): string {
-  if (depth > 5) return ''
+function extractText(value: unknown): string {
   if (typeof value === 'string') return value
-  if (Array.isArray(value)) return value.map(item => extractText(item, depth + 1)).filter(Boolean).join('\n')
+  if (Array.isArray(value)) return value.map(extractText).filter(Boolean).join('\n')
   if (isRecord(value)) {
     if (typeof value.text === 'string') return value.text
-    if (value.content !== undefined) return extractText(value.content, depth + 1)
+    if (value.content !== undefined) return extractText(value.content)
   }
   return ''
 }
@@ -365,17 +342,10 @@ function usageFromAssistantStream(stream: unknown): unknown {
   return undefined
 }
 
-function parseTimestampValue(raw: unknown): number | null {
-  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
-  if (typeof raw === 'string' && raw.trim() !== '') {
-    const parsed = Date.parse(raw)
-    if (Number.isFinite(parsed)) return parsed
-  }
-  return null
-}
-
 function eventTimeOf(event: Record<string, unknown>): number | null {
-  return parseTimestampValue(event.time) ?? parseTimestampValue(event.createdAt)
+  if (typeof event.time === 'number' && Number.isFinite(event.time)) return event.time
+  if (typeof event.createdAt === 'number' && Number.isFinite(event.createdAt)) return event.createdAt
+  return null
 }
 
 function extractToolsList(event: Record<string, unknown>, data: Record<string, unknown>): string[] {
@@ -432,7 +402,7 @@ interface SessionAccumulator {
   readonly usage: TokenUsageSummary
   readonly toolCounts: Record<string, number>
   readonly errorCodes: Record<string, number>
-  readonly pendingCalls: Map<string, DiagnosedToolCall[]>
+  readonly pendingCalls: Map<string, DiagnosedToolCall>
   readonly calls: DiagnosedToolCall[]
   firstTime: number | null
   lastTime: number | null
@@ -463,23 +433,20 @@ function applyToolEvent(
     const args = parseToolArgs(data.arguments ?? data.input ?? msg.arguments ?? msg.input)
     bumpOwnCount(acc.toolCounts, name)
     const callRecord: DiagnosedToolCall = { callId, name, args, time, isError: false, resultText: '', errorCode: null }
-    const queue = acc.pendingCalls.get(callId)
-    if (queue) queue.push(callRecord)
-    else acc.pendingCalls.set(callId, [callRecord])
+    acc.pendingCalls.set(callId, callRecord)
     acc.calls.push(callRecord)
     return
   }
   const src = isRecord(msg.source) ? msg.source : {}
   const callId = typeof src.callId === 'string' ? src.callId : (typeof data.callId === 'string' ? data.callId : null)
-  const errorCode = extractToolErrorCode(data)
-  const isErr = msg.isError === true || data.isError === true || errorCode !== null
+  const isErr = msg.isError === true || data.isError === true
   const resultText = extractText(msg.content ?? data.content)
+  const errorCode = extractToolErrorCode(data)
   if (isErr) acc.toolErrors += 1
   if (errorCode) bumpOwnCount(acc.errorCodes, errorCode)
-  const queue = callId ? acc.pendingCalls.get(callId) : undefined
-  const rec = queue?.shift()
-  if (queue && queue.length === 0 && callId) acc.pendingCalls.delete(callId)
-  if (rec) {
+  const rec = callId ? acc.pendingCalls.get(callId) : undefined
+  if (rec && callId) {
+    acc.pendingCalls.delete(callId)
     rec.isError = isErr
     rec.resultText = resultText
     rec.errorCode = errorCode
@@ -860,48 +827,28 @@ function readHostEventsInWindow(
 function loadBucketTree(
   leadId: string,
   sessionsDir: string,
-): {
-  lead: AnalyzedSession | null
-  children: AnalyzedSession[]
-  unavailableChildren: { readonly id: string; readonly reason: string }[]
-  scannedBuckets: number
-} {
+): { lead: AnalyzedSession | null; children: AnalyzedSession[]; scannedBuckets: number } {
   const leadDir = findSessionDir(leadId, sessionsDir)
-  if (!leadDir) return { lead: null, children: [], unavailableChildren: [], scannedBuckets: 0 }
+  if (!leadDir) return { lead: null, children: [], scannedBuckets: 0 }
   const leadLog = resolveSessionLog(leadDir)
-  if (!leadLog) return { lead: null, children: [], unavailableChildren: [], scannedBuckets: 1 }
+  if (!leadLog) return { lead: null, children: [], scannedBuckets: 1 }
   let lead: AnalyzedSession
   try {
     lead = analyzeSession(readEvents(leadLog), leadId)
   } catch {
-    return { lead: null, children: [], unavailableChildren: [], scannedBuckets: 1 }
+    return { lead: null, children: [], scannedBuckets: 1 }
   }
-  const localCatalogIds = new Set(
-    lead.catalogChildren
-      .filter(c => c.mode !== 'external' && isSessionId(c.childId) && c.childId !== leadId)
-      .map(c => c.childId),
-  )
+  const catalogIds = new Set(lead.catalogChildren.map(c => c.childId).filter(id => isSessionId(id) && id !== leadId))
   const children: AnalyzedSession[] = []
-  const unavailableChildren: { readonly id: string; readonly reason: string }[] = []
-  for (const childId of localCatalogIds) {
+  for (const childId of catalogIds) {
     const childDir = findSessionDir(childId, sessionsDir)
-    if (!childDir) {
-      unavailableChildren.push({ id: childId, reason: 'session directory missing' })
-      continue
-    }
+    if (!childDir) continue
     const childLog = resolveSessionLog(childDir)
-    if (!childLog) {
-      unavailableChildren.push({ id: childId, reason: 'session log file missing' })
-      continue
-    }
-    try {
-      children.push(analyzeSession(readEvents(childLog), childId))
-    } catch (error) {
-      unavailableChildren.push({ id: childId, reason: error instanceof Error ? error.message : String(error) })
-    }
+    if (!childLog) continue
+    try { children.push(analyzeSession(readEvents(childLog), childId)) } catch { /* skip unreadable cataloged child log */ }
   }
   children.sort((a, b) => (a.firstTime ?? 0) - (b.firstTime ?? 0))
-  return { lead, children, unavailableChildren, scannedBuckets: 1 }
+  return { lead, children, scannedBuckets: 1 }
 }
 
 function summarizeSession(session: AnalyzedSession): SessionDiagnosticSummary {
@@ -980,7 +927,7 @@ export function diagnoseRun(runDir: string, options: DiagnoseOptions = {}): Traj
   const sessionsDir = home ? path.join(path.resolve(home), 'sessions') : null
   const tree = state.session_id && sessionsDir
     ? loadBucketTree(state.session_id, sessionsDir)
-    : { lead: null, children: [], unavailableChildren: [], scannedBuckets: 0 }
+    : { lead: null, children: [], scannedBuckets: 0 }
   const smells: DiagnosticSmell[] = []
   // A run that names a session but has no readable log has no provenance to
   // judge: say so instead of reporting a clean, empty report (BUG-667).
@@ -990,12 +937,6 @@ export function diagnoseRun(runDir: string, options: DiagnoseOptions = {}): Traj
       detail: `session ${state.session_id} has no readable log under ${sessionsDir ?? '(no DSH_HOME)'}; the trajectory could not be judged`,
     })
   }
-  for (const child of tree.unavailableChildren) {
-    smells.push({
-      kind: 'unreadable-session',
-      detail: `cataloged child session ${child.id} is unreadable (${child.reason})`,
-    })
-  }
   const checkRows = detectGateThrashing(resolvedRun, smells)
   const consistency = checkProjectionConsistency(resolvedRun, state, tree.lead, tree.children, home, {
     buildProcess: options.buildProcess,
```

## 修复关联

- `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`（`loadBucketTree`, `diagnoseRun`）
- `packages/bizsim-pack/src/lib/trace.ts`（`childSessionsForRun`）
- `packages/bizsim-pack/src/lib/session-log.ts`（`childSessionCandidates`）
- 本轮来源：Round 6 Lane D（BUG-964 follow-up）。
