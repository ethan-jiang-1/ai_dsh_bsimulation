---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: none
---

# BUG-1074: retry-breaker clearIfStateChanged compares raw stateRunDir, resetting active trip via symlink alias

## 症状

Alternating between canonical and symlinked spellings of the same case directory resets the failure streak to `0` and bypasses `BIZSIM_RETRY_CIRCUIT_BREAKER`.

## 根因

`packages/bizsim-pack/src/host/retry-breaker.ts` (`clearIfStateChanged`) checks `current.stateRunDir !== runDir` without canonicalizing `runDir` (unlike `readRetryBreakerSnapshot`). Boundary: switching to a genuinely different canonical case or mutating `state.json` still resets the streak.

## 复现

Trigger 4 failing `bash` calls on `ws/runs/case-a` (`BIZSIM_RETRY_CIRCUIT_BREAKER`), then switch `workingDirectory.get()` to `ws-link/runs/case-a` (symlink to `ws`):
- Guard returns `undefined`, `tracker.streaks.size === 0`.

## 本该红的检查

`retry-breaker` 软链路径规范化测试仅覆盖 `readRetryBreakerSnapshot`，漏测 `clearIfStateChanged`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/host/retry-breaker.spec.ts（待修时落测） :: `keeps breaker tripped across canonical and symlinked runDir aliases`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/host/retry-breaker.ts` (`clearIfStateChanged`)
- 来源：Round 7 Hunter #1（Round 6 `BUG-995` 相邻未修面）。
