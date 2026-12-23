---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
---

# BUG-1104: Client store TERMINAL_FAILURE_CODES omits run-set-as-workspace, invalid-run, and projection-unreadable

## 症状

When `bizsim/projection` returns HTTP 404 `run-set-as-workspace`, HTTP 400 `invalid-run`, or HTTP 400 `projection-unreadable` after a session previously loaded valid data, `store.ts` retains stale case data (`syncStale: true`) and leaves `passiveBySession` stale.

## 根因

`packages/bizsim-pack/src/client/contract/store.ts` (`TERMINAL_FAILURE_CODES`, `load`) omits three non-transient terminal codes emitted by `routes.ts`. Boundary: transient 5xx/network failures may keep stale data marked `syncStale: true`.

## 复现

Pre-seed `entry("session:s-term").data` and return each code:
- `run-set-as-workspace` (404) → `{ retainedStaleData: true, syncStale: true }`
- `invalid-run` (400) → `{ retainedStaleData: true, syncStale: true }`
- `projection-unreadable` (400) → `{ retainedStaleData: true, syncStale: true }`

## 本该红的检查

缺少 `projectionRoute` 终态错误码集合与客户端 `TERMINAL_FAILURE_CODES` 的 owner-pair 校验（Round 6 `BUG-1039` 仅补了部分 code）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/contracts/cockpit-store.spec.ts（待修时落测） :: `clears stale projection data for all terminal route error codes`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/client/contract/store.ts` (`TERMINAL_FAILURE_CODES`, `load`)
- `packages/bizsim-pack/src/cockpit/routes.ts` (`projectionRoute`)
- 来源：Round 7 Hunter #4。
