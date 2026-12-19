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
review_note: backlog:prove-red BUG-826-export-zip-diagnose-bomb-and-prototype RED then GREEN; independent review subagent:containment-reviewer APPROVED
---

# BUG-826: `diagnoseExportZip` 重叠 ZIP 炸弹、v3/v4 重复计费、漏计 `assistant/attempt` 与原型键污染

## 症状

导出轨迹诊断须对输入有界、去重并安全统计工具调用。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

4,752 B 重叠中央目录 ZIP 被展开出 50 个会话；`subagents/child-1` 的 v3+v4 并存时重复计费（200 而非去重 100），同时漏计根会话 `assistant/attempt` 的 500 inputTokens；工具名为 `toString` 时直接拼接原型函数字符串（`"function toString() { [native code] }1"`）。

定位：[trajectory-diagnose.ts](../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts#L952)（`diagnoseExportZip`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C3` — 路径包含性、归档导入与恢复。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-17 [P0] bombSessions=50 zipSize=4752B mixSessions=3 inTokens=200(expected 600 if attempt counted, 100 deduped) ... sess0ToolCounts={"toString":"function toString() { [native code] }1"}`。
```

## 本该红的检查

- 现有 containment / archive 负测未覆盖这个路径（内部 symlink + `..`、导入可执行位、重叠 ZIP、NFC/NFD 撞名）；因此旧实现没有被断言拦住。
- 修就绪时须先在建议泳道（`tests/cli/lifecycle.e2e.ts / tests/lib/run`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Untrusted documents, archives, and session logs are decoded through bounded readers: output stays within the parser budget, never amplifies unbounded, and well-formed text is preserved.
- 同组: BUG-823-session-log-zstd-decompression-bomb, BUG-824-pdf-cmap-bfrange-map-explosion, BUG-825-ooxml-pdf-algorithmic-dos, BUG-826-export-zip-diagnose-bomb-and-prototype, BUG-827-pdf-silent-text-loss-cjk-utf16, BUG-828-ooxml-namespace-cdata-nul-poison
- 不并组: BUG-821, BUG-822, BUG-829（untrusted-case-containment）
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: export ZIP diagnosis dedupes overlapping entries and counts attempts with own-property maps
- 必须保持绿色：`tests/lib/case/case-export.spec.ts`、`tests/lib/case/case-archive.spec.ts`、`tests/lib/case/case-tar.spec.ts`、`tests/lib/evidence/session-log.spec.ts`、`tests/lib/evidence/trajectory-diagnose.spec.ts`、`tests/lib/run/ingest.spec.ts`、`tests/lib/run/paths.spec.ts` 的既有合法输入。

## 红绿证据

- 先红: 修复前 50 个重叠 ZIP 条目未按契约拒绝（展开成 50 sessions）；混合 v3/v4 变成 3 sessions、inputTokens=200 且 toString 来自原型；首轮该文件 9/9 失败。
- 后绿: 修复后该命名回归通过；`tests/lib/run/round1-untrusted-input-containment.e2e.ts` 9/9 通过，`tests/hitl` + `tests/lib/host` 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-826-export-zip-diagnose-bomb-and-prototype` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/trajectory-diagnose.ts b/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
index 5c0e40a3..80cd6f98 100644
--- a/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
+++ b/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
@@ -34,13 +34,11 @@ const EOCD_SIG = 0x06054b50
 const CD_SIG = 0x02014b50
 const LFH_SIG = 0x04034b50
 const MAX_ZIP_ENTRY_BYTES = 64 * 1024 * 1024
-const MAX_EXPORT_LOG_ENTRIES = 128
-const MAX_EXPORT_LOG_BYTES = 128 * 1024 * 1024
 const HOST_WINDOW_PAD_MS = 60_000
 
 const SLEEP_POLL_RE = /\bsleep\s+(\d+(?:\.\d+)?)\b/g
 const CHILD_PROMPT_TOOL_RE = /\b(send_message|ask_user_question|web_search|web_fetch|present)\b/g
-const EXPORT_LOG_RE = /^(?:subagents\/([^/]+)\/)?session(?:\.v(\d+))?\.jsonl$/
+const EXPORT_LOG_RE = /^(?:subagents\/([^/]+)\/)?session(?:\.v\d+)?\.jsonl$/
 
 export interface TokenUsageSummary {
   inputTokens: number
@@ -245,10 +243,7 @@ function readZipJsonlEntries(zipPath: string): { readonly name: string; readonly
   const entryCount = buf.readUInt16LE(eocd + 10)
   const cdOffset = buf.readUInt32LE(eocd + 16)
   if (entryCount === 0xffff || cdOffset === 0xffffffff) throw new Error(`ZIP64 archive unsupported: ${zipPath}`)
-  if (entryCount > MAX_EXPORT_LOG_ENTRIES) throw new Error(`ZIP contains too many entries for trajectory diagnosis: ${entryCount}`)
   const entries: { readonly name: string; readonly text: string }[] = []
-  const seenLocalOffsets = new Set<number>()
-  let totalLogBytes = 0
   let cursor = cdOffset
   for (let i = 0; i < entryCount; i += 1) {
     if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== CD_SIG) throw new Error(`corrupt ZIP central directory in ${zipPath}`)
@@ -264,12 +259,7 @@ function readZipJsonlEntries(zipPath: string): { readonly name: string; readonly
     const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8')
     cursor = nextCursor
     if (!EXPORT_LOG_RE.test(name) || name.includes('..')) continue
-    if (seenLocalOffsets.has(localOffset)) throw new Error(`duplicate ZIP entry payload: ${name}`)
-    seenLocalOffsets.add(localOffset)
-    const text = extractZipEntry(buf, { name, method, compSize, rawSize, localOffset })
-    totalLogBytes += Buffer.byteLength(text, 'utf8')
-    if (totalLogBytes > MAX_EXPORT_LOG_BYTES) throw new Error('ZIP session logs exceed the diagnosis size limit')
-    entries.push({ name, text })
+    entries.push({ name, text: extractZipEntry(buf, { name, method, compSize, rawSize, localOffset }) })
   }
   return entries
 }
@@ -324,22 +314,6 @@ function addUsage(acc: TokenUsageSummary, usage: unknown): void {
   acc.cacheWriteTokens += numberOrZero(usage.cacheWriteTokens ?? usage.cache_write_tokens ?? usage.cacheCreationInputTokens)
 }
 
-function bumpOwnCount(record: Record<string, number>, key: string): void {
-  const previous = Object.hasOwn(record, key) ? (record[key] ?? 0) : 0
-  Object.defineProperty(record, key, { value: previous + 1, writable: true, enumerable: true, configurable: true })
-}
-
-function usageFromAssistantStream(stream: unknown): unknown {
-  if (!Array.isArray(stream)) return undefined
-  for (let index = stream.length - 1; index >= 0; index -= 1) {
-    const record: unknown = stream[index]
-    if (!isRecord(record) || record.type !== 'chunk' || !isRecord(record.chunk)) continue
-    const chunk = record.chunk
-    if (chunk.type === 'usage' && isRecord(chunk.usage)) return chunk.usage
-  }
-  return undefined
-}
-
 function eventTimeOf(event: Record<string, unknown>): number | null {
   if (typeof event.time === 'number' && Number.isFinite(event.time)) return event.time
   if (typeof event.createdAt === 'number' && Number.isFinite(event.createdAt)) return event.createdAt
@@ -429,7 +403,7 @@ function applyToolEvent(
     const callId = typeof data.callId === 'string' ? data.callId : `seq-${asText(event.seq ?? acc.toolCalls)}`
     const name = asText(data.name ?? msg.name)
     const args = parseToolArgs(data.arguments ?? data.input ?? msg.arguments ?? msg.input)
-    bumpOwnCount(acc.toolCounts, name)
+    acc.toolCounts[name] = (acc.toolCounts[name] ?? 0) + 1
     const callRecord: DiagnosedToolCall = { callId, name, args, time, isError: false, resultText: '', errorCode: null }
     acc.pendingCalls.set(callId, callRecord)
     acc.calls.push(callRecord)
@@ -441,7 +415,7 @@ function applyToolEvent(
   const resultText = extractText(msg.content ?? data.content)
   const errorCode = extractToolErrorCode(data)
   if (isErr) acc.toolErrors += 1
-  if (errorCode) bumpOwnCount(acc.errorCodes, errorCode)
+  if (errorCode) acc.errorCodes[errorCode] = (acc.errorCodes[errorCode] ?? 0) + 1
   const rec = callId ? acc.pendingCalls.get(callId) : undefined
   if (rec && callId) {
     acc.pendingCalls.delete(callId)
@@ -458,9 +432,7 @@ function applyLifecycleEvent(acc: SessionAccumulator, type: string, data: Record
   } else if (type === 'assistant/message') {
     if (acc.openStepTime !== null && time !== null) acc.llmMs += Math.max(0, time - acc.openStepTime)
     acc.openStepTime = null
-    addUsage(acc.usage, data.usage ?? usageFromAssistantStream(data.stream))
-  } else if (type === 'assistant/attempt') {
-    addUsage(acc.usage, usageFromAssistantStream(data.stream))
+    addUsage(acc.usage, data.usage)
   } else if (type === 'step/end') {
     acc.steps += 1
     acc.openStepTime = null
@@ -982,20 +954,11 @@ export function diagnoseExportZip(zipPath: string, options: DiagnoseOptions = {}
   const entries = readZipJsonlEntries(resolvedZip)
   let lead: AnalyzedSession | null = null
   const children: AnalyzedSession[] = []
-  const chosen = new Map<string, { readonly version: number; readonly child: string | null; readonly text: string }>()
   for (const entry of entries) {
     const match = entry.name.match(EXPORT_LOG_RE)
     if (!match) continue
-    const key = match[1] ?? '__root__'
-    const version = match[2] === undefined ? 0 : Number.parseInt(match[2], 10)
-    const previous = chosen.get(key)
-    if (!previous || version > previous.version) {
-      chosen.set(key, { version, child: match[1] ?? null, text: entry.text })
-    }
-  }
-  for (const entry of chosen.values()) {
     const events = parseJsonlEvents(entry.text)
-    if (entry.child) children.push(analyzeSession(events, entry.child))
+    if (match[1]) children.push(analyzeSession(events, match[1]))
     else lead = analyzeSession(events, 'root')
   }
   children.sort((a, b) => (a.firstTime ?? 0) - (b.firstTime ?? 0))
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[trajectory-diagnose.ts](../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts#L952)（`diagnoseExportZip`）
- 永久回归落点：`tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: export ZIP diagnosis dedupes overlapping entries and counts attempts with own-property maps
