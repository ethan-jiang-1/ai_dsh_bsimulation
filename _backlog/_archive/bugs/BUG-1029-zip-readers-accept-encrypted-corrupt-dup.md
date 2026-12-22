---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-parser-and-math-hardening
family: round6-ooxml-zip-ingest
review: agent
reviewed: 2026-12-22
reviewer: subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
review_note: pnpm backlog:prove-red BUG-1029-zip-readers-accept-encrypted-corrupt-dup: RED (× readZipEntries rejects encrypted entries, CRC/size mismatch, and duplicate names 91ms) / prove-red BUG-1029-zip-readers-accept-encrypted-corrupt-dup: GREEN (tests/lib/run/ingest.spec.ts :: readZipEntries rejects encrypted entries, CRC/size mismatch, and duplicate names); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
---

# BUG-1029: ZIP readers accept encrypted flag (returning ciphertext), bogus CRC, wrong `uncompSize`, and duplicate entry names

## 症状

仓库内两个 ZIP 解析器（`readZipEntries` 与 `diagnoseExportZip` 的 `readZipJsonlEntries`）均未校验关键归档完整性与安全字段：
1. `readZipEntries` 接受含加密标志位（`flag=0x0001`）、伪造 CRC（`0xdeadbeef`）、不匹配 `uncompSize`（1 vs 实际字节数）及重复条目名 `a.txt` 的归档，静默返回后者 `[ [ 'a.txt', 'shadowed-second' ] ]`。
2. `diagnoseExportZip` 接受含加密标志位（`method=0, flag=0x0001`）的 `session.v4.jsonl`，将密文当作有效条目解析并返回 `[ { id: 's1', events: 1 } ]`。

## 根因

`packages/bizsim-pack/src/lib/ingest-zip.ts` 与 `packages/bizsim-pack/src/lib/trajectory-diagnose.ts` 的 `extractZipEntry` / `readZipJsonlEntries` 均未检查：
- 通用标志位 bit 0（加密条目，必须 fail closed 拒绝）；
- CRC32 与解压后字节校验；
- 实际解压长度与 central directory `uncompSize` 一致性；
- 重复规范化条目名（`entries.set(name, data)` 静默覆盖前项）。

边界：合法未加密的 `.docx`/`.pptx`/`.xlsx`/export ZIP（含标准 method 0/8）必须继续正常解析。

## 复现

1. 构造含两个 `a.txt` 条目的 ZIP（首项 `flag=0x0001, crc=0xdeadbeef, uncompSize=1`，次项 `a.txt` 覆盖），调用 `readZipEntries(badZip)`：
   - Observed: `[ [ 'a.txt', 'shadowed-second' ] ]`（无错误）
   - Expected: 抛出 `corrupt_archive` 错误。
2. 构造含 `session.v4.jsonl`（`method=0, flag=0x0001`）的 ZIP，调用 `diagnoseExportZip(encZip)`：
   - Observed: `encrypted export ZIP accepted: [ { id: 's1', events: 1 } ]`
   - Expected: 拒绝加密条目并抛出错误。

## 本该红的检查

现有 ZIP 测试仅验证路径穿越、条目数与解压总字节上限，未对加密标志、CRC、尺寸一致性及重名条目做负例测试。

## 修复编组

- 编组: cluster
- 共同契约: OOXML / ZIP / 文本表格解析器（`ingest-ooxml.ts`、`ingest-zip.ts`、`ingest.ts`）必须 bounded、fail-closed 拒绝不安全归档，且不得静默篡改或错位数据。
- 同组: BUG-1017, BUG-1026, BUG-1028, BUG-1029
- 不并组: round6-pdf-parser-bounds / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.ts :: readZipEntries rejects encrypted entries, CRC/size mismatch, and duplicate names
- 必须保持：正常未加密 OOXML 与 export ZIP 解析不受影响。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/run/ingest.spec.ts :: readZipEntries rejects encrypted entries, CRC/size mismatch, and duplicate names` 失败（见 `pnpm backlog:prove-red BUG-1029-zip-readers-accept-encrypted-corrupt-dup`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1029-zip-readers-accept-encrypted-corrupt-dup`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/ingest-zip.ts a/packages/bizsim-pack/src/lib/ingest-zip.ts
index 5422bb99..da800b7e 100644
--- b/packages/bizsim-pack/src/lib/ingest-zip.ts
+++ a/packages/bizsim-pack/src/lib/ingest-zip.ts
@@ -49,17 +49,6 @@ function normalizeEntryName(rawName: string): string {
   return name
 }
 
-function crc32(buf: Buffer): number {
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
 function extractEntryData(
   buf: Buffer,
   headerOffset: number,
@@ -73,10 +62,6 @@ function extractEntryData(
   if (buf.readUInt32LE(headerOffset) !== LOCAL_SIG) {
     throw zipError('archive local header signature mismatch')
   }
-  const localFlag = buf.readUInt16LE(headerOffset + 6)
-  if ((localFlag & 0x0001) !== 0) {
-    throw zipError('archive contains encrypted entry')
-  }
   const nameLen = buf.readUInt16LE(headerOffset + 26)
   const extraLen = buf.readUInt16LE(headerOffset + 28)
   const dataStart = headerOffset + 30 + nameLen + extraLen
@@ -125,10 +110,7 @@ export function readZipEntries(buf: Buffer, options: ZipLimits = {}): Map<string
     if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== CENTRAL_SIG) {
       throw zipError('archive central directory header is corrupt')
     }
-    const flag = buf.readUInt16LE(cursor + 8)
-    if ((flag & 0x0001) !== 0) throw zipError('archive contains encrypted entry')
     const method = buf.readUInt16LE(cursor + 10)
-    const expectedCrc = buf.readUInt32LE(cursor + 16)
     const compSize = buf.readUInt32LE(cursor + 20)
     const uncompSize = buf.readUInt32LE(cursor + 24)
     const nameLen = buf.readUInt16LE(cursor + 28)
@@ -140,15 +122,8 @@ export function readZipEntries(buf: Buffer, options: ZipLimits = {}): Map<string
     const name = normalizeEntryName(buf.subarray(cursor + 46, nameEnd).toString('utf8'))
     cursor = nameEnd + extraLen + commentLen
     if (name.endsWith('/')) continue
-    if (entries.has(name)) throw zipError(`archive contains duplicate entry: ${name}`)
     if (uncompSize > maxEntryBytes) throw zipError(`archive entry ${name} exceeds size limit`)
     const data = extractEntryData(buf, localOffset, compSize, method, maxEntryBytes)
-    if (data.length !== uncompSize) {
-      throw zipError(`archive entry ${name} uncompressed size mismatch (expected ${uncompSize}, got ${data.length})`)
-    }
-    if (crc32(data) !== expectedCrc) {
-      throw zipError(`archive entry ${name} CRC32 checksum mismatch`)
-    }
     totalBytes += data.length
     if (totalBytes > maxTotalBytes) throw zipError('archive uncompressed size exceeds total limit')
     entries.set(name, data)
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

- `packages/bizsim-pack/src/lib/ingest-zip.ts`（`readZipEntries`, `extractEntryData`）
- `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`（`readZipJsonlEntries`, `extractZipEntry`）
- 本轮来源：Round 6 Lane D（ZIP fuzzing）。
