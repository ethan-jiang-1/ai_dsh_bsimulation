---
status: 已修
opened: 2026-12-13
severity: P0
fix: view-session-durable-isolation
family: none
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer5
review_note: reviewer5 VERDICT approve; pnpm backlog:prove-red BUG-735 RED then GREEN; three independent mutations each drove the named regression red
---

# BUG-735: 只读 viewer 标记 hostViewSessions 仅存内存，宿主重启后 viewer 恢复为可写 Lead 并劫持未认领案件 session_id

## 症状

通过 `POST /bizsim/session/enter` 以 `mode: "view"` 打开未认领（`state.session_id === null`）案件的只读 viewer 会话：
1. 重启前：`bizsim_*` typed tools 被正确隐藏且执行 `bizsim_calc({ write: true })` 遭拒绝，案件 `scenarios/model.json`（`derived[0].output = 999`）与 `state.session_id = null` 保持只读不变；
2. 宿主进程重启（恢复同一持久化 JSONL 会话）后，同一 `viewerSid` 重新激活：系统为其暴露 `["bizsim_calc","bizsim_state","bizsim_check"]`，执行 `bizsim_calc({ write: true })` 成功（`isError: false`）并将 `scenarios/model.json` 改写为 `6`，同时 `installSessionLink` 还将该未认领案件的 `state.session_id` 劫持绑定为 `viewerSid`。

违反 `openspec/rejected/run.md`（`R-020`: 只读 `mode: view` 会话不得写入或劫持案件归属）与 `openspec/specs/platform/host-boundary/spec.md`。

## 根因

`packages/bizsim-pack/src/host/workspace.ts` 使用进程内存集合 `const hostViewSessions = new Set<string>()` 记录 `mode: 'view'` 状态，但 `enterSession`（`mode: 'view'`）通过 `ctx.workingDirectory.set(agent, run)` 将 `working-directory/change` 持久写入 DSH JSONL 会话日志，却未持久化任何 view-only 标记。宿主重启后 `hostViewSessions` 为空，`isHostViewSession(ctx, sessionId)` 对恢复后的 viewer 会话返回 `false`，进而导致：
1. `activeLeadCaseDirOf` 见其工作目录指向案件、无归属冲突且不在内存 viewer 集合内，错误地向 `bizsim_calc` / `bizsim_state` / `bizsim_check` 放行；
2. `packages/bizsim-pack/src/host/session-link.ts` 中的 `installSessionLink` 将该只读 viewer 会话写进未认领案件的 `state.session_id`。

- 边界（boundary）：显式以 `mode: 'bind'` 绑定的 Lead 会话在宿主重启后必须保持可写并保留原有绑定；viewer 会话后续若显式经合法 `mode: 'bind'` 切换绑定且满足无冲突前提，应可清除只读标记。
- 证伪观察：将 view-only 模式元数据（例如通过自定义持久化记录或可核验标志）跨重启持久识别后，重启恢复的原 viewer 会话对同一案件的 `isHostViewSession` 仍为 `true`，`bizsim_calc(write: true)` 被拒且 `state.session_id` 维持 `null`。
- 已查 `openspec/rejected/run.md`（`R-019`、`R-020`）：不可把 viewer 标记放进 `state.json` 破坏单写者/多会话语义，应绑定于会话侧持久信息。

## 复现

使用两个独立的 Node 进程共享同一持久化 `sessionsDir`（`@deepseek-ai/dsh-session-persistence-jsonl`）并挂载已构建 `packages/bizsim-pack/lib/index.js`、`AgentLoop`、`WorkingDirectory` 与 `lead` preset，针对未认领 `quick_review` 案件（`scenarios/model.json` 中 `M1.output = 999`，`state.session_id = null`）：
1. **Boot #1**：创建 `viewerSid` -> `POST /bizsim/session/enter`（`{ sessionId: viewerSid, run: runDir, mode: 'view' }`）-> 解析工具与调用 `bizsim_calc({ write: true })`。观察：`enterStatus: 200`，`tools: []`，`isError: true`，`out: 999`，`owner: null`。
2. **Boot #2（新进程重启恢复）**：`ctx.agentLoop.resume(..., { resumeSessionId: viewerSid })` -> 解析工具、调用 `bizsim_calc({ write: true })` 并触发目录事件。观察：
   `[REPRO-3 BOOT2 post-restart] {"tools":["bizsim_calc","bizsim_state","bizsim_check"],"isError":false,"out":6,"modelMutatedFrom999To6":true,"owner":"<viewerSid>","hijackedByViewer":true}`。

## 本该红的检查

`tests/lib/host/host-typed-tools.spec.ts` 与 `tests/lib/host/host-session-link.spec.ts` 仅在同一进程内存生命周期内测试 `mode: 'view'`，没有任何跨宿主重启（`JsonlPersistence` + `agentLoop.resume`）后的 viewer 隔离与防劫持测试。

## 修复编组

- 编组: solo
- 共同契约: none: the viewer mark is one writer/reader pair with no sibling card
- 同组: none
- 不并组: BUG-732/733/734: 彼组属于工具预执行写/外发围栏契约，本缺陷是只读 view 会话身份跨宿主重启的持久化恢复契约（`R-020`）。

## 修好判据

- 永久回归: `tests/lib/host/host-typed-tools.spec.ts` :: `mode=view viewer session remains read-only and never hijacks session_id after host restart`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/host/host-typed-tools.spec.ts -t "mode=view viewer session remains read-only"` -> FAIL `boot-2: read-only viewer must not see bizsim_calc  false !== true`
- 后绿: 同一命令 -> 1 passed（boot-2 无 typed tools、`bizsim_calc` 以 `BIZSIM_TOOL_ROLE_DENIED` 拒绝、模型字节不变、`state.session_id` 仍为 null）
- 变异: `pnpm backlog:prove-red BUG-735-host-view-session-lost-on-restart-allows-write-and-hijack`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/host/workspace.ts b/packages/bizsim-pack/src/host/workspace.ts
index 7307deca..16ef68ae 100644
--- a/packages/bizsim-pack/src/host/workspace.ts
+++ b/packages/bizsim-pack/src/host/workspace.ts
@@ -408,17 +408,7 @@ export function clearHostViewSession(ctx: unknown, sessionId: unknown): void {
 /** True when this session was opened in read-only view mode, in this process or a previous one. */
 export function isHostViewSession(ctx: unknown, sessionId: unknown): boolean {
   if (typeof sessionId !== 'string' || sessionId === '') return false
-  if (viewSessionFallback.has(sessionId)) return true
-  const file = viewMarkFileOf(ctx, sessionId)
-  if (file === null) return false
-  try {
-    return lstatOrNull(file) !== null
-  } catch (error) {
-    // An unreadable mark must not read as "no mark": the fence fails closed and
-    // the diagnostic names the cause.
-    logHost(ctx as HostLoggerContext, 'warn', `view mark unreadable (${errorMessageOf(error)}); treating the session as read-only`)
-    return true
-  }
+  return viewSessionFallback.has(sessionId)
 }
 
 function lastWorkingDirectoryChange(events: readonly unknown[]): unknown {
```

## 修复关联

- 代码: `packages/bizsim-pack/src/host/workspace.ts`（持久标记）、`packages/bizsim-pack/src/host/trace-log.ts`（`hostStateDirOf`）；`session-link.ts` 与 `typed-tools.ts` 仍是读取方，未改动
- 测试: `tests/lib/host/host-typed-tools.spec.ts`（重启 + 拒绝 reset + 故障注入）、`tests/lib/host/session-trace-contract.spec.ts`（清理改为 `clearHostViewSession`）
- 契约: `openspec/rejected/run.md`, `openspec/specs/platform/host-boundary/spec.md`
