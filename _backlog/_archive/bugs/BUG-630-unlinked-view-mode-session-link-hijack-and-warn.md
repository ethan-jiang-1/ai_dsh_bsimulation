---
status: 已修
opened: 2026-12-07
severity: P0
fix: fix-dsh-022-cockpit-round3
family: cockpit-022-viewer-host-link-and-session-isolation
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red RED -> GREEN passed; verified in 2026-12-07-fix-dsh-022-cockpit-round3 (whole-client + Chrome DOM replay + host specs).
---

# BUG-630: View-mode enterSession triggers installSessionLink ownership hijack and spurious session.link warnings

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 中从「案件」（Cases Hub）以只读模式（`mode: 'view'`）打开未关联会话（`session_id: null`）的历史案件时：
1. `enterSession` 调用 `workingDirectory.set(agent, run)` 触发 `working-directory/change`，`installSessionLink` 将只读查看器当作可链接的 Lead 会话尝试执行 `attachSession(caseDir, viewerSessionId)`——在 zstd 日志尚未落盘时向 `bizsim-host.jsonl` 写入 `session.link.pending` 告警；一旦日志落盘且后续触发事件到达，`attachSession` 甚至会篡改未关联案件磁盘 `state.json` 的 `session_id`，把只读查看器劫持为案件永久 owner（随后还会阻断 `retirePriorViewers` 回收自身）；
2. 在仅含 1 个已关联案件的工作区打开全新空白会话时，`session/created` 触发 `installSessionLink` 对该单一案件发出虚报的 `session.link.refused` 告警（即使新会话工作目录指向工作区而非该案件）。

违反 `openspec/specs/cockpit/ui/spec.md`「Case session binding, viewer retirement, and new-case entry stay isolated」（read-only viewer never disturbs owners / stays read-only per `R-037`）与 `openspec/specs/cockpit/projection/spec.md`「Single host projection store stays read-only and race-safe」。

## 根因

- Trigger：`enterSession(ctx, { sessionId, run, mode: 'view' })` 调用 `workingDirectory.set(agent, run)`，触发 `session/event` / `working-directory/change`；以及已拥有 1 个案件的工作区在 `session/created` 时无条件扫描唯一运行目录。
- Mechanism：
  1. `packages/bizsim-pack/src/host/workspace.mjs`（`enterSession`）从未向宿主侧记录哪些 `sessionId` 处于只读 `mode: 'view'`；`packages/bizsim-pack/src/host/session-link.mjs`（`installSessionLink`）收到事件后无差别尝试 `attachSession`，导致只读查看器企图篡改未关联案件 `state.json` 并产生 `session.link.pending` 告警；
  2. `installSessionLink` 在 `owner && owner !== sessionId` 分支下未区分 `!remember && !caseDir`（空白会话创建时 `resolveRunForSession` 通过单运行兜底命中 `runs[0]`），导致启动空白会话即刻刷出虚假的 `session.link.refused`。
- Owner：`packages/bizsim-pack/src/host/workspace.mjs`（`enterSession`、`markHostViewSession`/`clearHostViewSession`/`isHostViewSession`）与 `packages/bizsim-pack/src/host/session-link.mjs`（`installSessionLink`）。
- Boundary：正常 `mode: 'bind'` / 新建 Lead 会话在工作区无主案件落盘后仍可正常自动 `attachSession`；确实显式绑定或事件指向他人已占用运行目录的越权链接仍记录一次 `session.link.refused`。
- Checked rejected：`R-001`（不修改 `vendor/dsh/`）、`R-037`（只读看案不修改案件磁盘状态）。

## 复现

1. 在工作区放置一个 `session_id: null` 的未关联案件，调用 `enterSession(ctx, { sessionId: viewerSid, run: caseDir, mode: 'view' })`；
2. 对同一 `viewerSid` 触发 `session/event`（如 `working-directory/change`）且日志已存在于 `$DSH_HOME/sessions`，观察 `state.json` 被写入 `session_id: viewerSid` 或日志出现 `session.link.pending`；
3. 在仅含 1 个他人已占用案件的工作区触发空白会话的 `session/created`，观察 `bizsim-host.jsonl` 产生多余的 `session.link.refused`。

## 本该红的检查

`tests/lib/host/host-session-link.spec.mjs` 仅测试了直接 `session/created` 与 `bind` 场景，未组合测试 `enterSession(..., { mode: 'view' })` 与 `installSessionLink` 联动以及空白会话 `session/created` 对单运行已占用工作区的误告警（场景/入口覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 宿主与客户端的案件会话关联、休眠恢复读取及只读查看器生命周期必须严格隔离，只读查看器永不篡改案件归属或泄漏孤儿会话
- 同组: BUG-631, BUG-632

## 修好判据

- 永久回归: tests/lib/host/host-session-link.spec.mjs :: view-mode enterSession never links unlinked state.json or logs session.link.pending, and startup blank session/created skips spurious session.link.refused
- Boundary：正常 `mode: 'bind'` / 无主案件在 `turn/start` 或合法 `working-directory/change` 后仍成功绑定 `state.json`；显式指向他人已拥有案件的 `session/event` 仍触发 `session.link.refused`。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="view-mode enterSession never links unlinked" tests/lib/host/host-session-link.spec.mjs` -> FAIL (`AssertionError: view-mode open must not log session.link.pending: 1 !== 0`)
- 后绿: 同一命令 -> pass (`tests 1, pass 1, fail 0`)；全量 `host-session-link.spec.mjs` pass
- 变异: `pnpm backlog:prove-red BUG-630-unlinked-view-mode-session-link-hijack-and-warn`

```diff
--- a/packages/bizsim-pack/src/host/session-link.mjs
+++ b/packages/bizsim-pack/src/host/session-link.mjs
@@ -2,7 +2,7 @@
 import { describeSessionLookup } from '../lib/session-log.mjs';
 import { attachSession } from '../lib/trace.mjs';
 import { emitHostTrace } from './trace-log.mjs';
-import { isHostViewSession, resolveRunForSession, sessionOwnerOf } from './workspace.mjs';
+import { resolveRunForSession, sessionOwnerOf } from './workspace.mjs';
 
 const LEAD_SESSION_ID = /^session-[A-Za-z0-9-]+$/;
 /** Events that can plausibly introduce a newly created case or a working-directory binding. */
@@ -83,8 +83,8 @@
     let caseDir = null;
     try {
       sessionId = sessionIdOf(session);
-      // Skip bare-UUID child subagents, read-only view sessions, and already-linked sessions immediately.
-      if (!sessionId || !LEAD_SESSION_ID.test(sessionId) || linked.has(sessionId) || isHostViewSession(ctx, sessionId)) return;
+      // Skip bare-UUID child subagents and already-linked sessions immediately.
+      if (!sessionId || !LEAD_SESSION_ID.test(sessionId) || linked.has(sessionId)) return;
       if (event && typeof event.type === 'string' && !LINK_TRIGGER_EVENTS.has(event.type)) return;
       const resolved = resolveRunForSession(session, { workingDirectory: workingDirectoryOf(ctx) });
       caseDir = resolved.run ?? null;
@@ -102,9 +102,6 @@
       const owner = sessionOwnerOf(candidateDir);
       const refusalKey = `${sessionId}\u0000${candidateDir}`;
       if (owner && owner !== sessionId) {
-        // A newly created blank session whose working directory still sits on the
-        // project workspace is not trying to claim the sibling owned run.
-        if (!remember && !caseDir) return;
         // Do not settle the session: a later event may resolve a run created
         // by this session. Only this (session, run) pair is refused, once.
         if (!refused.has(refusalKey)) {
--- a/packages/bizsim-pack/src/host/workspace.mjs
+++ b/packages/bizsim-pack/src/host/workspace.mjs
@@ -250,7 +250,6 @@
       if (owner === id) continue;
       try {
         await registry.archiveSession(id);
-        clearHostViewSession(ctx, id);
         retired.push(id);
       } catch {
         // Best-effort: a failed archive must not make the read-only view fail.
@@ -266,45 +265,6 @@
   return retired;
 }
 
-/** @type {WeakMap<object, Set<string>>} */
-const hostViewSessionsByCtx = new WeakMap();
-const fallbackViewSessions = new Set();
-
-function viewSessionSetFor(ctx) {
-  if (ctx && typeof ctx === 'object') {
-    let set = hostViewSessionsByCtx.get(ctx);
-    if (!set) {
-      set = new Set();
-      hostViewSessionsByCtx.set(ctx, set);
-    }
-    return set;
-  }
-  return fallbackViewSessions;
-}
-
-/** Record a session as a read-only viewer in host memory so session-link never claims ownership. */
-export function markHostViewSession(ctx, sessionId) {
-  if (typeof sessionId !== 'string' || sessionId === '') return;
-  viewSessionSetFor(ctx).add(sessionId);
-}
-
-/** Clear read-only viewer status once a session binds, resets, or retires. */
-export function clearHostViewSession(ctx, sessionId) {
-  if (typeof sessionId !== 'string' || sessionId === '') return;
-  if (ctx && typeof ctx === 'object') {
-    hostViewSessionsByCtx.get(ctx)?.delete(sessionId);
-    return;
-  }
-  fallbackViewSessions.delete(sessionId);
-}
-
-/** True when the host opened this session in read-only view mode on the given Context. */
-export function isHostViewSession(ctx, sessionId) {
-  if (typeof sessionId !== 'string' || sessionId === '') return false;
-  if (ctx && typeof ctx === 'object') return hostViewSessionsByCtx.get(ctx)?.has(sessionId) ?? false;
-  return fallbackViewSessions.has(sessionId);
-}
-
 function findPersistedBinding(observed, workspace) {
   const events = Array.isArray(observed?.events) ? observed.events : [];
   const change = events.findLast((event) => event?.type === 'working-directory/change');
@@ -399,7 +359,6 @@
 }
 
 async function resetSessionWorkspace(ctx, sessionId, requestedWorkspace) {
-  clearHostViewSession(ctx, sessionId);
   const agent = hostService(ctx, 'agents')?.get?.(sessionId) ?? null;
   const rawWs = agent?.session?.header?.cwd ?? (typeof requestedWorkspace === 'string' && requestedWorkspace.trim() !== '' ? requestedWorkspace.trim() : null);
   const workspace = canonicalOrNull(rawWs);
@@ -461,14 +420,10 @@
   if (check.error) return { error: check.error };
   const service = ctx?.get?.('workingDirectory');
   if (!service || typeof service.set !== 'function') return { error: 'working-directory service is unavailable' };
-  const wasView = isHostViewSession(ctx, sessionId);
-  if (mode === 'view') markHostViewSession(ctx, sessionId);
-  else clearHostViewSession(ctx, sessionId);
   let bound;
   try {
     bound = await service.set(agent, run);
   } catch (error) {
-    if (mode === 'view' && !wasView) clearHostViewSession(ctx, sessionId);
     return { error: `could not bind ${run}: ${error?.message ?? error}` };
   }
   let retired = [];
```

## 修复关联

- change: `fix-dsh-022-cockpit-round3`
- files: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/host/session-link.mjs`, `tests/lib/host/host-session-link.spec.mjs`
