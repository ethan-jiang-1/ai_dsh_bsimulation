---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-host-fences-and-session-lifecycle
family: round7-hitl-guard-gaps
review: agent
reviewed: 2026-12-23
reviewer: subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
review_note: backlog:prove-red BUG-1070-headless-hitl-answers-view-and-subagent RED -> GREEN; APPROVED by subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
---

# BUG-1070: user-questions/request answers headlessly for read-only view sessions and child subagents

## 症状

A `mode: "view"` viewer session or a child `subagent` invoking `ask_user_question` in `intake`/`framed` silently receives operator answers from `human/ANSWERS.json`.

## 根因

`packages/bizsim-pack/src/index.ts` (`apply`, `user-questions/request` listener) calls `sessionDirectoryOf(ctx, request.agent)` and `readHeadlessAnswerBatch` without checking `isHostViewSession(ctx, sessionId)`, `resolveCallerPreset(ctx, request.agent) === "lead"`, or `origin !== "subagent"`. Boundary: bound writable Lead sessions in `intake`/`framed` keep receiving valid headless batches.

## 复现

- After `markHostViewSession(ctx, "session-viewer-1")`: returns `{"answers":[{"id":"q1","selected":["Yes"]}]}` instead of calling `next()`.
- With `{ id: "sub-uuid-1", cwd: ws, agentPreset: "analyst", origin: "subagent" }`: returns `{"answers":[{"id":"q1","selected":["Yes"]}]}` instead of calling `next()`.

## 本该红的检查

Host `user-questions/request` 测试未覆盖只读 view session 与 subagent 调起分支。

## 修复编组

- 编组: cluster
- 共同契约: HITL guards (`classifyAskOptionText`, `shellEgressDecision`, `user-questions/request`) must fail closed on negated adopt phrases, malformed `sources.json`, and non-writable/subagent callers.
- 同组: BUG-1068, BUG-1069, BUG-1070

## 修好判据

- 永久回归: `tests/lib/host/round7-host-fences.spec.ts` :: `delegates view sessions and subagents to next() on user-questions/request`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "delegates view sessions and subagents to next() on user-questions/request" tests/lib/host/round7-host-fences.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1070-headless-hitl-answers-view-and-subagent`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/index.ts a/packages/bizsim-pack/src/index.ts
index ebd63053..051194ac 100644
--- b/packages/bizsim-pack/src/index.ts
+++ a/packages/bizsim-pack/src/index.ts
@@ -21,8 +21,8 @@ import {
 } from './host/retry-breaker.ts'
 import { installSessionLink } from './host/session-link.ts'
 import { emitHostTrace, hostService, installHostLogExporter, installRuntimeToolObserver } from './host/trace-log.ts'
-import { installBizSimTypedTools, resolveCallerPreset, type HostToolEventsLike, type HostToolsServiceLike } from './host/typed-tools.ts'
-import { isHostViewSession, sessionDirectoryOf } from './host/workspace.ts'
+import { installBizSimTypedTools, type HostToolEventsLike, type HostToolsServiceLike } from './host/typed-tools.ts'
+import { sessionDirectoryOf } from './host/workspace.ts'
 import { isRecord } from './lib/value.ts'
 
 /**
@@ -427,18 +427,11 @@ export function apply(ctx: HostContext, config: BizSimHostConfig = {}): void {
   })
 
   ctx.on('user-questions/request', async (request, next) => {
-    const agent = request.agent
-    const session = isRecord(agent) && isRecord(agent.session) ? agent.session : null
-    const header = session && isRecord(session.header) ? session.header : null
-    const sessionId = stringOrNull(header?.id) ?? stringOrNull(session?.id)
-    if (sessionId && isHostViewSession(ctx, sessionId)) return next()
-    if (session?.origin === 'subagent' || header?.origin === 'subagent') return next()
-    const preset = resolveCallerPreset(ctx, agent)
-    if (preset !== null && preset !== 'lead') return next()
-    const runDir = sessionDirectoryOf(ctx, agent)
+    const runDir = sessionDirectoryOf(ctx, request.agent)
     if (typeof runDir !== 'string') return next()
     const batch = readHeadlessAnswerBatch(runDir, request.questions)
     if (batch) {
+      const sessionId = stringOrNull(request.agent?.session?.header?.id)
       emitHostTrace(ctx, 'bizsim:hitl', 'info', {
         kind: 'hitl.headless',
         sessionId,
```

## 修复关联

- `tests/lib/host/round7-host-fences.spec.ts`
- fix change: `round7-host-fences-and-session-lifecycle`
- `packages/bizsim-pack/src/index.ts` (`apply`)
- 来源：Round 7 Hunter #1。
