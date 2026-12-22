---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round6-shell-and-host-fences
family: round6-host-state-side-effects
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

- 永久回归: `tests/lib/host/host-workspace.spec.ts` :: `enterSession restores reset mark when workingDirectory.set throws`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/host/workspace.ts`（`enterSession`, `isHostResetSession`, `markHostResetSession`, `clearHostResetSession`）
- `tests/lib/host/host-workspace.spec.ts`
