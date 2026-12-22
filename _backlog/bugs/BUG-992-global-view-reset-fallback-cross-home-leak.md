---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round6-shell-and-host-fences
family: round6-host-state-side-effects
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

- 永久回归: `tests/lib/host/host-workspace.spec.ts` :: `view and reset fallback marks stay isolated across distinct DSH_HOME contexts`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/host/workspace.ts`（`viewSessionFallback`, `resetSessionFallback`, `isHostViewSession`, `isHostResetSession`）
- `tests/lib/host/host-workspace.spec.ts`
