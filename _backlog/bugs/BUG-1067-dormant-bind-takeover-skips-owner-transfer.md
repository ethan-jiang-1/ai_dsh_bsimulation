---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round7-session-lifecycle-order
---

# BUG-1067: enterDormantSession succeeds on bind takeover without releasing prior owner

## 症状

Calling `enterSession(ctx, { sessionId: newSess, run: caseDorm, mode: "bind", takeover: true })` for a dormant session whose persisted binding already matches `run` returns `{ run, retired: [] }`, yet `state.json.session_id` stays `oldOwner`.

## 根因

`packages/bizsim-pack/src/host/workspace.ts` (`enterDormantSession`) passes `validateEnterTarget` via `takeover && !isLiveOwnerAgent(ctx, owner)`, but unlike the live path it never calls `releaseOwnerForTakeover(...)`. Boundary: dormant `view` and `bind` where `owner === sessionId` remain unchanged.

## 复现

`oldOwner` and `newSess` both have valid v4 logs; `case-dorm` owned by `oldOwner`; `agents.get()` returns `undefined`; `sessionQuery.observeSession(newSess)` reports `working-directory/change` to `case-dorm`:
- `enterSession(ctx, { sessionId: "session-new-takeover", run: caseDorm, mode: "bind", takeover: true })` → `{ run: ".../case-dorm", retired: [] }`
- `AFTER dormant takeover owner: session-old-owner`

## 本该红的检查

休眠 session `takeover: true` 测试未断言落盘 `state.json.session_id` 已完成所有权转移或拒绝。

## 修复编组

- 编组: cluster
- 共同契约: Session lifecycle transitions (`reset`, dormant `takeover`, reset-mark readability) must preserve fail-closed marks and authoritative `state.json.session_id` ownership.
- 同组: BUG-1066, BUG-1067, BUG-1072

## 修好判据

- 永久回归: tests/lib/host/workspace-enter.spec.ts（待修时落测） :: `releases prior owner or refuses on dormant bind takeover`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/host/workspace.ts` (`enterDormantSession`)
- 来源：Round 7 Hunter #1。
