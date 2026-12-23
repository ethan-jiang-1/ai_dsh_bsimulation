---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round7-session-lifecycle-order
---

# BUG-1072: isHostResetSession fails open (false) on unreadable reset mark

## 症状

When `lstat` on `<stateDir>/reset-sessions/<id>.json` throws `EACCES` or an unexpected I/O error, `isHostResetSession()` logs a warning and returns `false` (unlike `isHostViewSession()`, which fails closed with `true`), letting a reset session re-attach to a case.

## 根因

`packages/bizsim-pack/src/host/workspace.ts` (`isHostResetSession`) returns `false` in its non-ENOENT/ENOTDIR catch branch. Boundary: `ENOENT`/`ENOTDIR` and home-less contexts without in-memory mark stay `false`.

## 复现

`chmod 000` on `reset-sessions/` containing `session-x.json`:
- Warn: `reset mark unreadable (EACCES: permission denied, lstat ...)`
- `isHostResetSession(ctx3, "session-x")` → `false` (expected `true`).

## 本该红的检查

故障注入测试仅覆盖 `isHostViewSession` 的 `EACCES`，未同步覆盖对称的 `isHostResetSession`。

## 修复编组

- 编组: cluster
- 共同契约: Session lifecycle transitions (`reset`, dormant `takeover`, reset-mark readability) must preserve fail-closed marks and authoritative `state.json.session_id` ownership.
- 同组: BUG-1066, BUG-1067, BUG-1072

## 修好判据

- 永久回归: tests/lib/host/workspace-enter.spec.ts（待修时落测） :: `fails closed when reset session mark is unreadable`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/host/workspace.ts` (`isHostResetSession`)
- 来源：Round 7 Hunter #1（RE-31/RE-51 对称 fail-closed 审计）。
