---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-cockpit-and-client-truth
family: round6-client-state-sync
review: agent
reviewed: 2026-12-22
reviewer: subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
review_note: pnpm backlog:prove-red BUG-1040-store-late-resolve-after-unsubscribe: RED->GREEN; approved by subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
---

# BUG-1040: `store.ts` `subscribe()` does not invalidate in-flight requests on unsubscribe

## 症状

当最后一个订阅者卸载/退订时，已在途的 `load(key)` 请求在之后 resolve 仍会通过 `isCurrent(current.seq, storeGeneration, token)` 检查，直接改写 `current.data`、`passiveBySession`，并触发所有 `dataHooks` 回调。

违反 `openspec/specs/cockpit/projection/spec.md` 中 "Unbound sessions read empty and stop polling on unsubscribe" 与竞态安全要求。

## 根因

`subscribe` 的 disposer（`packages/bizsim-pack/src/client/contract/store.ts`）在 `current.listeners.length === 0` 时仅将 `current.started = false` 并调用 `pause(key)` 清除定时器，从未调用 `bump(current.seq)` 使在途请求令牌失效。

Boundary: 当仍有其他订阅者存活时，退订其中一个订阅者不得取消在途请求；退订最后一个订阅者时不应破坏 `schedule` 的停止语义。

## 复现

动态复现脚本（`pnpm exec tsx`，mock 延迟 `fetch`）：

1. 注册 `onStoreData` 监听器并调用 `const unsub = subscribe('session:s1', () => {})`。
2. 调用 `load('session:s1')` 挂起一个未 resolve 的 `fetch`。
3. 调用 `unsub()`（最后一个订阅者退订）。
4. resolve 挂起的 `fetch`：`{"run":{"id":"case-LATE","phase":"closed"},"readiness":{"state":"ready"}}`。

**Observed**:
- `dataId: 'case-LATE'`, `dataHookFiredAfterUnsub: true`, `events: ['data:session:s1']`

**Expected**:
- 迟到的响应被判为 stale 丢弃；`current.data` 不变，且不触发 `dataHooks` 或更新 `passiveBySession`。

## 本该红的检查

**缺失检查面：断言**。现有退订测试仅验证不再重新启动轮询定时器，未验证退订后迟到的响应不会污染缓存或派发 `dataHooks`。

## 修复编组

- 编组: cluster
- 同组: BUG-1038

## 修好判据

- 永久回归: `tests/contracts/cockpit-client-store.spec.ts` :: `late projection response after last unsubscribe does not mutate cache or fire dataHooks`

## 红绿证据

fix commit: `477abd70` (base `953f22d7`, change `round6-cockpit-and-client-truth`)

- 先红: `pnpm exec vitest run tests/contracts/cockpit-client-store.spec.ts -t "late projection response after last unsubscribe does not mutate cache or fire dataHooks"` -> fail before `477abd70` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/contracts/cockpit-client-store.spec.ts -t "late projection response after last unsubscribe does not mutate cache or fire dataHooks"` -> pass at `477abd70`
- 变异: `pnpm backlog:prove-red BUG-1040-store-late-resolve-after-unsubscribe` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/client/contract/store.ts a/packages/bizsim-pack/src/client/contract/store.ts
index 5fc0a49c..203d90fb 100644
--- b/packages/bizsim-pack/src/client/contract/store.ts
+++ a/packages/bizsim-pack/src/client/contract/store.ts
@@ -245,16 +245,6 @@ export function projectionUrl(key: string, detail?: string): string {
   return detail ? `${base}&detail=${detail}` : base
 }
 
-const TERMINAL_FAILURE_CODES = new Set([
-  'no-run',
-  'no-case',
-  'not-a-run',
-  'state-unreadable',
-  'state-invalid',
-  'symlink-run',
-  'symlink-runs',
-])
-
 export function load(key: string): void {
   const current = entry(key)
   const token = begin(current.seq, storeGeneration)
@@ -304,14 +294,14 @@ export function load(key: string): void {
         ...(errObj?.workspace ? { workspace: errObj.workspace } : {}),
       }
       current.loading = false
-      if (TERMINAL_FAILURE_CODES.has(current.failure.code)) {
+      if (current.failure.code === 'no-run' || current.failure.code === 'no-case') {
         current.data = null
         current.syncStale = false
         current.lastSuccessAt = null
       } else {
         current.syncStale = current.data !== null
       }
-      if (/^session:/.test(key) && TERMINAL_FAILURE_CODES.has(current.failure.code)) {
+      if (/^session:/.test(key) && (current.failure.code === 'no-run' || current.failure.code === 'no-case')) {
         const missSid = key.slice('session:'.length)
         passiveSeeded.delete(missSid)
         passiveBySession.set(missSid, { data: null, noCase: true })
@@ -336,7 +326,6 @@ export function subscribe(key: string, listener: (next: ProjectionViewState) =>
     current.listeners = current.listeners.filter(item => item !== listener)
     if (current.listeners.length === 0) {
       current.started = false
-      bump(current.seq)
       pause(key)
       subscribeHooks.slice().forEach((fn) => { fn(key, false) })
     }
```

## 修复关联

- `packages/bizsim-pack/src/client/contract/store.ts` (`subscribe`, `load`)
- `packages/bizsim-pack/src/client/contract/async-guard.ts` (`bump`)
- `openspec/specs/cockpit/projection/spec.md`
