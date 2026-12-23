---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round7-session-lifecycle-order
---

# BUG-1066: enterSession(mode: reset) synchronously re-links and claims case ownership via session-link

## 症状

Resetting a session out of a workspace containing a single unowned case writes `state.json.session_id = sessionId` while returning `{ run: null, reset: ws }` and setting `isHostResetSession === true`.

## 根因

`packages/bizsim-pack/src/host/workspace.ts` (`resetSessionWorkspace`) calls `await service.set(agentRec, workspace)` before `markHostResetSession(ctx, sessionId)`. Synchronous `working-directory/change` fires `packages/bizsim-pack/src/host/session-link.ts` (`installSessionLink`), which sees `isHostResetSession === false` and attaches the workspace single run to the resetting session. Boundary: if `service.set` throws, roll back the reset mark.

## 复现

Mount `installSessionLink` with a synchronous `workingDirectory.set` emitter on a workspace with one unowned `case-reset`:
- `BEFORE reset owner: null`
- `enterSession(ctx, { sessionId: "session-reset-race-1", mode: "reset", workspace: ws })` → `{ run: null, reset: ".../ws" }`
- `isHostResetSession: true`
- `AFTER reset owner: session-reset-race-1` (expected `null`).

## 本该红的检查

缺少 `installSessionLink` + `enterSession(mode: "reset")` 在同步事件时序下的联合集成测试。

## 修复编组

- 编组: cluster
- 共同契约: Session lifecycle transitions (`reset`, dormant `takeover`, reset-mark readability) must preserve fail-closed marks and authoritative `state.json.session_id` ownership.
- 同组: BUG-1066, BUG-1067, BUG-1072

## 修好判据

- 永久回归: tests/lib/host/session-link.spec.ts（待修时落测） :: `does not claim unowned case during enterSession reset`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/host/workspace.ts` (`resetSessionWorkspace`)
- `packages/bizsim-pack/src/host/session-link.ts` (`installSessionLink`)
- 来源：Round 7 Hunter #1。
