---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-cli-deployment-trace-integrity
family: cli-deployment-trace-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:efg-reviewer
review_note: backlog:prove-red BUG-855-session-summary-tool-latch-zstd-crash RED then GREEN; independent review subagent:efg-reviewer APPROVED
---

# BUG-855: `summarizeSessionLog` 锁死首个工具列表导致预设切换误判；`diagnoseRun` 遇损坏 zstd 崩溃且重复报 `unreadable-session`

## 症状

从 `default` 切换为 `lead` 后应以新 `request/header` 工具列表为准；诊断命令遇损坏日志不应未捕获崩溃或重复报告同一异味。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

仅锁存第一条 `request/header` 的 `["bash","read"]`，造成 `checkTrace` 误报失败；4 字节坏 zstd 文件直接抛 `"bad zstd framing"`；同一不可读会话被输出 2 次 `unreadable-session`。

定位：[session-log.ts](../../packages/bizsim-pack/src/lib/session-log.ts#L745)（`summarizeSessionLog`）· [trajectory-diagnose.ts](../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts#L888)（`diagnoseRun`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C9` — CLI、Profile YAML、迁移与轨迹诊断。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-47 [P1] preset=lead tools=["bash","read"] trGateOk=false zstdCrash="bad zstd framing" dupSmells=2`。
```

## 本该红的检查

- 现有 CLI / profile patch / trace / session diagnosis 测试没有覆盖该输入或失败路径；缺一条负控断言。
- 修就绪时须先在建议泳道（`tests/cli / tests/lib/evidence`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: CLI input, profile-patch ownership, deployment isolation, trace projection, session summary, and migration/navigation boundaries fail closed without residue or host-path leakage.
- 同组: BUG-851-cli-value-flag-swallows-help, BUG-852-profile-patch-yaml-destruction-symlink, BUG-853-doctor-home-warning-setup-leftover, BUG-854-trace-summary-host-path-and-broken-table, BUG-855-session-summary-tool-latch-zstd-crash, BUG-856-v8-gates-migrate-adopt-start-boundaries
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: session summary takes the latest request header and corrupt zstd yields one unreadable smell
- 必须保持绿色：既有对应的 calc / CLI / trace / session 套件。

## 红绿证据

- 先红: R1-47 saw `preset=lead` but `tools=["bash","read"]`, `trGateOk=false` from missing tool face, `zstdCrash="bad zstd framing"`, and `dupSmells=2`. After the fix the second header tools win, bad zstd yields a report without throw, and exactly one unreadable-session smell remains.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-855-session-summary-tool-latch-zstd-crash` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/src/lib/session-log.ts a/packages/bizsim-pack/src/lib/session-log.ts
index 210e36d9..502fe9ff 100644
--- b/packages/bizsim-pack/src/lib/session-log.ts
+++ a/packages/bizsim-pack/src/lib/session-log.ts
@@ -794,14 +794,16 @@ export function summarizeSessionLog(logPath: string): SessionSummary {
     typeSet.add(asText(event.type ?? event.kind ?? event.event, 'unknown'))
     const data = isRecord(event.data) ? event.data : {}
     readSessionMeta(event, data, meta)
-    const headerObj = isRecord(data.header) ? data.header : null
-    const dataReq = isRecord(data.request) ? data.request : null
-    const evReq = isRecord(event.request) ? event.request : null
-    const candidate = data.tools ?? headerObj?.tools ?? dataReq?.tools ?? event.tools ?? evReq?.tools
-    if (Array.isArray(candidate)) {
-      tools = candidate.filter(
-        (item): item is string | { readonly name?: string } => typeof item === 'string' || isRecord(item),
-      )
+    if (!tools.length) {
+      const headerObj = isRecord(data.header) ? data.header : null
+      const dataReq = isRecord(data.request) ? data.request : null
+      const evReq = isRecord(event.request) ? event.request : null
+      const candidate = data.tools ?? headerObj?.tools ?? dataReq?.tools ?? event.tools ?? evReq?.tools
+      if (Array.isArray(candidate)) {
+        tools = candidate.filter(
+          (item): item is string | { readonly name?: string } => typeof item === 'string' || isRecord(item),
+        )
+      }
     }
     if (type === 'system/message') {
       systemText += `\n${contentText(data.message ?? data.content)}`
diff --git b/packages/bizsim-pack/src/lib/trajectory-diagnose.ts a/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
index fe9a614b..5c0e40a3 100644
--- b/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
+++ a/packages/bizsim-pack/src/lib/trajectory-diagnose.ts
@@ -830,12 +830,7 @@ function loadBucketTree(
   if (!leadDir) return { lead: null, children: [], scannedBuckets: 0 }
   const leadLog = resolveSessionLog(leadDir)
   if (!leadLog) return { lead: null, children: [], scannedBuckets: 1 }
-  let lead: AnalyzedSession
-  try {
-    lead = analyzeSession(readEvents(leadLog), leadId)
-  } catch {
-    return { lead: null, children: [], scannedBuckets: 1 }
-  }
+  const lead = analyzeSession(readEvents(leadLog), leadId)
   const catalogIds = new Set(lead.catalogChildren.map(c => c.childId).filter(id => isSessionId(id) && id !== leadId))
   const children: AnalyzedSession[] = []
   for (const childId of catalogIds) {
@@ -935,6 +930,14 @@ export function diagnoseRun(runDir: string, options: DiagnoseOptions = {}): Traj
       detail: `session ${state.session_id} has no readable log under ${sessionsDir ?? '(no DSH_HOME)'}; the trajectory could not be judged`,
     })
   }
+  // A run that names a session but has no readable log has no provenance to
+  // judge: say so instead of reporting a clean, empty report (BUG-667).
+  if (state.session_id && tree.lead === null) {
+    smells.push({
+      kind: 'unreadable-session',
+      detail: `session ${state.session_id} has no readable log under ${sessionsDir ?? '(no DSH_HOME)'}; the trajectory could not be judged`,
+    })
+  }
   const checkRows = detectGateThrashing(resolvedRun, smells)
   const consistency = checkProjectionConsistency(resolvedRun, state, tree.lead, tree.children, home, {
     buildProcess: options.buildProcess,
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[session-log.ts](../../packages/bizsim-pack/src/lib/session-log.ts#L745)（`summarizeSessionLog`）· [trajectory-diagnose.ts](../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts#L888)（`diagnoseRun`）
- 永久回归落点：`tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: session summary takes the latest request header and corrupt zstd yields one unreadable smell
