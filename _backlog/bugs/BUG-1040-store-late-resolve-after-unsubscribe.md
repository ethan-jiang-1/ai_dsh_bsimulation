---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-client-state-sync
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

- 待修（当前状态 `调查中`）。

## 修复关联

- `packages/bizsim-pack/src/client/contract/store.ts` (`subscribe`, `load`)
- `packages/bizsim-pack/src/client/contract/async-guard.ts` (`bump`)
- `openspec/specs/cockpit/projection/spec.md`
