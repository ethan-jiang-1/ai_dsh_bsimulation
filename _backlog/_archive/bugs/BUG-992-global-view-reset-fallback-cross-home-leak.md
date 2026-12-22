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
review_note: pnpm backlog:prove-red BUG-992-global-view-reset-fallback-cross-home-leak: RED (× view and reset fallback marks stay isolated across distinct DSH_HOME contexts 8ms) / prove-red BUG-992-global-view-reset-fallback-cross-home-leak: GREEN (tests/lib/host/host-workspace.spec.ts :: view and reset fallback marks stay isolated across distinct DSH_HOME contexts); approved by subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
---

# BUG-992: Module-global `viewSessionFallback` and `resetSessionFallback` leak session marks across isolated `DSH_HOME` contexts

## 症状

违反多 home 隔离原则。在同一进程内存在两个指向不同 `DSH_HOME` / `profileContext.home` 的 host 上下文（`ctxA` 与 `ctxB`）时，在 `ctxA` 上标记某个 `sessionId` 为 `view` 或 `reset`，会导致 `ctxB` 查询同一个 `sessionId` 时也被误判为 `view` / `reset`。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/host/workspace.ts` 中的 `viewSessionFallback` 与 `resetSessionFallback` 是模块级 `Set<string>`，键仅为 `sessionId`，没有按 `stateDir`（`hostStateDirOf(ctx)`）隔离；且 `isHostViewSession` / `isHostResetSession` 优先查询该全局集合，导致不同 home 的标记相互串扰。

boundary：无 `stateDir` 的裸测试上下文仍应保留进程内 fallback 语义；同一 `stateDir` 内标记/清除行为保持不变。

## 复现

1. 构造 `ctxA`（`profileContext.home = home-a`）和 `ctxB`（`profileContext.home = home-b`）。
2. 调用 `markHostViewSession(ctxA, 'session-view-leak')` 并检查 `isHostViewSession(ctxB, 'session-view-leak')`。
3. 调用 `markHostResetSession(ctxA, 'session-reset-test')` 并检查 `isHostResetSession(ctxB, 'session-reset-test')`。

- Observed: `isHostViewSession(ctxB)` 返回 `true`；`isHostResetSession(ctxB)` 返回 `true`。
- Expected: 两者在 `ctxB` 上均返回 `false`。

## 本该红的检查

现有测试均使用彼此不同的 `sessionId` 或单一 `DSH_HOME`，未覆盖跨 `home` 同名会话隔离。

## 修复编组

- 编组: cluster
- 共同契约: host 会话标记（`view`/`reset`）必须与真实上下文隔离，且失败的状态转换不得改变既有标记。
- 同组: BUG-991（primary）

## 修好判据

- 永久回归: tests/lib/host/host-workspace.spec.ts :: view and reset fallback marks stay isolated across distinct DSH_HOME contexts

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/host/host-workspace.spec.ts :: view and reset fallback marks stay isolated across distinct DSH_HOME contexts` 失败（见 `pnpm backlog:prove-red BUG-992-global-view-reset-fallback-cross-home-leak`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-992-global-view-reset-fallback-cross-home-leak`（反向补丁见下）。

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

- `packages/bizsim-pack/src/host/workspace.ts`（`viewSessionFallback`, `resetSessionFallback`, `isHostViewSession`, `isHostResetSession`）
- `tests/lib/host/host-workspace.spec.ts`
