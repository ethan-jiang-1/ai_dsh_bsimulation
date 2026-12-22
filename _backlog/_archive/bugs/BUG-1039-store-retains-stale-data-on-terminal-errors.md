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
review_note: pnpm backlog:prove-red BUG-1039-store-retains-stale-data-on-terminal-errors: RED->GREEN; approved by subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
---

# BUG-1039: `store.ts` `load()` retains stale case data on terminal `404 not-a-run` and `400 state-unreadable`

## 症状

当客户端已经加载了 `case-A` 的投影数据后，后续轮询若收到终态失败 `404 { code: 'not-a-run' }`（case 已删/移走）或 `400 { code: 'state-unreadable' }`（`state.json` 损坏/不可读），`store.ts` 不清除 `current.data`，而是将其标记为 `syncStale: true`。下游 `projectionState()` 在检查终态失败码前先返回 `if (view.data) return { kind: 'ready', data: view.data, stale: true }`，导致界面持续把已删除或已损坏的案件渲染成 `ready` 旧快照，而非显示 `error.notACase` / `error.stateUnreadable`。

违反 `openspec/specs/cockpit/ui/spec.md`（仅瞬态失败保留 `syncStale`）与 `openspec/specs/cockpit/projection/spec.md`（终态错误编码语义）。

## 根因

`load`（`packages/bizsim-pack/src/client/contract/store.ts`）的失败分支仅在 `current.failure.code === 'no-run' || current.failure.code === 'no-case'` 时清空 `current.data`，未包含终态案件身份/损坏错误码（`not-a-run`、`state-unreadable`、`state-invalid`、`symlink-run`、`symlink-runs`）。同时 `projectionState`（`packages/bizsim-pack/src/client/contract/format.ts`）仅对 `no-run` 和 `run-set-as-workspace` 优先于 `view.data` 返回。

Boundary: 网络断开、超时、HTTP `5xx` 等瞬态失败仍须保留 `current.data` 并置 `syncStale: true`（写动作冻结）。

## 复现

动态复现脚本（`pnpm exec tsx`，mock `fetch`）：

1. 对 `session:s1` 执行 `load('session:s1')`，返回 HTTP `200` `{"run":{"id":"case-A","phase":"reviewed"},"readiness":{"state":"ready"}}`。
2. 再次执行 `load('session:s1')`，返回 HTTP `404` `{"error":"run bundle not found","code":"not-a-run"}`。
3. 再次执行 `load('session:s1')`，返回 HTTP `400` `{"error":"state.json is unreadable","code":"state-unreadable"}`。

**Observed**:
- Step 2: `dataId: 'case-A'`, `failure: { code: 'not-a-run', status: 404 }`, `syncStale: true`
- Step 3: `dataId: 'case-A'`, `failure: { code: 'state-unreadable', status: 400 }`, `syncStale: true`

**Expected**:
- Step 2 & 3: `current.data === null`, `syncStale: false`, `lastSuccessAt: null`（`projectionState` 返回 `kind: 'error'` 且保留 `code`）。

## 本该红的检查

**缺失检查面：状态转移断言**。现有测试只在 `data: null` 初始态下验证 `not-a-run` / `state-unreadable`，且仅用通用网络错误验证 `syncStale`。

## 修复编组

- 编组: cluster
- 同组: BUG-1038

## 修好判据

- 永久回归: `tests/contracts/cockpit-client-store.spec.ts` :: `terminal not-a-run and state-unreadable responses clear stale projection data`

## 红绿证据

fix commit: `477abd70` (base `953f22d7`, change `round6-cockpit-and-client-truth`)

- 先红: `pnpm exec vitest run tests/contracts/cockpit-client-store.spec.ts -t "terminal not-a-run and state-unreadable responses clear stale projection data"` -> fail before `477abd70` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/contracts/cockpit-client-store.spec.ts -t "terminal not-a-run and state-unreadable responses clear stale projection data"` -> pass at `477abd70`
- 变异: `pnpm backlog:prove-red BUG-1039-store-retains-stale-data-on-terminal-errors` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/client/contract/format.ts a/packages/bizsim-pack/src/client/contract/format.ts
index de75cd4f..dadb7a83 100644
--- b/packages/bizsim-pack/src/client/contract/format.ts
+++ a/packages/bizsim-pack/src/client/contract/format.ts
@@ -200,22 +200,10 @@ export function askWithRecorded(b?: ProjectionBrief | null, p?: ProjectionData |
           }
         })
         ask.options = kept
-        const rawRec = ask.recommended
-        if (typeof rawRec === 'number' && Number.isInteger(rawRec) && rawRec >= 0) {
-          const intended = authored[rawRec]
-          const match = intended
-            ? kept.find(item => (
-              intended.protocol_option
-                ? item.protocol_option === intended.protocol_option
-                : Boolean(intended.label && item.label === intended.label)
-            ))
-            : undefined
-          ask.recommended = match ? (match.label || match.protocol_option || null) : null
-        } else if (rawRec) {
-          const stillPresent = kept.some(item => item.label === rawRec || item.protocol_option === rawRec)
+        if (ask.recommended) {
+          const rec = ask.recommended
+          const stillPresent = kept.some(item => item.label === rec || item.protocol_option === rec)
           if (!stillPresent) ask.recommended = null
-        } else if (rawRec === '') {
-          ask.recommended = null
         }
       }
     }
@@ -299,9 +287,6 @@ export function projectionState(view?: ProjectionViewState | null): ProjectionUi
   if (code === 'run-set-as-workspace') {
     return { kind: 'run-set', workspace: failure?.workspace ?? null }
   }
-  if (code === 'not-a-run' || code === 'state-unreadable' || code === 'state-invalid' || code === 'symlink-run' || code === 'symlink-runs') {
-    return { kind: 'error', code, detail: typeof view.error === 'string' ? view.error : '' }
-  }
   if (view.data && view.data.code === 'no-run') return { kind: 'no-case' }
   if (view.data) return { kind: 'ready', data: view.data, stale: Boolean(view.syncStale), lastSuccessAt: view.lastSuccessAt ?? null }
   if (view.loading) return { kind: 'loading' }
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

- `packages/bizsim-pack/src/client/contract/store.ts` (`load`)
- `packages/bizsim-pack/src/client/contract/format.ts` (`projectionState`)
- `openspec/specs/cockpit/ui/spec.md`
