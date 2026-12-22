---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-shell-and-host-fences
family: round6-host-state-side-effects
review: agent
reviewed: 2026-12-22
reviewer: subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
review_note: pnpm backlog:prove-red BUG-991-entersession-wipes-reset-mark-on-failure: RED (× enterSession restores reset mark when workingDirectory.set throws 7ms) / prove-red BUG-991-entersession-wipes-reset-mark-on-failure: GREEN (tests/lib/host/host-workspace.spec.ts :: enterSession restores reset mark when workingDirectory.set throws); approved by subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
---

# BUG-991: `enterSession` clears the `reset` mark before `workingDirectory.set()` and never restores it on failure

## 症状

违反失败操作无副作用与 `mode: 'reset'` 语义一致性。一个已通过 `markHostResetSession` 退出 case 的会话调用 `enterSession(..., { mode: 'bind' })` 且底层 `workingDirectory.set()` 抛错失败时，reset 标记被永久抹除，导致后续 `resolveRunForSession` 静默将其重新绑定回它拥有的 run。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/host/workspace.ts` 的 `enterSession` 在调用 `await service.set(agent, run)` 之前同时保存了 `wasView`、清除了 view 标记并调用了 `clearHostResetSession(ctx, sessionId)`；但在 `catch` 分支中只恢复了 `wasView`，没有保存和恢复 `wasReset`。因此失败的 `bind`/`view` 会破坏 reset 状态。

boundary：成功的 `bind`/`view` 仍应清除 reset 标记；失败的 `reset` 仍不得破坏原 view 标记。

## 复现

1. 用 `session-lead-1`（`case-demo` 的 `state.json` `session_id`）调用 `markHostResetSession(ctx, 'session-lead-1')`。
2. 构造 `workingDirectory.set` 抛出 `Error('disk full')` 的 `ctx`。
3. 调用 `await enterSession(ctx, { sessionId: 'session-lead-1', run: caseDir, mode: 'bind' })`。
4. 检查 `isHostResetSession(ctx, 'session-lead-1')` 与 `resolveRunForSession`。

- Observed: `enterSession` 返回 `{ error: 'could not bind ...: disk full' }`，但 `isHostResetSession` 从 `true` 变为 `false`，且 `resolveRunForSession` 返回 `{ run: caseDir, source: 'owner' }`（静默重新绑定）。
- Expected: `isHostResetSession` 保持 `true`，`resolveRunForSession` 继续保持 reset/未绑定状态。

## 本该红的检查

`BUG-735` 之后的 failed-bind 回归仅断言了 `wasView` 恢复，未断言 `wasReset` 恢复。

## 修复编组

- 编组: cluster
- 共同契约: host 会话标记（`view`/`reset`）必须与真实上下文隔离，且失败的状态转换不得改变既有标记。
- 同组: BUG-992

## 修好判据

- 永久回归: tests/lib/host/host-workspace.spec.ts :: enterSession restores reset mark when workingDirectory.set throws

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/host/host-workspace.spec.ts :: enterSession restores reset mark when workingDirectory.set throws` 失败（见 `pnpm backlog:prove-red BUG-991-entersession-wipes-reset-mark-on-failure`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-991-entersession-wipes-reset-mark-on-failure`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/host/workspace.ts a/packages/bizsim-pack/src/host/workspace.ts
index 34a068e4..55892ca0 100644
--- b/packages/bizsim-pack/src/host/workspace.ts
+++ a/packages/bizsim-pack/src/host/workspace.ts
@@ -387,11 +387,6 @@ const VIEW_SESSION_ID_RE = /^[A-Za-z0-9._-]+$/
 const viewSessionFallback = new Set<string>()
 const resetSessionFallback = new Set<string>()
 
-function fallbackMarkKey(ctx: unknown, sessionId: string): string {
-  const stateDir = hostStateDirOf(ctx as HostLoggerContext | null | undefined)
-  return `${stateDir ?? '__no_home__'}\0${sessionId}`
-}
-
 function sessionMarkFileOf(ctx: unknown, dirName: string, sessionId: string): string | null {
   if (!VIEW_SESSION_ID_RE.test(sessionId)) return null
   const stateDir = hostStateDirOf(ctx as HostLoggerContext | null | undefined)
@@ -401,7 +396,7 @@ function sessionMarkFileOf(ctx: unknown, dirName: string, sessionId: string): st
 /** Record a session as a read-only viewer so session-link never claims ownership and tools stay hidden. */
 export function markHostViewSession(ctx: unknown, sessionId: unknown): void {
   if (typeof sessionId !== 'string' || sessionId === '') return
-  viewSessionFallback.add(fallbackMarkKey(ctx, sessionId))
+  viewSessionFallback.add(sessionId)
   const file = sessionMarkFileOf(ctx, VIEW_MARK_DIR, sessionId)
   if (file === null) return
   try {
@@ -420,7 +415,7 @@ export function markHostViewSession(ctx: unknown, sessionId: unknown): void {
 /** Clear read-only viewer status once a session binds, resets, or retires. */
 export function clearHostViewSession(ctx: unknown, sessionId: unknown): void {
   if (typeof sessionId !== 'string' || sessionId === '') return
-  viewSessionFallback.delete(fallbackMarkKey(ctx, sessionId))
+  viewSessionFallback.delete(sessionId)
   const file = sessionMarkFileOf(ctx, VIEW_MARK_DIR, sessionId)
   if (file === null) return
   try {
@@ -433,7 +428,7 @@ export function clearHostViewSession(ctx: unknown, sessionId: unknown): void {
 /** True when this session was opened in read-only view mode, in this process or a previous one. */
 export function isHostViewSession(ctx: unknown, sessionId: unknown): boolean {
   if (typeof sessionId !== 'string' || sessionId === '') return false
-  if (viewSessionFallback.has(fallbackMarkKey(ctx, sessionId))) return true
+  if (viewSessionFallback.has(sessionId)) return true
   const file = sessionMarkFileOf(ctx, VIEW_MARK_DIR, sessionId)
   if (file === null) return false
   try {
@@ -449,7 +444,7 @@ export function isHostViewSession(ctx: unknown, sessionId: unknown): boolean {
 /** Record that a session explicitly left its case via `mode: 'reset'` until a later bind/view clears it. */
 export function markHostResetSession(ctx: unknown, sessionId: unknown): void {
   if (typeof sessionId !== 'string' || sessionId === '') return
-  resetSessionFallback.add(fallbackMarkKey(ctx, sessionId))
+  resetSessionFallback.add(sessionId)
   const file = sessionMarkFileOf(ctx, RESET_MARK_DIR, sessionId)
   if (file === null) return
   try {
@@ -462,7 +457,7 @@ export function markHostResetSession(ctx: unknown, sessionId: unknown): void {
 /** Clear reset marker once a session re-enters a run via bind/view or case-entry tool. */
 export function clearHostResetSession(ctx: unknown, sessionId: unknown): void {
   if (typeof sessionId !== 'string' || sessionId === '') return
-  resetSessionFallback.delete(fallbackMarkKey(ctx, sessionId))
+  resetSessionFallback.delete(sessionId)
   const file = sessionMarkFileOf(ctx, RESET_MARK_DIR, sessionId)
   if (file === null) return
   try {
@@ -475,7 +470,7 @@ export function clearHostResetSession(ctx: unknown, sessionId: unknown): void {
 /** True when this session explicitly exited its case via `mode: 'reset'`. */
 export function isHostResetSession(ctx: unknown, sessionId: unknown): boolean {
   if (typeof sessionId !== 'string' || sessionId === '') return false
-  if (resetSessionFallback.has(fallbackMarkKey(ctx, sessionId))) return true
+  if (resetSessionFallback.has(sessionId)) return true
   const file = sessionMarkFileOf(ctx, RESET_MARK_DIR, sessionId)
   if (file === null) return false
   try {
@@ -971,7 +966,6 @@ export async function enterSession(
       return { error: `could not transfer ownership of ${run}: ${errorMessageOf(error)}` }
     }
   }
-  const wasReset = isHostResetSession(ctx, sessionId)
   if (mode === 'view') markHostViewSession(ctx, sessionId)
   else clearHostViewSession(ctx, sessionId)
   clearHostResetSession(ctx, sessionId)
@@ -981,7 +975,6 @@ export async function enterSession(
   } catch (error) {
     if (wasView) markHostViewSession(ctx, sessionId)
     else clearHostViewSession(ctx, sessionId)
-    if (wasReset) markHostResetSession(ctx, sessionId)
     if (takeoverSnapshot !== null) {
       try {
         withLock(run, () => {
```

## 修复关联

- `packages/bizsim-pack/src/host/workspace.ts`（`enterSession`, `isHostResetSession`, `markHostResetSession`, `clearHostResetSession`）
- `tests/lib/host/host-workspace.spec.ts`
